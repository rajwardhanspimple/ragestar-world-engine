/**
 * @purpose Wraith AI (roam → chase → attack → respawn) running on the engine ECS.
 */
import * as THREE from "three";
import { World } from "../../engine/src";
import type { GameWorld } from "../../world/src";

export interface Components {
  ref: string;
  home: THREE.Vector2;
  pos: THREE.Vector2;
  goal: THREE.Vector2;
  hp: number;
  cooldown: number;
  dead: number;
  stagger: number;
  bar: THREE.Sprite;
}

export const WRAITH_HP = 60;

export class WraithSystem {
  readonly ecs = new World<Components>();
  readonly bars = new THREE.Group();

  constructor(private world: GameWorld) {}

  /** Spawn one ECS actor per wraith entity in the scene. */
  reset() {
    this.ecs.clear();
    this.bars.children.forEach((c) => (c as THREE.Sprite).material.dispose());
    this.bars.clear();
    for (const e of this.world.store.doc.entities) {
      if (e.prefab !== "wraith" || !e.visible) continue;
      const bar = new THREE.Sprite(new THREE.SpriteMaterial({ color: "#d9465c", depthTest: false }));
      bar.center.set(0.5, 0.5);
      bar.visible = false;
      bar.renderOrder = 19;
      this.bars.add(bar);
      const home = new THREE.Vector2(e.position[0], e.position[2]);
      this.ecs.spawn({ ref: e.id, home, pos: home.clone(), goal: home.clone(), hp: WRAITH_HP, cooldown: 1, dead: 0, stagger: 0, bar });
    }
  }

  /** Returns total damage dealt to the player this frame. */
  update(dt: number, player: THREE.Vector3, playerAlive: boolean, night: number): number {
    let damage = 0;
    for (const w of this.ecs.query("ref", "pos", "home", "goal", "hp", "cooldown", "dead", "stagger", "bar")) {
      const record = this.ecs.get(w.id)!;
      const obj = this.world.entities.actors.get(w.ref);
      if (!obj) continue;
      if (w.dead > 0) {
        record.dead = w.dead - dt;
        obj.visible = false;
        w.bar.visible = false;
        if (record.dead! <= 0) {
          record.dead = 0;
          record.hp = WRAITH_HP;
          w.pos.copy(w.home);
        }
        continue;
      }
      obj.visible = true;
      record.cooldown = Math.max(0, w.cooldown - dt);
      record.stagger = Math.max(0, w.stagger - dt);
      const toPlayer = Math.hypot(player.x - w.pos.x, player.z - w.pos.y);
      const leashed = w.pos.distanceTo(w.home) > 34;
      const chasing = playerAlive && !leashed && toPlayer < 13 + night * 5;
      let speed = 1.3;
      if (chasing) {
        w.goal.set(player.x, player.z);
        speed = 3.6 + night;
        if (toPlayer < 2.1) {
          speed = 0;
          if (record.cooldown === 0 && record.stagger === 0) {
            damage += 9;
            record.cooldown = 1.6;
          }
        }
      } else if (leashed || w.pos.distanceTo(w.goal) < 0.6 || Math.random() < dt * 0.08) {
        w.goal.set(w.home.x + (Math.random() - 0.5) * 14, w.home.y + (Math.random() - 0.5) * 14);
        if (leashed) speed = 4;
      }
      if (record.stagger === 0 && speed > 0) {
        const dir = w.goal.clone().sub(w.pos);
        const len = dir.length();
        if (len > 0.1) {
          w.pos.addScaledVector(dir.divideScalar(len), Math.min(len, speed * dt));
          const [x, z] = this.world.collision.resolve(w.pos.x, w.pos.y, 0.5);
          w.pos.set(x, z);
        }
      }
      const y = this.world.terrain.heightAt(w.pos.x, w.pos.y);
      obj.position.set(w.pos.x, y, w.pos.y);
      const face = chasing ? Math.atan2(player.x - w.pos.x, player.z - w.pos.y) : Math.atan2(w.goal.x - w.pos.x, w.goal.y - w.pos.y);
      obj.rotation.y = face;
      w.bar.visible = w.hp < WRAITH_HP || chasing;
      w.bar.position.set(w.pos.x, y + 3.6, w.pos.y);
      w.bar.scale.set(1.5 * Math.max(0.02, w.hp / WRAITH_HP), 0.14, 1);
    }
    return damage;
  }

  /** Damage every wraith within range (and arc, when a heading is given). */
  strike(from: THREE.Vector3, range: number, amount: number, heading: number | null, onHit: (at: THREE.Vector3, dmg: number, killed: boolean) => void) {
    for (const w of this.ecs.query("ref", "pos", "hp", "dead")) {
      if (w.dead > 0) continue;
      const dx = w.pos.x - from.x;
      const dz = w.pos.y - from.z;
      const d = Math.hypot(dx, dz);
      if (d > range) continue;
      if (heading !== null && d > 1.2) {
        const a = Math.atan2(dx, dz) - heading;
        if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > 1.15) continue;
      }
      const dmg = Math.round(amount * (0.85 + Math.random() * 0.3));
      const record = this.ecs.get(w.id)!;
      record.hp = w.hp - dmg;
      record.stagger = 0.3;
      if (d > 0.01) w.pos.addScaledVector(new THREE.Vector2(dx / d, dz / d), 0.7);
      const killed = record.hp! <= 0;
      if (killed) record.dead = 35;
      onHit(new THREE.Vector3(w.pos.x, this.world.terrain.heightAt(w.pos.x, w.pos.y), w.pos.y), dmg, killed);
    }
  }

  positions() {
    return this.ecs.query("pos", "dead").filter((w) => w.dead <= 0).map((w) => w.pos);
  }
}
