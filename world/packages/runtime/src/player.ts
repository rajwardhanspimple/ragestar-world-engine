/**
 * @purpose Third-person character controller, hero model, procedural animation and chase camera.
 */
import * as THREE from "three";
import { clamp, WATER_LEVEL } from "../../shared/src";
import { createGlowMaterial, createSolidMaterial, GeoBuilder } from "../../engine/src";
import type { Input } from "../../engine/src";
import type { GameWorld } from "../../world/src";

function part(build: (b: GeoBuilder) => void, material: THREE.Material) {
  const b = new GeoBuilder();
  build(b);
  const m = new THREE.Mesh(b.build(), material);
  m.castShadow = true;
  return m;
}

export class Player {
  readonly root = new THREE.Group();
  readonly position = new THREE.Vector3();
  camYaw = 0;
  camPitch = 0.22;
  camDist = 9;
  heading = Math.PI;
  vy = 0;
  grounded = true;
  dashTime = 0;
  attackTime = 0;
  hp = 100;
  stamina = 100;
  mana = 100;
  speed = 0;
  private walkPhase = 0;
  private legs: THREE.Group[] = [];
  private arms: THREE.Group[] = [];
  private cape: THREE.Group;
  private dashDir = new THREE.Vector2();
  private smoothTarget = new THREE.Vector3();

