import { View, div, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { appHome, checking, closeOverlay, props, readTextFile, shared, theme } from "herdr";

const pad = n => String(n).padStart(2, "0");
const dex4 = dex => String(dex).padStart(4, "0");

function worked(ms) {
  const minutes = Math.round(ms / 60000);
  return minutes < 60 ? `${minutes}min` : `${Math.floor(minutes / 60)}h ${pad(minutes % 60)}min`;
}

function when(ms) {
  const d = new Date(ms);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default class Dex extends View {
  init(_props, cx) {
    this.names = new Map();
    this.handle = cx.focus_handle();
    this.handle.focus();
    if (checking()) return;
    cx.spawn(async cx => {
      const text = await readTextFile(`${appHome()}/mods/pokeagents-side/data/species.json`);
      if (!text) return;
      this.names = new Map(JSON.parse(text).map(s => [s.dex, s.name]));
      cx.notify();
    });
  }

  card(t, e, i) {
    const portrait = `data/pokeagents/portraits/${dex4(e.dex)}/Normal.png`;
    return h_flex().id(`dex-${i}`).w(288).h(64).p(8).gap(10).rounded(9).bg(t.background).items_center()
      .child(div().size(48).flex_none().rounded(6).bg(t.hover).child(image(portrait).size(48)))
      .child(v_flex().flex_1().min_w(0).gap(1)
        .child(h_flex().gap(6).items_center()
          .child(div().font_semibold().text_color(t.foreground).truncate().child(this.names.get(e.dex) ?? `#${e.dex}`))
          .child(div().text_size(10.5).text_color(t.dim).child(`stage ${e.stage}`)))
        .child(div().text_size(11).text_color(t.muted).truncate().child(e.location?.name ?? ""))
        .child(div().text_size(10.5).text_color(t.dim).truncate().child(`${worked(e.workedMs)} · ${when(e.caughtAt)} → ${when(e.endedAt)}`)));
  }

  render() {
    const t = theme();
    const raw = shared("pokeagents.collection");
    const entries = (Array.isArray(raw) ? raw : []).slice().reverse();
    const close = () => closeOverlay(props()?.overlay);
    return v_flex().id("dex").track_focus(this.handle).size_full().min_h(0).p(18).gap(12).bg(t.popover).text_size(12)
      .on_key_down(e => { if (e.key === "escape") close(); })
      .child(h_flex().h(22).items_center().justify_between()
        .child(div().text_size(15).font_semibold().text_color(t.foreground).child(`Collection · ${entries.length}`))
        .child(div().id("dex-esc").px(6).py(2).rounded(5).text_size(11).text_color(t.dim).cursor_pointer()
          .hover(s => s.bg(t.hover).text_color(t.foreground)).on_click(close).child("Esc")))
      .child(entries.length === 0
        ? div().flex_1().text_color(t.muted).child("No Pokémon collected yet. Sessions with at least 5 minutes of work land here when they end.")
        : div().id("dex-list").flex_1().min_h(0).overflow_y_scrollbar()
          .child(h_flex().flex_wrap().gap(8).children(entries.map((e, i) => this.card(t, e, i)))))
      .child(div().text_size(10.5).text_color(t.dim).child("Portraits: PMDCollab SpriteCollab (CC BY-NC 4.0) · Data and cries: PokeAPI"));
  }
}
