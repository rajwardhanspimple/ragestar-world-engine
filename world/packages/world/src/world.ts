/**
 * @purpose Composes terrain, scenery, vegetation, entities, sky and ambience into one live 3D world.
 */
import * as THREE from "three";
import { clamp, distToPolyline, WORLD_LIMIT } from "../../shared/src";
import type { SceneChange, SceneStore } from "../../shared/src";
import { Atmosphere, BirdFlock, CollisionGrid, createWaterUniforms, ParticleField } from "../../engine/src";
import type { QualitySettings } from "../../engine/src";
import { FALL, RIVER, STREAM } from "./layout";
import { Terrain } from "./terrain";
import { createMountains, createWaters, Road } from "./scenery";
import { Forest, GrassField } from "./vegetation";
import { EntityRenderer } from "./entityRenderer";

export class GameWorld {
  readonly scene = new THREE.Scene();
  readonly atmosphere: Atmosphere;
  readonly collision = new CollisionGrid();
  terrain!: Terrain;
  entities!: EntityRenderer;
  forest!: Forest;
  grass!: GrassField;
  private road!: Road;
  private root = new THREE.Group();
  private water = createWaterUniforms();
  private pollen = new ParticleField({ count: 900, box: [70, 18, 70], size: 0.14, color: "#ffd27a", velocity: [0.35, 0.05, 0.12], wobble: 0.8, twinkle: 0.4 });
  private fireflies = new ParticleField({ count: 420, box: [80, 7, 80], size: 0.3, color: "#c8ff6a", velocity: [0.04, 0, 0.02], wobble: 1.6, twinkle: 1 });
  private rain = new ParticleField({ count: 5000, box: [60, 30, 60], size: 0.13, color: "#8fa9cc", velocity: [2, -26, 0.5], wobble: 0, twinkle: 0, streak: 0.9 });
  private spray = new ParticleField({ count: 160, box: [9, 6, 9], size: 0.6, color: "#6f8f98", velocity: [0, 1.4, 0], wobble: 1.2, twinkle: 0.6 });
  private birds = new BirdFlock();
  private quality!: QualitySettings;
  private unsubscribe: () => void;
  private staleScatter = false;

  constructor(readonly store: SceneStore) {
    this.atmosphere = new Atmosphere(this.scene);
    this.scene.add(this.root, this.pollen.points, this.fireflies.points, this.rain.points, this.spray.points, this.birds.mesh);
    this.build();
    this.unsubscribe = store.subscribe((c) => this.onChange(c));
  }

  private build() {
    const seed = this.store.doc.seed;
    this.terrain = new Terrain(seed);
    this.terrain.setEdits(this.store.doc.terrain);
    this.road = new Road(this.terrain);
    this.forest = new Forest(this.terrain);
    this.grass = new GrassField(this.terrain.dataTexture);
    this.entities = new EntityRenderer(this.terrain);
    this.entities.sync(this.store.doc.entities);
    this.root.add(this.terrain.mesh, this.road.group, createWaters(this.terrain, this.water), createMountains(seed), this.forest.group, this.grass.mesh, this.entities.group);
    if (this.quality) this.setQuality(this.quality);
    this.rebuildCollision();
  }

