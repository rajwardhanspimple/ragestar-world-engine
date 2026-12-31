/**
 * @purpose Viewport tooling: editor camera, picking, drag-move, placement, terrain brushes, grid and outline.
 */
import * as THREE from "three";
import { clamp, cloneEntity, fix, WORLD_LIMIT } from "../../shared/src";
import type { SceneEntity, SceneStore } from "../../shared/src";
import type { Input } from "../../engine/src";
import { getPrefab } from "../../world/src";
import type { BrushMode, GameWorld } from "../../world/src";
import type { CellValues, History } from "./history";

export type Tool = "select" | "place" | "sculpt" | "paint";

export class EditorController {
  readonly group = new THREE.Group();
  enabled = false;
  tool: Tool = "select";
  placePrefab: string | null = null;
  selectedId: string | null = null;
  brush = { mode: "raise" as Exclude<BrushMode, "paint">, radius: 8, strength: 0.6, paint: 5 };
  showGrid = false;
  snap = 0;
  readonly target = new THREE.Vector3(0, 6, -10);
  yaw = 0.35;
  pitch = 0.72;
  dist = 90;
  cursor: THREE.Vector3 | null = null;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private drag: null | { kind: "orbit" | "pan" } | { kind: "move"; before: SceneEntity; offset: THREE.Vector2; moved: boolean } | { kind: "brush"; before: CellValues; flatten: number; timer: number } = null;
  private outline = new THREE.Group();
  private outlineKey = "";
  private ghost = new THREE.Group();
  private ghostKey = "";
  private ring: THREE.Line;
  private grid: THREE.LineSegments;
  private gridKey = "";
  private lines = new THREE.LineBasicMaterial({ color: new THREE.Color("#ffd35a").multiplyScalar(2), depthTest: false, transparent: true });
  private haze = new THREE.MeshBasicMaterial({ color: "#ffc23d", transparent: true, opacity: 0.09, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1 });
  private ghostMat = new THREE.MeshBasicMaterial({ color: "#ffe39a", transparent: true, opacity: 0.28, depthWrite: false });
  private cleanup: Array<() => void> = [];
  private placeYaw = 0;

