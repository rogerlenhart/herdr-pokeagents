import { agents, appHome, checking, notify, playSound, readTextFile, setShared, shared, terminals } from "herdr";
import { reconcile } from "./lib/session.js";
import { observedFrom } from "./lib/observe.js";
import { cryAllowed } from "./lib/cry.js";
import { expressionFor } from "./lib/expression.js";
import { evolutionPhase, evolutionProgress } from "./lib/evolution.js";
import { locationFor } from "./lib/location.js";
import { assets, ensureCry, portraitPath, prefetch } from "./assets.js";
import { entryIds, gainingXp, levelFor, nextHint, partyMood, readParty, xpForLevel, xpOf } from "./lib/party.js";
import { creditParty, workGained } from "./lib/progress.js";
import { applyUses, itemPool, maybeDrop, readList } from "./lib/bag.js";
import { stepSignature } from "./lib/signature.js";
import { followParty, syncCollection } from "./lib/live.js";

const SESSIONS = "pokeagents.sessions";
const COLLECTION = "pokeagents.collection";
const DROPS = "pokeagents.drops";
const PARTY = "pokeagents.party";
const USES = "pokeagents.uses";
const FALLBACK_CRY = "data/pokeagents/fallback-blocked.mp3";
const FACES = ["Normal", "Worried", "Shouting", "Joyous", "Happy"];

class Engine {
  constructor() {
    this.data = null;
    this.current = null;
    this.signature = null;
    this.steppedAt = 0;
    this.lastCry = null;
    this.seenVersion = -1;
    this.evolutions = new Map();
    this.observed = [];
  }

  start(cx) {
    if (checking()) return;
    cx.timer.every(2000, cx => this.tick(cx));
    if (this.loading) return;
    this.loading = true;
    cx.spawn(async cx => {
      const dir = `${appHome()}/mods/pokeagents-side/data`;
      const [species, locations] = await Promise.all([readTextFile(`${dir}/species.json`), readTextFile(`${dir}/locations.json`)]);
      if (!species || !locations) return;
      const list = JSON.parse(species);
      this.data = { species: list, byDex: new Map(list.map(s => [s.dex, s])), locations: JSON.parse(locations) };
      this.pool = itemPool(list);
      for (const s of Object.values(this.stored().sessions)) if (s.dex !== null) this.prefetch(s.dex);
      for (const e of this.partyEntries()) this.prefetch(e.entry.dex);
      this.tick(cx);
    });
  }

  stored() {
    const value = shared(SESSIONS);
    return value && typeof value === "object" && value.sessions && typeof value.sessions === "object" ? value : { sessions: {} };
  }

  tick(cx) {
    if (!this.data) return;
    const list = agents();
    const kids = terminals().filter(k => k.parent);
    const signature = stepSignature(list, kids, readList(shared(USES)));
    const now = Date.now();
    if (signature !== this.signature || now - this.steppedAt >= 30000) {
      this.signature = signature;
      this.steppedAt = now;
      this.step(list, now, cx);
    }
    const fading = [...this.evolutions.values()].some(e => now - e.at < 5000);
    if (assets.version !== this.seenVersion || fading) {
      this.seenVersion = assets.version;
      cx.notify();
    }
  }

  step(list, now, cx) {
    const prev = this.stored();
    this.observed = observedFrom(list, terminals());
    let { state, events } = reconcile(prev, this.observed, now, { ...this.data, rnd: Math.random });
    for (const event of events) this.handle(event, now, cx);
    const synced = syncCollection(readList(shared(COLLECTION)), events, state.sessions, (session, at) => this.entryFor(session, at), now);
    const ids = entryIds(synced.collection);
    for (const id of synced.evolvedIds) {
      const evolution = this.evolutions.get(synced.collection[ids.indexOf(id)]?.sessionKey);
      if (evolution) this.evolutions.set(`party:${id}`, evolution);
    }
    const book = { collection: synced.collection, drops: readList(shared(DROPS)), collectionChanged: synced.changed, dropsChanged: false };
    for (const session of synced.collected) this.drop(session, now, book);
    const partyEvents = this.progress(book, workGained(prev.sessions, state.sessions, now), now, cx);
    const followed = followParty(state.sessions, book.collection, partyEvents);
    if (followed.changed) {
      state = { sessions: followed.sessions };
      const after = entryIds(book.collection);
      for (const event of partyEvents) {
        const key = book.collection[after.indexOf(event.id)]?.sessionKey;
        if (followed.keys.includes(key)) this.evolutions.set(key, this.evolutions.get(`party:${event.id}`));
      }
    }
    this.current = state;
    setShared(SESSIONS, state);
    for (const s of Object.values(state.sessions)) {
      const next = s.dex === null ? [] : this.data.byDex.get(s.dex)?.evolvesTo ?? [];
      if ((evolutionProgress(s.workedMs, next.length > 0)?.fraction ?? 0) >= 0.8) next.forEach(dex => this.prefetch(dex));
    }
  }

  prefetch(dex) {
    const emotions = this.data.byDex.get(dex)?.emotions ?? [];
    prefetch(dex, FACES.filter(e => emotions.includes(e)));
  }

