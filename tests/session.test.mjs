import { test } from "node:test";
import assert from "node:assert/strict";
import { load, seeded, MIN } from "./helpers.mjs";
import { reconcile } from "../mods/pokeagents-side/lib/session.js";

const all = load("species.json");
const byDex = new Map(all.map(s => [s.dex, s]));
const charmanderOnly = [byDex.get(4)];
const ctx = (species = all) => ({ species, byDex, rnd: seeded(3) });
const empty = () => ({ sessions: {} });
const obs = (address, status, since = null, spaceId = "s1") => ({ address, status, since, spaceId });
const only = state => Object.values(state.sessions);

function workFor(address, from, minutes) {
  const steps = [];
  for (let t = from; t <= from + minutes * MIN; t += MIN / 2) steps.push([[obs(address, "working", from)], t]);
  steps.push([[obs(address, "idle", from + minutes * MIN)], from + minutes * MIN]);
  return steps;
}

function run(steps, species) {
  let state = empty();
  const events = [];
  for (const [observed, now] of steps) {
    const r = reconcile(state, observed, now, ctx(species));
    state = r.state;
    events.push(...r.events);
  }
  return { state, events };
}

test("idle agent seen first does not capture", () => {
  const { state, events } = run([[[obs("t1", "idle")], 0]]);
  assert.equal(only(state)[0].dex, null);
  assert.equal(events.length, 0);
});

test("turns working gives one captured event and sets dex", () => {
  const { state, events } = run([[[obs("t1", "idle")], 0], [[obs("t1", "working", MIN)], MIN], [[obs("t1", "working", MIN)], 2 * MIN]]);
  assert.deepEqual(events.map(e => e.type), ["captured"]);
  assert.ok(only(state)[0].dex > 0);
});

test("working 40 min across observations gives about 40 min worked and one evolution", () => {
  const steps = [];
  for (let m = 0; m <= 40; m += 5) steps.push([[obs("t1", "working", 0)], m * MIN]);
  const { state, events } = run(steps, charmanderOnly);
  const s = only(state)[0];
  assert.equal(s.workedMs, 40 * MIN);
  assert.equal(s.baseDex, 4);
  assert.equal(s.dex, 5);
  assert.deepEqual(events.map(e => e.type), ["captured", "collected", "evolved"]);
  assert.equal(events[2].from, 4);
  assert.equal(events[2].dex, 5);
});

test("reload counts only the time since the last observation", () => {
  const now = 10 * 60 * MIN;
  const persisted = { sessions: { "t1@0": { key: "t1@0", address: "t1", spaceId: "s1", firstSeen: 0, dex: 4, baseDex: 4, caughtAt: 0, workedMs: 0, status: "working", statusSince: now - 180 * MIN, observedAt: now - 120 * MIN, goneSince: null } } };
  const a = reconcile(persisted, [obs("t1", "working", now - 180 * MIN)], now, ctx());
  assert.equal(only(a.state)[0].workedMs, 120 * MIN);
  const b = reconcile(a.state, [obs("t1", "working", now - 180 * MIN)], now + MIN, ctx());
  assert.equal(only(b.state)[0].workedMs, 121 * MIN);
});

test("a working agent first seen recovers its current stretch from since", () => {
  const { state } = run([[[obs("t1", "working", 0)], 7 * MIN]]);
  assert.equal(only(state)[0].workedMs, 7 * MIN);
});

test("entering blocked emits blocked once and staying blocked emits nothing", () => {
  const { events } = run([[[obs("t1", "working", 0)], 0], [[obs("t1", "blocked", MIN)], MIN], [[obs("t1", "blocked", MIN)], 2 * MIN]]);
  assert.deepEqual(events.map(e => e.type), ["captured", "blocked"]);
});

test("absent 9 min then back keeps the session", () => {
  const { state, events } = run([[[obs("t1", "working", 0)], 0], [[], MIN], [[], 10 * MIN - 1], [[obs("t1", "idle", MIN)], 10 * MIN - 1]]);
  assert.equal(only(state).length, 1);
  assert.equal(only(state)[0].goneSince, null);
  assert.deepEqual(events.map(e => e.type), ["captured"]);
});

test("reaching 5 min of work collects once while the agent keeps working", () => {
  const { state, events } = run(workFor("t1", 0, 8));
  assert.deepEqual(events.map(e => e.type), ["captured", "collected"]);
  const collected = events[1].session;
  assert.equal(collected.workedMs, 5 * MIN);
  assert.equal(only(state)[0].collectedAt, 5 * MIN);
});

