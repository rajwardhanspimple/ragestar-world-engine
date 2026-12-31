/**
 * @purpose Share, settings, help, satchel dialogs and first-run coach marks.
 */
import { useState } from "react";
import { QUALITY } from "../../../../packages/engine/src";
import type { QualityName } from "../../../../packages/engine/src";
import { ACHIEVEMENTS } from "../../../../packages/runtime/src";
import { SCENE_JSON_SCHEMA } from "../../../../packages/shared/src";
import type { Studio } from "../studio";
import { CopyButton, download, Modal, useChannel } from "./common";
import { repoFile } from "../repo/repo";

export function ShareModal({ studio, onClose }: { studio: Studio; onClose: () => void }) {
  useChannel(studio.ui);
  const [seed, setSeed] = useState(studio.store.doc.seed);
  const url = studio.shareUrl();
  const diff = studio.diff();
  const edits = diff.add.length + diff.mod.length + diff.del.length;
  const cells = Object.keys(diff.terrain.h).length + Object.keys(diff.terrain.p).length;
  return (
    <Modal title="Share this world" onClose={onClose}>
      <p className="mb-2 text-lg leading-snug">
        The link carries the seed, {edits} object edit{edits === 1 ? "" : "s"}, {cells} terrain cell{cells === 1 ? "" : "s"}, time and weather — compressed into the URL hash.
      </p>
      <div className="flex gap-2">
        <input className="field" readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Share link" />
        <CopyButton text={() => studio.shareUrl()} label="Copy link" className="btn btn-gold" />
      </div>
      <p className={`mt-1 text-sm ${url.length > 8000 ? "text-[#ffb06a]" : "text-parch/60"}`}>
        {url.length.toLocaleString()} characters{url.length > 8000 ? " — long links can be truncated by chat apps; prefer Export .json" : ""}
      </p>

      <h3 className="eyebrow mt-5">World seed</h3>
      <form className="mt-1 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); studio.regenerate(seed); }}>
        <input className="field !w-48 flex-1" value={seed} maxLength={40} onChange={(e) => setSeed(e.target.value)} aria-label="Seed" />
        <button type="button" className="btn" onClick={() => setSeed(`vale-${Math.floor(Math.random() * 1e6).toString(36)}`)}>🎲 Random</button>
        <button className="btn" type="submit">Regenerate world</button>
        <button type="button" className="btn" disabled={!studio.previousWorld} onClick={() => { studio.restorePrevious(); onClose(); }}>Restore previous</button>
      </form>
      <p className="mt-1 text-sm text-parch/60">Regenerating replaces current edits. “Restore previous” brings them back during this visit.</p>

      <h3 className="eyebrow mt-5">Files</h3>
      <div className="mt-1 flex flex-wrap gap-2">
        <button className="btn" onClick={() => download(`auric-road-${diff.seed}.json`, studio.projectJson(), "application/json")}>Export project (.json)</button>
        <label className="btn">
          Import project
          <input type="file" accept=".json" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { studio.importProject(await f.text()); onClose(); } }} />
        </label>
        <button className="btn" onClick={() => download("README.md", repoFile("README.md"))}>README.md</button>
        <button className="btn" onClick={() => download("ARCHITECTURE.md", repoFile("docs/ARCHITECTURE.md"))}>ARCHITECTURE.md</button>
        <button className="btn" onClick={() => download("scene.schema.json", JSON.stringify(SCENE_JSON_SCHEMA, null, 2), "application/json")}>Scene schema</button>
      </div>
    </Modal>
  );
}

