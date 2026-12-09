import { appHome, checking, exec } from "herdr";
import { assetRetryDue } from "./lib/retry.js";

const RAW = "https://raw.githubusercontent.com";
const PORTRAITS = `${RAW}/PMDCollab/SpriteCollab/master/portrait`;
const CRIES = `${RAW}/PokeAPI/cries/main/cries/pokemon/latest`;
const DIR = "data/pokeagents";
const FETCH = 'test -s "$1" && exit 0; mkdir -p "$(dirname "$1")" && curl -sfL --max-time 20 -o "$1.part" "$2" && mv "$1.part" "$1"; s=$?; rm -f "$1.part"; exit $s';
const CRY = 'test -s "$1" && exit 0; mkdir -p "$(dirname "$1")" && curl -sfL --max-time 20 -o "$1.ogg" "$2" && ffmpeg -loglevel error -y -i "$1.ogg" -filter:a volume=0.5 -q:a 5 "$1.part.mp3" && mv "$1.part.mp3" "$1"; s=$?; rm -f "$1.ogg" "$1.part.mp3"; exit $s';

const dex4 = dex => String(dex).padStart(4, "0");
const ready = new Set();
const inflight = new Map();
const failed = new Map();

export const assets = { version: 0 };

function ensure(key, rel, script, url) {
  if (ready.has(key)) return Promise.resolve(`${appHome()}/${rel}`);
  if (inflight.has(key)) return inflight.get(key);
  if (checking() || !assetRetryDue(failed.get(key) ?? null, Date.now())) return Promise.resolve(null);
  const abs = `${appHome()}/${rel}`;
  const job = exec("sh", ["-c", script, "sh", abs, url], { timeout: 60000 })
    .then(result => result.code === 0, () => false)
    .then(ok => {
      inflight.delete(key);
      if (!ok) {
        failed.set(key, Date.now());
        return null;
      }
      ready.add(key);
      failed.delete(key);
      assets.version++;
      return abs;
    });
  inflight.set(key, job);
  return job;
}

const portraitRel = (dex, emotion) => `${DIR}/portraits/${dex4(dex)}/${emotion}.png`;

export function ensurePortrait(dex, emotion) {
  return ensure(`portrait:${dex}:${emotion}`, portraitRel(dex, emotion), FETCH, `${PORTRAITS}/${dex4(dex)}/${emotion}.png`);
}

export function ensureCry(dex) {
  return ensure(`cry:${dex}`, `${DIR}/cries/quiet/${dex}.mp3`, CRY, `${CRIES}/${dex}.ogg`);
}

export function portraitPath(dex, emotion) {
  if (ready.has(`portrait:${dex}:${emotion}`)) return portraitRel(dex, emotion);
  ensurePortrait(dex, emotion);
  return null;
}

export function prefetch(dex, emotions) {
  for (const emotion of emotions) ensurePortrait(dex, emotion);
  ensure(`credits:${dex}`, `${DIR}/portraits/${dex4(dex)}/credits.txt`, FETCH, `${PORTRAITS}/${dex4(dex)}/credits.txt`);
  ensureCry(dex);
}

const ARTWORK = `${RAW}/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork`;
const artworkRel = dex => `${DIR}/artwork/${dex}.png`;

export function artworkPath(dex) {
  if (ready.has(`artwork:${dex}`)) return artworkRel(dex);
  ensure(`artwork:${dex}`, artworkRel(dex), FETCH, `${ARTWORK}/${dex}.png`);
  return null;
}
