/**
 * @purpose Trees, rocks, plants, crystals and standing stones.
 */
import * as THREE from "three";
import { createRng } from "../../../shared/src";
import type { GeoBuilder } from "../../../engine/src";
import { PALETTE as P } from "./types";
import type { PrefabDef } from "./types";

function broadleaf(s: GeoBuilder, seed: string, main: string, alt: string, bark = P.bark) {
  const r = createRng(seed);
  s.cyl(0.22, 0.45, 3.2, bark, [0, 1.6, 0], 6);
  s.cyl(0.08, 0.16, 1.7, bark, [0.6, 3.1, 0], 5, [0, 0, -0.75]);
  s.cyl(0.08, 0.15, 1.6, bark, [-0.55, 2.9, 0.2], 5, [0.3, 0, 0.8]);
  s.blob(1.9, main, [0, 4.6, 0], [1, 0.82, 1], 1);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + r();
    s.blob(0.95 + r() * 0.45, i % 2 ? alt : main, [Math.cos(a) * 1.55, 3.9 + r() * 1.5, Math.sin(a) * 1.55], [1, 0.8, 1], 0, [r(), r(), r()]);
  }
  s.blob(1.05, alt, [0.2, 5.9, -0.1], [1, 0.85, 1], 0);
}

const trunk = [{ r: 0.5 }];

