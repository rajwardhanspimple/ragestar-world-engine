/**
 * @purpose Deterministic scene generator: seed → SceneDocument (town, ruins, road dressing, actors).
 */
import { createRng, fix, SCHEMA_VERSION } from "../../shared/src";
import type { EnvironmentState, SceneDocument, SceneEntity, Vec3 } from "../../shared/src";
import { BRIDGE, ROAD, SPIRE, TOWN } from "./layout";

export const DEFAULT_SEED = "auric-road";
export const DEFAULT_ENV: EnvironmentState = { time: 18.2, weather: "clear", dayCycle: false };

export function generateScene(seed: string): SceneDocument {
  const rng = createRng(seed + "scene");
  const entities: SceneEntity[] = [];
  const counts: Record<string, number> = {};
  const jitter = (n: number) => (rng() - 0.5) * 2 * n;

  const add = (prefab: string, group: string, name: string, x: number, z: number, yaw = 0, scale = 1, extra: Partial<SceneEntity> = {}) => {
    counts[prefab] = (counts[prefab] ?? 0) + 1;
    const position: Vec3 = [fix(x), 0, fix(z)];
    entities.push({
      id: `${prefab}-${counts[prefab]}`,
      name: name || `${prefab.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase())} ${counts[prefab]}`,
      prefab, group, position,
      rotation: [0, fix(yaw), 0],
      scale: [fix(scale), fix(scale), fix(scale)],
      visible: true,
      locked: false,
      ...extra,
    });
  };
  const faceTo = (x: number, z: number, tx: number, tz: number) => (Math.atan2(tx - x, tz - z) * 180) / Math.PI;

  // ── Walled town: octagon of ramparts with two gates ──
  const R = TOWN.r;
  const corners = Array.from({ length: 8 }, (_, k) => {
    const a = ((22.5 + k * 45) * Math.PI) / 180;
    return [TOWN.x + Math.sin(a) * R, TOWN.z + Math.cos(a) * R] as const;
  });
  corners.forEach(([x, z], k) => {
    add("wallTower", "Town Walls", `Wall Tower ${k + 1}`, x, z);
    const [nx, nz] = corners[(k + 1) % 8];
    const mx = (x + nx) / 2;
    const mz = (z + nz) / 2;
    const yaw = faceTo(TOWN.x, TOWN.z, mx, mz);
    const gate = Math.abs(mx - TOWN.x) < 1;
    for (let i = 0; i < 3; i++) {
      if (gate && i === 1) continue;
      const t = (i + 0.5) / 3;
      const shift = gate ? (i === 0 ? -0.03 : 0.03) : 0;
      add("wallSegment", "Town Walls", "", x + (nx - x) * (t + shift), z + (nz - z) * (t + shift), yaw, 1);
    }
    if (gate) add("gatehouse", "Town Walls", mz > TOWN.z ? "Sunward Gate" : "Spire Gate", mx, mz, yaw);
  });

  // ── Houses facing the plaza ──
  const lots: Array<[number, number, string]> = [
    [-15, -20, "house"], [-27, -31, "houseTall"], [15, -20, "houseTall"], [27, -31, "house"], [-29, -46, "house"],
    [29, -48, "houseTall"], [-26, -61, "houseTall"], [-14, -71, "house"], [15, -70, "houseTall"], [26, -61, "house"],
    [-17, -52, "house"], [18, -36, "house"],
  ];
  lots.forEach(([x, z, kind]) => add(kind, "Town", "", x + jitter(0.8), z + jitter(0.8), faceTo(x, z, 0, z + (TOWN.z - z) * 0.5) + jitter(5), 0.95 + rng() * 0.12));
  add("tavern", "Town", "The Gilded Stag", -18, -36, 90);
  add("fountain", "Town", "Sun Fountain", -9, -45);
  add("well", "Town", "Plaza Well", 12, -58);
  ([[-8.5, -28, 90], [9.5, -30, -90], [9.5, -41, -90], [-9, -57, 90], [10, -50, -90]] as const).forEach(([x, z, r], i) =>
    add("stall", "Market", `Market Stall ${i + 1}`, x, z, r));
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1;
    add(i % 3 ? "barrel" : "crate", "Market", "", side * (7 + rng() * 5), -20 - rng() * 45, rng() * 360, 0.85 + rng() * 0.25);
  }
  add("cart", "Market", "Merchant Cart", 13, -26, 40);
  for (const z of [-14, -76]) for (const x of [-5.5, 5.5]) add("banner", "Town", "", x, z, x < 0 ? 180 : 0);
  for (const x of [-9, 9]) {
    add("banner", "Town", "", x, -3, x < 0 ? 180 : 0, 1.15);
    add("brazier", "Road", "", x * 0.62, -2);
  }
  for (let i = 0; i < 16; i++) add("flowerbed", "Town", "", (i % 2 ? 1 : -1) * (5 + rng() * 2), -12 - i * 4.4, 90);

  // ── Lanterns along the Gilded Road ──
  let walked = 0;
  let side = 1;
  for (let i = 1; i < ROAD.length; i++) {
    const [ax, az] = ROAD[i - 1];
    const [bx, bz] = ROAD[i];
    walked += Math.hypot(bx - ax, bz - az);
    if (walked < 13) continue;
    walked = 0;
    side = -side;
    if (Math.abs(bz - BRIDGE.z) < 16 || Math.abs(bz - (TOWN.z + R)) < 5 || Math.abs(bz - (TOWN.z - R)) < 5 || bz < -100) continue;
    const len = Math.hypot(bx - ax, bz - az);
    add("lamp", "Road", "", bx - ((bz - az) / len) * 4.1 * side, bz + ((bx - ax) / len) * 4.1 * side);
  }
  add("bridge", "Road", "Lanternstone Bridge", BRIDGE.x, BRIDGE.z, 0, 1, { locked: true });

  // ── Spire precinct ──
  add("spire", "Spire of Dawn", "Spire of Dawn", SPIRE.x, SPIRE.z);
  for (const [x, z] of [[-4, -106], [24, -106], [-9, -124], [29, -124]]) add("elvenTower", "Spire of Dawn", "", x, z, 0, 0.8);
  for (const x of [1, 19]) for (const z of [-102, -111]) add("column", "Spire of Dawn", "", x, z, 0, 0.9);

  // ── Ithrennel ruins ──
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    add(i % 3 === 1 ? "brokenColumn" : "column", "Ithrennel Ruins", "", -92 + Math.cos(a) * 15, -28 + Math.sin(a) * 15, rng() * 360, 1);
  }
  add("statue", "Ithrennel Ruins", "Star-Queen Ilvaren", -92, -28, 90, 1.3);
  add("arch", "Ithrennel Ruins", "Eastern Arch", -70, -28, 90, 1.2);
  add("arch", "Ithrennel Ruins", "Western Arch", -112, -28, 90);
  add("pavilion", "Ithrennel Ruins", "Moon Pavilion", -104, -58);
  add("elvenTower", "Ithrennel Ruins", "Fallen Watch", -118, -8, 0, 1.1);
  add("elvenTower", "Elven Outposts", "Road Watchspire", -36, 24, 0, 1);
  add("elvenTower", "Elven Outposts", "Meadow Watchspire", 42, 6, 0, 0.85);
  add("arch", "Elven Outposts", "Wayfarer's Arch", -15, 68, 25, 1.15);
  for (let i = 0; i < 18; i++) add("rubble", "Ithrennel Ruins", "", -92 + jitter(28), -28 + jitter(28), rng() * 360, 0.6 + rng() * 0.8);

  // ── Crystal grove ──
  add("crystalShrine", "Crystal Grove", "Heart of the Grove", 128, -8);
  for (let i = 0; i < 20; i++) {
    const a = rng() * Math.PI * 2;
    const d = 7 + rng() * 18;
    add(i % 4 === 3 ? "mushroom" : "crystal", "Crystal Grove", "", 128 + Math.cos(a) * d, -8 + Math.sin(a) * d, rng() * 360, 0.7 + rng() * 0.9);
  }

  // ── The Nine Watchers ──
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const x = -76 + Math.cos(a) * 11;
    const z = 112 + Math.sin(a) * 11;
    add("standingStone", "Standing Stones", `Watcher ${i + 1}`, x, z, faceTo(x, z, -76, 112), 0.9 + rng() * 0.4);
  }
  add("brazier", "Standing Stones", "Oath Fire", -76, 112, 0, 1.3);

  // ── Honeyfield farms ──
  add("barn", "Honeyfield Farms", "Harvest Barn", 80, 118, -90);
  add("house", "Honeyfield Farms", "Brannoc's House", 48, 98, 0);
  ([[50, 118], [62, 118], [50, 130], [62, 130]] as const).forEach(([x, z]) => add("cropField", "Honeyfield Farms", "", x, z));
  for (let x = 47; x <= 66; x += 6.2) add("fence", "Honeyfield Farms", "", x, 137);
  for (let z = 115; z <= 134; z += 6.2) add("fence", "Honeyfield Farms", "", 43, z, 90);
  for (const [x, z] of [[73, 102], [76, 105], [71, 130], [78, 132]]) add("haystack", "Honeyfield Farms", "", x, z);
  add("cart", "Honeyfield Farms", "Farm Cart", 62, 103, 25);

  // ── Framing trees and boulders near the overlook ──
  ([["oakGold", -17, 98, 1.5], ["oakGold", 21, 88, 1.25], ["birchGold", -22, 82, 1.2], ["oakEmerald", 27, 104, 1.5], ["birchGold", 13, 72, 1], ["oakGold", -26, 40, 1.2], ["oakGold", 24, 34, 1.15], ["pine", -30, 110, 1.5]] as const)
    .forEach(([p, x, z, s]) => add(p, "Hero Trees", "", x, z, rng() * 360, s));
  for (const [x, z, s] of [[-9, 101, 0.8], [11, 97, 0.6], [-13, 74, 1]]) add("boulder", "Hero Trees", "", x, z, rng() * 360, s);
  for (let i = 0; i < 14; i++) add("flowerbed", "Hero Trees", "", (i % 2 ? 1 : -1) * (5.5 + rng() * 5), 68 + rng() * 40, rng() * 360);

  // ── Named characters ──
  const npc = (name: string, ref: string, x: number, z: number, yaw: number, color: string) =>
    add("npc", "Characters", name, x, z, yaw, 1, { ref, color });
  npc("Warden Elowen", "elowen", 5.2, 100, -25, "#1f6e52");
  npc("Tobin Hearthwell", "tobin", 6.4, -30.5, -90, "#9a4a22");
  npc("Archivist Maelis", "maelis", 5, -103, -20, "#4a3a8a");
  npc("Farmer Brannoc", "brannoc", 53, 106, -60, "#7a6a2a");
  npc("Gatewarden Osric", "osric", -5.6, -1.5, 15, "#3a5578");

  // ── Roaming wraiths ──
  const nests: Array<[number, number, number]> = [[-92, -28, 4], [128, -8, 4], [-76, 112, 3], [-48, 18, 2], [46, 24, 2]];
  nests.forEach(([x, z, n]) => {
    for (let i = 0; i < n; i++) add("wraith", "Wraiths", "", x + jitter(14), z + jitter(12), rng() * 360, 0.9 + rng() * 0.2);
  });

  // ── Golden shards ──
  const shardSpots: Array<[number, number]> = [
    [1, 86], [-6, 74], [0, 55], [8, 34], [-1.5, 10], [-22, -20], [22, -58], [0, -58], [12, -92], [-3, -112],
    [-92, -20], [-104, -58], [-66, -28], [128, -2], [112, 6], [-76, 116], [-84, 104], [56, 124], [78, 108], [-38, 30],
    [40, 2], [82, -66], [-44, 92], [30, 140],
  ];
  shardSpots.forEach(([x, z]) => add("shard", "Golden Shards", "", x + jitter(1), z + jitter(1)));

  return {
    schemaVersion: SCHEMA_VERSION,
    name: "The Gilded Highlands",
    seed,
    env: { ...DEFAULT_ENV },
    entities,
    terrain: { h: {}, p: {} },
  };
}