export function SettingsModal({ studio, onClose }: { studio: Studio; onClose: () => void }) {
  useChannel(studio.ui);
  useChannel(studio.frame);
  const row = "flex items-center justify-between gap-4 py-1.5 text-lg";
  return (
    <Modal title="Settings" onClose={onClose}>
      <p className="eyebrow">Graphics quality</p>
      <div className="mt-1 grid grid-cols-4 gap-1.5">
        {(Object.keys(QUALITY) as QualityName[]).map((q) => (
          <button key={q} className={`btn capitalize ${studio.quality === q ? "on" : ""}`} onClick={() => studio.setQuality(q)}>{q}</button>
        ))}
      </div>
      <p className="mt-1 font-mono text-xs text-parch/65">
        {studio.fps} fps · {studio.pipeline.drawCalls} draw calls · {(studio.pipeline.triangles / 1000).toFixed(0)}k tris
        {studio.pipeline.software ? " · software renderer detected" : ""}
      </p>
      <p className="eyebrow mt-3">Sky</p>
      <label className={row}>Time of day<input className="!w-48" type="range" min={0} max={23.9} step={0.1} value={studio.store.doc.env.time} onChange={(e) => studio.setEnv({ time: +e.target.value })} /></label>
      <div className="grid grid-cols-3 gap-1.5">
        {(["clear", "mist", "rain"] as const).map((w) => <button key={w} className={`btn capitalize ${studio.store.doc.env.weather === w ? "on" : ""}`} onClick={() => studio.setEnv({ weather: w })}>{w}</button>)}
      </div>
      <label className={row}>Day–night cycle while playing<input type="checkbox" checked={studio.store.doc.env.dayCycle} onChange={(e) => studio.setEnv({ dayCycle: e.target.checked })} /></label>
      <label className={row}>Auto-lower quality when slow<input type="checkbox" checked={studio.autoQuality} onChange={(e) => studio.setSetting({ autoQuality: e.target.checked })} /></label>
      <label className={row}>Show performance stats<input type="checkbox" checked={studio.showStats} onChange={(e) => studio.setSetting({ showStats: e.target.checked })} /></label>
      <label className={row}>Mute audio<input type="checkbox" checked={studio.audio.muted} onChange={(e) => studio.setSetting({ muted: e.target.checked })} /></label>
      <label className={row}>Volume<input className="!w-48" type="range" min={0} max={1} step={0.05} value={studio.audio.volume} onChange={(e) => studio.setSetting({ volume: +e.target.value })} /></label>
      <div className="mt-3 flex flex-wrap gap-2 border-t border-gold/20 pt-3">
        <button className="btn" onClick={() => { studio.session.newGame(); studio.toast({ kind: "info", title: "Journey progress reset" }); }}>Reset journey progress</button>
        <button className="btn" onClick={() => { studio.regenerate(studio.store.doc.seed); onClose(); }} title="Discard edits and rebuild from the seed (restorable from Share)">Discard world edits</button>
      </div>
    </Modal>
  );
}

const KEYS: Array<[string, Array<[string, string]>]> = [
  ["Everywhere", [["Tab", "World ⇄ Editor"], ["?", "This help"], ["Esc", "Close / pause / deselect"], ["M", "Mute"]]],
  ["Exploring", [["W A S D", "Move"], ["Shift", "Sprint"], ["Space", "Jump"], ["Drag", "Orbit camera"], ["P", "Pointer-lock look"], ["Wheel", "Zoom"], ["Click / J", "Light attack"], ["Q", "Dash"], ["R", "Mend (30 spirit)"], ["F", "Dawnburst (60 spirit)"], ["H", "Drink draught"], ["E", "Talk"], ["I", "Satchel"]]],
  ["Editor", [["V / B / N", "Select / Sculpt / Paint"], ["Click", "Select or place"], ["Drag object", "Move on terrain"], ["Right-drag", "Orbit"], ["Shift-drag", "Pan"], ["WASD, Q E", "Fly / turn camera"], ["R / Shift R", "Rotate ±15°"], ["Arrows", "Nudge"], ["F", "Focus selection"], ["G / X", "Grid / cycle snap"], ["Ctrl D", "Duplicate"], ["Del", "Delete"], ["Ctrl Z / Y", "Undo / Redo"], ["Ctrl S", "Save now"]]],
];

export function HelpModal({ onClose, replay }: { onClose: () => void; replay: () => void }) {
  return (
    <Modal title="Keyboard & mouse" onClose={onClose} wide>
      <div className="grid gap-5 sm:grid-cols-3">
        {KEYS.map(([title, rows]) => (
          <section key={title}>
            <p className="eyebrow mb-1">{title}</p>
            {rows.map(([k, v]) => (
              <div key={k + v} className="flex items-center justify-between gap-2 border-b border-white/5 py-1">
                <span className="kbd shrink-0">{k}</span>
                <span className="text-right text-[15px]">{v}</span>
              </div>
            ))}
          </section>
        ))}
      </div>
      <button className="btn mt-4" onClick={replay}>Replay onboarding tips</button>
    </Modal>
  );
}

