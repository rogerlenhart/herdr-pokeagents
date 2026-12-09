import { div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { openOverlay } from "herdr";
import { engine } from "./engine.js";
import { PARTY_MAX } from "./lib/party.js";

const SIZE = 52;
const RING = 2;

const openSlot = index => openOverlay({ mod: "pokeagents-dex", kind: "dialog", width: 700, height: 0.8, props: { tab: "Party", pick: index } });

function tooltip(m) {
  const xp = m.gaining ? " · gaining XP" : "";
  if (m.level >= 100) return `${m.name} · Lv 100${xp}`;
  const base = `${m.name} · Lv ${m.level} · ${Math.floor(m.fraction * 100)}% to Lv ${m.level + 1}`;
  return `${m.hint ? `${base} · ${m.hint}` : base}${xp}`;
}

function bar(t, fraction, level) {
  return h_flex().gap(4).items_center()
    .child(div().h(3).w(SIZE - 20).rounded_full().bg(t.hover)
      .child(div().h_full().w(`${Math.floor(fraction * 100)}%`).rounded_full().bg("#60a5fa")))
    .child(div().w(14).text_size(10).text_color(t.dim).child(level === null ? "" : String(level)));
}

function member(t, m, index) {
  const face = h_flex().size(SIZE).flex_none().items_center().justify_center().rounded(10).overflow_hidden()
    .border(RING).border_color(m.phase ? "#ffffff" : t.input)
    .opacity(m.phase === "out" ? 0 : 1).transition("opacity", { duration: 1100, easing: "ease-in-out" })
    .when(Boolean(m.path), el => el.child(image(m.path).size(SIZE - RING * 2).rounded(8)))
    .when(!m.path, el => el.bg(t.hover));
  const badge = h_flex().absolute().top(-4).right(-4).size(16).items_center().justify_center().rounded_full()
    .bg("#60a5fa").border(1.5).border_color(t.background)
    .child(svg("mods/pokeagents-side/xp.svg").size(10).text_color(t.background));
  const framed = div().relative().size(SIZE).flex_none().child(face).when(m.gaining, el => el.child(badge));
  return v_flex().id(`party-${m.id}`).gap(3).items_center().cursor_pointer().tooltip(tooltip(m))
    .on_click(() => openSlot(index)).child(framed).child(bar(t, m.fraction, m.level));
}

function empty(t, index) {
  const face = h_flex().size(SIZE).flex_none().items_center().justify_center().rounded(10)
    .border(RING).border_dashed().border_color(t.border).text_size(19).text_color(t.dim)
    .hover(s => s.text_color(t.foreground).border_color(t.dim)).child("+");
  return v_flex().id(`party-empty-${index}`).gap(3).items_center().cursor_pointer().tooltip("Choose a Pokémon")
    .on_click(() => openSlot(index)).child(face).child(bar(t, 0, null).opacity(0));
}

export function partySection(t, heading) {
  const view = engine.partyView();
  const slots = Array.from({ length: PARTY_MAX }, (_, i) => (view[i] ? member(t, view[i], i) : empty(t, i)));
  return v_flex().id("party-section").flex_none()
    .child(heading.child(div().text_size(10.5).text_color(t.dim).child(`${view.length}/${PARTY_MAX}`)))
    .child(h_flex().id("party-strip").gap(8).mx(16).mb(4).flex_wrap().children(slots));
}
