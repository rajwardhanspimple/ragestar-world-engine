/**
 * @purpose Short-lived combat visuals: slash arcs, shockwaves, sparks and floating numbers.
 */
import * as THREE from "three";

interface Fx {
  obj: THREE.Object3D;
  age: number;
  life: number;
  step: (t: number, dt: number) => void;
  dispose: () => void;
}

export class Effects {
  readonly group = new THREE.Group();
  private list: Fx[] = [];

  private push(obj: THREE.Object3D, life: number, step: Fx["step"], dispose: () => void) {
    this.group.add(obj);
    this.list.push({ obj, age: 0, life, step, dispose });
  }

  private glow(color: string) {
    return new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2), transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  }

  slash(pos: THREE.Vector3, heading: number) {
    const geo = new THREE.RingGeometry(1.2, 2.6, 24, 1, -0.9, 1.8).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2);
    const mat = this.glow("#ffd25a");
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos).y += 1.1;
    this.push(mesh, 0.22, (t) => {
      mesh.rotation.y = heading + 0.9 - t * 1.8;
      mat.opacity = (1 - t) * 0.75;
    }, () => (geo.dispose(), mat.dispose()));
  }

  ring(pos: THREE.Vector3, radius: number, color: string, life: number) {
    const geo = new THREE.TorusGeometry(1, 0.06, 6, 48).rotateX(Math.PI / 2);
    const mat = this.glow(color);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos).y += 0.4;
    this.push(mesh, life, (t) => {
      const r = 0.4 + (1 - Math.pow(1 - t, 3)) * radius;
      mesh.scale.set(r, 1 + (1 - t) * 1.5, r);
      mat.opacity = (1 - t) * 0.7;
    }, () => (geo.dispose(), mat.dispose()));
  }

  pillar(pos: THREE.Vector3, color: string) {
    const geo = new THREE.CylinderGeometry(0.9, 1.6, 22, 20, 1, true);
    const mat = this.glow(color);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos).y += 11;
    this.push(mesh, 0.9, (t) => {
      mesh.scale.set(1 - t * 0.7, 1, 1 - t * 0.7);
      mat.opacity = (1 - t) * 0.2;
    }, () => (geo.dispose(), mat.dispose()));
  }

  burst(pos: THREE.Vector3, color: string, count = 24, speed = 6) {
    const p = new Float32Array(count * 3);
    const v: THREE.Vector3[] = [];
    for (let i = 0; i < count; i++) {
      p.set([pos.x, pos.y, pos.z], i * 3);
      v.push(new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random())));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(p, 3));
    const mat = new THREE.PointsMaterial({ color: new THREE.Color(color).multiplyScalar(2.4), size: 0.24, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.push(points, 0.9, (t, dt) => {
      v.forEach((vel, i) => {
        vel.y -= 9 * dt;
        p[i * 3] += vel.x * dt;
        p[i * 3 + 1] += vel.y * dt;
        p[i * 3 + 2] += vel.z * dt;
      });
      geo.attributes.position.needsUpdate = true;
      mat.opacity = 1 - t;
    }, () => (geo.dispose(), mat.dispose()));
  }

  text(pos: THREE.Vector3, value: string, color: string) {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 64;
    const g = canvas.getContext("2d")!;
    g.font = "700 38px Cinzel, serif";
    g.textAlign = "center";
    g.lineWidth = 7;
    g.strokeStyle = "rgba(10,8,14,0.85)";
    g.strokeText(value, 128, 46);
    g.fillStyle = color;
    g.fillText(value, 128, 46);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(pos).y += 2.8;
    sprite.scale.set(3.2, 0.8, 1);
    sprite.renderOrder = 20;
    this.push(sprite, 1.1, (t, dt) => {
      sprite.position.y += dt * 1.4;
      mat.opacity = t < 0.7 ? 1 : (1 - t) / 0.3;
    }, () => (tex.dispose(), mat.dispose()));
  }

  update(dt: number) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const fx = this.list[i];
      fx.age += dt;
      fx.step(Math.min(1, fx.age / fx.life), dt);
      if (fx.age >= fx.life) {
        this.group.remove(fx.obj);
        fx.dispose();
        this.list.splice(i, 1);
      }
    }
  }

  clear() {
    this.list.forEach((f) => f.dispose());
    this.list = [];
    this.group.clear();
  }
}
