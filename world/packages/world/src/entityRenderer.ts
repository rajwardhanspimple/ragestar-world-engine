/**
 * @purpose Mirrors SceneStore entities into instanced batches (static) and Object3D actors (animated); picking.
 */
import * as THREE from "three";
import type { SceneEntity } from "../../shared/src";
import { WATER_LEVEL } from "../../shared/src";
import { createGlowMaterial, createSolidMaterial } from "../../engine/src";
import type { Collider } from "../../engine/src";
import { getPrefab } from "./prefabs";
import type { PrefabGeometry } from "./prefabs";
import type { Terrain } from "./terrain";

interface Batch {
  solid: THREE.InstancedMesh;
  glow: THREE.InstancedMesh | null;
  ids: string[];
  capacity: number;
}

const dummy = new THREE.Object3D();

export class EntityRenderer {
  readonly group = new THREE.Group();
  readonly actors = new Map<string, THREE.Group>();
  private batches = new Map<string, Batch>();
  private geometries = new Map<string, PrefabGeometry>();
  private solid = createSolidMaterial();
  private glow = createGlowMaterial(1.75);
  private tints = new Map<string, THREE.Material>();
  private entities: SceneEntity[] = [];
  private decks: SceneEntity[] = [];

  constructor(private terrain: Terrain) {}

  geometry(prefab: string): PrefabGeometry | null {
    let g = this.geometries.get(prefab);
    if (!g) {
      const def = getPrefab(prefab);
      if (!def) return null;
      g = def.geometry();
      this.geometries.set(prefab, g);
    }
    return g;
  }

  /** World-space Y of an entity's origin. */
  anchorY(e: SceneEntity) {
    const def = getPrefab(e.prefab);
    const [x, , z] = e.position;
    const anchor = def?.anchor === "water" ? WATER_LEVEL : Math.max(this.terrain.heightAt(x, z), def?.deck ? -Infinity : (this.deckAt(x, z) ?? -Infinity));
    return anchor + e.position[1];
  }

  applyTransform(obj: THREE.Object3D, e: SceneEntity) {
    obj.position.set(e.position[0], this.anchorY(e), e.position[2]);
    const d = THREE.MathUtils.DEG2RAD;
    obj.rotation.set(e.rotation[0] * d, e.rotation[1] * d, e.rotation[2] * d);
    obj.scale.set(e.scale[0], e.scale[1], e.scale[2]);
  }

  /** Rebuild everything, or only the prefab batches touched by `ids`. */
  sync(entities: SceneEntity[], ids?: string[]) {
    this.entities = entities;
    this.decks = entities.filter((e) => e.visible && getPrefab(e.prefab)?.deck);
    let dirty: Set<string> | null = null;
    if (ids) {
      dirty = new Set();
      const wanted = new Set(ids);
      for (const e of entities) if (wanted.has(e.id)) dirty.add(e.prefab);
      this.batches.forEach((b, key) => b.ids.some((id) => wanted.has(id)) && dirty!.add(key));
    }

    const groups = new Map<string, SceneEntity[]>();
    const actorIds = new Set<string>();
    for (const e of entities) {
      const def = getPrefab(e.prefab);
      if (!def) continue;
      if (def.actor) {
        actorIds.add(e.id);
        if (!ids || ids.includes(e.id) || !this.actors.has(e.id)) this.syncActor(e);
      } else if (e.visible) {
        if (!groups.has(e.prefab)) groups.set(e.prefab, []);
        groups.get(e.prefab)!.push(e);
      }
    }
    this.actors.forEach((obj, id) => {
      if (!actorIds.has(id)) {
        this.group.remove(obj);
        this.actors.delete(id);
      }
    });

    new Set([...groups.keys(), ...this.batches.keys()]).forEach((prefab) => {
      if (dirty && !dirty.has(prefab)) return;
      this.syncBatch(prefab, groups.get(prefab) ?? []);
    });
  }

  private syncActor(e: SceneEntity) {
    let obj = this.actors.get(e.id);
    const def = getPrefab(e.prefab)!;
    if (!obj || obj.userData.prefab !== e.prefab) {
      if (obj) this.group.remove(obj);
      const g = this.geometry(e.prefab)!;
      obj = new THREE.Group();
      obj.userData = { id: e.id, prefab: e.prefab };
      const body = new THREE.Group();
      body.name = "body";
      if (g.solid.attributes.position) body.add(new THREE.Mesh(g.solid, this.solid));
      if (g.glow) body.add(new THREE.Mesh(g.glow, this.glow));
      if (g.tint) {
        const m = new THREE.Mesh(g.tint, this.solid);
        m.name = "tint";
        body.add(m);
      }
      body.children.forEach((c) => (c.castShadow = true));
      obj.add(body);
      this.actors.set(e.id, obj);
      this.group.add(obj);
    }
    const tint = obj.getObjectByName("tint") as THREE.Mesh | undefined;
    if (tint) tint.material = this.tintMaterial(e.color ?? def.defaultColor ?? "#888888");
    this.applyTransform(obj, e);
    obj.visible = e.visible;
  }