  progress(book, gained, now, cx) {
    const { byDex } = this.data;
    const party = readParty(shared(PARTY), book.collection);
    const credited = creditParty(book.collection, party, gained, now, byDex, Math.random);
    const used = applyUses(credited.collection, book.drops, readList(shared(USES)), party, now, byDex, Math.random);
    if (book.collectionChanged || credited.changed || used.collectionChanged) setShared(COLLECTION, used.collection);
    if (book.dropsChanged || used.changed) setShared(DROPS, used.drops);
    book.collection = used.collection;
    const events = [...credited.events, ...used.events];
    for (const event of events) {
      this.prefetch(event.dex);
      this.evolve({ key: `party:${event.id}`, dex: event.dex, from: event.from }, now, cx);
    }
    return events;
  }

  handle(event, now, cx) {
    if (event.type === "captured" || event.type === "evolved") this.prefetch(event.dex);
    if (event.type === "evolved") this.evolve(event, now, cx);
    if (event.type === "blocked") this.cry(event.dex, now);
  }

  evolve(event, now, cx) {
    this.evolutions.set(event.key, { at: now, from: event.from });
    const name = dex => this.data.byDex.get(dex)?.name ?? `#${dex}`;
    notify({ title: "What? It's evolving!", body: `${name(event.from)} evolved into ${name(event.dex)}.`, level: "success" });
    cx.timer.after(1250, cx => cx.notify());
    cx.timer.after(4050, cx => cx.notify());
  }

  cry(dex, now) {
    if (!cryAllowed(this.lastCry, now)) return;
    this.lastCry = now;
    const sound = dex ? ensureCry(dex) : Promise.resolve(null);
    sound.then(path => {
      try { playSound(path ?? FALLBACK_CRY); } catch {}
    });
  }

  depth(dex) {
    let depth = 0;
    for (let d = this.data.byDex.get(dex); d?.evolvesFrom; d = this.data.byDex.get(d.evolvesFrom)) depth++;
    return depth;
  }

  entryFor(session, now) {
    const entry = {
      dex: session.dex,
      baseDex: session.baseDex,
      stage: 1 + this.depth(session.dex) - this.depth(session.baseDex),
      location: locationFor(session.spaceId, this.data.locations),
      workedMs: session.workedMs,
      caughtAt: session.caughtAt,
      sessionKey: session.key,
      endedAt: session.collectedAt != null ? null : session.goneSince ?? now,
    };
    entry.xpMs = xpOf(entry, this.data.byDex);
    return entry;
  }

  drop(session, now, book) {
    const drop = maybeDrop(this.pool ?? [], Math.random, now, `${now}:${session.key}`);
    if (drop) {
      book.drops = [...book.drops, drop];
      book.dropsChanged = true;
    }
  }

  partyEntries() {
    const collection = readList(shared(COLLECTION));
    const ids = entryIds(collection);
    return readParty(shared(PARTY), collection).map(id => ({ id, entry: collection[ids.indexOf(id)] }));
  }

  partyView() {
    if (!this.data) return [];
    const now = Date.now();
    const mood = partyMood(this.observed, now);
    const gaining = gainingXp(this.observed);
    const view = [];
    for (const { id, entry } of this.partyEntries()) {
      const evolution = this.evolutions.get(`party:${id}`);
      const phase = evolutionPhase(evolution?.at ?? null, now);
      const shown = phase === "out" ? evolution.from : entry.dex;
      const { emotion } = expressionFor(mood.status, mood.since, now, this.data.byDex.get(shown)?.emotions ?? ["Normal"]);
      const path = portraitPath(shown, emotion) ?? portraitPath(shown, "Normal") ?? (evolution ? portraitPath(evolution.from, "Normal") : null);
      const xp = xpOf(entry, this.data.byDex);
      const level = levelFor(xp);
      const fraction = level >= 100 ? 1 : (xp - xpForLevel(level)) / (xpForLevel(level + 1) - xpForLevel(level));
      view.push({ id, path, gaining, phase, name: this.data.byDex.get(entry.dex)?.name ?? "", level, fraction, hint: nextHint(entry, this.data.byDex) });
    }
    return view;
  }

  sessionFor(address) {
    return Object.values((this.current ?? this.stored()).sessions).find(s => s.address === address) ?? null;
  }

  face(address, status = null) {
    const s = this.sessionFor(address);
    if (!s || s.dex === null || !this.data) return null;
    const now = Date.now();
    const evolution = this.evolutions.get(s.key);
    const phase = evolutionPhase(evolution?.at ?? null, now);
    const shown = phase === "out" ? evolution.from : s.dex;
    const species = this.data.byDex.get(s.dex);
    const { emotion, dim } = expressionFor(status ?? s.status, s.statusSince, now, this.data.byDex.get(shown)?.emotions ?? ["Normal"]);
    const path = portraitPath(shown, emotion) ?? portraitPath(shown, "Normal") ?? (evolution ? portraitPath(evolution.from, "Normal") : null);
    if (!path) return null;
    const progress = evolutionProgress(s.workedMs, (species?.evolvesTo.length ?? 0) > 0);
    return { path, dim, phase, name: species?.name ?? "", progress };
  }

  locationName(spaceId) {
    return this.data ? locationFor(spaceId, this.data.locations).name : null;
  }
}

export const engine = new Engine();