  private teardown() {
    this.terrain.dispose();
    this.forest.dispose();
    this.grass.dispose();
    this.entities.dispose();
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: THREE.Material) => m.dispose());
      }
    });
    this.root.clear();
  }

  private onChange(c: SceneChange) {
    if (c.type === "reset") {
      if (this.store.doc.seed !== this.terrain.seed) {
        this.teardown();
        this.build();
      } else {
        this.terrain.setEdits(this.store.doc.terrain);
        this.reseat();
        this.entities.sync(this.store.doc.entities);
        this.rebuildCollision();
      }
    } else if (c.type === "entities") {
      this.entities.sync(this.store.doc.entities, c.ids);
      this.staleScatter = true;
    } else if (c.type === "terrain") {
      this.terrain.refresh(c.indices);
      this.reseat();
      this.rebuildCollision();
    }
  }

  /** Re-drape everything that sits on the ground. Called after brush strokes. */
  reseat() {
    this.road.rebuild();
    this.forest.refresh();
    this.entities.sync(this.store.doc.entities);
  }

  rebuildCollision() {
    this.collision.clear();
    this.forest.colliders().forEach((c) => this.collision.add(c));
    this.entities.colliders().forEach((c) => this.collision.add(c));
    this.staleScatter = false;
  }

  /** Collision is rebuilt lazily before play. */
  prepareForPlay() {
    if (this.staleScatter) this.rebuildCollision();
  }

  setQuality(q: QualitySettings) {
    this.quality = q;
    this.forest.setDensity(q.treeDensity);
    this.grass.setCount(q.grass);
    this.atmosphere.setShadowResolution(q.shadows);
    this.rebuildCollision();
  }

  /** Surface the player stands on. */
  walkHeight(x: number, z: number, currentY = Infinity) {
    const ground = this.terrain.heightAt(x, z);
    const deck = this.entities.deckAt(x, z);
    return deck !== null && currentY > deck - 1.6 ? Math.max(ground, deck) : ground;
  }

  inBounds(x: number, z: number): [number, number] {
    return [clamp(x, -WORLD_LIMIT, WORLD_LIMIT), clamp(z, -WORLD_LIMIT, WORLD_LIMIT)];
  }

  waterProximity(x: number, z: number) {
    const d = Math.min(distToPolyline(x, z, RIVER), distToPolyline(x, z, STREAM), Math.hypot(x - FALL.bottom[0], z - FALL.bottom[1]) * 0.5);
    return clamp(1 - (d - 8) / 30, 0, 1);
  }

  /** `env` lets the runtime advance its own clock without mutating the scene document. */
  update(dt: number, elapsed: number, camera: THREE.Camera, focus: THREE.Vector3, playerPos?: THREE.Vector3, env = this.store.doc.env) {
    const atm = this.atmosphere;
    atm.update(env, dt, elapsed, focus, camera);

    this.water.time.value = elapsed;
    this.water.sunDir.value.copy(atm.sunDir);
    this.water.sunColor.value.copy(atm.sunColor);
    this.water.skyColor.value.copy(atm.horizon);
    this.water.light.value = 1 - atm.night * 0.75;

    const g = this.grass.uniforms;
    g.time.value = elapsed;
    // sub-pixel blades alias into noise from high editor views
    this.grass.mesh.visible = camera.position.y - this.terrain.heightAt(camera.position.x, camera.position.z) < 34;
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    g.center.value.set(focus.x + fwd.x * 22, focus.z + fwd.z * 22);
    g.light.value.copy(atm.sun.color).multiplyScalar(atm.sun.intensity * 0.62);
    g.ambient.value.copy(atm.hemi.color).multiplyScalar(atm.hemi.intensity * 0.62);
    g.fogColor.value.copy(atm.fog.color).convertLinearToSRGB();
    g.fogDensity.value = atm.fog.density;
    g.player.value.copy(playerPos ?? new THREE.Vector3(0, -99, 0));

    const density = this.quality?.particles ?? 1;
    const c = new THREE.Vector3().copy(camera.position);
    this.pollen.update(elapsed, c, (1 - atm.night) * (1 - atm.rain) * 0.75, density);
    this.fireflies.update(elapsed, new THREE.Vector3(c.x, this.terrain.heightAt(c.x, c.z) + 3, c.z), Math.min(1, atm.night * 1.4) * (1 - atm.rain), density);
    this.rain.update(elapsed, c, atm.rain * 0.8, density);
    this.spray.update(elapsed, new THREE.Vector3(FALL.bottom[0] + 1, 4, FALL.bottom[1] - 1), 0.55 * (1 - atm.night * 0.6), density);
    this.birds.update(elapsed, atm.night);

    this.entities.actors.forEach((a) => {
      const body = a.children[0];
      if (a.userData.prefab === "shard") {
        body.rotation.y = elapsed * 1.6 + a.position.x;
        body.position.y = Math.sin(elapsed * 2 + a.position.z) * 0.18;
      } else if (a.userData.prefab === "wraith") {
        body.position.y = 0.3 + Math.sin(elapsed * 2.2 + a.position.x) * 0.22;
      } else {
        body.scale.y = 1 + Math.sin(elapsed * 1.8 + a.position.x) * 0.012;
      }
    });
  }

  dispose() {
    this.unsubscribe();
    this.teardown();
  }
}