export const naturePrefabs: PrefabDef[] = [
  { key: "oakGold", label: "Autumn Goldoak", category: "Trees", icon: "🍂", colliders: trunk, build: (s) => broadleaf(s, "gold", P.leafGold, P.leafAmber) },
  { key: "oakEmerald", label: "Emerald Oak", category: "Trees", icon: "🌳", colliders: trunk, build: (s) => broadleaf(s, "emerald", P.leafGreen, P.leafEmerald) },
  {
    key: "birchGold", label: "Sunbirch", category: "Trees", icon: "🌿", colliders: trunk,
    build: (s) => {
      s.cyl(0.14, 0.24, 4.6, "#ddd6c8", [0, 2.3, 0], 6);
      for (let i = 0; i < 4; i++) s.cyl(0.19 - i * 0.012, 0.2 - i * 0.012, 0.09, "#3a302a", [0, 0.7 + i * 0.9, 0], 6);
      s.blob(1.25, "#e8b527", [0, 4.6, 0], [1, 1.35, 1], 1);
      s.blob(0.8, "#f0c94a", [0.6, 3.8, 0.3], 1);
      s.blob(0.75, "#dc9d1e", [-0.6, 5.4, -0.2], 1);
    },
  },
  {
    key: "pine", label: "Highland Pine", category: "Trees", icon: "🌲", colliders: trunk,
    build: (s) => {
      s.cyl(0.2, 0.36, 2, P.bark, [0, 1, 0], 6);
      for (let i = 0; i < 4; i++) s.cone(2.1 - i * 0.42, 2.3 - i * 0.2, i % 2 ? "#2a5c3a" : P.pine, [0, 2.3 + i * 1.25, 0], 8, [0, i * 0.5, 0]);
    },
  },
  {
    key: "boulder", label: "Highland Boulder", category: "Nature", icon: "🪨", colliders: [{ r: 1.1 }],
    build: (s) => {
      s.blob(1.25, "#8d857a", [0, 0.55, 0], [1.1, 0.75, 0.95], 0, [0.4, 0.2, 0.1]);
      s.blob(0.7, "#9a9186", [0.95, 0.3, 0.45], [1, 0.8, 1], 0, [0.1, 1, 0.4]);
      s.blob(0.55, "#6f7a46", [-0.2, 1.1, 0], [1.3, 0.35, 1.2], 0);
    },
  },
  {
    key: "rockStack", label: "Cairn", category: "Nature", icon: "⛰️", colliders: [{ r: 1 }],
    build: (s) => [1.1, 0.8, 0.6, 0.42].reduce((y, r, i) => {
      s.blob(r, i % 2 ? "#9d958a" : "#827a70", [0, y + r * 0.45, 0], [1, 0.55, 1], 0, [0, i * 1.3, 0]);
      return y + r * 0.85;
    }, 0),
  },
  {
    key: "bush", label: "Heather Bush", category: "Nature", icon: "🌱",
    build: (s) => {
      s.blob(0.8, "#4f7a2c", [0, 0.45, 0], [1.2, 0.8, 1.1], 0);
      s.blob(0.55, "#86902e", [0.7, 0.35, 0.3], 1);
      s.blob(0.45, "#9a5a86", [-0.55, 0.55, -0.2], 1);
    },
  },
  {
    key: "flowerbed", label: "Flower Bed", category: "Nature", icon: "🌼",
    build: (s) => {
      const r = createRng("flowers");
      const colors = ["#f2d24a", "#e46a7a", "#efe9da", "#9c6ad6"];
      for (let i = 0; i < 26; i++) {
        const x = (r() - 0.5) * 3;
        const z = (r() - 0.5) * 2;
        s.cyl(0.025, 0.025, 0.45, "#3f6a26", [x, 0.22, z], 4);
        s.blob(0.11, colors[i % 4], [x, 0.5, z], [1, 0.6, 1]);
      }
    },
  },
  {
    key: "mushroom", label: "Moonbell Caps", category: "Nature", icon: "🍄",
    build: (s, g) => {
      [[0, 0, 1], [0.7, 0.3, 0.6], [-0.5, 0.5, 0.45]].forEach(([x, z, k]) => {
        s.cyl(0.1 * k, 0.16 * k, 0.8 * k, "#e8e0cc", [x, 0.4 * k, z], 6);
        g.add(new THREE.SphereGeometry(0.42 * k, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), "#3f8f86", { p: [x, 0.72 * k, z] });
      });
    },
  },
  {
    key: "standingStone", label: "Watcher Stone", category: "Nature", icon: "🗿", colliders: [{ r: 0.9 }],
    build: (s, g) => {
      s.add(new THREE.CylinderGeometry(0.55, 0.9, 4.6, 5), "#77736f", { p: [0, 2.2, 0], r: [0.04, 0.3, 0.05], s: [1, 1, 0.6] });
      s.blob(0.9, "#66704a", [0, 0.1, 0], [1.3, 0.3, 1.2]);
      g.box(0.08, 1.1, 0.04, "#6d5ad0", [0, 2.6, 0.45]);
      g.box(0.5, 0.08, 0.04, "#6d5ad0", [0, 2.85, 0.45], [0, 0, 0.5]);
      g.box(0.4, 0.08, 0.04, "#6d5ad0", [0, 2.3, 0.47], [0, 0, -0.5]);
    },
  },
  {
    key: "crystal", label: "Singing Crystal", category: "Crystals", icon: "💎", colliders: [{ r: 0.9 }],
    build: (s, g) => {
      const spike = (x: number, z: number, h: number, tx: number, tz: number, c: string) => {
        g.add(new THREE.CylinderGeometry(0.3, 0.38, h, 6), c, { p: [x, h / 2, z], r: [tx, 0, tz] });
        g.add(new THREE.ConeGeometry(0.3, 0.7, 6), c, { p: [x - Math.sin(tz) * (h / 2 + 0.3), h + 0.3, z + Math.sin(tx) * (h / 2 + 0.3)], r: [tx, 0, tz] });
      };
      spike(0, 0, 3.1, 0, 0.05, "#2f8fb8");
      spike(0.6, 0.2, 1.8, 0.15, -0.35, "#4a74c8");
      spike(-0.55, -0.1, 2.1, -0.2, 0.32, "#3aa69a");
      spike(0.1, 0.65, 1.2, 0.42, 0.1, "#7a62c4");
      s.blob(0.9, "#5d6470", [0, 0.1, 0], [1.4, 0.4, 1.3]);
    },
  },
  {
    key: "crystalShrine", label: "Heart Crystal", category: "Crystals", icon: "🔷", colliders: [{ r: 2.2 }],
    build: (s, g) => {
      s.cyl(2.2, 2.6, 0.6, P.marbleShade, [0, 0.3, 0], 8);
      s.cyl(1.5, 1.8, 0.5, P.marble, [0, 0.85, 0], 8);
      g.add(new THREE.OctahedronGeometry(1.4), "#46b9d8", { p: [0, 4.2, 0], s: [0.75, 1.8, 0.75] });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        g.add(new THREE.OctahedronGeometry(0.3), "#8a78e0", { p: [Math.cos(a) * 2, 3 + (i % 2), Math.sin(a) * 2], s: [1, 1.8, 1] });
      }
    },
  },
];
