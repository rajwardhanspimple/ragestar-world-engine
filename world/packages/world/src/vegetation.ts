/**
 * @purpose Chunked instanced forests and boulders plus a camera-following, wind-swayed grass field.
 */
import * as THREE from "three";
import { createNoise2D, createRng, distToPolyline, hashString, WATER_LEVEL, WORLD_SIZE } from "../../shared/src";
import type { Collider } from "../../engine/src";
import { createSolidMaterial } from "../../engine/src";
import { LANDMARKS, MESA, ROAD, RIVER, SPIRE, STREAM, TOWN } from "./layout";
import type { Terrain } from "./terrain";
import { getPrefab } from "./prefabs";

interface Plant {
  x: number;
  z: number;
  s: number;
  yaw: number;
  shade: number;
}

interface Chunk {
  mesh: THREE.InstancedMesh;
  plants: Plant[];
  type: string;
}

export class Forest {
  readonly group = new THREE.Group();
  private chunks: Chunk[] = [];
  private material = createSolidMaterial();
  private density = 1;

  constructor(private terrain: Terrain) {
    const rng = createRng(terrain.seed + "forest");
    const { fbm } = createNoise2D(hashString(terrain.seed + "biome"));
    const buckets = new Map<string, Plant[]>();
    const clearings = LANDMARKS.filter((l) => ["ruins", "grove", "stones", "farm", "falls", "vale"].includes(l.id));
    const tryPlant = (type: string, x: number, z: number, s: number) => {
      const key = `${type}|${Math.floor((x + 200) / 100)}|${Math.floor((z + 200) / 100)}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key)!.push({ x, z, s, yaw: rng() * Math.PI * 2, shade: 0.82 + rng() * 0.36 });
    };
    const blocked = (x: number, z: number, pad: number) =>
      distToPolyline(x, z, ROAD) < 8 + pad ||
      distToPolyline(x, z, RIVER) < 11 ||
      distToPolyline(x, z, STREAM) < 8 ||
      Math.hypot(x - TOWN.x, z - TOWN.z) < TOWN.r + 9 ||
      Math.hypot(x - SPIRE.x, z - SPIRE.z) < 21 ||
      clearings.some((c) => Math.hypot(x - c.x, z - c.z) < c.r * 0.9) ||
      // sight-line from the overlook to the Spire
      (z < 112 && z > -5 && Math.abs(x) < 17 + Math.max(0, 80 - z) * 0.12);

    let placed = 0;
    for (let n = 0; n < 14000 && placed < 2100; n++) {
      const x = (rng() - 0.5) * 390;
      const z = (rng() - 0.5) * 390;
      const forest = fbm(x * 0.022, z * 0.022, 3);
      if (forest < 0.5 && rng() > 0.045) continue;
      if (blocked(x, z, 0) || (terrain.heightAt(x, z) > 40 && Math.hypot(x - MESA.x, z - MESA.z) > 40)) continue;
      const kind = fbm(x * 0.016 + 50, z * 0.016 - 20, 2);
      const type = kind > 0.55 ? (rng() < 0.82 ? "oakGold" : "birchGold") : kind > 0.43 ? (rng() < 0.75 ? "oakEmerald" : "oakGold") : "pine";
      tryPlant(type, x, z, 0.75 + rng() * 0.75);
      placed++;
    }
    for (let n = 0, rocks = 0; n < 4000 && rocks < 320; n++) {
      const x = (rng() - 0.5) * 390;
      const z = (rng() - 0.5) * 390;
      const nearWater = distToPolyline(x, z, RIVER) < 14;
      if (!nearWater && rng() > 0.3) continue;
      if (distToPolyline(x, z, ROAD) < 6 || Math.hypot(x - TOWN.x, z - TOWN.z) < TOWN.r + 5) continue;
      tryPlant("boulder", x, z, 0.35 + rng() * (nearWater ? 0.6 : 1.3));
      rocks++;
    }
    for (let n = 0, b = 0; n < 5000 && b < 500; n++) {
      const x = (rng() - 0.5) * 340;
      const z = (rng() - 0.5) * 340;
      if (blocked(x, z, -3.5) && distToPolyline(x, z, ROAD) > 9) continue;
      if (distToPolyline(x, z, ROAD) < 6 || distToPolyline(x, z, RIVER) < 10 || Math.hypot(x - TOWN.x, z - TOWN.z) < TOWN.r + 3) continue;
      tryPlant("bush", x, z, 0.5 + rng() * 0.8);
      b++;
    }

    const geos = new Map<string, THREE.BufferGeometry>();
    buckets.forEach((plants, key) => {
      const type = key.split("|")[0];
      if (!geos.has(type)) geos.set(type, getPrefab(type)!.geometry().solid);
      const mesh = new THREE.InstancedMesh(geos.get(type)!, this.material, plants.length);
      mesh.castShadow = type !== "bush";
      mesh.receiveShadow = true;
      this.chunks.push({ mesh, plants, type });
      this.group.add(mesh);
    });
    this.refresh();
  }

  /** Re-seat every plant on the terrain (after brush edits). */
  refresh() {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    for (const chunk of this.chunks) {
      chunk.plants.forEach((p, i) => {
        const y = this.terrain.heightAt(p.x, p.z);
        const hidden = this.terrain.paintAt(p.x, p.z) >= 3 || y < WATER_LEVEL + 0.4;
        dummy.position.set(p.x, y - 0.15, p.z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.setScalar(hidden ? 0 : p.s);
        dummy.updateMatrix();
        chunk.mesh.setMatrixAt(i, dummy.matrix);
        chunk.mesh.setColorAt(i, color.setScalar(p.shade));
      });
      chunk.mesh.instanceMatrix.needsUpdate = true;
      if (chunk.mesh.instanceColor) chunk.mesh.instanceColor.needsUpdate = true;
      chunk.mesh.computeBoundingSphere();
    }
    this.setDensity(this.density);
  }

  setDensity(d: number) {
    this.density = d;
    for (const c of this.chunks) c.mesh.count = Math.ceil(c.plants.length * d);
  }

  colliders(): Collider[] {
    const out: Collider[] = [];
    for (const c of this.chunks) {
      if (c.type === "bush") continue;
      for (const p of c.plants.slice(0, c.mesh.count)) {
        out.push({ kind: "circle", x: p.x, z: p.z, r: (c.type === "boulder" ? 1.1 : 0.45) * p.s });
      }
    }
    return out;
  }

  get count() {
    return this.chunks.reduce((n, c) => n + c.mesh.count, 0);
  }

  dispose() {
    new Set(this.chunks.map((c) => c.mesh.geometry)).forEach((g) => g.dispose());
    this.chunks.forEach((c) => c.mesh.dispose());
    this.material.dispose();
  }
}

const PATCH = 96;

export class GrassField {
  readonly mesh: THREE.Mesh;
  readonly uniforms = {
    time: { value: 0 },
    center: { value: new THREE.Vector2() },
    map: { value: null as THREE.Texture | null },
    light: { value: new THREE.Color() },
    ambient: { value: new THREE.Color() },
    fogColor: { value: new THREE.Color() },
    fogDensity: { value: 0 },
    player: { value: new THREE.Vector3(0, -99, 0) },
  };
  private max = 80000;

  constructor(map: THREE.Texture) {
    this.uniforms.map.value = map;
    const geo = new THREE.InstancedBufferGeometry();
    const pos: number[] = [];
    // tuft of three tapered blades
    for (let b = 0; b < 3; b++) {
      const a = (b / 3) * Math.PI * 2 + 0.4;
      const ox = Math.cos(a) * 0.14;
      const oz = Math.sin(a) * 0.14;
      const wx = Math.cos(a + 1.57) * 0.055;
      const wz = Math.sin(a + 1.57) * 0.055;
      pos.push(ox - wx, 0, oz - wz, ox + wx, 0, oz + wz, ox * 2.3, 0.55 + b * 0.09, oz * 2.3);
    }
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    const rng = createRng("grass");
    const off = new Float32Array(this.max * 4);
    for (let i = 0; i < this.max; i++) off.set([rng() * PATCH, rng() * PATCH, rng(), rng()], i * 4);
    geo.setAttribute("offset", new THREE.InstancedBufferAttribute(off, 4));
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: this.uniforms,
      vertexShader: `
        attribute vec4 offset; uniform float time, fogDensity; uniform vec2 center; uniform sampler2D map; uniform vec3 player;
        varying vec3 vColor; varying float vFog; varying float vTip;
        void main(){
          vec2 w = mod(offset.xy - center + ${(PATCH / 2).toFixed(1)}, ${PATCH.toFixed(1)}) + center - ${(PATCH / 2).toFixed(1)};
          vec2 uv = (w + ${(WORLD_SIZE / 2).toFixed(1)}) / ${WORLD_SIZE.toFixed(1)} * ${(256 / 257).toFixed(6)} + ${(0.5 / 257).toFixed(6)};
          vec4 d = texture2D(map, uv);
          float dist = length(w - center);
          float s = d.g * step(offset.z, d.g) * smoothstep(${(PATCH / 2).toFixed(1)}, ${(PATCH * 0.3).toFixed(1)}, dist) * (0.6 + offset.w*0.9);
          float c = cos(offset.z*6.28), sn = sin(offset.z*6.28);
          vec3 p = vec3(position.x*c - position.z*sn, position.y, position.x*sn + position.z*c) * s;
          float tip = position.y;
          float gust = sin(time*1.7 + w.x*0.21 + w.y*0.13) + 0.5*sin(time*3.1 + w.x*0.7);
          p.x += gust * 0.17 * tip * s; p.z += gust * 0.08 * tip * s;
          vec2 away = w - player.xz; float pd = length(away);
          if(pd < 1.4) p.xz += normalize(away+0.001) * (1.4-pd) * tip * 0.6;
          vec3 world = vec3(w.x, d.r - 0.03, w.y) + p;
          vec3 green = mix(vec3(0.075,0.16,0.022), vec3(0.17,0.25,0.028), offset.w);
          vec3 gold = mix(vec3(0.42,0.25,0.028), vec3(0.62,0.42,0.065), offset.w);
          vec3 base = mix(green, gold, d.b);
          vTip = clamp(tip*1.6, 0.0, 1.0);
          vColor = base * (0.65 + vTip*1.15);
          if(fract(offset.w*37.0) > 0.975 && tip > 0.5) vColor = fract(offset.z*13.0) > 0.5 ? vec3(0.9,0.82,0.65) : vec3(0.55,0.22,0.6);
          vec4 mv = viewMatrix * vec4(world,1.0);
          vFog = 1.0 - exp(-pow(fogDensity * -mv.z, 2.0));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 light, ambient, fogColor; varying vec3 vColor; varying float vFog; varying float vTip;
        void main(){
          vec3 c = vColor * (ambient + light * (0.3 + vTip*0.35));
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, vFog);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
  }

  setCount(n: number) {
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.min(n, this.max);
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
