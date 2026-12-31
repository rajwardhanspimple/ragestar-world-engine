/**
 * @purpose Render palette thumbnails from live prefab geometry (no image assets).
 */
import * as THREE from "three";
import { createGlowMaterial, createSolidMaterial } from "../../engine/src";
import { buildGeometry, PREFABS } from "../../world/src";

export function renderThumbnails(size = 96): Record<string, string> {
  const out: Record<string, string> = {};
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch {
    return out; // palette falls back to icons
  }
  renderer.setSize(size, size);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 500);
  const sun = new THREE.DirectionalLight("#ffe0b0", 3);
  sun.position.set(2, 3, 4);
  scene.add(sun, new THREE.HemisphereLight("#cfd8ff", "#6a5030", 1.6));
  const solid = createSolidMaterial();
  const glow = createGlowMaterial(1.5);
  const tint = new THREE.MeshStandardMaterial({ vertexColors: true });
  for (const def of PREFABS) {
    const g = buildGeometry(def);
    const group = new THREE.Group();
    if (g.solid.attributes.position) group.add(new THREE.Mesh(g.solid, solid));
    if (g.glow) group.add(new THREE.Mesh(g.glow, glow));
    if (g.tint) {
      tint.color.set(def.defaultColor ?? "#888888");
      group.add(new THREE.Mesh(g.tint, tint));
    }
    scene.add(group);
    const sphere = new THREE.Box3().setFromObject(group).getBoundingSphere(new THREE.Sphere());
    const dist = sphere.radius / Math.sin(THREE.MathUtils.degToRad(16));
    camera.position.set(0.55, 0.42, 0.75).normalize().multiplyScalar(dist).add(sphere.center);
    camera.lookAt(sphere.center);
    renderer.render(scene, camera);
    out[def.key] = renderer.domElement.toDataURL();
    scene.remove(group);
    g.solid.dispose();
    g.glow?.dispose();
    g.tint?.dispose();
  }
  solid.dispose();
  glow.dispose();
  tint.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return out;
}
