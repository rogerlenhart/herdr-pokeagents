import { View, div, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { appHome, checking, closeOverlay, props, readTextFile, shared, theme } from "herdr";
import { assets, ensurePortrait } from "./assets.js";
import { GENERATIONS, dexSummary, generationOf } from "./lib/dex.js";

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

function liveSessions() {
  const raw = shared("pokeagents.sessions");
  return raw && typeof raw === "object" && raw.sessions ? Object.values(raw.sessions) : [];
}

export default class Dex extends View {
  init(_props, cx) {
    this.byDex = new Map();
    this.ready = new Set();
    this.tab = null;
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
    cx.timer.every(1000, cx => {
      if (assets.version === this.seenVersion) return;
      this.seenVersion = assets.version;
      cx.notify();
    });
  }

  face(dex) {
    if (this.ready.has(dex)) return portrait(dex);
    if (!checking()) ensurePortrait(dex, "Normal").then(path => { if (path) this.ready.add(dex); });
    return null;
  }

  defaultTab(entries, sessions) {
    const latest = entries.at(-1)?.dex ?? sessions.find(s => s.dex)?.dex;
    return latest ? generationOf(latest).name : "I";
  }

  tabs(t) {
    return h_flex().gap(4).flex_wrap().children([...GENERATIONS.map(g => g.name), "History"].map(name =>
      div().id(`dex-tab-${name}`).px(8).py(3).rounded(6).text_size(11.5).cursor_pointer()
        .when(name === this.tab, el => el.bg(t.selected).text_color(t.foreground))
        .when(name !== this.tab, el => el.text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground)))
        .on_click((_e, cx) => { this.tab = name; cx.notify(); })
        .child(name)));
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

  card(t, e, i) {
    const pic = this.face(e.dex);
    return h_flex().id(`dex-card-${i}`).w(288).h(64).p(8).gap(10).rounded(9).bg(t.background).items_center()
      .child(div().size(48).flex_none().rounded(6).bg(t.hover).when(Boolean(pic), el => el.child(image(pic).size(48))))
      .child(v_flex().flex_1().min_w(0).gap(1)
        .child(h_flex().gap(6).items_center()
          .child(div().font_semibold().text_color(t.foreground).truncate().child(this.byDex.get(e.dex)?.name ?? dex3(e.dex)))
          .child(div().text_size(10.5).text_color(t.dim).child(`stage ${e.stage}`)))
        .child(div().text_size(11).text_color(t.muted).truncate().child(e.location?.name ?? ""))
        .child(div().text_size(10.5).text_color(t.dim).truncate().child(`${worked(e.workedMs)} · ${when(e.caughtAt)} → ${when(e.endedAt)}`)));
  }

  history(t, entries) {
    if (entries.length === 0) return div().flex_1().text_color(t.muted).child("No sessions collected yet. Sessions with at least 5 minutes of work land here when they end.");
    return div().id("dex-history").flex_1().min_h(0).overflow_y_scrollbar()
      .child(h_flex().flex_wrap().gap(8).children(entries.slice().reverse().map((e, i) => this.card(t, e, i))));
  }

  render() {
    const t = theme();
    const entries = collection();
    const sessions = liveSessions();
    const summary = dexSummary(this.byDex, entries, sessions);
    this.tab ??= this.defaultTab(entries, sessions);
    const caught = [...summary.values()].filter(x => x.caught).length;
    const close = () => closeOverlay(props()?.overlay);
    return v_flex().id("dex").track_focus(this.handle).size_full().min_h(0).p(18).gap(12).bg(t.popover).text_size(12)
      .on_key_down(e => { if (e.key === "escape") close(); })
      .child(h_flex().h(22).items_center().justify_between()
        .child(h_flex().gap(10).items_center()
          .child(div().text_size(15).font_semibold().text_color(t.foreground).child("Pokédex"))
          .child(div().text_size(11.5).text_color(t.dim).child(`${caught} / 1025 caught · ${summary.size} seen`)))
        .child(div().id("dex-esc").px(6).py(2).rounded(5).text_size(11).text_color(t.dim).cursor_pointer()
          .hover(s => s.bg(t.hover).text_color(t.foreground)).on_click(close).child("Esc")))
      .child(this.tabs(t))
      .child(this.tab === "History" ? this.history(t, entries) : this.grid(t, summary))
      .child(div().text_size(10.5).text_color(t.dim).child("Portraits: PMDCollab SpriteCollab (CC BY-NC 4.0) · Data and cries: PokeAPI"));
  }
}