  constructor(private world: GameWorld) {
    const mat = createSolidMaterial();
    const glow = createGlowMaterial(2.2);
    const torso = part((b) => {
      b.cyl(0.27, 0.34, 0.75, "#1f4e6e", [0, 1.22, 0], 10);
      b.cyl(0.36, 0.36, 0.12, "#d8a63a", [0, 0.9, 0], 10);
      b.cyl(0.34, 0.42, 0.3, "#173a52", [0, 0.72, 0], 10);
      b.box(0.34, 0.4, 0.1, "#cfa448", [0, 1.32, 0.27]);
      b.add(new THREE.SphereGeometry(0.25, 14, 12), "#e0ac86", { p: [0, 1.87, 0] });
      b.add(new THREE.SphereGeometry(0.29, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), "#6b3b1c", { p: [0, 1.9, -0.03], r: [-0.3, 0, 0] });
      b.box(0.34, 0.3, 0.2, "#6b3b1c", [0, 1.73, -0.19]);
      for (const x of [-0.09, 0.09]) b.box(0.045, 0.05, 0.03, "#1b120c", [x, 1.88, 0.24]);
      for (const x of [-0.38, 0.38]) b.blob(0.17, "#d8a63a", [x, 1.52, 0], [1.1, 0.8, 1.1], 1);
    }, mat);
    for (const x of [-0.17, 0.17]) {
      const hip = new THREE.Group();
      hip.position.set(x, 0.78, 0);
      hip.add(part((b) => {
        b.cyl(0.13, 0.1, 0.62, "#3a2b22", [0, -0.31, 0], 8);
        b.box(0.24, 0.18, 0.36, "#22170f", [0, -0.68, 0.05]);
      }, mat));
      this.legs.push(hip);
    }
    for (const x of [-0.43, 0.43]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(x, 1.5, 0);
      shoulder.add(part((b) => {
        b.cyl(0.1, 0.08, 0.62, "#1f4e6e", [0, -0.3, 0], 8);
        b.blob(0.1, "#e0ac86", [0, -0.66, 0], 1, 1);
      }, mat));
      this.arms.push(shoulder);
    }
    const sword = new THREE.Group();
    sword.position.set(0, -0.66, 0.05);
    sword.rotation.x = 1.25;
    sword.add(
      part((b) => {
        b.box(0.36, 0.07, 0.11, "#d8a63a", [0, 0.1, 0]);
        b.cyl(0.04, 0.04, 0.24, "#3a2418", [0, -0.04, 0], 6);
      }, mat),
      part((b) => {
        b.box(0.09, 1.05, 0.03, "#ffdf8a", [0, 0.66, 0]);
        b.cone(0.063, 0.2, "#ffdf8a", [0, 1.27, 0], 4);
      }, glow),
    );
    this.arms[1].add(sword);
    this.cape = new THREE.Group();
    this.cape.position.set(0, 1.55, -0.27);
    this.cape.add(part((b) => {
      const g = new THREE.CylinderGeometry(0.33, 0.62, 1.15, 10, 1, true, Math.PI * 0.62, Math.PI * 0.76);
      b.add(g, "#9a2236", { p: [0, -0.56, 0.24] });
      b.box(0.68, 0.09, 0.14, "#d8a63a", [0, 0, -0.02]);
    }, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 })));
    this.root.add(torso, ...this.legs, ...this.arms, this.cape);
  }

  teleport(x: number, z: number, heading = Math.PI) {
    // never spawn inside a building or prop
    for (let i = 0; i < 4; i++) [x, z] = this.world.collision.resolve(x + 0.001, z + 0.001, 0.6);
    this.position.set(x, this.world.walkHeight(x, z), z);
    this.vy = 0;
    this.heading = heading;
    this.camYaw = heading - Math.PI;
    this.smoothTarget.copy(this.position).y += 2;
    this.root.position.copy(this.position);
    this.root.rotation.y = heading;
  }

  dash(): boolean {
    if (this.stamina < 25 || this.dashTime > 0) return false;
    this.stamina -= 25;
    this.dashTime = 0.22;
    this.dashDir.set(Math.sin(this.heading), Math.cos(this.heading));
    return true;
  }

  /** Returns distance walked and whether a jump started. */
  update(dt: number, elapsed: number, input: Input, controllable: boolean) {
    this.camYaw -= input.lookX * 0.0042;
    this.camPitch = clamp(this.camPitch + input.lookY * 0.0032, -0.35, 1.25);
    this.camDist = clamp(this.camDist + input.wheel * 0.9, 3.5, 22);
    if (input.held("ArrowLeft")) this.camYaw += dt * 2;
    if (input.held("ArrowRight")) this.camYaw -= dt * 2;

    let fwd = 0;
    let side = 0;
    if (controllable) {
      fwd = (input.held("KeyW") || input.held("ArrowUp") ? 1 : 0) - (input.held("KeyS") || input.held("ArrowDown") ? 1 : 0) - input.stickY;
      side = (input.held("KeyD") ? 1 : 0) - (input.held("KeyA") ? 1 : 0) + input.stickX;
    }
    const mag = Math.min(1, Math.hypot(fwd, side));
    const sprinting = mag > 0 && (input.held("ShiftLeft") || input.held("ShiftRight")) && this.stamina > 1;
    const wading = this.position.y < WATER_LEVEL - 0.1;
    let speed = (sprinting ? 11.5 : 6.2) * (wading ? 0.55 : 1);
    if (sprinting) this.stamina = Math.max(0, this.stamina - 16 * dt);
    else this.stamina = Math.min(100, this.stamina + 22 * dt);

    let dx = 0;
    let dz = 0;
    if (mag > 0) {
      const sin = Math.sin(this.camYaw);
      const cos = Math.cos(this.camYaw);
      const mx = -sin * fwd + cos * side;
      const mz = -cos * fwd - sin * side;
      const len = Math.hypot(mx, mz) || 1;
      dx = (mx / len) * speed * mag * dt;
      dz = (mz / len) * speed * mag * dt;
      const want = Math.atan2(mx, mz);
      let diff = want - this.heading;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.heading += diff * Math.min(1, dt * 14);
    }
    if (this.dashTime > 0) {
      this.dashTime -= dt;
      dx = this.dashDir.x * 30 * dt;
      dz = this.dashDir.y * 30 * dt;
      speed = 30;
    }

    // Move in small steps so dashing can't tunnel through walls.
    const before = this.position.clone();
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.3));
    for (let i = 0; i < steps; i++) {
      let [nx, nz] = this.world.collision.resolve(this.position.x + dx / steps, this.position.z + dz / steps, 0.45);
      [nx, nz] = this.world.inBounds(nx, nz);
      const ground = this.world.walkHeight(nx, nz, this.position.y);
      const run = Math.hypot(nx - this.position.x, nz - this.position.z);
      // refuse to climb cliffs
      if (run > 1e-4 && ground > this.position.y + 0.35 && (ground - this.world.walkHeight(this.position.x, this.position.z, this.position.y)) / run > 1.5) break;
      this.position.x = nx;
      this.position.z = nz;
    }

    let jumped = false;
    if (controllable && this.grounded && input.consume("Space")) {
      this.vy = 8.4;
      this.grounded = false;
      jumped = true;
    }
    const floor = this.world.walkHeight(this.position.x, this.position.z, this.position.y);
    this.vy -= 22 * dt;
    this.position.y += this.vy * dt;
    if (this.position.y <= floor || (this.grounded && this.vy <= 0 && this.position.y - floor < 0.6)) {
      this.position.y = floor;
      this.vy = 0;
      this.grounded = true;
    } else this.grounded = false;

    const walked = Math.hypot(this.position.x - before.x, this.position.z - before.z);
    this.speed = walked / Math.max(dt, 1e-4);
    this.animate(dt, elapsed);
    return { walked, jumped };
  }

  private animate(dt: number, elapsed: number) {
    const moving = this.speed > 0.5;
    this.walkPhase += dt * Math.min(this.speed, 11) * 1.45;
    const swing = moving ? Math.sin(this.walkPhase) * Math.min(1, this.speed / 7) : 0;
    this.legs[0].rotation.x = this.grounded ? swing * 0.85 : -0.5;
    this.legs[1].rotation.x = this.grounded ? -swing * 0.85 : 0.35;
    this.arms[0].rotation.x = -swing * 0.7;
    if (this.attackTime > 0) {
      this.attackTime -= dt;
      const t = 1 - this.attackTime / 0.34;
      this.arms[1].rotation.x = -2.7 + t * 2.9;
      this.arms[1].rotation.z = 0.5 - t * 1.1;
    } else {
      this.arms[1].rotation.x = swing * 0.5 - 0.15;
      this.arms[1].rotation.z = 0.08;
    }
    this.cape.rotation.x = Math.min(1.1, this.speed * 0.085) + Math.sin(elapsed * 3) * 0.05 + 0.06;
    this.root.position.copy(this.position);
    if (moving && this.grounded) this.root.position.y += Math.abs(Math.cos(this.walkPhase)) * 0.06;
    this.root.rotation.y = this.heading;
    this.root.rotation.x = this.dashTime > 0 ? 0.35 : 0;
  }

  updateCamera(camera: THREE.PerspectiveCamera, dt: number) {
    const target = this.position.clone();
    target.y += 2.15;
    this.smoothTarget.lerp(target, Math.min(1, dt * 16));
    const cp = Math.cos(this.camPitch);
    const offset = new THREE.Vector3(Math.sin(this.camYaw) * cp, Math.sin(this.camPitch), Math.cos(this.camYaw) * cp);
    // pull in before the camera enters a hillside
    let dist = this.camDist;
    for (let d = 1.5; d <= this.camDist; d += 0.5) {
      const x = this.smoothTarget.x + offset.x * d;
      const z = this.smoothTarget.z + offset.z * d;
      const ground = this.world.terrain.heightAt(x, z);
      const y = this.smoothTarget.y + offset.y * d;
      if (y < ground + 0.4 || (y < ground + 6.5 && this.world.collision.insideBox(x, z))) {
        dist = Math.max(2, d - 0.5);
        break;
      }
    }
    camera.position.copy(this.smoothTarget).addScaledVector(offset, dist);
    camera.position.y = Math.max(camera.position.y, this.world.terrain.heightAt(camera.position.x, camera.position.z) + 0.5);
    camera.lookAt(this.smoothTarget.x, this.smoothTarget.y + 0.35, this.smoothTarget.z);
  }
}
