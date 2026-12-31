/**
 * @purpose Vertex-coloured geometry builder and shared PBR-like materials with procedural surface grain.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export interface Xform {
  p?: [number, number, number];
  r?: [number, number, number];
  s?: [number, number, number] | number;
}

const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const v = new THREE.Vector3();
const s = new THREE.Vector3();

export class GeoBuilder {
  private parts: THREE.BufferGeometry[] = [];

  add(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, t: Xform = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    geo.dispose();
    for (const name of Object.keys(g.attributes)) {
      if (name !== "position" && name !== "normal") g.deleteAttribute(name);
    }
    const c = new THREE.Color(color);
    const n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    if (typeof t.s === "number") s.setScalar(t.s);
    else s.set(...(t.s ?? [1, 1, 1]));
    q.setFromEuler(e.set(...(t.r ?? [0, 0, 0])));
    m.compose(v.set(...(t.p ?? [0, 0, 0])), q, s);
    g.applyMatrix4(m);
    this.parts.push(g);
    return this;
  }

  box(w: number, h: number, d: number, color: THREE.ColorRepresentation, p: Xform["p"], r?: Xform["r"]) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, { p, r });
  }

  cyl(rTop: number, rBottom: number, h: number, color: THREE.ColorRepresentation, p: Xform["p"], seg = 10, r?: Xform["r"]) {
    return this.add(new THREE.CylinderGeometry(rTop, rBottom, h, seg), color, { p, r });
  }

  cone(rad: number, h: number, color: THREE.ColorRepresentation, p: Xform["p"], seg = 10, r?: Xform["r"]) {
    return this.add(new THREE.ConeGeometry(rad, h, seg), color, { p, r });
  }

  /** Faceted icosphere "blob" used for foliage and rocks. */
  blob(rad: number, color: THREE.ColorRepresentation, p: Xform["p"], sc: Xform["s"] = 1, detail = 0, r?: Xform["r"]) {
    const g = new THREE.IcosahedronGeometry(rad, detail);
    g.computeVertexNormals();
    return this.add(g, color, { p, s: sc, r });
  }

  get empty() {
    return this.parts.length === 0;
  }

  build(): THREE.BufferGeometry {
    const merged = this.parts.length ? mergeGeometries(this.parts, false)! : new THREE.BufferGeometry();
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    return merged;
  }
}

/** Bake simple directional shading into vertex colours so unlit glow shapes keep their facets. */
export function bakeFacets(geo: THREE.BufferGeometry) {
  const n = geo.attributes.normal;
  const c = geo.attributes.color;
  for (let i = 0; i < c.count; i++) {
    const k = 0.62 + 0.38 * Math.max(-0.6, n.getX(i) * 0.55 + n.getY(i) * 0.55 + n.getZ(i) * 0.62);
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
  }
  return geo;
}

/** Adds world-space mottling so flat colours read like weathered stone, bark and soil. */
export function addGrain(material: THREE.Material, strength = 0.16, scale = 1.7) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGrainPos;")
      .replace(
        "#include <worldpos_vertex>",
        `#include <worldpos_vertex>
        vec4 grainP = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          grainP = instanceMatrix * grainP;
        #endif
        vGrainPos = (modelMatrix * grainP).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vGrainPos;
        float gHash(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        float gNoise(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);
          return mix(mix(mix(gHash(i),gHash(i+vec3(1,0,0)),f.x),mix(gHash(i+vec3(0,1,0)),gHash(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(gHash(i+vec3(0,0,1)),gHash(i+vec3(1,0,1)),f.x),mix(gHash(i+vec3(0,1,1)),gHash(i+vec3(1,1,1)),f.x),f.y),f.z); }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float grain = gNoise(vGrainPos*${scale.toFixed(2)})*0.65 + gNoise(vGrainPos*${(scale * 4).toFixed(2)})*0.35;
        diffuseColor.rgb *= 1.0 + (grain-0.5)*${(strength * 2).toFixed(3)};`,
      );
  };
  material.customProgramCacheKey = () => `grain-${strength}-${scale}`;
  return material;
}

export function createSolidMaterial() {
  return addGrain(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.03 }));
}

/** Over-bright unlit material so bloom picks up lamps, crystals and shards. */
export function createGlowMaterial(intensity = 2.2) {
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  mat.color.setScalar(intensity);
  return mat;
}