  constructor(
    private world: GameWorld,
    private canvas: HTMLCanvasElement,
    private camera: THREE.PerspectiveCamera,
    private store: SceneStore,
    private history: History,
    private onChange: () => void,
    private notify: (message: string) => void,
  ) {
    this.ring = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 65 }, () => new THREE.Vector3())), this.lines);
    this.ring.frustumCulled = false;
    this.grid = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: "#fff1c4", transparent: true, opacity: 0.28 }));
    this.grid.frustumCulled = false;
    this.group.add(this.outline, this.ghost, this.ring, this.grid);
    this.group.visible = false;

    const listen = (type: string, fn: (e: PointerEvent & WheelEvent) => void, opts?: AddEventListenerOptions) => {
      canvas.addEventListener(type, fn as EventListener, opts);
      this.cleanup.push(() => canvas.removeEventListener(type, fn as EventListener, opts));
    };
    listen("pointerdown", (e) => this.enabled && this.down(e));
    listen("pointermove", (e) => this.enabled && this.move(e));
    listen("pointerup", () => this.enabled && this.up());
    listen("pointercancel", () => this.enabled && this.up());
    listen("pointerleave", () => {
      if (!this.drag) this.cursor = null;
    });
    listen("wheel", (e) => {
      if (this.enabled) this.dist = clamp(this.dist * (e.deltaY > 0 ? 1.12 : 0.89), 8, 420);
    }, { passive: true });
  }

  private ray(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.world.terrain.raycast(this.raycaster.ray);
  }

  private snapped(v: number) {
    const s = this.snap;
    return fix(clamp(s ? Math.round(v / s) * s : v, -WORLD_LIMIT - 5, WORLD_LIMIT + 5));
  }

  private down(e: PointerEvent) {
    this.canvas.setPointerCapture?.(e.pointerId);
    (document.activeElement as HTMLElement | null)?.blur?.();
    const hit = this.ray(e);
    this.cursor = hit;
    if (e.button === 2) return void (this.drag = { kind: "orbit" });
    if (e.button === 1 || e.shiftKey) return void (this.drag = { kind: "pan" });
    if (this.tool === "place") {
      if (hit && this.placePrefab) this.place(this.placePrefab, hit.x, hit.z);
      return;
    }
    if (this.tool === "sculpt" || this.tool === "paint") {
      if (hit) {
        this.drag = { kind: "brush", before: {}, flatten: hit.y, timer: 0 };
        this.dab();
      }
      return;
    }
    const picked = this.world.entities.pick(this.raycaster);
    const occluded = picked && hit && hit.distanceTo(this.raycaster.ray.origin) < picked.distance - 3;
    if (picked && !occluded) {
      this.select(picked.id);
      const entity = this.store.get(picked.id)!;
      if (entity.locked) this.notify(`${entity.name} is locked`);
      else if (hit) {
        this.drag = { kind: "move", before: cloneEntity(entity), offset: new THREE.Vector2(entity.position[0] - hit.x, entity.position[2] - hit.z), moved: false };
        return;
      }
      this.drag = { kind: "orbit" };
    } else {
      this.select(null);
      this.drag = { kind: "orbit" };
    }
  }

  private move(e: PointerEvent) {
    const d = this.drag;
    if (d?.kind === "orbit") {
      this.yaw -= e.movementX * 0.005;
      this.pitch = clamp(this.pitch + e.movementY * 0.004, 0.08, 1.5);
      return;
    }
    if (d?.kind === "pan") {
      const k = this.dist * 0.0016;
      this.pan(-e.movementX * k, e.movementY * k);
      return;
    }
    this.cursor = this.ray(e);
    if (d?.kind === "move" && this.cursor && this.selectedId) {
      if (!d.moved && Math.abs(e.movementX) + Math.abs(e.movementY) === 0) return;
      const entity = this.store.get(this.selectedId);
      if (!entity) return;
      const next = cloneEntity(entity);
      next.position[0] = this.snapped(this.cursor.x + d.offset.x);
      next.position[2] = this.snapped(this.cursor.z + d.offset.y);
      if (next.position[0] !== entity.position[0] || next.position[2] !== entity.position[2]) {
        d.moved = true;
        this.store.apply([[next.id, next]]);
        this.onChange();
      }
    }
  }

  private up() {
    const d = this.drag;
    this.drag = null;
    if (d?.kind === "move" && d.moved && this.selectedId) {
      const e = this.store.get(this.selectedId);
      if (e) this.history.push({ kind: "entities", label: `Move ${e.name}`, at: Date.now(), before: [[e.id, d.before]], after: [[e.id, cloneEntity(e)]] });
    } else if (d?.kind === "brush") {
      const channel = this.tool === "paint" ? "p" : "h";
      const after: CellValues = {};
      for (const k of Object.keys(d.before)) after[k] = this.store.doc.terrain[channel][k] ?? null;
      if (Object.keys(after).length) {
        this.history.push({ kind: "terrain", label: channel === "p" ? "Paint terrain" : "Sculpt terrain", channel, before: d.before, after });
      }
      this.store.emit({ type: "terrain", indices: Object.keys(d.before).map(Number) });
      this.onChange();
    }
  }

  /** Apply one brush step and mirror the result into the document. */
  private dab() {
    const d = this.drag;
    if (d?.kind !== "brush" || !this.cursor) return;
    const painting = this.tool === "paint";
    const before = this.world.terrain.brush(
      this.cursor.x, this.cursor.z, this.brush.radius, this.brush.strength,
      painting ? "paint" : this.brush.mode, this.brush.paint, d.flatten,
    );
    const channel = painting ? "p" : "h";
    const target = this.store.doc.terrain[channel];
    const source = this.world.terrain.edits[channel];
    for (const [k, v] of Object.entries(before)) {
      if (!(k in d.before)) d.before[k] = v;
      if (source[k] === undefined) delete target[k];
      else target[k] = source[k];
    }
  }

  pan(right: number, forward: number) {
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    this.target.x = clamp(this.target.x + cos * right - sin * forward, -WORLD_LIMIT, WORLD_LIMIT);
    this.target.z = clamp(this.target.z - sin * right - cos * forward, -WORLD_LIMIT, WORLD_LIMIT);
  }

  setTool(tool: Tool, prefab: string | null = this.placePrefab) {
    this.tool = tool;
    this.placePrefab = prefab;
    this.onChange();
  }

  select(id: string | null) {
    this.selectedId = id;
    this.onChange();
  }

  focus(id = this.selectedId) {
    const e = id ? this.store.get(id) : null;
    if (!e) return;
    this.target.set(e.position[0], this.world.entities.anchorY(e), e.position[2]);
    this.dist = e.prefab === "spire" ? 110 : 30;
    this.onChange();
  }

  place(prefab: string, x: number, z: number) {
    const def = getPrefab(prefab);
    if (!def) return;
    const id = this.store.nextId(prefab);
    const n = this.store.doc.entities.filter((e) => e.prefab === prefab).length + 1;
    const entity: SceneEntity = {
      id, name: `${def.label} ${n}`, prefab, group: "Placed",
      position: [this.snapped(x), 0, this.snapped(z)],
      rotation: [0, this.placeYaw, 0], scale: [1, 1, 1], visible: true, locked: false,
      ...(def.defaultColor && prefab === "npc" ? { color: def.defaultColor } : {}),
    };
    this.history.commit(`Place ${def.label}`, [[id, entity]]);
    this.select(id);
  }

  /** Patch the selected entity through history. */
  update(patch: Partial<SceneEntity>, label = "Edit", coalesce?: string) {
    const e = this.selectedId ? this.store.get(this.selectedId) : null;
    if (!e) return;
    this.history.commit(`${label} ${e.name}`, [[e.id, { ...cloneEntity(e), ...patch }]], coalesce && `${e.id}:${coalesce}`);
    this.onChange();
  }

  private editable(): SceneEntity | null {
    const e = this.selectedId ? this.store.get(this.selectedId) : null;
    if (e?.locked) this.notify(`${e.name} is locked`);
    return e && !e.locked ? e : null;
  }

  remove() {
    const e = this.editable();
    if (!e) return;
    this.history.commit(`Delete ${e.name}`, [[e.id, null]]);
    this.select(null);
  }

  duplicate() {
    const e = this.selectedId ? this.store.get(this.selectedId) : null;
    if (!e) return;
    const copy = cloneEntity(e);
    copy.id = this.store.nextId(e.prefab);
    copy.name = `${e.name} copy`;
    copy.locked = false;
    delete copy.ref;
    if (e.ref) copy.ref = e.ref;
    copy.position[0] = fix(copy.position[0] + 3);
    copy.position[2] = fix(copy.position[2] + 3);
    this.history.commit(`Duplicate ${e.name}`, [[copy.id, copy]]);
    this.select(copy.id);
  }

  nudge(dx: number, dz: number) {
    const e = this.editable();
    if (!e) return;
    const step = this.snap || 0.5;
    this.update({ position: [fix(e.position[0] + dx * step), e.position[1], fix(e.position[2] + dz * step)] }, "Nudge", "nudge");
  }

  rotate(degrees: number) {
    if (this.tool === "place") {
      this.placeYaw = (this.placeYaw + degrees + 360) % 360;
      this.notify(`Placement heading ${this.placeYaw}°`);
      return;
    }
    const e = this.editable();
    if (e) this.update({ rotation: [e.rotation[0], (e.rotation[1] + degrees + 360) % 360, e.rotation[2]] }, "Rotate", "rotate");
  }

  cancel() {
    if (this.tool !== "select") this.setTool("select");
    else this.select(null);
  }

  private syncOutline() {
    const e = this.selectedId ? this.store.get(this.selectedId) : null;
    if (!e) {
      this.outline.visible = false;
      return;
    }
    if (this.outlineKey !== e.prefab) {
      this.outline.children.forEach((c) => c instanceof THREE.LineSegments && c.geometry.dispose());
      this.outline.clear();
      this.outlineKey = e.prefab;
      const g = this.world.entities.geometry(e.prefab);
      if (g) {
        for (const part of [g.solid, g.tint, g.glow]) {
          if (!part?.attributes.position) continue;
          this.outline.add(new THREE.Mesh(part, this.haze));
          const edges = new THREE.LineSegments(new THREE.EdgesGeometry(part, 32), this.lines);
          edges.renderOrder = 30;
          this.outline.add(edges);
        }
      }
    }
    this.outline.visible = true;
    this.world.entities.applyTransform(this.outline, e);
    this.outline.scale.multiplyScalar(1.006);
  }

  private syncGhost() {
    const show = this.tool === "place" && !!this.placePrefab && !!this.cursor;
    this.ghost.visible = show;
    if (!show) return;
    if (this.ghostKey !== this.placePrefab) {
      this.ghostKey = this.placePrefab!;
      this.ghost.clear();
      const g = this.world.entities.geometry(this.placePrefab!);
      for (const part of [g?.solid, g?.tint, g?.glow]) if (part?.attributes.position) this.ghost.add(new THREE.Mesh(part, this.ghostMat));
    }
    const x = this.snapped(this.cursor!.x);
    const z = this.snapped(this.cursor!.z);
    const water = getPrefab(this.placePrefab!)?.anchor === "water";
    this.ghost.position.set(x, water ? 2.2 : this.world.terrain.heightAt(x, z), z);
    this.ghost.rotation.y = (this.placeYaw * Math.PI) / 180;
  }

  private syncRing() {
    const brushing = this.tool === "sculpt" || this.tool === "paint";
    const e = this.selectedId ? this.store.get(this.selectedId) : null;
    const c = brushing ? this.cursor : e ? new THREE.Vector3(e.position[0], 0, e.position[2]) : null;
    this.ring.visible = !!c;
    if (!c) return;
    const radius = brushing ? this.brush.radius : 2.4 * Math.max(e!.scale[0], e!.scale[2]);
    const pos = this.ring.geometry.attributes.position;
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const x = c.x + Math.cos(a) * radius;
      const z = c.z + Math.sin(a) * radius;
      pos.setXYZ(i, x, this.world.terrain.heightAt(x, z) + 0.25, z);
    }
    pos.needsUpdate = true;
  }

  private syncGrid(force: boolean) {
    this.grid.visible = this.showGrid;
    if (!this.showGrid) return;
    const cell = this.snap || 4;
    const step = cell < 2 ? 2 : cell;
    const cx = Math.round(this.target.x / step) * step;
    const cz = Math.round(this.target.z / step) * step;
    const key = `${cx},${cz},${step}`;
    if (key === this.gridKey && !force) return;
    this.gridKey = key;
    const n = 20;
    const pts: number[] = [];
    const h = (x: number, z: number) => this.world.terrain.heightAt(x, z) + 0.2;
    for (let i = -n; i <= n; i++) {
      for (let j = -n; j < n; j++) {
        const ax = cx + i * step, az = cz + j * step, bz = az + step;
        pts.push(ax, h(ax, az), az, ax, h(ax, bz), bz);
        const x0 = cx + j * step, x1 = x0 + step, z = cz + i * step;
        pts.push(x0, h(x0, z), z, x1, h(x1, z), z);
      }
    }
    this.grid.geometry.dispose();
    this.grid.geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  }

  /** Force the draped grid to follow new terrain. */
  invalidate() {
    this.gridKey = "";
    this.outlineKey = "";
    this.ghostKey = "";
  }

  frame(dt: number, input: Input) {
    const speed = this.dist * 0.75 * dt * (input.held("ShiftLeft") ? 2.5 : 1);
    const f = (input.held("KeyW") ? 1 : 0) - (input.held("KeyS") ? 1 : 0);
    const r = (input.held("KeyD") ? 1 : 0) - (input.held("KeyA") ? 1 : 0);
    if (f || r) this.pan(r * speed, f * speed);
    if (input.held("KeyQ")) this.yaw += dt * 1.4;
    if (input.held("KeyE")) this.yaw -= dt * 1.4;

    if (this.drag?.kind === "brush") {
      this.drag.timer -= dt;
      // fixed dab rate, independent of frame rate
      for (let i = 0; this.drag.timer <= 0 && i < 4; i++) {
        this.drag.timer += 0.07;
        this.dab();
      }
    }

    const ground = this.world.terrain.heightAt(this.target.x, this.target.z);
    this.target.y += (ground + 2 - this.target.y) * Math.min(1, dt * 4);
    const cp = Math.cos(this.pitch);
    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * cp * this.dist,
      this.target.y + Math.sin(this.pitch) * this.dist,
      this.target.z + Math.cos(this.yaw) * cp * this.dist,
    );
    this.camera.position.y = Math.max(this.camera.position.y, this.world.terrain.heightAt(this.camera.position.x, this.camera.position.z) + 2);
    this.camera.lookAt(this.target);
    this.syncOutline();
    this.syncGhost();
    this.syncRing();
    this.syncGrid(false);
  }

  dispose() {
    this.cleanup.forEach((f) => f());
  }
}
