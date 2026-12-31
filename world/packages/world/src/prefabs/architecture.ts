/**
 * @purpose Town buildings, fortifications, the Spire of Dawn, bridge and elven marble ruins.
 */
import * as THREE from "three";
import type { GeoBuilder } from "../../../engine/src";
import { PALETTE as P } from "./types";
import type { PrefabDef } from "./types";

/** Gabled roof: ridge along X, plus plaster gable ends. */
function gable(s: GeoBuilder, w: number, d: number, h: number, y: number, roof: string, wall: string) {
  const slope = Math.hypot(d / 2 + 0.45, h);
  const tilt = Math.atan2(h, d / 2 + 0.45);
  for (const side of [-1, 1]) {
    s.box(w + 0.7, 0.22, slope, roof, [0, y + h / 2 + 0.08, (side * (d / 2 + 0.45)) / 2], [side * tilt, 0, 0]);
  }
  s.box(w + 0.8, 0.18, 0.28, P.timber, [0, y + h + 0.14, 0]);
  const tri = new THREE.BufferGeometry();
  const hw = w / 2;
  const hd = d / 2;
  tri.setAttribute("position", new THREE.Float32BufferAttribute([hw, y, hd, hw, y, -hd, hw, y + h, 0, -hw, y, -hd, -hw, y, hd, -hw, y + h, 0], 3));
  tri.computeVertexNormals();
  s.add(tri, wall);
}

function windowAt(s: GeoBuilder, g: GeoBuilder, x: number, y: number, z: number, rotY = 0) {
  s.box(0.95, 1.15, 0.14, P.timber, [x, y, z], [0, rotY, 0]);
  const front = Math.sign(rotY ? x : z) * 0.08;
  g.box(0.68, 0.88, 0.05, P.window, [x + (rotY ? front : 0), y, z + (rotY ? 0 : front)], [0, rotY, 0]);
  s.box(0.07, 0.9, 0.04, P.timber, [x + (rotY ? front * 1.6 : 0), y, z + (rotY ? 0 : front * 1.6)], [0, rotY, 0]);
}

function house(s: GeoBuilder, g: GeoBuilder, w: number, d: number, floors: number, roof: string) {
  const h = floors * 2.7;
  s.box(w + 0.3, 1, d + 0.3, P.stone, [0, 0.2, 0]);
  s.box(w, h, d, P.plaster, [0, 0.6 + h / 2, 0]);
  for (let f = 0; f <= floors; f++) s.box(w + 0.16, 0.22, d + 0.16, P.timber, [0, 0.7 + f * 2.68, 0]);
  for (const x of [-w / 2, -w / 6, w / 6, w / 2]) for (const z of [-d / 2, d / 2]) s.box(0.2, h, 0.14, P.timber, [x, 0.6 + h / 2, z]);
  for (const z of [-d / 2 - 0.02, d / 2 + 0.02]) {
    s.box(0.16, 3, 0.1, P.timber, [-w / 3, 0.6 + h - 1.35, z], [0, 0, 0.72]);
    s.box(0.16, 3, 0.1, P.timber, [w / 3, 0.6 + h - 1.35, z], [0, 0, -0.72]);
  }
  s.box(1.3, 2.1, 0.22, P.wood, [0, 1.65, d / 2]);
  s.box(1.6, 0.25, 0.4, P.timber, [0, 2.8, d / 2]);
  for (let f = 0; f < floors; f++) {
    const y = 2.1 + f * 2.7;
    for (const x of [-w / 3, w / 3]) {
      windowAt(s, g, x, y, d / 2 + 0.04);
      windowAt(s, g, x, y, -d / 2 - 0.04);
    }
    windowAt(s, g, w / 2 + 0.04, y, 0, Math.PI / 2);
    windowAt(s, g, -w / 2 - 0.04, y, 0, Math.PI / 2);
  }
  gable(s, w, d, d * 0.55, 0.6 + h, roof, P.plaster);
  s.box(0.7, 2.4, 0.7, P.darkStone, [w / 3, h + 1.9, -d / 5]);
  s.box(0.9, 0.2, 0.9, P.stone, [w / 3, h + 3.1, -d / 5]);
}

