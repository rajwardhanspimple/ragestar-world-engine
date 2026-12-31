/**
 * @purpose Compact scene diffs and compressed URL-hash encoding for shareable worlds.
 */
import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import type { SceneDiff, SceneDocument } from "./types";
import { isEntity, SCHEMA_VERSION } from "./schema";

/** Stable key order so comparisons don't depend on how an object was built. */
const signature = (e: SceneDocument["entities"][number]) =>
  JSON.stringify([e.name, e.prefab, e.group, e.position, e.rotation, e.scale, e.color ?? null, e.visible, e.locked, e.ref ?? null]);

export function diffScene(base: SceneDocument, doc: SceneDocument): SceneDiff {
  const original = new Map(base.entities.map((e) => [e.id, signature(e)]));
  const present = new Set<string>();
  const add: SceneDiff["add"] = [];
  const mod: SceneDiff["mod"] = [];
  for (const e of doc.entities) {
    present.add(e.id);
    const before = original.get(e.id);
    if (before === undefined) add.push(e);
    else if (before !== signature(e)) mod.push(e);
  }
  const del = base.entities.filter((e) => !present.has(e.id)).map((e) => e.id);
  return { v: SCHEMA_VERSION, name: doc.name === base.name ? undefined : doc.name, seed: doc.seed, env: doc.env, add, mod, del, terrain: doc.terrain };
}

export function applyDiff(base: SceneDocument, diff: SceneDiff): SceneDocument {
  const removed = new Set(diff.del ?? []);
  const changed = new Map((diff.mod ?? []).filter(isEntity).map((e) => [e.id, e]));
  const entities = base.entities.filter((e) => !removed.has(e.id)).map((e) => changed.get(e.id) ?? e);
  entities.push(...(diff.add ?? []).filter(isEntity));
  return {
    ...base,
    name: typeof diff.name === "string" ? diff.name : base.name,
    env: { ...base.env, ...diff.env },
    entities: entities.map((e) => ({ ...e })),
    terrain: { h: { ...(diff.terrain?.h ?? {}) }, p: { ...(diff.terrain?.p ?? {}) } },
  };
}

export function toBase64Url(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64Url(text: string): Uint8Array {
  const s = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

export const encodeShare = (diff: SceneDiff): string =>
  toBase64Url(deflateSync(strToU8(JSON.stringify(diff)), { level: 9 }));

export function decodeShare(code: string): SceneDiff {
  const diff = JSON.parse(strFromU8(inflateSync(fromBase64Url(code)))) as SceneDiff;
  if (!diff || typeof diff.seed !== "string" || !diff.seed) throw new Error("Invalid share code.");
  return diff;
}
