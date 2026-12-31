/**
 * @purpose Static landscape meshes: the radiant Gilded Road, river, waterfall and distant mountains.
 */
import * as THREE from "three";
import { createNoise2D, createRng, hashString, smoothstep, WATER_LEVEL, lerp } from "../../shared/src";
import type { Point2 } from "../../shared/src";
import { addGrain, createFallMaterial, createRiverMaterial } from "../../engine/src";
import type { WaterUniforms } from "../../engine/src";
import { BRIDGE, FALL, RIVER, ROAD, STREAM } from "./layout";
import type { Terrain } from "./terrain";

/** Ribbon across a polyline; `y` decides the height of each vertex. */
function ribbon(line: Point2[], half: number, across: number, y: (x: number, z: number) => number, skip?: (x: number, z: number) => boolean) {
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  let dist = 0;
  for (let i = 0; i < line.length; i++) {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / len;
    const nz = (b[0] - a[0]) / len;
    if (i) dist += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    for (let k = 0; k <= across; k++) {
      const o = (k / across - 0.5) * 2 * half;
      const x = line[i][0] + nx * o;
      const z = line[i][1] + nz * o;
      pos.push(x, y(x, z), z);
      uv.push(k / across, dist);
    }
    if (i && !(skip && skip(line[i][0], line[i][1]))) {
      const row = across + 1;
      for (let k = 0; k < across; k++) {
        const p = (i - 1) * row + k;
        const q = i * row + k;
        index.push(p, p + 1, q, p + 1, q + 1, q);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

function densify(line: Point2[], max = 1.6): Point2[] {
  const out: Point2[] = [];
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i];
    const [bx, bz] = line[i + 1];
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / max) || 1;
    for (let k = 0; k < n; k++) out.push([lerp(ax, bx, k / n), lerp(az, bz, k / n)]);
  }
  out.push(line[line.length - 1]);
  return out;
}

function cobbleTexture(seed: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const g = canvas.getContext("2d")!;
  const rng = createRng(seed + "cobble");
  g.fillStyle = "#8a672c";
  g.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    let x = row % 2 ? -18 : 0;
    while (x < 256) {
      const w = 28 + rng() * 22;
      const l = 56 + rng() * 26;
      g.fillStyle = `hsl(${38 + rng() * 9} ${55 + rng() * 25}% ${l}%)`;
      g.beginPath();
      g.roundRect(x + 2, row * 32 + 2, w - 3, 28, 8);
      g.fill();
      g.fillStyle = "rgba(255,244,200,0.28)";
      g.fillRect(x + 7, row * 32 + 4, w - 15, 3);
      x += w;
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export class Road {
  readonly group = new THREE.Group();
  private paving: THREE.Mesh;
  private edges: THREE.Mesh[];
  private line = densify(ROAD);

  constructor(private terrain: Terrain) {
    const tex = cobbleTexture(terrain.seed);
    tex.repeat.set(1, 1 / 6);
    const mat = new THREE.MeshStandardMaterial({
      map: tex, emissiveMap: tex, emissive: new THREE.Color("#ffb637"), emissiveIntensity: 0.22,
      roughness: 0.45, metalness: 0.15, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    this.paving = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    this.paving.receiveShadow = true;
    const edgeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffcf5e").multiplyScalar(1.7), polygonOffset: true, polygonOffsetFactor: -3 });
    this.edges = [new THREE.Mesh(new THREE.BufferGeometry(), edgeMat), new THREE.Mesh(new THREE.BufferGeometry(), edgeMat)];
    this.group.add(this.paving, ...this.edges);
    this.rebuild();
  }

  rebuild() {
    const onBridge = (x: number, z: number) => Math.abs(x) < 8 && Math.abs(z - BRIDGE.z) < 12.6;
    const y = (x: number, z: number) => this.terrain.heightAt(x, z) + 0.13;
    this.paving.geometry.dispose();
    this.paving.geometry = ribbon(this.line, 2.9, 6, y, onBridge);
    [-1, 1].forEach((side, i) => {
      const offset: Point2[] = this.line.map((p, j) => {
        const a = this.line[Math.max(0, j - 1)];
        const b = this.line[Math.min(this.line.length - 1, j + 1)];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [p[0] - ((b[1] - a[1]) / len) * 3.05 * side, p[1] + ((b[0] - a[0]) / len) * 3.05 * side];
      });
      this.edges[i].geometry.dispose();
      this.edges[i].geometry = ribbon(offset, 0.11, 1, (x, z) => y(x, z) + 0.04, onBridge);
    });
  }
}

export function createWaters(terrain: Terrain, uniforms: WaterUniforms) {
  const group = new THREE.Group();
  const river = new THREE.Mesh(ribbon(densify(RIVER, 3), 11, 4, () => WATER_LEVEL), createRiverMaterial(uniforms));
  const stream = new THREE.Mesh(ribbon(densify(STREAM, 3), 6.5, 3, () => WATER_LEVEL - 0.02), createRiverMaterial(uniforms));
  const pool = new THREE.Mesh(new THREE.CircleGeometry(10, 28).rotateX(-Math.PI / 2), createRiverMaterial(uniforms));
  pool.position.set(FALL.bottom[0], WATER_LEVEL - 0.05, FALL.bottom[1]);
  const fallLine = densify([FALL.top, FALL.bottom], 1);
  const geo = ribbon(fallLine, 3.6, 6, (x, z) => Math.max(WATER_LEVEL, terrain.heightAt(x, z) + 0.9));
  // remap uv.y: 1 at lip → 0 at pool
  const uv = geo.attributes.uv;
  const total = Math.hypot(FALL.top[0] - FALL.bottom[0], FALL.top[1] - FALL.bottom[1]);
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i) / total);
  const fall = new THREE.Mesh(geo, createFallMaterial(uniforms));
  river.renderOrder = stream.renderOrder = pool.renderOrder = 1;
  fall.renderOrder = 2;
  group.add(river, stream, pool, fall);
  return group;
}

export function createMountains(seed: string) {
  const { fbm } = createNoise2D(hashString(seed + "peaks"));
  const rings = 14;
  const segs = 220;
  const pos: number[] = [];
  const col: number[] = [];
  const index: number[] = [];
  const low = new THREE.Color("#3f5240");
  const rock = new THREE.Color("#6a6076");
  const snow = new THREE.Color("#f4ece6");
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    for (let s = 0; s <= segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const radius = 262 + t * 260;
      const cx = Math.cos(a);
      const cz = Math.sin(a);
      const ridge = 1 - Math.abs(fbm(cx * 5.5 + t * 1.7 + 20, cz * 5.5 + t * 1.3, 5) - 0.5) * 2.4;
      const envelope = Math.sin(Math.min(1, t * 1.15) * Math.PI);
      // keep a notch in the north-west so the setting sun has somewhere to go
      const notch = 1 - 0.4 * smoothstep(0.82, 0.99, cx * -0.45 + cz * -0.89);
      const y = -8 + envelope * Math.pow(Math.max(0, ridge), 1.8) * 118 * notch;
      pos.push(cx * radius, y, cz * radius);
      const c = low.clone().lerp(rock, smoothstep(10, 36, y)).lerp(snow, smoothstep(52, 66, y + fbm(cx * 40, cz * 40, 2) * 18));
      col.push(c.r, c.g, c.b);
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const p = r * (segs + 1) + s;
      const q = p + segs + 1;
      index.push(p, p + 1, q, p + 1, q + 1, q);
    }
  }
  let geo: THREE.BufferGeometry = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(index);
  geo = geo.toNonIndexed();
  geo.computeVertexNormals();
  const mat = addGrain(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), 0.12, 0.09);
  const mesh = new THREE.Mesh(geo, mat);
  // Lighter fog on peaks so they read as silhouettes rather than vanishing.
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    prev.call(mat, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <fog_fragment>",
      `float peakFog = 1.0 - exp(-pow(fogDensity*vFogDepth*0.34, 2.0));
       gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, clamp(peakFog + 0.12, 0.0, 0.92));`,
    );
  };
  mat.customProgramCacheKey = () => "peaks";
  return mesh;
}
