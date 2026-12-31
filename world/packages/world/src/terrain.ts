/**
 * @purpose Seeded heightfield terrain with biome colouring, brush edits, fast raycasts and a grass data map.
 */
import * as THREE from "three";
import {
  clamp, createNoise2D, distToPolyline, hashString, lerp, smoothstep,
  TERRAIN_RES, WATER_LEVEL, WORLD_SIZE,
} from "../../shared/src";
import type { TerrainEdits } from "../../shared/src";
import { addGrain } from "../../engine/src";
import { MESA, ROAD, RIVER, SPIRE, STREAM, TOWN } from "./layout";

const RES = TERRAIN_RES;
const STEP = WORLD_SIZE / (RES - 1);
const HALF = WORLD_SIZE / 2;

export const PAINTS = [
  { id: 0, name: "Natural", color: "#777777" },
  { id: 1, name: "Emerald grass", color: "#4f7f2c" },
  { id: 2, name: "Golden meadow", color: "#c59a32" },
  { id: 3, name: "Tilled earth", color: "#6e4a2e" },
  { id: 4, name: "Flagstone", color: "#96928a" },
  { id: 5, name: "Gilded paving", color: "#e0b04a" },
  { id: 6, name: "Snow", color: "#eef2f8" },
  { id: 7, name: "River sand", color: "#ccb680" },
];

export type BrushMode = "raise" | "lower" | "smooth" | "flatten" | "paint";

export class Terrain {
  readonly mesh: THREE.Mesh;
  readonly heights = new Float32Array(RES * RES);
  readonly base = new Float32Array(RES * RES);
  readonly dataTexture: THREE.DataTexture;
  private data = new Uint16Array(RES * RES * 4);
  private roadDist = new Float32Array(RES * RES);
  private riverDist = new Float32Array(RES * RES);
  private tint = new Float32Array(RES * RES);
  edits: TerrainEdits = { h: {}, p: {} };

