/**
 * @purpose Animated river and waterfall shaders with sky reflection, sun glint and foam.
 */
import * as THREE from "three";

const NOISE = `
float wh(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }
float wn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(wh(i),wh(i+vec2(1,0)),f.x), mix(wh(i+vec2(0,1)),wh(i+vec2(1,1)),f.x), f.y); }`;

export function createWaterUniforms() {
  return {
    time: { value: 0 },
    sunDir: { value: new THREE.Vector3(0, 1, 0) },
    sunColor: { value: new THREE.Color("#ffb65c") },
    skyColor: { value: new THREE.Color("#ffb063") },
    light: { value: 1 },
  };
}

export type WaterUniforms = ReturnType<typeof createWaterUniforms>;

function material(shared: WaterUniforms, fragment: string) {
  const mat = new THREE.ShaderMaterial({
    fog: true,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: { ...THREE.UniformsLib.fog, ...shared },
    vertexShader: `
      #include <fog_pars_vertex>
      varying vec2 vUv; varying vec3 vWorld;
      void main(){
        vUv = uv;
        vec4 w = modelMatrix*vec4(position,1.0); vWorld = w.xyz;
        vec4 mvPosition = viewMatrix*w;
        gl_Position = projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform float time, light; uniform vec3 sunDir, sunColor, skyColor;
      varying vec2 vUv; varying vec3 vWorld;
      #include <fog_pars_fragment>
      ${NOISE}
      void main(){
        ${fragment}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  // UniformsLib merge clones values; re-bind the shared objects so updates propagate.
  Object.assign(mat.uniforms, shared);
  return mat;
}

/** uv.x runs across the river (0..1), uv.y is distance along it in metres. */
export const createRiverMaterial = (u: WaterUniforms) =>
  material(
    u,
    `
    vec2 p = vWorld.xz*0.32;
    float a = wn(p + vec2(time*0.55, time*0.2)) + 0.5*wn(p*2.7 - vec2(time*0.3, time*0.8));
    float bx = wn(p + vec2(0.13,0) + vec2(time*0.55, time*0.2)) + 0.5*wn((p+vec2(0.13,0))*2.7 - vec2(time*0.3, time*0.8));
    float bz = wn(p + vec2(0,0.13) + vec2(time*0.55, time*0.2)) + 0.5*wn((p+vec2(0,0.13))*2.7 - vec2(time*0.3, time*0.8));
    vec3 n = normalize(vec3((a-bx)*1.3, 1.0, (a-bz)*1.3));
    vec3 v = normalize(cameraPosition - vWorld);
    float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    vec3 deep = vec3(0.012,0.12,0.14)*light;
    vec3 col = mix(deep, skyColor*0.85, clamp(0.12 + fres, 0.0, 1.0));
    float spec = pow(max(dot(reflect(-sunDir, n), v), 0.0), 120.0);
    col += sunColor*spec*3.0*light;
    float edge = smoothstep(0.34, 0.5, abs(vUv.x-0.5));
    float foam = edge * smoothstep(0.55, 0.85, wn(vec2(vUv.x*24.0, vUv.y*0.9 - time*1.4)));
    col = mix(col, vec3(0.9,0.93,0.9)*light, foam*0.7);
    gl_FragColor = vec4(col, 0.9 - edge*0.25);`,
  );

/** uv.x across the fall, uv.y 1 at the lip and 0 at the pool. */
export const createFallMaterial = (u: WaterUniforms) =>
  material(
    u,
    `
    float s = wn(vec2(vUv.x*22.0, vUv.y*3.5 + time*3.2));
    float s2 = wn(vec2(vUv.x*47.0, vUv.y*9.0 + time*5.5));
    float m = s*0.65 + s2*0.35;
    vec3 col = mix(vec3(0.18,0.42,0.48), vec3(0.95,0.98,1.0), smoothstep(0.35,0.75,m))*light;
    col += skyColor*0.12 + vec3(0.6)*smoothstep(0.22,0.0,vUv.y)*light;
    float alpha = smoothstep(0.0,0.16,vUv.x)*smoothstep(1.0,0.84,vUv.x) * (0.55 + m*0.45);
    gl_FragColor = vec4(col, alpha);`,
  );
