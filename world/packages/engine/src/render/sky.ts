/**
 * @purpose Dynamic sky dome, sun/moon lighting, shadows and fog driven by time of day and weather.
 */
import * as THREE from "three";
import { clamp, smoothstep } from "../../../shared/src";
import type { EnvironmentState } from "../../../shared/src";

interface Key {
  t: number;
  zenith: string;
  horizon: string;
  sun: string;
  sunI: number;
  hemiS: string;
  hemiG: string;
  hemiI: number;
  fog: string;
  exposure: number;
}

const KEYS: Key[] = [
  { t: 0, zenith: "#060a1d", horizon: "#182446", sun: "#8fa8e8", sunI: 0.8, hemiS: "#4a5d99", hemiG: "#1b1a22", hemiI: 1.35, fog: "#141d38", exposure: 1.05 },
  { t: 5.2, zenith: "#111a3c", horizon: "#453a62", sun: "#9aa6e0", sunI: 0.35, hemiS: "#5a62a0", hemiG: "#241e22", hemiI: 1.35, fog: "#2e2c4c", exposure: 1.05 },
  { t: 6.8, zenith: "#4a6fb5", horizon: "#f7a878", sun: "#ffb473", sunI: 2.2, hemiS: "#a9bce8", hemiG: "#5a4632", hemiI: 0.95, fog: "#d2a394", exposure: 1.0 },
  { t: 12, zenith: "#2f74d0", horizon: "#b9dcf2", sun: "#fff3dd", sunI: 2.9, hemiS: "#bcd8ff", hemiG: "#5d5638", hemiI: 1.05, fog: "#b4cde0", exposure: 0.95 },
  { t: 16.5, zenith: "#3f6fbb", horizon: "#f3d9a8", sun: "#ffdca0", sunI: 3.0, hemiS: "#b9ccf0", hemiG: "#65502f", hemiI: 1.0, fog: "#d8c4a2", exposure: 0.98 },
  { t: 18.2, zenith: "#44589c", horizon: "#ffb063", sun: "#ffb65c", sunI: 3.3, hemiS: "#c3b4dc", hemiG: "#74512c", hemiI: 1.15, fog: "#d99c72", exposure: 1.0 },
  { t: 19.6, zenith: "#27285c", horizon: "#e8694f", sun: "#ff7a45", sunI: 1.5, hemiS: "#8a72b0", hemiG: "#3c2a2a", hemiI: 0.95, fog: "#8a4f62", exposure: 1.05 },
  { t: 21, zenith: "#090f29", horizon: "#283160", sun: "#8fa8e8", sunI: 0.75, hemiS: "#4a5d99", hemiG: "#1b1a22", hemiI: 1.35, fog: "#1b2446", exposure: 1.05 },
  { t: 24, zenith: "#060a1d", horizon: "#182446", sun: "#8fa8e8", sunI: 0.8, hemiS: "#4a5d99", hemiG: "#1b1a22", hemiI: 1.35, fog: "#141d38", exposure: 1.05 },
];

const SKY_VERT = `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }`;

