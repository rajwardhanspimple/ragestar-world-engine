/**
 * @purpose Share-link round trip, schema migration and deterministic generation.
 */
import { describe, expect, it } from "vitest";
import { applyDiff, decodeShare, diffScene, encodeShare, parseScene } from "../packages/shared/src";
import { generateScene } from "../packages/world/src/generate";

describe("seeded generation", () => {
  it("is deterministic per seed", () => {
    expect(generateScene("alpha")).toEqual(generateScene("alpha"));
    expect(generateScene("alpha")).not.toEqual(generateScene("beta"));
  });
});

describe("share links", () => {
  it("round-trips adds, edits, deletes, terrain and environment", () => {
    const base = generateScene("alpha");
    const doc = structuredClone(base);
    doc.entities.splice(3, 1);
    doc.entities[0].position[0] += 5;
    doc.entities.push({ ...structuredClone(doc.entities[1]), id: "house-u999" });
    doc.terrain.h["120"] = 2.5;
    doc.env.weather = "rain";

    const code = encodeShare(diffScene(base, doc));
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
    const restored = applyDiff(generateScene("alpha"), decodeShare(code));
    const byId = (d: typeof doc) => Object.fromEntries(d.entities.map((e) => [e.id, e]));
    expect(byId(restored)).toEqual(byId(doc));
    expect(restored.terrain).toEqual(doc.terrain);
    expect(restored.env).toEqual(doc.env);
  });

  it("is short for an untouched world", () => {
    const base = generateScene("alpha");
    expect(encodeShare(diffScene(base, base)).length).toBeLessThan(250);
  });

  it("rejects garbage", () => {
    expect(() => decodeShare("not-a-real-code")).toThrow();
  });
});

describe("schema", () => {
  it("migrates v1 documents", () => {
    const doc = parseScene({
      schemaVersion: 1,
      seed: "old",
      entities: [{ id: "a", name: "A", prefab: "house", position: [1, 0, 2], rotation: 90, scale: 2 }],
    });
    expect(doc.schemaVersion).toBe(2);
    expect(doc.entities[0].rotation).toEqual([0, 90, 0]);
    expect(doc.entities[0].scale).toEqual([2, 2, 2]);
  });

  it("rejects malformed entities", () => {
    expect(() => parseScene({ schemaVersion: 2, seed: "x", entities: [{ id: 1 }] })).toThrow(/malformed/);
  });
});
