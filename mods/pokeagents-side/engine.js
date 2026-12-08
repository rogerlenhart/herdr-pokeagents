import { agents, appHome, checking, notify, playSound, readTextFile, setShared, shared, terminals } from "herdr";
import { reconcile } from "./lib/session.js";
import { observedFrom } from "./lib/observe.js";
import { cryAllowed } from "./lib/cry.js";
import { expressionFor } from "./lib/expression.js";
import { evolutionPhase, evolutionProgress } from "./lib/evolution.js";
import { locationFor } from "./lib/location.js";
import { assets, ensureCry, portraitPath, prefetch } from "./assets.js";

const SESSIONS = "pokeagents.sessions";
const COLLECTION = "pokeagents.collection";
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
      for (const s of Object.values(this.stored().sessions)) if (s.dex !== null) this.prefetch(s.dex);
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
    const signature = [...list.map(a => `${a.address}:${a.status}:${a.since}`), ...kids.map(k => `${k.address}<${k.parent}:${k.status}:${k.state}`)].join("|");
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
    const { state, events } = reconcile(this.stored(), observedFrom(list, terminals()), now, { ...this.data, rnd: Math.random });
    this.current = state;
    setShared(SESSIONS, state);
    for (const event of events) this.handle(event, now, cx);
    for (const s of Object.values(state.sessions)) {
      const next = s.dex === null ? [] : this.data.byDex.get(s.dex)?.evolvesTo ?? [];
      if ((evolutionProgress(s.workedMs, next.length > 0)?.fraction ?? 0) >= 0.8) next.forEach(dex => this.prefetch(dex));
    }
  }

  prefetch(dex) {
    const emotions = this.data.byDex.get(dex)?.emotions ?? [];
    prefetch(dex, FACES.filter(e => emotions.includes(e)));
  }

  handle(event, now, cx) {
    if (event.type === "captured" || event.type === "evolved") this.prefetch(event.dex);
    if (event.type === "evolved") this.evolve(event, now, cx);
    if (event.type === "blocked") this.cry(event.dex, now);
    if (event.type === "collected") this.collect(event.session, now);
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

  collect(session, now) {
    const list = shared(COLLECTION);
    const entry = {
      dex: session.dex,
      baseDex: session.baseDex,
      stage: 1 + this.depth(session.dex) - this.depth(session.baseDex),
      location: locationFor(session.spaceId, this.data.locations),
      workedMs: session.workedMs,
      caughtAt: session.caughtAt,
      endedAt: session.goneSince ?? now,
    };
    setShared(COLLECTION, [...(Array.isArray(list) ? list : []), entry]);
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