  private tintMaterial(color: string) {
    let m = this.tints.get(color);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ vertexColors: true, color, roughness: 0.8 });
      this.tints.set(color, m);
    }
    return m;
  }

  private syncBatch(prefab: string, list: SceneEntity[]) {
    let batch = this.batches.get(prefab);
    if (!batch || batch.capacity < list.length || !list.length) {
      if (batch) {
        this.group.remove(batch.solid);
        batch.solid.dispose();
        if (batch.glow) {
          this.group.remove(batch.glow);
          batch.glow.dispose();
        }
        this.batches.delete(prefab);
      }
      if (!list.length) return;
      const g = this.geometry(prefab)!;
      const capacity = list.length + 8;
      const solid = new THREE.InstancedMesh(g.solid, this.solid, capacity);
      solid.castShadow = prefab !== "cropField";
      solid.receiveShadow = true;
      const glow = g.glow ? new THREE.InstancedMesh(g.glow, this.glow, capacity) : null;
      solid.userData.prefab = prefab;
      if (glow) glow.userData.prefab = prefab;
      batch = { solid, glow, ids: [], capacity };
      this.batches.set(prefab, batch);
      this.group.add(solid);
      if (glow) this.group.add(glow);
    }
    const color = new THREE.Color();
    batch.ids = list.map((e) => e.id);
    list.forEach((e, i) => {
      this.applyTransform(dummy, e);
      dummy.updateMatrix();
      batch.solid.setMatrixAt(i, dummy.matrix);
      batch.solid.setColorAt(i, color.set(e.color ?? "#ffffff"));
      batch.glow?.setMatrixAt(i, dummy.matrix);
    });
    for (const m of [batch.solid, batch.glow]) {
      if (!m) continue;
      m.count = list.length;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }

  /** Nearest visible entity under the ray. */
  pick(raycaster: THREE.Raycaster): { id: string; distance: number } | null {
    const hits = raycaster.intersectObjects(this.group.children, true);
    for (const h of hits) {
      if (h.object instanceof THREE.InstancedMesh) {
        const batch = this.batches.get(h.object.userData.prefab);
        const id = batch?.ids[h.instanceId ?? -1];
        if (id) return { id, distance: h.distance };
      } else {
        let o: THREE.Object3D | null = h.object;
        while (o && !o.userData.id) o = o.parent;
        if (o?.visible) return { id: o.userData.id as string, distance: h.distance };
      }
    }
    return null;
  }

  colliders(): Collider[] {
    const out: Collider[] = [];
    for (const e of this.entities) {
      if (!e.visible || e.prefab === "wraith" || e.position[1] > 3) continue;
      const def = getPrefab(e.prefab);
      const yaw = THREE.MathUtils.degToRad(e.rotation[1]);
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      for (const c of def?.colliders ?? []) {
        const lx = (c.x ?? 0) * e.scale[0];
        const lz = (c.z ?? 0) * e.scale[2];
        const x = e.position[0] + lx * cos + lz * sin;
        const z = e.position[2] - lx * sin + lz * cos;
        if ("r" in c) out.push({ kind: "circle", x, z, r: c.r * Math.max(e.scale[0], e.scale[2]) });
        else out.push({ kind: "box", x, z, hx: c.hx * e.scale[0], hz: c.hz * e.scale[2], yaw });
      }
    }
    return out;
  }

  /** Height of a walkable deck (bridge) under the point, if any. */
  deckAt(x: number, z: number): number | null {
    for (const e of this.decks) {
      const deck = getPrefab(e.prefab)!.deck!;
      const yaw = THREE.MathUtils.degToRad(e.rotation[1]);
      const dx = x - e.position[0];
      const dz = z - e.position[2];
      const lx = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / e.scale[0];
      const lz = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / e.scale[2];
      if (Math.abs(lx) <= deck.hx && Math.abs(lz) <= deck.hz) return this.anchorY(e) + deck.y(lz) * e.scale[1];
    }
    return null;
  }

  triangles() {
    let n = 0;
    this.batches.forEach((b) => (n += (b.solid.geometry.attributes.position.count / 3) * b.ids.length));
    return Math.round(n);
  }

  dispose() {
    this.batches.forEach((b) => {
      b.solid.dispose();
      b.glow?.dispose();
    });
    this.geometries.forEach((g) => {
      g.solid.dispose();
      g.glow?.dispose();
      g.tint?.dispose();
    });
    this.solid.dispose();
    this.glow.dispose();
    this.tints.forEach((m) => m.dispose());
    this.group.clear();
    this.batches.clear();
    this.actors.clear();
    this.geometries.clear();
  }
}