  constructor(readonly seed: string) {
    const { fbm } = createNoise2D(hashString(seed));
    for (let iz = 0; iz < RES; iz++) {
      for (let ix = 0; ix < RES; ix++) {
        const i = iz * RES + ix;
        const x = ix * STEP - HALF;
        const z = iz * STEP - HALF;
        const road = distToPolyline(x, z, ROAD);
        const river = distToPolyline(x, z, RIVER);
        const stream = distToPolyline(x, z, STREAM);
        this.roadDist[i] = road;
        this.riverDist[i] = Math.min(river, stream + 3.5);
        this.tint[i] = fbm(x * 0.028 + 31, z * 0.028 - 7, 3);

        let h = 4.6 + (fbm(x * 0.0125, z * 0.0125) - 0.5) * 17 + (fbm(x * 0.06, z * 0.06, 3) - 0.5) * 1.5;
        const calm = 4.2 + (fbm(x * 0.01 + 9, z * 0.01, 2) - 0.5) * 4 * smoothstep(12, 40, Math.abs(z - 55));
        h = lerp(calm, h, smoothstep(5, 24, road));
        // Open valley between the spawn overlook and the town gate.
        const open = Math.max(smoothstep(20, 55, Math.abs(x)), smoothstep(10, -12, z), smoothstep(120, 150, z));
        h = lerp(calm + (h - calm) * 0.35, h, open);
        h = lerp(5, h, smoothstep(TOWN.r + 3, TOWN.r + 20, Math.hypot(x - TOWN.x, z - TOWN.z)));
        h += 3.5 * smoothstep(34, 4, Math.hypot(x - 2, z - 112));
        h += 13 * smoothstep(48, 17, Math.hypot(x - SPIRE.x, z - SPIRE.z));
        const dm = Math.hypot(x - MESA.x, z - MESA.z) + (fbm(x * 0.07, z * 0.07, 3) - 0.5) * 9;
        h += 27 * smoothstep(37, 27, dm);
        const edge = Math.max(Math.abs(x), Math.abs(z));
        h += smoothstep(158, 200, edge) * (8 + fbm(x * 0.03, z * 0.03) * 30) * (z > 0 ? smoothstep(8, 40, road) : 1);
        h = Math.max(h, WATER_LEVEL + 0.9);
        h = lerp(WATER_LEVEL - 1.8, h, smoothstep(4.5, 13, river));
        h = lerp(WATER_LEVEL - 1.3, h, smoothstep(2.2, 8.5, stream));
        this.base[i] = h;
      }
    }
    this.heights.set(this.base);

    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, RES - 1, RES - 1);
    geo.rotateX(-Math.PI / 2);
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(RES * RES * 3), 3));
    const mat = addGrain(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), 0.2, 0.55);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.receiveShadow = true;
    this.mesh.name = "terrain";

    this.dataTexture = new THREE.DataTexture(this.data, RES, RES, THREE.RGBAFormat, THREE.HalfFloatType);
    this.dataTexture.magFilter = THREE.LinearFilter;
    this.dataTexture.minFilter = THREE.LinearFilter;
    this.refreshAll();
  }

  setEdits(edits: TerrainEdits) {
    this.edits = { h: { ...edits.h }, p: { ...edits.p } };
    this.heights.set(this.base);
    for (const [k, v] of Object.entries(this.edits.h)) this.heights[+k] = this.base[+k] + v;
    this.refreshAll();
  }

  private refreshAll() {
    for (let i = 0; i < RES * RES; i++) {
      const y = this.heights[i];
      this.mesh.geometry.attributes.position.setY(i, y);
    }
    for (let i = 0; i < RES * RES; i++) this.shade(i);
    this.commit();
  }

  private commit() {
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.normal.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
    g.computeBoundingSphere();
    this.dataTexture.needsUpdate = true;
  }

  /** Recompute normal, colour and grass data for one vertex. */
  private shade(i: number) {
    const ix = i % RES;
    const iz = (i / RES) | 0;
    const h = this.heights;
    const y = h[i];
    const dx = h[iz * RES + Math.min(RES - 1, ix + 1)] - h[iz * RES + Math.max(0, ix - 1)];
    const dz = h[Math.min(RES - 1, iz + 1) * RES + ix] - h[Math.max(0, iz - 1) * RES + ix];
    const len = Math.hypot(dx, 2 * STEP, dz);
    const ny = (2 * STEP) / len;
    this.mesh.geometry.attributes.normal.setXYZ(i, -dx / len, ny, -dz / len);

    const x = ix * STEP - HALF;
    const z = iz * STEP - HALF;
    const t = this.tint[i];
    const jitter = ((Math.imul(i, 2654435761) >>> 16) % 100) / 100;
    const c = new THREE.Color("#456f24").lerp(new THREE.Color("#7d9a2e"), smoothstep(0.3, 0.55, t));
    c.lerp(new THREE.Color("#c99d30"), smoothstep(0.5, 0.66, t));
    let grass = 1;
    let gold = smoothstep(0.48, 0.68, t);

    const road = this.roadDist[i];
    const verge = 1 - smoothstep(3.5, 10, road);
    c.lerp(new THREE.Color("#c8a046"), verge * 0.75);
    gold = Math.max(gold, verge);
    if (road < 3.6) grass = 0;

    const town = Math.hypot(x - TOWN.x, z - TOWN.z);
    if (town < TOWN.r + 1) {
      const paved = 1 - smoothstep(14, 30, town + (t - 0.5) * 20);
      c.lerp(new THREE.Color("#8b7f66"), 0.45 + paved * 0.5);
      grass = paved > 0.2 ? 0 : 0.35;
    }
    const rock = smoothstep(0.82, 0.62, ny);
    c.lerp(new THREE.Color(jitter > 0.5 ? "#857b70" : "#776e66"), rock);
    grass *= 1 - rock;
    const wet = 1 - smoothstep(WATER_LEVEL + 0.2, WATER_LEVEL + 1.1, y);
    c.lerp(new THREE.Color(y < WATER_LEVEL ? "#4d5a48" : "#b7a371"), wet);
    if (y < WATER_LEVEL + 0.55) grass = 0;
    const snow = smoothstep(38, 46, y);
    c.lerp(new THREE.Color("#e9eef6"), snow);
    grass *= 1 - snow;

    const paint = this.edits.p[i];
    if (paint) {
      c.set(PAINTS[paint]?.color ?? "#777777");
      grass = paint === 1 ? 1 : paint === 2 ? 1 : 0;
      gold = paint === 2 ? 1 : 0;
    }
    c.multiplyScalar(0.93 + jitter * 0.12);
    this.mesh.geometry.attributes.color.setXYZ(i, c.r, c.g, c.b);
    const half = THREE.DataUtils.toHalfFloat;
    this.data[i * 4] = half(y);
    this.data[i * 4 + 1] = half(grass);
    this.data[i * 4 + 2] = half(gold);
    this.data[i * 4 + 3] = half(1);
  }

  /** Height following the rendered triangle. */
  heightAt(x: number, z: number): number {
    const fx = clamp((x + HALF) / STEP, 0, RES - 1.001);
    const fz = clamp((z + HALF) / STEP, 0, RES - 1.001);
    const ix = fx | 0;
    const iz = fz | 0;
    const u = fx - ix;
    const v = fz - iz;
    const i = iz * RES + ix;
    const h = this.heights;
    const a = h[i];
    const b = h[i + RES];
    const d = h[i + 1];
    if (u + v <= 1) return a + (d - a) * u + (b - a) * v;
    const c = h[i + RES + 1];
    return c + (b - c) * (1 - u) + (d - c) * (1 - v);
  }

  /** March a ray against the heightfield. */
  raycast(ray: THREE.Ray, max = 900): THREE.Vector3 | null {
    const p = new THREE.Vector3();
    let prev = 0;
    for (let t = 0.5; t < max; t += Math.max(0.8, t * 0.01)) {
      ray.at(t, p);
      if (Math.abs(p.x) <= HALF && Math.abs(p.z) <= HALF && p.y <= this.heightAt(p.x, p.z)) {
        let lo = prev;
        let hi = t;
        for (let k = 0; k < 10; k++) {
          const mid = (lo + hi) / 2;
          ray.at(mid, p);
          if (p.y <= this.heightAt(p.x, p.z)) hi = mid;
          else lo = mid;
        }
        return ray.at(hi, new THREE.Vector3());
      }
      prev = t;
    }
    return null;
  }

  /**
   * Apply one brush dab. Returns the previous edit value (null = none) of every touched vertex
   * so the editor can build an undo record.
   */
  brush(x: number, z: number, radius: number, strength: number, mode: BrushMode, paint: number, flattenTo: number) {
    const before: Record<string, number | null> = {};
    const channel = mode === "paint" ? this.edits.p : this.edits.h;
    const touched: number[] = [];
    const r = Math.ceil(radius / STEP);
    const cx = Math.round((x + HALF) / STEP);
    const cz = Math.round((z + HALF) / STEP);
    const next: Array<[number, number]> = [];
    for (let iz = Math.max(1, cz - r); iz <= Math.min(RES - 2, cz + r); iz++) {
      for (let ix = Math.max(1, cx - r); ix <= Math.min(RES - 2, cx + r); ix++) {
        const d = Math.hypot(ix * STEP - HALF - x, iz * STEP - HALF - z);
        if (d > radius) continue;
        const i = iz * RES + ix;
        const falloff = smoothstep(radius, radius * 0.25, d);
        const y = this.heights[i];
        let ny = y;
        if (mode === "raise") ny = y + strength * falloff;
        else if (mode === "lower") ny = y - strength * falloff;
        else if (mode === "flatten") ny = lerp(y, flattenTo, Math.min(1, strength * falloff));
        else if (mode === "smooth") {
          const h = this.heights;
          ny = lerp(y, (h[i - 1] + h[i + 1] + h[i - RES] + h[i + RES]) / 4, Math.min(1, strength * falloff * 1.5));
        }
        before[i] = channel[i] ?? null;
        next.push([i, ny]);
        touched.push(i);
      }
    }
    for (const [i, ny] of next) {
      if (mode === "paint") {
        if (paint) this.edits.p[i] = paint;
        else delete this.edits.p[i];
      } else {
        const delta = Math.round((clamp(ny, -12, 70) - this.base[i]) * 100) / 100;
        if (delta) this.edits.h[i] = delta;
        else delete this.edits.h[i];
      }
    }
    this.refresh(touched);
    return before;
  }

  /** Recompute a set of vertices (and their neighbours) after edits changed. */
  refresh(indices: number[]) {
    const all = new Set<number>();
    for (const i of indices) {
      this.heights[i] = this.base[i] + (this.edits.h[i] ?? 0);
      this.mesh.geometry.attributes.position.setY(i, this.heights[i]);
      for (const n of [i, i - 1, i + 1, i - RES, i + RES]) if (n >= 0 && n < RES * RES) all.add(n);
    }
    all.forEach((i) => this.shade(i));
    this.commit();
  }

  paintAt(x: number, z: number) {
    const i = Math.round((z + HALF) / STEP) * RES + Math.round((x + HALF) / STEP);
    return this.edits.p[i] ?? 0;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.dataTexture.dispose();
  }
}
