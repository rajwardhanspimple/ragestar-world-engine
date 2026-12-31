/**
 * @purpose North-up minimap painted from live terrain data with actors and objective markers.
 */
import { useEffect, useRef } from "react";
import { LANDMARKS, RIVER, ROAD, STREAM } from "../../../../packages/world/src";
import type { Studio } from "../studio";
import { useChannel } from "./common";

const N = 257;

function paintTerrain(studio: Studio) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = N;
  const g = canvas.getContext("2d")!;
  const img = g.createImageData(N, N);
  const color = studio.world.terrain.mesh.geometry.attributes.color;
  const normal = studio.world.terrain.mesh.geometry.attributes.normal;
  const gamma = (v: number) => Math.min(255, Math.pow(v, 1 / 2.2) * 255);
  for (let i = 0; i < N * N; i++) {
    const shade = 0.65 + 0.55 * Math.max(0, normal.getX(i) * -0.6 + normal.getY(i) * 0.6);
    img.data.set([gamma(color.getX(i) * shade), gamma(color.getY(i) * shade), gamma(color.getZ(i) * shade), 255], i * 4);
  }
  g.putImageData(img, 0, 0);
  const px = (v: number) => ((v + 200) / 400) * N;
  const stroke = (line: Array<[number, number]>, style: string, width: number) => {
    g.strokeStyle = style;
    g.lineWidth = width;
    g.lineCap = g.lineJoin = "round";
    g.beginPath();
    line.forEach(([x, z], i) => (i ? g.lineTo(px(x), px(z)) : g.moveTo(px(x), px(z))));
    g.stroke();
  };
  stroke(RIVER, "#4aa6c4", 10);
  stroke(STREAM, "#4aa6c4", 6);
  stroke(ROAD, "#ffd66b", 3);
  return canvas;
}

export function Minimap({ studio, size = 180, range = 75 }: { studio: Studio; size?: number; range?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const map = useRef<HTMLCanvasElement | null>(null);
  const stamp = useRef("");
  const tick = useChannel(studio.frame);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const t = studio.store.doc.terrain;
    const key = `${studio.store.doc.seed}:${Object.keys(t.h).length}:${Object.keys(t.p).length}`;
    if (stamp.current !== key) {
      stamp.current = key;
      map.current = paintTerrain(studio);
    }
    const g = canvas.getContext("2d")!;
    const editing = studio.mode === "editor";
    const player = studio.session.player;
    const c = editing ? studio.editor.target : player.position;
    const view = editing ? 205 : range;
    const cx = editing ? 0 : c.x;
    const cz = editing ? 0 : c.z;
    const k = size / (view * 2);
    const sx = (x: number) => (x - cx) * k + size / 2;
    const sz = (z: number) => (z - cz) * k + size / 2;
    g.clearRect(0, 0, size, size);
    g.save();
    g.beginPath();
    g.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = "#1a2233";
    g.fillRect(0, 0, size, size);
    g.drawImage(map.current!, sx(-200), sz(-200), 400 * k, 400 * k);
    const dot = (x: number, z: number, color: string, r: number) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(sx(x), sz(z), r, 0, Math.PI * 2);
      g.fill();
    };
    for (const l of LANDMARKS) dot(l.x, l.z, l.color, 3);
    const collected = new Set(studio.session.save.collected);
    for (const e of studio.store.doc.entities) {
      if (!e.visible) continue;
      if (e.prefab === "shard" && !collected.has(e.id)) dot(e.position[0], e.position[2], "#ffd23d", 2);
      else if (e.prefab === "npc") dot(e.position[0], e.position[2], "#7ee7ff", 2.8);
      else if (editing && e.prefab === "wraith") dot(e.position[0], e.position[2], "#ff5a78", 2);
    }
    if (!editing) for (const p of studio.session.wraiths.positions()) dot(p.x, p.y, "#ff5a78", 2.6);
    const target = !editing && studio.session.objectiveTarget();
    if (target) {
      let x = sx(target.x) - size / 2;
      let z = sz(target.z) - size / 2;
      const d = Math.hypot(x, z);
      const max = size / 2 - 9;
      if (d > max) {
        x *= max / d;
        z *= max / d;
      }
      g.strokeStyle = "#fff2b0";
      g.lineWidth = 2;
      g.strokeRect(x + size / 2 - 4, z + size / 2 - 4, 8, 8);
    }
    // player / editor focus arrow
    const yaw = editing ? studio.editor.yaw : Math.PI - player.heading;
    g.translate(sx(c.x), sz(c.z));
    g.rotate(editing ? -yaw : yaw);
    g.fillStyle = "#fff";
    g.strokeStyle = "#1a1208";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, -8);
    g.lineTo(5.5, 6);
    g.lineTo(0, 3);
    g.lineTo(-5.5, 6);
    g.closePath();
    g.stroke();
    g.fill();
    g.restore();
  }, [tick, studio, size, range]);

  return (
    <canvas
      ref={ref}
      width={size}
      height={size}
      aria-label="Minimap"
      title={studio.mode === "editor" ? "Click to move the editor camera" : "Minimap · north is up"}
      className="pointer-events-auto rounded-full border-2 border-gold/70 shadow-[0_6px_24px_rgba(0,0,0,0.55)]"
      style={{ width: size, height: size }}
      onClick={(e) => {
        if (studio.mode !== "editor") return;
        const r = e.currentTarget.getBoundingClientRect();
        studio.editor.target.x = ((e.clientX - r.left) / r.width) * 410 - 205;
        studio.editor.target.z = ((e.clientY - r.top) / r.height) * 410 - 205;
      }}
    />
  );
}
