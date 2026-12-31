/**
 * @purpose Undo/redo integrity, validation of the default scene and collision resolution.
 */
import { describe, expect, it } from "vitest";
import { cloneEntity, createRng, SceneStore } from "../packages/shared/src";
import { History } from "../packages/editor/src/history";
import { validateScene } from "../packages/editor/src/validation";
import { CollisionGrid } from "../packages/engine/src/physics/physics";
import { generateScene } from "../packages/world/src/generate";
import { getPrefab } from "../packages/world/src/prefabs";

const sorted = (s: SceneStore) => JSON.stringify([...s.doc.entities].sort((a, b) => a.id.localeCompare(b.id)));

describe("history", () => {
  it("restores the exact document after 100 random edits", () => {
    const store = new SceneStore(generateScene("undo"));
    const history = new History(store);
    const rng = createRng("edits");
    const original = sorted(store);
    let steps = 0;
    for (let i = 0; i < 100; i++) {
      const e = store.doc.entities[Math.floor(rng() * store.doc.entities.length)];
      const roll = rng();
      if (roll < 0.3) history.commit("delete", [[e.id, null]]);
      else if (roll < 0.6) history.commit("add", [[store.nextId(e.prefab), { ...cloneEntity(e), id: store.nextId(e.prefab) }]]);
      else history.commit("move", [[e.id, { ...cloneEntity(e), position: [rng() * 10, 0, rng() * 10] }]]);
      steps++;
    }
    const edited = sorted(store);
    for (let i = 0; i < steps; i++) history.undo();
    expect(sorted(store)).toBe(original);
    for (let i = 0; i < steps; i++) history.redo();
    expect(sorted(store)).toBe(edited);
  });
});

describe("validation", () => {
  it("accepts the generated world", () => {
    const issues = validateScene(generateScene("auric-road"), (k) => !!getPrefab(k));
    expect(issues.filter((i) => i.level === "error")).toEqual([]);
  });

  it("flags a missing prefab", () => {
    const doc = generateScene("auric-road");
    doc.entities[0].prefab = "dragon";
    expect(validateScene(doc, (k) => !!getPrefab(k)).some((i) => i.message.includes("dragon"))).toBe(true);
  });
});

describe("collision", () => {
  it("pushes out of circles and rotated boxes", () => {
    const grid = new CollisionGrid();
    grid.add({ kind: "circle", x: 0, z: 0, r: 2 });
    grid.add({ kind: "box", x: 20, z: 0, hx: 4, hz: 1, yaw: Math.PI / 2 });
    const [x] = grid.resolve(1, 0, 0.5);
    expect(x).toBeCloseTo(2.5);
    const [bx] = grid.resolve(20.5, 0, 0.5);
    expect(bx).toBeCloseTo(21.5);
  });
});
