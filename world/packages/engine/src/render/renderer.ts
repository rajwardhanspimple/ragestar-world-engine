/**
 * @purpose WebGL renderer with HDR bloom, god-rays, colour grade, vignette and draw-call stats.
 */
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import type { QualitySettings } from "./quality";

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    sunPos: { value: new THREE.Vector2(0.5, 0.7) },
    rays: { value: 0 },
    vignette: { value: 0.9 },
    flash: { value: 0 },
    hurt: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 sunPos; uniform float rays, vignette, flash, hurt; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      if(rays > 0.001){
        vec2 step = (sunPos - vUv) / 26.0;
        vec2 p = vUv; float decay = 1.0; vec3 acc = vec3(0.0);
        for(int i=0;i<22;i++){
          p += step;
          vec3 s = texture2D(tDiffuse, p).rgb;
          float l = dot(s, vec3(0.299,0.587,0.114));
          acc += s * smoothstep(0.78, 1.0, l) * decay;
          decay *= 0.93;
        }
        c += acc * rays * 0.055 * vec3(1.0,0.82,0.55);
      }
      // split-tone: cool shadows, honeyed highlights
      float lum = dot(c, vec3(0.299,0.587,0.114));
      c = mix(c * vec3(0.95,0.98,1.07), c * vec3(1.05,1.0,0.93), smoothstep(0.15,0.75,lum));
      c = mix(vec3(lum), c, 1.1);
      vec2 d = vUv - 0.5;
      c *= 1.0 - smoothstep(0.28, 0.82, length(d)) * vignette * 0.55;
      c = mix(c, vec3(1.0,0.9,0.6), flash * 0.6);
      c = mix(c, vec3(0.55,0.04,0.08), hurt * smoothstep(0.2,0.75,length(d)));
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export class RenderPipeline {
  renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private grade: ShaderPass | null = null;
  private quality!: QualitySettings;
  private width = 1;
  private height = 1;
  drawCalls = 0;
  triangles = 0;
  flash = 0;
  hurt = 0;
  readonly software: boolean;

  constructor(canvas: HTMLCanvasElement, private scene: THREE.Scene, private camera: THREE.PerspectiveCamera) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.info.autoReset = false;
    const gl = this.renderer.getContext();
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "";
    this.software = /swiftshader|llvmpipe|software/i.test(name);
  }

  setQuality(q: QualitySettings) {
    this.quality = q;
    const r = this.renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
    r.shadowMap.enabled = q.shadows > 0;
    this.camera.far = q.viewDistance * 1.6;
    this.camera.updateProjectionMatrix();
    this.disposeComposer();
    if (q.post) {
      const size = r.getDrawingBufferSize(new THREE.Vector2());
      const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: q.msaa });
      this.composer = new EffectComposer(r, target);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.42, 0.55, 0.92);
      this.bloom.enabled = q.bloom;
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
      this.grade = new ShaderPass(GradeShader);
      this.composer.addPass(this.grade);
    }
    this.resize(this.width, this.height);
  }

  resize(width: number, height: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.renderer.setSize(this.width, this.height, false);
    this.composer?.setPixelRatio(this.renderer.getPixelRatio());
    this.composer?.setSize(this.width, this.height);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
  }

  /** `sun` is the normalized direction to the sun. */
  render(sun: THREE.Vector3, sunStrength: number) {
    this.renderer.info.reset();
    if (this.composer && this.grade) {
      const u = this.grade.uniforms;
      const p = sun.clone().multiplyScalar(500).add(this.camera.position).project(this.camera);
      const facing = this.camera.getWorldDirection(new THREE.Vector3()).dot(sun);
      u.sunPos.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5);
      u.rays.value = this.quality.godrays ? Math.max(0, facing - 0.3) * sunStrength : 0;
      u.flash.value = this.flash;
      u.hurt.value = this.hurt;
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.drawCalls = this.renderer.info.render.calls;
    this.triangles = this.renderer.info.render.triangles;
  }

  private disposeComposer() {
    this.composer?.passes.forEach((p) => p.dispose?.());
    this.composer?.dispose();
    this.composer = null;
    this.bloom = null;
    this.grade = null;
  }

  dispose() {
    this.disposeComposer();
    this.renderer.dispose();
  }
}