function turret(s: GeoBuilder, g: GeoBuilder, x: number, h: number, r: number) {
  s.cyl(r, r * 1.12, h, P.stone, [x, h / 2, 0], 10);
  s.cyl(r * 1.18, r * 1.18, 0.5, P.marbleShade, [x, h, 0], 10);
  s.cone(r * 1.35, r * 2.2, P.slate, [x, h + 0.25 + r * 1.1, 0], 10);
  g.add(new THREE.SphereGeometry(0.22, 8, 6), P.gold, { p: [x, h + 0.4 + r * 2.2, 0] });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    g.box(0.3, 0.9, 0.1, P.window, [x + Math.sin(a) * r * 1.01, h * 0.7, Math.cos(a) * r * 1.01], [0, a, 0]);
  }
}

function column(s: GeoBuilder, x: number, z: number, h: number, base = 0) {
  s.box(1.3, 0.35, 1.3, P.marbleShade, [x, base + 0.18, z]);
  s.cyl(0.36, 0.45, h, P.marble, [x, base + 0.35 + h / 2, z], 12);
  s.cyl(0.55, 0.4, 0.3, P.gold, [x, base + 0.45 + h, z], 12);
  s.box(1.15, 0.25, 1.15, P.marble, [x, base + 0.7 + h, z]);
}

function arc(s: GeoBuilder, radius: number, tube: number, color: string, p: [number, number, number], sy = 1) {
  s.add(new THREE.TorusGeometry(radius, tube, 6, 20, Math.PI), color, { p, s: [1, sy, 1] });
}

const DECK_LEN = 28;
export const bridgeDeck = (z: number) => 1.55 + Math.cos(Math.max(-1, Math.min(1, z / (DECK_LEN / 2))) * (Math.PI / 2)) * 2.1;