export function InventoryModal({ studio, onClose }: { studio: Studio; onClose: () => void }) {
  useChannel(studio.ui);
  useChannel(studio.frame);
  const s = studio.session.save;
  const total = studio.store.doc.entities.filter((e) => e.prefab === "shard" && e.visible).length;
  const items = [
    ["🔶", "Golden shards", `${s.wallet} held · ${s.collected.length}/${total} found`],
    ["👻", "Wraith essence", `${s.essence}`],
    ["🧪", "Sunleaf draughts", `${s.draughts}`],
    ["⚔️", "Dawnsteel blade", "Equipped"],
    ["🧣", "Wayfarer's cloak", "Equipped"],
  ];
  return (
    <Modal title="Satchel & Deeds" onClose={onClose} wide>
      <div className="grid gap-2 sm:grid-cols-3">
        {items.map(([icon, name, value]) => (
          <div key={name} className="rounded-lg border border-gold/25 bg-black/25 p-2">
            <span className="text-2xl">{icon}</span>
            <p className="font-display text-sm">{name}</p>
            <p className="text-sm text-parch/70">{value}</p>
          </div>
        ))}
        <button className="btn btn-gold" disabled={s.draughts <= 0} onClick={() => studio.session.drink()}>Drink a draught</button>
      </div>
      <p className="eyebrow mb-1 mt-4">Achievements · {s.achievements.length}/{ACHIEVEMENTS.length}</p>
      <div className="grid gap-1.5 sm:grid-cols-2">
        {ACHIEVEMENTS.map((a) => {
          const got = s.achievements.includes(a.id);
          return (
            <div key={a.id} className={`rounded-lg border px-2 py-1 ${got ? "border-gold bg-gold/15" : "border-white/10 opacity-55"}`}>
              <p className="font-display text-sm">{got ? "★" : "☆"} {a.name}</p>
              <p className="text-sm">{a.text}</p>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

const TIPS: Record<"play" | "editor", Array<[string, string]>> = {
  play: [
    ["Walk the Gilded Road", "Move with WASD, drag to look around, Shift to sprint and Space to jump. Warden Elowen waits just ahead — press E."],
    ["Fight and mend", "Click or J strikes, Q dashes, R heals and F unleashes Dawnburst. The compass and minimap point to your objective."],
    ["Build the world", "Press Tab at any time to open the editor. Your changes persist, and Play drops you straight back in."],
  ],
  editor: [
    ["Select and move", "Click any object to select it, then drag it across the terrain. The Inspector on the right edits every property."],
    ["Place and sculpt", "Open the Palette to stamp new objects. B sculpts, N paints. Right-drag orbits, Shift-drag pans."],
    ["Test and share", "▶ Play tests instantly. Edits autosave; Share copies a link anyone can open."],
  ],
};

export function Onboarding({ mode }: { mode: "play" | "editor" }) {
  const key = `auric:tips:${mode}`;
  const [step, setStep] = useState(() => {
    try {
      return localStorage.getItem(key) ? -1 : 0;
    } catch {
      return 0;
    }
  });
  const tips = TIPS[mode];
  if (step < 0 || step >= tips.length) return null;
  const done = () => {
    try {
      localStorage.setItem(key, "1");
    } catch {
      /* private mode */
    }
    setStep(-1);
  };
  return (
    <div className={`panel rise pointer-events-auto absolute bottom-28 inset-x-0 z-20 mx-auto w-[min(380px,92vw)] p-3 ${mode === "play" ? "md:bottom-24 md:left-3 md:right-auto md:mx-0 md:w-80" : ""}`} role="note">
      <p className="eyebrow">Tip {step + 1} of {tips.length}</p>
      <p className="font-display text-gold-bright">{tips[step][0]}</p>
      <p className="leading-snug">{tips[step][1]}</p>
      <div className="mt-2 flex justify-between">
        <button className="btn" onClick={done}>Skip</button>
        <button className="btn btn-gold" onClick={() => (step === tips.length - 1 ? done() : setStep(step + 1))}>{step === tips.length - 1 ? "Begin" : "Next"}</button>
      </div>
    </div>
  );
}
