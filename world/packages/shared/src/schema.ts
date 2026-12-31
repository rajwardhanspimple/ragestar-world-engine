/**
 * @purpose Scene JSON Schema, structural validation and forward migrations.
 */
import type { SceneDocument, SceneEntity } from "./types";

export const SCHEMA_VERSION = 2;

const vec3 = { type: "array", items: { type: "number" }, minItems: 3, maxItems: 3 };

export const SCENE_JSON_SCHEMA = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://auric-road.example/schema/scene-v2.json",
  title: "AuricRoadScene",
  type: "object",
  required: ["schemaVersion", "name", "seed", "env", "entities", "terrain"],
  properties: {
    schemaVersion: { const: SCHEMA_VERSION },
    name: { type: "string" },
    seed: { type: "string", minLength: 1 },
    env: {
      type: "object",
      required: ["time", "weather", "dayCycle"],
      properties: {
        time: { type: "number", minimum: 0, maximum: 24 },
        weather: { enum: ["clear", "mist", "rain"] },
        dayCycle: { type: "boolean" },
      },
    },
    entities: {
      type: "array",
      items: {
        type: "object",
        required: ["id", "name", "prefab", "group", "position", "rotation", "scale", "visible", "locked"],
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          prefab: { type: "string" },
          group: { type: "string" },
          position: vec3,
          rotation: vec3,
          scale: vec3,
          color: { type: "string", pattern: "^#[0-9a-fA-F]{6}$" },
          visible: { type: "boolean" },
          locked: { type: "boolean" },
          ref: { type: "string" },
        },
      },
    },
    terrain: {
      type: "object",
      required: ["h", "p"],
      properties: {
        h: { type: "object", additionalProperties: { type: "number" } },
        p: { type: "object", additionalProperties: { type: "integer" } },
      },
    },
  },
} as const;

const isVec = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n));

export function isEntity(e: unknown): e is SceneEntity {
  const x = e as SceneEntity;
  return (
    !!x &&
    typeof x.id === "string" &&
    typeof x.prefab === "string" &&
    typeof x.name === "string" &&
    isVec(x.position) &&
    isVec(x.rotation) &&
    isVec(x.scale)
  );
}

/** v1 documents stored a single yaw and uniform scale. */
export function migrate(raw: any): any {
  if (raw && raw.schemaVersion === 1) {
    return {
      ...raw,
      schemaVersion: 2,
      terrain: raw.terrain ?? { h: {}, p: {} },
      entities: (raw.entities ?? []).map((e: any) => ({
        ...e,
        group: e.group ?? "Imported",
        rotation: Array.isArray(e.rotation) ? e.rotation : [0, e.rotation ?? 0, 0],
        scale: Array.isArray(e.scale) ? e.scale : [e.scale ?? 1, e.scale ?? 1, e.scale ?? 1],
        visible: e.visible ?? true,
        locked: e.locked ?? false,
      })),
    };
  }
  return raw;
}

/** Parse untrusted input into a SceneDocument or throw a readable error. */
export function parseScene(input: unknown): SceneDocument {
  const doc = migrate(input);
  if (!doc || typeof doc !== "object") throw new Error("File is not a scene object.");
  if (doc.schemaVersion !== SCHEMA_VERSION) throw new Error(`Unsupported schemaVersion: ${doc.schemaVersion}`);
  if (typeof doc.seed !== "string" || !doc.seed) throw new Error("Scene is missing a seed.");
  if (!Array.isArray(doc.entities)) throw new Error("Scene has no entity list.");
  const bad = doc.entities.findIndex((e: unknown) => !isEntity(e));
  if (bad >= 0) throw new Error(`Entity #${bad} is malformed.`);
  return {
    schemaVersion: SCHEMA_VERSION,
    name: String(doc.name ?? "Untitled Realm"),
    seed: doc.seed,
    env: {
      time: Number.isFinite(doc.env?.time) ? doc.env.time : 18,
      weather: ["clear", "mist", "rain"].includes(doc.env?.weather) ? doc.env.weather : "clear",
      dayCycle: !!doc.env?.dayCycle,
    },
    entities: doc.entities.map((e: SceneEntity) => ({
      ...e,
      group: e.group ?? "Imported",
      visible: e.visible !== false,
      locked: !!e.locked,
    })),
    terrain: { h: { ...(doc.terrain?.h ?? {}) }, p: { ...(doc.terrain?.p ?? {}) } },
  };
}
