/**
 * @purpose Lamps, market dressing, farm props and animated actor bodies (NPCs, wraiths, shards).
 */
import * as THREE from "three";
import { PALETTE as P } from "./types";
import type { PrefabDef } from "./types";

export const propPrefabs: PrefabDef[] = [
  {
    key: "lamp", label: "Road Lantern", category: "Lamps", icon: "🏮", colliders: [{ r: 0.3 }],
    build: (s, g) => {
      s.cyl(0.28, 0.36, 0.3, P.darkStone, [0, 0.15, 0], 8);
      s.cyl(0.08, 0.11, 3.2, "#2b2622", [0, 1.8, 0], 6);
      s.box(0.6, 0.1, 0.6, P.gold, [0, 3.4, 0]);
      g.box(0.36, 0.5, 0.36, "#ffae3e", [0, 3.72, 0]);
      s.cone(0.46, 0.38, P.gold, [0, 4.17, 0], 4, [0, Math.PI / 4, 0]);
    },
  },
  {
    key: "brazier", label: "Dawn Brazier", category: "Lamps", icon: "🔥", colliders: [{ r: 0.6 }],
    build: (s, g) => {
      for (let i = 0; i < 3; i++) s.cyl(0.07, 0.07, 1.5, "#332b25", [Math.sin(i * 2.1) * 0.3, 0.65, Math.cos(i * 2.1) * 0.3], 5, [-Math.cos(i * 2.1) * 0.28, 0, Math.sin(i * 2.1) * 0.28]);
      s.cyl(0.62, 0.3, 0.45, P.gold, [0, 1.45, 0], 10);
      g.cone(0.42, 0.9, "#ff8a2a", [0, 2.05, 0], 7);
      g.cone(0.24, 0.6, "#ffd36a", [0.1, 1.95, 0.08], 6);
    },
  },
  {
    key: "banner", label: "House Banner", category: "Town", icon: "🚩", colliders: [{ r: 0.25 }],
    build: (s, g) => {
      s.cyl(0.08, 0.1, 6, P.timber, [0, 3, 0], 6);
      s.box(1.5, 0.1, 0.1, P.gold, [0.6, 5.7, 0]);
      s.box(1.2, 2.6, 0.06, P.banner, [0.7, 4.35, 0]);
      s.box(1.2, 0.14, 0.09, P.gold, [0.7, 3.2, 0]);
      s.cone(0.6, 0.6, P.banner, [0.7, 2.8, 0], 3, [Math.PI, 0, 0]);
      g.add(new THREE.OctahedronGeometry(0.3), P.gold, { p: [0.7, 4.6, 0], s: [1, 1.4, 0.3] });
      g.add(new THREE.SphereGeometry(0.14, 8, 6), P.gold, { p: [0, 6.1, 0] });
    },
  },
  {
    key: "stall", label: "Market Stall", category: "Town", icon: "⛺", colliders: [{ hx: 1.9, hz: 1.2 }],
    build: (s) => {
      for (const x of [-1.7, 1.7]) for (const z of [-0.9, 0.9]) s.cyl(0.08, 0.08, 2.7, P.timber, [x, 1.35, z], 5);
      s.box(3.6, 0.9, 1.5, P.wood, [0, 0.55, 0.1]);
      for (let i = 0; i < 8; i++) s.box(0.48, 0.1, 2.6, i % 2 ? "#e8d7ae" : "#a12e3a", [-1.7 + i * 0.49, 2.8, 0.1], [0.22, 0, 0]);
      const goods = ["#d8572f", "#e2b13c", "#6e9a35", "#8a4f9e"];
      for (let i = 0; i < 16; i++) s.blob(0.17, goods[Math.floor(i / 4)], [-1.45 + i * 0.19, 1.12, 0.25 + (i % 2) * 0.3]);
    },
  },
  {
    key: "fountain", label: "Sun Fountain", category: "Town", icon: "⛲", colliders: [{ r: 2.5 }],
    build: (s, g) => {
      s.cyl(2.5, 2.7, 0.7, P.marbleShade, [0, 0.35, 0], 12);
      g.cyl(2.2, 2.2, 0.05, "#1d5560", [0, 0.72, 0], 12);
      s.cyl(0.3, 0.45, 2.2, P.marble, [0, 1.5, 0], 10);
      s.cyl(1.1, 0.4, 0.35, P.marble, [0, 2.6, 0], 12);
      g.add(new THREE.OctahedronGeometry(0.45), "#ffc85a", { p: [0, 3.4, 0], s: [1, 1.5, 1] });
    },
  },
  {
    key: "well", label: "Stone Well", category: "Props", icon: "🪣", colliders: [{ r: 1.2 }],
    build: (s) => {
      s.cyl(1.1, 1.2, 1, P.stone, [0, 0.5, 0], 12);
      s.cyl(0.85, 0.85, 0.06, "#14303a", [0, 1.02, 0], 12);
      for (const x of [-1, 1]) s.box(0.16, 2.4, 0.16, P.timber, [x, 1.7, 0]);
      s.cyl(0.08, 0.08, 2.1, P.wood, [0, 2.4, 0], 6, [0, 0, Math.PI / 2]);
      s.cone(1.6, 0.9, P.terracotta, [0, 3.3, 0], 4, [0, Math.PI / 4, 0]);
    },
  },
  {
    key: "barrel", label: "Cider Barrel", category: "Props", icon: "🛢️", colliders: [{ r: 0.5 }],
    build: (s) => {
      s.cyl(0.42, 0.42, 1.1, P.wood, [0, 0.55, 0], 10);
      s.cyl(0.49, 0.49, 0.45, P.wood, [0, 0.55, 0], 10);
      for (const y of [0.18, 0.9]) s.cyl(0.46, 0.46, 0.09, "#3a3632", [0, y, 0], 10);
    },
  },
  {
    key: "crate", label: "Trade Crate", category: "Props", icon: "📦", colliders: [{ hx: 0.6, hz: 0.6 }],
    build: (s) => {
      s.box(1.1, 1.1, 1.1, "#9a7040", [0, 0.55, 0]);
      for (const y of [0.08, 1.02]) s.box(1.18, 0.14, 1.18, P.wood, [0, y, 0]);
      s.box(0.14, 1.4, 1.14, P.wood, [0, 0.55, 0], [0, 0, 0.78]);
    },
  },
  {
    key: "cart", label: "Hay Cart", category: "Props", icon: "🛒", colliders: [{ hx: 1.6, hz: 1 }],
    build: (s) => {
      s.box(2.6, 0.18, 1.5, P.wood, [0, 0.9, 0]);
      for (const z of [-0.75, 0.75]) s.box(2.6, 0.5, 0.1, P.wood, [0, 1.2, z]);
      for (const z of [-0.9, 0.9]) s.add(new THREE.TorusGeometry(0.62, 0.1, 6, 14), P.timber, { p: [-0.3, 0.7, z] });
      s.box(1.7, 0.1, 0.1, P.timber, [2, 0.75, 0.35], [0, 0, -0.25]);
      s.blob(0.9, "#d6b04a", [-0.2, 1.35, 0], [1.3, 0.7, 0.8]);
    },
  },
  {
    key: "fence", label: "Meadow Fence", category: "Props", icon: "🚧", colliders: [{ hx: 3, hz: 0.2 }],
    build: (s) => {
      for (let x = -3; x <= 3; x += 1.5) s.box(0.18, 1.3, 0.18, P.wood, [x, 0.55, 0]);
      for (const y of [0.55, 1]) s.box(6.1, 0.13, 0.1, "#8c6238", [0, y, 0]);
    },
  },
  {
    key: "haystack", label: "Haystack", category: "Props", icon: "🌾", colliders: [{ r: 1.3 }],
    build: (s) => {
      s.cyl(1.2, 1.4, 1.2, "#cfa640", [0, 0.6, 0], 10);
      s.cone(1.35, 1.4, "#dfb94e", [0, 1.85, 0], 10);
    },
  },
  {
    key: "cropField", label: "Golden Wheat Plot", category: "Props", icon: "🚜",
    build: (s) => {
      s.box(10, 0.5, 8, "#6b4a2c", [0, -0.15, 0]);
      for (let z = -3.4; z <= 3.4; z += 0.85) for (let x = -4.6; x <= 4.6; x += 0.46) {
        const h = 0.7 + Math.abs(Math.sin(x * 7 + z * 3)) * 0.35;
        s.cone(0.13, h, "#d9ae39", [x, h / 2 + 0.05, z + Math.sin(x * 5) * 0.12], 4);
      }
    },
  },
  {
    key: "npc", label: "Townsfolk", category: "NPCs", icon: "🧙", actor: true, colliders: [{ r: 0.55 }], defaultColor: "#2f5d8a",
    build: (s, g, t) => {
      t.cone(0.62, 1.55, "#ffffff", [0, 0.82, 0], 10);
      t.cyl(0.27, 0.34, 0.6, "#ffffff", [0, 1.45, 0], 10);
      for (const x of [-1, 1]) t.cyl(0.08, 0.13, 0.8, "#ffffff", [x * 0.38, 1.33, 0], 6, [0, 0, x * 0.28]);
      s.cyl(0.33, 0.33, 0.09, P.gold, [0, 1.18, 0], 10);
      s.add(new THREE.SphereGeometry(0.26, 12, 10), "#d9a47e", { p: [0, 1.98, 0] });
      s.add(new THREE.SphereGeometry(0.29, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), "#5a3a22", { p: [0, 2.01, -0.04], r: [-0.35, 0, 0] });
      for (const x of [-0.09, 0.09]) s.box(0.05, 0.05, 0.03, "#1c1410", [x, 1.99, 0.25]);
      g.add(new THREE.OctahedronGeometry(0.13), "#ffd25a", { p: [0, 2.72, 0], s: [1, 1.6, 1] });
    },
  },
  {
    key: "wraith", label: "Ashen Wraith", category: "Enemies", icon: "👻", actor: true, defaultColor: "#2b2438",
    build: (s, g, t) => {
      t.cone(0.75, 2, "#ffffff", [0, 1.1, 0], 9, [Math.PI, 0, 0]);
      t.add(new THREE.SphereGeometry(0.46, 12, 10), "#ffffff", { p: [0, 2.15, 0] });
      t.cone(0.56, 0.9, "#ffffff", [0, 2.55, -0.12], 9, [-0.35, 0, 0]);
      for (const x of [-1, 1]) {
        t.cone(0.18, 1.2, "#ffffff", [x * 0.72, 1.6, 0.25], 6, [1.1, 0, x * 0.5]);
        g.add(new THREE.SphereGeometry(0.075, 8, 6), "#b86bff", { p: [x * 0.15, 2.18, 0.42] });
      }
      s.add(new THREE.TorusGeometry(0.5, 0.06, 5, 12), "#4b3a5e", { p: [0, 1.75, 0], r: [Math.PI / 2, 0, 0] });
    },
  },
  {
    key: "shard", label: "Golden Shard", category: "Crystals", icon: "🔶", actor: true,
    build: (_s, g) => {
      g.add(new THREE.OctahedronGeometry(0.34), "#ffc23d", { p: [0, 1.1, 0], s: [0.8, 1.5, 0.8] });
      g.add(new THREE.TorusGeometry(0.55, 0.025, 4, 20), "#d99a2a", { p: [0, 1.1, 0], r: [Math.PI / 2.3, 0, 0] });
    },
  },
];
