/**
 * @purpose GPU particle fields (pollen, fireflies, rain, spray) and flocking birds.
 */
import * as THREE from "three";

export interface FieldOptions {
  count: number;
  box: [number, number, number];
  size: number;
  color: string;
  velocity: [number, number, number];
  wobble: number;
  twinkle: number;
  /** When set, particles are drawn as motion streaks of this length (rain). */
  streak?: number;
}

/** A box of particles that wraps around the camera. */
export class ParticleField {
  readonly points: THREE.Points | THREE.LineSegments;
  private material: THREE.ShaderMaterial;

  constructor(private options: FieldOptions) {
    const { count, box } = options;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) pos.set([Math.random() * box[0], Math.random() * box[1], Math.random() * box[2]], i * 3);
    const geo = new THREE.BufferGeometry();
    const streak = options.streak ?? 0;
    const verts = streak ? 2 : 1;
    const all = new Float32Array(count * 3 * verts);
    const tail = new Float32Array(count * verts);
    for (let i = 0; i < count; i++) {
      for (let v = 0; v < verts; v++) {
        all.set(pos.subarray(i * 3, i * 3 + 3), (i * verts + v) * 3);
        tail[i * verts + v] = v;
      }
    }
    geo.setAttribute("position", new THREE.BufferAttribute(all, 3));
    geo.setAttribute("tail", new THREE.BufferAttribute(tail, 1));
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        time: { value: 0 },
        opacity: { value: 1 },
        center: { value: new THREE.Vector3() },
        box: { value: new THREE.Vector3(...box) },
        velocity: { value: new THREE.Vector3(...options.velocity) },
        color: { value: new THREE.Color(options.color) },
        size: { value: options.size },
        wobble: { value: options.wobble },
        twinkle: { value: options.twinkle },
        streak: { value: streak },
      },
      vertexShader: `
        attribute float tail; uniform float time, size, wobble, twinkle, streak; uniform vec3 center, box, velocity; varying float vA;
        void main(){
          vec3 p = position + velocity*time;
          p += vec3(sin(time*0.7+position.z), sin(time*0.9+position.x*1.7), cos(time*0.6+position.y*2.1))*wobble;
          p = mod(p - center + box*0.5, box) + center - box*0.5;
          p -= normalize(velocity + vec3(0.0001))*streak*tail;
          vec4 mv = viewMatrix*vec4(p,1.0);
          gl_Position = projectionMatrix*mv;
          gl_PointSize = min(size*(300.0/max(1.0,-mv.z)), 22.0);
          vA = mix(1.0, pow(0.5+0.5*sin(time*2.4+position.x*7.0+position.y*3.0), 3.0), twinkle) * smoothstep(1.0,5.0,-mv.z);
        }`,
      fragmentShader: `
        uniform vec3 color; uniform float opacity, streak; varying float vA;
        void main(){
          float a = vA*opacity*(streak > 0.0 ? 0.55 : smoothstep(0.5,0.05,length(gl_PointCoord-0.5)));
          if(a<0.01) discard;
          gl_FragColor = vec4(color*1.6, a);
        }`,
    });
    this.points = streak ? new THREE.LineSegments(geo, this.material) : new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
  }

  update(time: number, center: THREE.Vector3, opacity: number, density = 1) {
    this.points.visible = opacity > 0.02;
    this.material.uniforms.time.value = time;
    this.material.uniforms.center.value.copy(center);
    this.material.uniforms.opacity.value = opacity;
    this.points.geometry.setDrawRange(0, Math.floor(this.options.count * density) * (this.options.streak ? 2 : 1));
  }
}

export class BirdFlock {
  readonly mesh: THREE.InstancedMesh;
  private flap = { value: 0 };
  private dummy = new THREE.Object3D();

  constructor(private count = 18) {
    const geo = new THREE.BufferGeometry();
    // two triangular wings; x = span
    geo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -0.35, -1.5, 0, 0.15, 0, 0, 0.25, 0, 0, -0.35, 0, 0, 0.25, 1.5, 0, 0.15], 3));
    const mat = new THREE.MeshBasicMaterial({ color: "#2a2230", side: THREE.DoubleSide });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.flap = this.flap;
      shader.vertexShader = "uniform float flap;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n transformed.y += abs(position.x) * sin(flap + float(gl_InstanceID)*1.7) * 0.55;",
      );
    };
    this.mesh = new THREE.InstancedMesh(geo, mat, count);
    this.mesh.frustumCulled = false;
  }

  update(time: number, night: number) {
    this.mesh.visible = night < 0.6;
    this.flap.value = time * 7;
    for (let i = 0; i < this.count; i++) {
      const flock = i % 3;
      const radius = 55 + flock * 38 + (i % 6) * 2.5;
      const a = time * (0.055 + flock * 0.012) + flock * 2.1 + i * 0.055;
      this.dummy.position.set(Math.cos(a) * radius, 46 + flock * 9 + Math.sin(time * 0.8 + i) * 2 + (i % 4), -50 + Math.sin(a) * radius * 0.7);
      this.dummy.rotation.set(0, Math.atan2(Math.sin(a), -Math.cos(a) * 0.7), 0);
      this.dummy.scale.setScalar(0.8);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
