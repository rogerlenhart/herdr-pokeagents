import { entryIds } from "./party.js";
import { evolveEntry } from "./progress.js";

const isLive = (entry, key) => entry && entry.sessionKey === key && entry.endedAt == null;

export function syncCollection(collection, events, sessions, makeEntry, now) {
  let list = Array.isArray(collection) ? collection : [];
  const collected = [];
  const evolvedIds = [];
  let changed = false;
  const update = (index, entry) => {
    list = list.map((e, i) => (i === index ? entry : e));
    changed = true;
  };
  for (const event of events) {
    if (event.type === "collected") {
      list = [...list, makeEntry(event.session, now)];
      collected.push(event.session);
      changed = true;
    } else if (event.type === "evolved") {
      const index = list.findIndex(e => isLive(e, event.key));
      if (index < 0 || list[index].dex !== event.from) continue;
      update(index, evolveEntry(list[index], event.dex));
      evolvedIds.push(entryIds(list)[index]);
    } else if (event.type === "ended") {
      const index = list.findIndex(e => isLive(e, event.session.key));
      if (index < 0) continue;
      update(index, { ...list[index], workedMs: event.session.workedMs, endedAt: event.session.goneSince ?? now });
    }
  }
  for (const s of Object.values(sessions ?? {})) {
    const index = list.findIndex(e => isLive(e, s.key));
    if (index >= 0 && list[index].workedMs !== s.workedMs) update(index, { ...list[index], workedMs: s.workedMs });
  }
  return { collection: list, collected, evolvedIds, changed };
}

export function followParty(sessions, collection, partyEvents) {
  const ids = entryIds(collection);
  let next = sessions;
  const keys = [];
  for (const event of partyEvents) {
    const entry = collection[ids.indexOf(event.id)];
    const key = entry?.endedAt == null ? entry?.sessionKey : null;
    if (!key || !next[key]) continue;
    next = { ...next, [key]: { ...next[key], dex: event.dex } };
    keys.push(key);
  }
  return { sessions: next, keys, changed: keys.length > 0 };
}