test("absent 10 min after being collected ends the session", () => {
  const { state, events } = run([...workFor("t1", 0, 6), [[], 7 * MIN], [[], 17 * MIN]]);
  assert.equal(only(state).length, 0);
  assert.deepEqual(events.map(e => e.type), ["captured", "collected", "ended"]);
  assert.equal(events.at(-1).session.workedMs, 6 * MIN);
});

test("absent 10 min with 4 min worked is discarded", () => {
  const { events } = run([...workFor("t1", 0, 4), [[], 5 * MIN], [[], 15 * MIN]]);
  assert.equal(events.at(-1).type, "discarded");
});

test("never captured is discarded", () => {
  const { events } = run([[[obs("t1", "idle")], 0], [[], MIN], [[], 11 * MIN]]);
  assert.deepEqual(events.map(e => e.type), ["discarded"]);
});

test("address reused after its session was collected starts a new session with a fresh capture", () => {
  const { state, events } = run([
    ...workFor("t3", 0, 6), [[], 7 * MIN], [[], 17 * MIN],
    [[obs("t3", "working", 20 * MIN)], 20 * MIN],
  ]);
  assert.deepEqual(events.map(e => e.type), ["captured", "collected", "ended", "captured"]);
  const s = only(state);
  assert.equal(s.length, 1);
  assert.equal(s[0].key, `t3@${20 * MIN}`);
  assert.equal(s[0].workedMs, 0);
});

test("reconcile does not mutate the input state", () => {
  const state = empty();
  reconcile(state, [obs("t1", "working", 0)], MIN, ctx());
  assert.deepEqual(state, { sessions: {} });
});

test("an address seen again after its grace ran out starts a new session and settles the old one", () => {
  const now = 300 * MIN;
  const persisted = { sessions: { "t3@0": { key: "t3@0", address: "t3", spaceId: "s1", firstSeen: 0, dex: 4, baseDex: 4, caughtAt: 0, workedMs: 20 * MIN, status: "idle", statusSince: 20 * MIN, observedAt: 20 * MIN, goneSince: 21 * MIN } } };
  const { state, events } = reconcile(persisted, [obs("t3", "working", now)], now, ctx());
  assert.deepEqual(events.map(e => e.type), ["collected", "captured"]);
  assert.equal(events[0].session.key, "t3@0");
  const s = only(state);
  assert.equal(s.length, 1);
  assert.equal(s[0].key, `t3@${now}`);
  assert.equal(s[0].workedMs, 0);
});

test("hours unseen between two working stretches are not counted", () => {
  const persisted = { sessions: { "t1@0": { key: "t1@0", address: "t1", spaceId: "s1", firstSeen: 0, dex: 4, baseDex: 4, caughtAt: 0, workedMs: MIN, status: "working", statusSince: 0, observedAt: MIN, goneSince: null } } };
  const now = 300 * MIN;
  const { state } = reconcile(persisted, [obs("t1", "working", now - 2 * MIN)], now, ctx());
  assert.equal(only(state)[0].workedMs, 3 * MIN);
});

test("a collected session seen again after its grace ran out ends instead of collecting twice", () => {
  const now = 300 * MIN;
  const persisted = { sessions: { "t3@0": { key: "t3@0", address: "t3", spaceId: "s1", firstSeen: 0, dex: 4, baseDex: 4, caughtAt: 0, workedMs: 20 * MIN, collectedAt: 5 * MIN, status: "idle", statusSince: 20 * MIN, observedAt: 20 * MIN, goneSince: 21 * MIN } } };
  const { events } = reconcile(persisted, [obs("t3", "working", now)], now, ctx());
  assert.deepEqual(events.map(e => e.type), ["ended", "captured"]);
});

test("a live session from before early collection is collected on its next observation", () => {
  const persisted = { sessions: { "t3@0": { key: "t3@0", address: "t3", spaceId: "s1", firstSeen: 0, dex: 4, baseDex: 4, caughtAt: 0, workedMs: 20 * MIN, status: "idle", statusSince: 20 * MIN, observedAt: 20 * MIN, goneSince: null } } };
  const { events } = reconcile(persisted, [obs("t3", "idle", 20 * MIN)], 21 * MIN, ctx());
  assert.deepEqual(events.map(e => e.type), ["collected"]);
});