export const architecturePrefabs: PrefabDef[] = [
  {
    key: "house", label: "Timber Cottage", category: "Buildings", icon: "🏠", colliders: [{ hx: 3.2, hz: 2.6 }],
    build: (s, g) => house(s, g, 6, 4.8, 1, P.terracotta),
  },
  {
    key: "houseTall", label: "Guild Townhouse", category: "Buildings", icon: "🏘️", colliders: [{ hx: 3, hz: 2.8 }],
    build: (s, g) => house(s, g, 5.6, 5.2, 2, P.slate),
  },
  {
    key: "tavern", label: "The Gilded Stag", category: "Buildings", icon: "🍺", colliders: [{ hx: 5.2, hz: 3.2 }],
    build: (s, g) => {
      house(s, g, 10, 6, 2, P.terracotta);
      s.box(0.15, 0.15, 1.6, P.timber, [3, 3.6, 3.8]);
      s.box(0.1, 1, 1.1, P.wood, [3, 2.9, 4.1]);
      g.box(0.14, 0.45, 0.45, P.gold, [3, 2.9, 4.1], [Math.PI / 4, 0, 0]);
    },
  },
  {
    key: "barn", label: "Harvest Barn", category: "Buildings", icon: "🛖", colliders: [{ hx: 4.2, hz: 3.2 }],
    build: (s) => {
      s.box(8, 3.6, 6, "#8a3f2a", [0, 1.8, 0]);
      for (let x = -4; x <= 4; x += 1) s.box(0.08, 3.6, 6.08, "#6c2f20", [x, 1.8, 0]);
      s.box(2.6, 2.8, 0.2, P.wood, [0, 1.4, 3.05]);
      s.box(0.15, 3.6, 0.1, P.plaster, [0, 1.4, 3.18], [0, 0, 0.75]);
      s.box(0.15, 3.6, 0.1, P.plaster, [0, 1.4, 3.18], [0, 0, -0.75]);
      gable(s, 8, 6, 3, 3.6, P.thatch, "#8a3f2a");
    },
  },
  {
    key: "wallSegment", label: "Rampart", category: "Town", icon: "🧱", colliders: [{ hx: 5.2, hz: 1 }],
    build: (s) => {
      s.box(10.4, 7, 1.6, P.stone, [0, 1.5, 0]);
      s.box(10.4, 0.4, 2.1, P.marbleShade, [0, 5.1, 0]);
      for (let x = -4.4; x <= 4.4; x += 1.75) s.box(0.95, 0.9, 0.45, P.stone, [x, 5.7, 0.78]);
      for (let i = 0; i < 24; i++) s.box(1.1, 0.45, 1.68, i % 3 ? "#8c8376" : "#aaa193", [-4.6 + (i % 8) * 1.3 + (i % 3) * 0.2, 0.7 + Math.floor(i / 8) * 1.4, 0]);
    },
  },
  {
    key: "wallTower", label: "Wall Tower", category: "Towers", icon: "🗼", colliders: [{ r: 2.6 }],
    build: (s, g) => turret(s, g, 0, 9, 2.3),
  },
  {
    key: "gatehouse", label: "Sunward Gate", category: "Towers", icon: "🏰",
    colliders: [{ x: -4.9, hx: 2.3, hz: 2 }, { x: 4.9, hx: 2.3, hz: 2 }],
    build: (s, g) => {
      turret(s, g, -5.2, 11, 2.1);
      turret(s, g, 5.2, 11, 2.1);
      s.box(7.4, 3, 2.4, P.stone, [0, 7.4, 0]);
      arc(s, 3.2, 0.45, P.marble, [0, 3.2, 1.1]);
      arc(s, 3.2, 0.45, P.marble, [0, 3.2, -1.1]);
      for (const x of [-3.3, 3.3]) s.box(0.8, 7, 2.6, P.marbleShade, [x, 2.6, 0]);
      for (let x = -3; x <= 3; x += 1.5) s.box(0.8, 0.9, 2.6, P.stone, [x, 9.3, 0]);
      for (const z of [1.28, -1.28]) {
        s.box(1.5, 2.6, 0.08, P.banner, [0, 7.3, z]);
        g.add(new THREE.OctahedronGeometry(0.42), P.gold, { p: [0, 7.5, z * 1.05], s: [1, 1.4, 0.3] });
      }
    },
  },
  {
    key: "spire", label: "Spire of Dawn", category: "Towers", icon: "✨", colliders: [{ r: 7 }],
    build: (s, g) => {
      s.cyl(8, 9, 2, P.marbleShade, [0, 0, 0], 16);
      s.cyl(6.4, 7.2, 1.2, P.marble, [0, 1.6, 0], 16);
      const tiers = [[4.6, 5.4, 15], [3.4, 4, 13], [2.4, 2.9, 11], [1.6, 2, 8]];
      let y = 2;
      tiers.forEach(([top, bottom, h], t) => {
        s.cyl(top, bottom, h, P.marble, [0, y + h / 2, 0], 12);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + t * 0.3;
          const r = (top + bottom) / 2;
          s.box(0.35, h, 0.6, P.marbleShade, [Math.sin(a) * r, y + h / 2, Math.cos(a) * r], [0, a, 0]);
          g.box(0.55, 2.3, 0.2, P.window, [Math.sin(a + 0.52) * r * 0.97, y + h * 0.55, Math.cos(a + 0.52) * r * 0.97], [0, a + 0.52, 0]);
        }
        y += h;
        s.cyl(top + 1.2, top + 0.4, 0.7, P.gold, [0, y, 0], 12);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          s.cone(0.3, 2.2, P.marble, [Math.sin(a) * (top + 0.9), y + 1.4, Math.cos(a) * (top + 0.9)], 6);
        }
      });
      s.cone(2.1, 10, P.gold, [0, y + 5, 0], 12);
      g.add(new THREE.OctahedronGeometry(1.1), "#ffd36a", { p: [0, y + 11.4, 0], s: [1, 1.7, 1] });
      g.add(new THREE.TorusGeometry(2.3, 0.1, 6, 32), "#ffd36a", { p: [0, y + 11.4, 0], r: [1.2, 0, 0.2] });
    },
  },
  {
    key: "bridge", label: "Lanternstone Bridge", category: "Town", icon: "🌉", anchor: "water",
    deck: { hx: 3.6, hz: DECK_LEN / 2, y: bridgeDeck },
    colliders: [{ x: -4, hx: 0.35, hz: 12 }, { x: 4, hx: 0.35, hz: 12 }],
    build: (s, g) => {
      const n = 28;
      for (let i = 0; i < n; i++) {
        const z = -DECK_LEN / 2 + (i + 0.5) * (DECK_LEN / n);
        const y = bridgeDeck(z);
        const tilt = Math.atan2(bridgeDeck(z - 0.5) - bridgeDeck(z + 0.5), 1);
        s.box(7.6, 0.65, DECK_LEN / n + 0.12, i % 2 ? "#b3a996" : "#a69c8a", [0, y - 0.32, z], [tilt, 0, 0]);
        s.box(2.4, 0.04, DECK_LEN / n + 0.12, "#d9aa45", [0, y + 0.02, z], [tilt, 0, 0]);
        for (const x of [-4, 4]) s.box(0.5, 0.9, DECK_LEN / n + 0.1, P.stone, [x, y + 0.3, z], [tilt, 0, 0]);
      }
      for (const z of [-12.5, -4.3, 4.3, 12.5]) s.box(8.6, 5, 1.7, P.darkStone, [0, bridgeDeck(z) - 3.1, z]);
      for (const x of [-3.7, 3.7]) for (const z of [-8.4, 0, 8.4]) {
        s.add(new THREE.TorusGeometry(3.3, 0.5, 6, 16, Math.PI), P.stone, { p: [x, bridgeDeck(z) - 4.2, z], r: [0, Math.PI / 2, 0], s: [1, 0.95, 1] });
      }
      for (const x of [-4, 4]) for (const z of [-12.6, 0, 12.6]) {
        const y = bridgeDeck(z);
        s.box(0.7, 1.7, 0.7, P.marbleShade, [x, y + 0.7, z]);
        s.cone(0.5, 0.4, P.gold, [x, y + 2.35, z], 4, [0, Math.PI / 4, 0]);
        g.box(0.4, 0.55, 0.4, "#f0a840", [x, y + 1.85, z]);
      }
    },
  },
  {
    key: "column", label: "Marble Column", category: "Ruins", icon: "🏛️", colliders: [{ r: 0.65 }],
    build: (s) => column(s, 0, 0, 6),
  },
  {
    key: "brokenColumn", label: "Fallen Column", category: "Ruins", icon: "🪵", colliders: [{ r: 0.8 }],
    build: (s) => {
      s.box(1.3, 0.35, 1.3, P.marbleShade, [0, 0.18, 0]);
      s.cyl(0.4, 0.45, 2.1, P.marble, [0, 1.4, 0], 12);
      s.cyl(0.38, 0.4, 2.4, P.marbleShade, [1.6, 0.4, 0.8], 12, [0, 0.6, Math.PI / 2]);
      s.blob(0.4, P.marble, [-0.9, 0.2, 0.6]);
      s.blob(0.6, "#5f7a3a", [0.2, 0.2, -0.5], [1.2, 0.4, 1]);
    },
  },
  {
    key: "arch", label: "Elven Arch", category: "Ruins", icon: "⛩️", colliders: [{ x: -2.6, r: 0.65 }, { x: 2.6, r: 0.65 }],
    build: (s, g) => {
      column(s, -2.6, 0, 5);
      column(s, 2.6, 0, 5);
      arc(s, 2.6, 0.32, P.marble, [0, 5.8, 0], 1.35);
      arc(s, 2.0, 0.1, P.gold, [0, 5.8, 0], 1.35);
      g.add(new THREE.OctahedronGeometry(0.35), "#7fd8c8", { p: [0, 9.4, 0], s: [1, 1.6, 1] });
    },
  },
  {
    key: "elvenTower", label: "Elven Watchspire", category: "Towers", icon: "🗼", colliders: [{ r: 3 }],
    build: (s, g) => {
      s.cyl(3, 3.4, 1, P.marbleShade, [0, 0.3, 0], 10);
      s.cyl(1.7, 2.4, 13, P.marble, [0, 7, 0], 10);
      s.cyl(2.7, 1.9, 0.8, P.marbleShade, [0, 13.8, 0], 10);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        s.cyl(0.16, 0.2, 3, P.marble, [Math.sin(a) * 2.2, 15.6, Math.cos(a) * 2.2], 6);
      }
      s.cyl(2.6, 2.6, 0.35, P.gold, [0, 17.2, 0], 10);
      s.cone(2.5, 5.5, "#3f7f78", [0, 20.1, 0], 10);
      s.cone(0.25, 2.4, P.gold, [0, 23.6, 0], 6);
      g.add(new THREE.OctahedronGeometry(0.7), "#8ff0dc", { p: [0, 15.4, 0], s: [1, 1.6, 1] });
      for (let i = 0; i < 3; i++) g.box(0.4, 1.4, 0.15, P.window, [0, 4 + i * 3.2, 2.3 - i * 0.18]);
    },
  },
  {
    key: "pavilion", label: "Moon Pavilion", category: "Ruins", icon: "🕌",
    colliders: [0, 1, 2, 3, 4, 5].map((i) => ({ x: Math.sin((i / 6) * Math.PI * 2) * 3.6, z: Math.cos((i / 6) * Math.PI * 2) * 3.6, r: 0.55 })),
    build: (s, g) => {
      s.cyl(4.6, 5, 0.3, P.marbleShade, [0, 0, 0], 16);
      for (let i = 0; i < 6; i++) column(s, Math.sin((i / 6) * Math.PI * 2) * 3.6, Math.cos((i / 6) * Math.PI * 2) * 3.6, 4.2, 0.1);
      s.cyl(4.4, 4.4, 0.45, P.marble, [0, 5.4, 0], 18);
      s.add(new THREE.SphereGeometry(4, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), "#4d8a80", { p: [0, 5.6, 0], s: [1, 0.65, 1] });
      s.cone(0.3, 1.8, P.gold, [0, 9, 0], 6);
      g.add(new THREE.SphereGeometry(0.4, 10, 8), "#cfe8ff", { p: [0, 4.6, 0] });
    },
  },
  {
    key: "statue", label: "Star-Queen Statue", category: "Ruins", icon: "🗽", colliders: [{ r: 1.4 }],
    build: (s, g) => {
      s.box(2.4, 1.4, 2.4, P.marbleShade, [0, 0.7, 0]);
      s.box(2.7, 0.25, 2.7, P.gold, [0, 1.5, 0]);
      s.cone(1.1, 3.8, P.marble, [0, 3.5, 0], 12);
      s.cyl(0.35, 0.5, 1.2, P.marble, [0, 4.8, 0], 10);
      s.add(new THREE.SphereGeometry(0.42, 12, 10), P.marble, { p: [0, 5.75, 0] });
      for (const x of [-1, 1]) s.cyl(0.13, 0.17, 1.8, P.marble, [x * 0.6, 5.5, 0], 6, [0, 0, -x * 0.65]);
      g.add(new THREE.OctahedronGeometry(0.45), "#ffd98a", { p: [0, 7, 0] });
    },
  },
  {
    key: "rubble", label: "Marble Rubble", category: "Ruins", icon: "🧩", colliders: [{ r: 1 }],
    build: (s) => {
      s.box(1.6, 0.6, 1, P.marble, [0, 0.25, 0], [0.1, 0.5, 0.15]);
      s.box(0.9, 0.5, 0.8, P.marbleShade, [1.1, 0.2, 0.6], [0.3, 1.2, 0]);
      s.box(0.6, 0.45, 0.6, P.marble, [-0.9, 0.2, -0.6], [0, 0.8, 0.4]);
      s.blob(0.6, "#64803c", [0.3, 0.05, -0.4], [1.4, 0.3, 1.2]);
    },
  },
];