const SKY_FRAG = `
uniform vec3 zenith, horizon, sunColor, sunDir, haze; uniform float cloudCover, time, night, overcast; varying vec3 vDir;
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.07+11.3; a*=0.5; } return s; }
void main(){
  vec3 d = normalize(vDir);
  float up = clamp(d.y, 0.0, 1.0);
  vec3 col = mix(horizon, zenith, pow(up, 0.55));
  float sd = max(dot(d, sunDir), 0.0);
  col += sunColor * (pow(sd, 6.0)*0.28 + pow(sd, 64.0)*0.45) * (1.0-overcast*0.8);
  col += sunColor * smoothstep(0.99935, 0.99965, sd) * mix(9.0, 2.2, night) * (1.0-overcast);
  if(night > 0.01){
    vec3 cell = floor(d*260.0);
    float star = step(0.9975, h(cell.xy + cell.z*17.0));
    col += vec3(star) * night * smoothstep(0.02,0.3,d.y) * (0.6+0.4*sin(time*2.0+cell.x));
  }
  if(d.y > 0.0){
    vec2 uv = d.xz / (d.y + 0.14) * 1.15 + vec2(time*0.006, time*0.002);
    float c = fbm(uv + fbm(uv*0.7)*0.9);
    float m = smoothstep(1.0 - cloudCover, 1.0 - cloudCover + 0.3, c) * smoothstep(0.015, 0.16, d.y);
    float lit = fbm(uv*1.0 + sunDir.xz*0.12);
    vec3 shade = mix(zenith*0.55 + horizon*0.35, horizon*0.75, 0.3);
    vec3 bright = mix(vec3(1.0,0.97,0.93), sunColor, 0.65) * mix(1.15, 0.3, night);
    vec3 cc = mix(bright, shade, smoothstep(0.3,0.75,lit));
    cc += sunColor * pow(sd, 8.0) * 0.6;
    cc = mix(cc, haze*0.9, overcast*0.7);
    col = mix(col, cc, m*0.92);
  }
  col = mix(haze, col, smoothstep(-0.02, mix(0.12, 0.6, overcast), d.y));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Atmosphere {
  readonly sun = new THREE.DirectionalLight();
  readonly hemi = new THREE.HemisphereLight();
  readonly fill = new THREE.DirectionalLight("#ffd9b0", 0.6);
  readonly fog = new THREE.FogExp2("#d99c72", 0.0028);
  readonly sunDir = new THREE.Vector3(0, 1, 0);
  readonly horizon = new THREE.Color();
  readonly sunColor = new THREE.Color();
  night = 0;
  exposure = 1;
  private sky: THREE.Mesh;
  private uniforms = {
    zenith: { value: new THREE.Color() },
    horizon: { value: new THREE.Color() },
    sunColor: { value: new THREE.Color() },
    haze: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3() },
    cloudCover: { value: 0.52 },
    overcast: { value: 0 },
    time: { value: 0 },
    night: { value: 0 },
  };
  private weatherMix = { mist: 0, rain: 0 };

  constructor(private scene: THREE.Scene) {
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(1000, 32, 20),
      new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false }),
    );
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.6;
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -75;
    cam.right = cam.top = 75;
    cam.near = 1;
    cam.far = 360;
    this.fill.position.set(0.5, 0.45, 1);
    scene.add(this.sky, this.sun, this.sun.target, this.hemi, this.fill);
    scene.fog = this.fog;
  }

  setShadowResolution(size: number) {
    this.sun.castShadow = size > 0;
    if (size > 0 && this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
  }

  update(env: EnvironmentState, dt: number, elapsed: number, focus: THREE.Vector3, camera: THREE.Camera) {
    const t = ((env.time % 24) + 24) % 24;
    let i = 0;
    while (i < KEYS.length - 2 && t > KEYS[i + 1].t) i++;
    const a = KEYS[i];
    const b = KEYS[i + 1];
    const k = clamp((t - a.t) / (b.t - a.t), 0, 1);
    const mixC = (target: THREE.Color, x: string, y: string) => target.set(x).lerp(new THREE.Color(y), k);

    const blend = Math.min(1, dt * 1.5);
    this.weatherMix.mist += ((env.weather === "mist" ? 1 : 0) - this.weatherMix.mist) * blend;
    this.weatherMix.rain += ((env.weather === "rain" ? 1 : 0) - this.weatherMix.rain) * blend;
    const { mist, rain } = this.weatherMix;

    this.night = 1 - smoothstep(5.2, 7, t) * (1 - smoothstep(19.4, 21, t));
    // Arc: rises east, passes south, sets north-west so dusk frames the Spire.
    const day = t >= 5.6 && t <= 20.2;
    const az = THREE.MathUtils.degToRad(90 + (t - 6) * 19.9);
    const elev = day ? THREE.MathUtils.degToRad(3 + Math.max(0, Math.sin(((t - 5.6) / 14.6) * Math.PI)) * 52 * (t > 16 ? 1 - smoothstep(16, 18.4, t) * 0.45 : 1)) : THREE.MathUtils.degToRad(38);
    const azimuth = day ? az : THREE.MathUtils.degToRad(-35);
    this.sunDir.set(Math.sin(azimuth) * Math.cos(elev), Math.sin(elev), -Math.cos(azimuth) * Math.cos(elev)).normalize();

    mixC(this.uniforms.zenith.value, a.zenith, b.zenith);
    mixC(this.horizon, a.horizon, b.horizon);
    mixC(this.sunColor, a.sun, b.sun);
    mixC(this.fog.color, a.fog, b.fog);
    const grey = new THREE.Color("#8b93a3").multiplyScalar(1 - this.night * 0.82);
    this.fog.color.lerp(grey, rain * 0.75).lerp(new THREE.Color("#cfcabd").multiplyScalar(1 - this.night * 0.75), mist * 0.6);
    this.fog.density = 0.0026 + mist * 0.0095 + rain * 0.0042;
    this.uniforms.horizon.value.copy(this.horizon).lerp(this.fog.color, Math.max(mist, rain * 0.8));
    this.uniforms.zenith.value.lerp(this.fog.color, rain * 0.55 + mist * 0.3);
    this.uniforms.haze.value.copy(this.fog.color);
    this.uniforms.sunColor.value.copy(this.sunColor);
    this.uniforms.sunDir.value.copy(this.sunDir);
    this.uniforms.cloudCover.value = 0.5 + rain * 0.4 + mist * 0.15;
    this.uniforms.overcast.value = Math.max(rain * 0.85, mist * 0.55);
    this.uniforms.time.value = elapsed;
    this.uniforms.night.value = this.night;

    const dim = 1 - rain * 0.7 - mist * 0.45;
    this.sun.color.copy(this.sunColor);
    this.sun.intensity = (a.sunI + (b.sunI - a.sunI) * k) * dim;
    mixC(this.hemi.color, a.hemiS, b.hemiS);
    mixC(this.hemi.groundColor, a.hemiG, b.hemiG);
    this.hemi.intensity = (a.hemiI + (b.hemiI - a.hemiI) * k) * (1 + mist * 0.25);
    this.fill.intensity = 0.65 * (1 - this.night * 0.7) * dim;
    this.exposure = a.exposure + (b.exposure - a.exposure) * k;

    // Snap the shadow frustum to reduce shimmering.
    const fx = Math.round(focus.x / 4) * 4;
    const fz = Math.round(focus.z / 4) * 4;
    this.sun.target.position.set(fx, focus.y, fz);
    this.sun.position.copy(this.sunDir).multiplyScalar(170).add(this.sun.target.position);
    this.sky.position.copy(camera.position);
    void this.scene;
  }

  get rain() {
    return this.weatherMix.rain;
  }

  get sunStrength() {
    return (1 - this.night) * (1 - this.weatherMix.rain) * (1 - this.weatherMix.mist * 0.7);
  }
}
