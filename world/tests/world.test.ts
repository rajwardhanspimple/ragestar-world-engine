/**
 * @purpose Headless world check: the Gilded Road stays walkable from the overlook to the Spire.
 */
import { describe, expect, it } from "vitest";
import { CollisionGrid } from "../packages/engine/src/physics/physics";
import { generateScene } from "../packages/world/src/generate";
import { EntityRenderer } from "../packages/world/src/entityRenderer";
import { Terrain } from "../packages/world/src/terrain";
import { Forest } from "../packages/world/src/vegetation";
import { ROAD, SPAWN } from "../packages/world/src/layout";
import { validateScene } from "../packages/editor/src/validation";
import { getPrefab } from "../packages/world/src/prefabs";

const scene = generateScene("auric-road");
const terrain = new Terrain(scene.seed);
const entities = new EntityRenderer(terrain);
entities.sync(scene.entities);
const walkHeight = (x: number, z: number) => Math.max(terrain.heightAt(x, z), entities.deckAt(x, z) ?? -Infinity);

describe("generated world", () => {
  it("has a walkable road from the spawn point to the Spire", () => {
    const grid = new CollisionGrid();
    [...new Forest(terrain).colliders(), ...entities.colliders()].forEach((c) => grid.add(c));
    let x = SPAWN.x;
    let z = SPAWN.z;
    let y = walkHeight(x, z);
    for (const [tx, tz] of ROAD.filter(([, rz]) => rz < SPAWN.z && rz > -100)) {
      for (let i = 0; i < 60 && Math.hypot(tx - x, tz - z) > 1; i++) {
        const d = Math.hypot(tx - x, tz - z);
        const [nx, nz] = grid.resolve(x + ((tx - x) / d) * 0.3, z + ((tz - z) / d) * 0.3, 0.45);
        const ny = walkHeight(nx, nz);
        expect(ny - y, `step too steep at ${nx.toFixed(1)},${nz.toFixed(1)}`).toBeLessThan(0.45);
        [x, z, y] = [nx, nz, ny];
      }
      expect(Math.hypot(tx - x, tz - z), `blocked before ${tx.toFixed(1)},${tz.toFixed(1)}`).toBeLessThan(2.5);
    }
  });

  it("validates with no warnings", () => {
    expect(validateScene(scene, (k) => !!getPrefab(k), walkHeight)).toEqual([]);
  });
});
