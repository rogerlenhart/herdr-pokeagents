import { div, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { engine } from "./engine.js";

const SIZE = 28;
const RING = 1.5;

function tooltip(m) {
  if (m.level >= 100) return `${m.name} · Lv 100`;
  const base = `${m.name} · Lv ${m.level} · ${Math.floor(m.fraction * 100)}% to Lv ${m.level + 1}`;
  return m.hint ? `${base} · ${m.hint}` : base;
}

function member(t, m) {
  const face = h_flex().size(SIZE).flex_none().items_center().justify_center().rounded_full()
    .border(RING).border_color(m.phase ? "#ffffff" : t.input)
    .opacity(m.phase === "out" ? 0 : m.dim ? 0.45 : 1).transition("opacity", { duration: 1100, easing: "ease-in-out" })
    .child(image(m.path).size(SIZE - RING * 2).rounded_full());
  const bar = h_flex().gap(4).items_center()
    .child(div().h(3).w(26).rounded_full().bg(t.hover)
      .child(div().h_full().w(`${Math.floor(m.fraction * 100)}%`).rounded_full().bg(t.working)))
    .child(div().text_size(10).text_color(t.dim).child(String(m.level)));
  return v_flex().id(`party-${m.id}`).gap(3).items_center().tooltip(tooltip(m)).child(face).child(bar);
}

export function partyStrip(t) {
  const view = engine.partyView();
  if (!view.length) return null;
  return h_flex().id("party-strip").flex_none().gap(10).mx(16).mt(2).mb(6).flex_wrap().children(view.map(m => member(t, m)));
}
