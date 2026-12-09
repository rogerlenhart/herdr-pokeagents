import { View, div, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { appHome, checking, closeOverlay, props, readTextFile, setShared, shared, theme } from "herdr";
import { assets, ensurePortrait, portraitPath } from "./assets.js";
import { GENERATIONS, dexSummary, generationOf } from "./lib/dex.js";
import { PARTY_MAX, entryIds, itemName, levelFor, nextHint, placeInParty, readParty, xpForLevel, xpOf } from "./lib/party.js";
import { bagOf, itemRules, itemTargets, readList } from "./lib/bag.js";

const pad = n => String(n).padStart(2, "0");
const dex3 = dex => `#${String(dex).padStart(3, "0")}`;
const portrait = dex => `data/pokeagents/portraits/${String(dex).padStart(4, "0")}/Normal.png`;

function worked(ms) {
  const minutes = Math.round(ms / 60000);
  return minutes < 60 ? `${minutes}min` : `${Math.floor(minutes / 60)}h ${pad(minutes % 60)}min`;
}

function when(ms) {
  const d = new Date(ms);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function collection() {
  const raw = shared("pokeagents.collection");
  return Array.isArray(raw) ? raw : [];
}

const writeParty = members => setShared("pokeagents.party", { members });

function useItem(dropId, entryId) {
  setShared("pokeagents.uses", [...readList(shared("pokeagents.uses")), { dropId, entryId, at: Date.now() }]);
}

function button(t, id, label, onClick, tip = null) {
  return div().id(id).px(8).py(2).rounded(5).text_size(10.5).flex_none()
    .when(Boolean(onClick), el => el.bg(t.hover).text_color(t.foreground).cursor_pointer()
      .hover(s => s.bg(t.selected)).on_click((_e, cx) => { onClick(); cx.notify(); }))
    .when(!onClick, el => el.text_color(t.dim).cursor_default())
    .when(Boolean(tip), el => el.tooltip(tip))
    .child(label);
}

function xpBar(t, entry, byDex, width) {
  const xp = xpOf(entry, byDex);
  const level = levelFor(xp);
  const fraction = level >= 100 ? 1 : (xp - xpForLevel(level)) / (xpForLevel(level + 1) - xpForLevel(level));
  return div().h(3).w(width).rounded_full().bg(t.hover)
    .child(div().h_full().w(`${Math.floor(fraction * 100)}%`).rounded_full().bg("#60a5fa"));
}

const SHELL = "#dc0a2d";
const SHELL_DARK = "#a3061f";
const SHELL_TEXT = "#ffe3e8";
const BEZEL = "#dedede";
const KEY = "#40a8f0";
const KEY_DARK = "#1c6fb5";

const dot = (size, color) => div().size(size).flex_none().rounded_full().bg(color).border(1).border_color("#00000066");

function lens() {
  return div().relative().size(40).flex_none().rounded_full().bg("#2d8fe0").border(3).border_color("#ffffff")
    .child(div().absolute().top(6).left(7).size(10).rounded_full().bg("#9fd4ff"));
}

function liveSessions() {
  const raw = shared("pokeagents.sessions");
  return raw && typeof raw === "object" && raw.sessions ? Object.values(raw.sessions) : [];
}

export default class Dex extends View {
  init(_props, cx) {
    this.byDex = new Map();
    this.ready = new Set();
    const opened = props() ?? {};
    this.tab = typeof opened.tab === "string" ? opened.tab : null;
    this.picking = Number.isInteger(opened.pick) ? opened.pick : null;
    this.seenVersion = assets.version;
    this.handle = cx.focus_handle();
    this.handle.focus();
    if (checking()) return;
    cx.spawn(async cx => {
      const text = await readTextFile(`${appHome()}/mods/pokeagents-side/data/species.json`);
      if (!text) return;
      this.byDex = new Map(JSON.parse(text).map(s => [s.dex, s]));
      cx.notify();
    });
    cx.timer.every(250, cx => {
      if (assets.version === this.seenVersion && !this.facesChanged) return;
      this.seenVersion = assets.version;
      this.facesChanged = false;
      cx.notify();
    });
  }

  face(dex) {
    if (this.ready.has(dex)) return portrait(dex);
    if (checking()) return null;
    if (portraitPath(dex, "Normal")) {
      this.ready.add(dex);
      return portrait(dex);
    }
    ensurePortrait(dex, "Normal").then(path => {
      if (!path) return;
      this.ready.add(dex);
      this.facesChanged = true;
    });
    return null;
  }

  defaultTab(entries, sessions, party) {
    if (party.length > 0) return "Party";
    const latest = entries.at(-1)?.dex ?? sessions.find(s => s.dex)?.dex;
    return latest ? generationOf(latest).name : "I";
  }

  tabs() {
    return h_flex().gap(4).flex_wrap().p(4).rounded(6).bg(SHELL_DARK)
      .children(["Party", "Bag", ...GENERATIONS.map(g => g.name), "History"].map(name =>
        div().id(`dex-tab-${name}`).px(9).py(4).rounded(4).text_size(11.5).font_medium().cursor_pointer()
          .border(1).border_color("#0b3d66")
          .when(name === this.tab, el => el.bg(KEY_DARK).text_color("#ffffff"))
          .when(name !== this.tab, el => el.bg(KEY).text_color("#0b2740").hover(s => s.bg("#6cbcf5")))
          .on_click((_e, cx) => { this.tab = name; cx.notify(); })
          .child(name)));
  }

  screen(t, content) {
    const holes = h_flex().h(8).gap(8).justify_center().child(dot(6, SHELL)).child(dot(6, SHELL));
    const vent = v_flex().gap(2).children([0, 1, 2].map(() => div().w(18).h(2).rounded_full().bg("#555555")));
    return v_flex().flex_1().min_h(0).p(10).pt(6).pb(6).gap(6).rounded(10).bg(BEZEL).border(2).border_color("#00000055")
      .child(holes)
      .child(v_flex().flex_1().min_h(0).p(12).gap(8).rounded(6).bg(t.popover).border(2).border_color("#00000088").child(content))
      .child(h_flex().h(14).items_center().justify_between().child(dot(12, SHELL)).child(vent));
  }

  cell(t, dex, info) {
    const species = this.byDex.get(dex);
    const known = Boolean(info);
    const pic = known ? this.face(dex) : null;
    const tip = !known ? dex3(dex)
      : info.caught ? `${species?.name} · caught ${info.caught}× · ${worked(info.workedMs)}`
      : `${species?.name} · seen`;
    return v_flex().id(`dex-${dex}`).w(66).h(82).p(4).gap(2).rounded(8).items_center()
      .bg(info?.caught ? t.background : t.popover).tooltip(tip)
      .child(h_flex().w_full().justify_between()
        .child(div().text_size(9.5).text_color(t.dim).child(dex3(dex)))
        .when(info?.caught > 1, el => el.child(div().text_size(9.5).text_color(t.muted).child(`×${info.caught}`))))
      .child(div().size(40).flex_none().rounded(6).items_center().justify_center().flex()
        .when(!pic, el => el.bg(t.hover).text_color(t.dim).child(known ? "" : "?"))
        .when(Boolean(pic), el => el.child(image(pic).size(40).opacity(info.caught ? 1 : 0.35))))
      .child(div().w_full().text_size(10).truncate().text_center()
        .text_color(info?.caught ? t.foreground : t.dim).child(known ? species?.name ?? "" : "???"));
  }

  grid(t, summary) {
    const g = GENERATIONS.find(x => x.name === this.tab);
    const cells = [];
    for (let dex = g.from; dex <= g.to; dex++) cells.push(this.cell(t, dex, summary.get(dex)));
    const caught = cells.filter((_c, i) => summary.get(g.from + i)?.caught).length;
    return v_flex().gap(8).flex_1().min_h(0)
      .child(div().text_size(11).text_color(t.dim).child(`Generation ${g.name} · ${caught} / ${g.to - g.from + 1} caught`))
      .child(div().id(`dex-grid-${g.name}`).flex_1().min_h(0).overflow_y_scrollbar()
        .child(h_flex().flex_wrap().gap(6).children(cells)));
  }

  card(t, e, i, action = null) {
    const pic = this.face(e.dex);
    return h_flex().id(`dex-card-${i}`).w(288).h(64).p(8).gap(10).rounded(9).bg(t.background).items_center()
      .child(div().size(48).flex_none().rounded(6).bg(t.hover).when(Boolean(pic), el => el.child(image(pic).size(48))))
      .child(v_flex().flex_1().min_w(0).gap(1)
        .child(h_flex().gap(6).items_center()
          .child(div().font_semibold().text_color(t.foreground).truncate().child(this.byDex.get(e.dex)?.name ?? dex3(e.dex)))
          .child(div().text_size(10.5).text_color(t.muted).child(`Lv ${levelFor(xpOf(e, this.byDex))}`))
          .child(div().text_size(10.5).text_color(t.dim).child(`stage ${e.stage}`)))
        .child(div().text_size(11).text_color(t.muted).truncate().child(e.location?.name ?? ""))
        .child(div().text_size(10.5).text_color(t.dim).truncate().child(`${worked(e.workedMs)} · ${when(e.caughtAt)} → ${e.endedAt == null ? "working" : when(e.endedAt)}`)))
      .when(Boolean(action), el => el.child(action));
  }

  partyAction(t, id, party, i) {
    if (party.includes(id)) return button(t, `dex-add-${i}`, "In party", null);
    if (party.length >= PARTY_MAX) return button(t, `dex-add-${i}`, "Add to party", null, `Party is full (${PARTY_MAX})`);
    return button(t, `dex-add-${i}`, "Add to party", () => writeParty([...party, id]));
  }

  pick(i) {
    return (_e, cx) => {
      this.picking = this.picking === i ? null : i;
      cx.notify();
    };
  }

  slot(t, entry, id, party, i) {
    const active = this.picking === i;
    if (!entry) return h_flex().id(`dex-slot-${i}`).w(288).h(64).p(8).rounded(9).border(1).border_dashed()
      .border_color(active ? t.working : t.border).cursor_pointer().hover(s => s.bg(t.hover))
      .items_center().justify_center().text_color(active ? t.foreground : t.dim).on_click(this.pick(i)).child("Choose a Pokémon");
    const pic = this.face(entry.dex);
    const hint = nextHint(entry, this.byDex);
    return h_flex().id(`dex-slot-${i}`).w(288).h(64).p(8).gap(10).rounded(9).bg(t.background).items_center()
      .border(1).border_color(active ? t.working : t.background)
      .child(h_flex().id(`dex-slot-pick-${i}`).flex_1().min_w(0).gap(10).items_center().cursor_pointer()
        .tooltip("Swap with another Pokémon").on_click(this.pick(i))
      .child(div().size(48).flex_none().rounded(6).bg(t.hover).when(Boolean(pic), el => el.child(image(pic).size(48))))
      .child(v_flex().flex_1().min_w(0).gap(3)
        .child(h_flex().gap(6).items_center()
          .child(div().font_semibold().text_color(t.foreground).truncate().child(this.byDex.get(entry.dex)?.name ?? dex3(entry.dex)))
          .child(div().text_size(10.5).text_color(t.muted).child(`Lv ${levelFor(xpOf(entry, this.byDex))}`)))
        .child(xpBar(t, entry, this.byDex, 120))
        .when(Boolean(hint), el => el.child(div().text_size(10.5).text_color(t.dim).truncate().child(hint)))))
      .child(button(t, `dex-remove-${i}`, "Remove", () => {
        this.picking = null;
        writeParty(party.filter(x => x !== id));
      }));
  }

  picker(t, entries, ids, party) {
    const index = Math.min(this.picking, party.length);
    const available = entries.map((e, i) => ({ e, i, id: ids[i] })).filter(x => !party.includes(x.id)).reverse();
    const head = h_flex().items_center().justify_between()
      .child(div().text_color(t.muted).child(index < party.length ? `Swap ${this.byDex.get(entries[ids.indexOf(party[index])]?.dex)?.name ?? "this Pokémon"} with` : "Choose a Pokémon for this slot"))
      .child(button(t, "dex-pick-cancel", "Cancel", () => { this.picking = null; }));
    if (available.length === 0) return v_flex().gap(8).child(head).child(div().text_color(t.dim).child("No other Pokémon caught yet."));
    return v_flex().gap(8).child(head)
      .child(h_flex().flex_wrap().gap(8).children(available.map(({ e, i, id }) =>
        this.card(t, e, `pick-${i}`, button(t, `dex-pick-${i}`, "Choose", () => {
          writeParty(placeInParty(party, index, id));
          this.picking = null;
        })))));
  }

  partyTab(t, entries, ids, party) {
    const slots = Array.from({ length: PARTY_MAX }, (_, i) => {
      const id = party[i];
      return this.slot(t, id ? entries[ids.indexOf(id)] : null, id, party, i);
    });
    return v_flex().gap(10).flex_1().min_h(0)
      .when(party.length === 0 && this.picking === null, el => el.child(div().text_color(t.muted).child("Click a slot to choose a Pokémon.")))
      .child(div().id("dex-party").flex_1().min_h(0).overflow_y_scrollbar()
        .child(v_flex().gap(14)
          .child(h_flex().flex_wrap().gap(8).children(slots))
          .when(this.picking !== null, el => el.child(this.picker(t, entries, ids, party)))));
  }

  bagRow(t, group, members, now) {
    const name = itemName(group.item);
    const free = group.dropIds.filter(id => !group.pending.includes(id));
    const head = div().w(150).flex_none().text_color(t.foreground).child(`${name} ×${group.dropIds.length}`);
    const row = h_flex().id(`dex-bag-${group.item}`).gap(8).items_center().flex_wrap().p(8).rounded(9).bg(t.background).child(head);
    if (free.length === 0) return row.child(div().text_color(t.dim).child("Using…"));
    const usable = members.filter(m => itemRules(m.entry, group.item, this.byDex).length > 0);
    if (usable.length === 0) return row.child(div().text_color(t.dim).child("No one in your party can use this"));
    return row.children(usable.map(m => {
      const label = `Use on ${this.byDex.get(m.entry.dex)?.name ?? dex3(m.entry.dex)}`;
      const id = `dex-use-${group.item}-${m.index}`;
      if (itemTargets(m.entry, group.item, this.byDex, now).length > 0) return button(t, id, label, () => useItem(free[0], m.id));
      const time = itemRules(m.entry, group.item, this.byDex).find(r => r.time)?.time;
      return button(t, id, label, null, time === "night" ? "Only at night" : "Only during the day");
    }));
  }

  bagTab(t, entries, ids, party) {
    const bag = bagOf(readList(shared("pokeagents.drops")), readList(shared("pokeagents.uses")));
    if (bag.length === 0) return div().flex_1().text_color(t.muted).child("Items drop from finished sessions (1 in 4).");
    const members = party.map((id, index) => ({ id, index, entry: entries[ids.indexOf(id)] }));
    const now = Date.now();
    return div().id("dex-bag").flex_1().min_h(0).overflow_y_scrollbar()
      .child(v_flex().gap(6).children(bag.map(group => this.bagRow(t, group, members, now))));
  }

  history(t, entries, ids, party) {
    if (entries.length === 0) return div().flex_1().text_color(t.muted).child("No sessions collected yet. Pokémon land here once their agent has 5 minutes of work.");
    const cards = entries.map((e, i) => this.card(t, e, i, this.partyAction(t, ids[i], party, i))).reverse();
    return div().id("dex-history").flex_1().min_h(0).overflow_y_scrollbar()
      .child(h_flex().flex_wrap().gap(8).children(cards));
  }

  body(t, entries, summary) {
    const ids = entryIds(entries);
    const party = readParty(shared("pokeagents.party"), entries);
    if (this.tab === "Party") return this.partyTab(t, entries, ids, party);
    if (this.tab === "Bag") return this.bagTab(t, entries, ids, party);
    if (this.tab === "History") return this.history(t, entries, ids, party);
    return this.grid(t, summary);
  }

  render() {
    const t = theme();
    const entries = collection();
    const sessions = liveSessions();
    const summary = dexSummary(this.byDex, entries, sessions);
    this.tab ??= this.defaultTab(entries, sessions, readParty(shared("pokeagents.party"), entries));
    const caught = [...summary.values()].filter(x => x.caught).length;
    const close = () => closeOverlay(props()?.overlay);
    return v_flex().id("dex").track_focus(this.handle).size_full().min_h(0).p(16).gap(12).bg(SHELL).text_size(12)
      .border(3).border_color(SHELL_DARK)
      .on_key_down(e => { if (e.key === "escape") close(); })
      .child(h_flex().h(44).items_center().justify_between()
        .child(h_flex().gap(12).items_center()
          .child(lens())
          .child(h_flex().gap(6).items_start().h(40).pt(2)
            .child(dot(10, "#ff3b3b")).child(dot(10, "#ffd43b")).child(dot(10, "#3bd16f")))
          .child(v_flex().gap(1)
            .child(div().text_size(16).font_semibold().text_color("#ffffff").child("Pokédex"))
            .child(div().text_size(11).text_color(SHELL_TEXT).child(`${caught} / 1025 caught · ${summary.size} seen`))))
        .child(div().id("dex-esc").px(8).py(3).rounded(5).text_size(11).text_color("#ffffff").bg(SHELL_DARK).cursor_pointer()
          .hover(s => s.bg("#7a0517")).on_click(close).child("Esc")))
      .child(this.screen(t, this.body(t, entries, summary)))
      .child(this.tabs())
      .child(div().text_size(10).text_color(SHELL_TEXT).child("Portraits: PMDCollab SpriteCollab (CC BY-NC 4.0) · Data and cries: PokeAPI"));
  }
}
