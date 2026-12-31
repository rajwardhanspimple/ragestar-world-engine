/**
 * @purpose Editor chrome: hierarchy, asset palette, toolbar, world settings, validation and status bar.
 */
import { useMemo, useState } from "react";
import { PAINTS, PREFABS } from "../../../../packages/world/src";
import type { Category } from "../../../../packages/world/src";
import { BUDGETS } from "../../../../packages/editor/src";
import type { Weather } from "../../../../packages/shared/src";
import type { Studio } from "../studio";
import { useChannel } from "./common";
import { Inspector } from "./Inspector";
import { Minimap } from "./Minimap";

function Hierarchy({ studio }: { studio: Studio }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({ Characters: true });
  const ed = studio.editor;
  const selected = ed.selectedId ? studio.store.get(ed.selectedId) : null;
  const q = query.toLowerCase();
  const groups = new Map<string, typeof studio.store.doc.entities>();
  for (const e of studio.store.doc.entities) {
    if (q && !`${e.name} ${e.prefab} ${e.group}`.toLowerCase().includes(q)) continue;
    if (!groups.has(e.group)) groups.set(e.group, []);
    groups.get(e.group)!.push(e);
  }
  const setMany = (list: typeof studio.store.doc.entities, key: "visible" | "locked") => {
    const value = !list.every((e) => e[key]);
    studio.history.commit(`Toggle ${key}`, list.map((e) => [e.id, { ...e, [key]: value }]));
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <input className="field m-2 !w-auto" placeholder="Search scene…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search scene" />
      <div className="scroll min-h-0 flex-1 px-1 pb-2" role="tree">
        <p className="px-2 py-0.5 font-display text-xs text-gold-bright">⛰ {studio.store.doc.name}</p>
        {[...groups].map(([name, list]) => {
          const expanded = q ? true : (open[name] ?? selected?.group === name);
          return (
            <div key={name} role="treeitem" aria-expanded={expanded}>
              <div className="group flex items-center rounded px-1 hover:bg-white/5">
                <button className="flex-1 truncate py-0.5 text-left text-[15px] font-bold" onClick={() => setOpen({ ...open, [name]: !expanded })}>
                  {expanded ? "▾" : "▸"} {name} <span className="text-xs font-normal text-parch/50">{list.length}</span>
                </button>
                <button className="px-1 text-xs opacity-60 hover:opacity-100" title="Toggle folder visibility" onClick={() => setMany(list, "visible")}>{list.every((e) => e.visible) ? "👁" : "—"}</button>
                <button className="px-1 text-xs opacity-60 hover:opacity-100" title="Toggle folder lock" onClick={() => setMany(list, "locked")}>{list.every((e) => e.locked) ? "🔒" : "🔓"}</button>
              </div>
              {expanded && list.map((e) => (
                <div key={e.id} className={`ml-4 flex items-center rounded pl-1 ${e.id === ed.selectedId ? "bg-gold/30" : "hover:bg-white/5"}`}>
                  <button className={`flex-1 truncate py-px text-left font-sans text-xs ${e.visible ? "" : "line-through opacity-50"}`} onClick={() => ed.select(e.id)} onDoubleClick={() => ed.focus(e.id)} title="Double-click to focus">
                    {PREFABS.find((p) => p.key === e.prefab)?.icon ?? "⚠️"} {e.name}
                  </button>
                  <button className="px-1 text-[10px] opacity-50 hover:opacity-100" title="Visibility" onClick={() => studio.history.commit(`Toggle visibility of ${e.name}`, [[e.id, { ...e, visible: !e.visible }]])}>{e.visible ? "👁" : "—"}</button>
                  <button className="px-1 text-[10px] opacity-50 hover:opacity-100" title="Lock" onClick={() => studio.history.commit(`Toggle lock of ${e.name}`, [[e.id, { ...e, locked: !e.locked }]])}>{e.locked ? "🔒" : "🔓"}</button>
                </div>
              ))}
            </div>
          );
        })}
        {!groups.size && <p className="p-3 text-center text-parch/60">No matches.</p>}
      </div>
    </div>
  );
}

function Palette({ studio }: { studio: Studio }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category | "All">("All");
  const ed = studio.editor;
  const categories = [...new Set(PREFABS.map((p) => p.category))];
  const list = PREFABS.filter((p) => (category === "All" || p.category === category) && `${p.label} ${p.key} ${p.category}`.toLowerCase().includes(query.toLowerCase()));
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1.5 p-2">
      <input className="field" placeholder="Search assets…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search assets" />
      <select className="field" value={category} onChange={(e) => setCategory(e.target.value as Category | "All")} aria-label="Category">
        <option value="All">All categories</option>
        {categories.map((c) => <option key={c}>{c}</option>)}
      </select>
      <div className="scroll grid min-h-0 flex-1 grid-cols-2 content-start gap-1.5">
        {list.map((p) => (
          <button
            key={p.key}
            className={`btn !h-[104px] flex-col !gap-0 !px-1 ${ed.tool === "place" && ed.placePrefab === p.key ? "on" : ""}`}
            title={`${p.label} — click, then click terrain to place`}
            onClick={() => (ed.tool === "place" && ed.placePrefab === p.key ? ed.setTool("select") : ed.setTool("place", p.key))}
          >
            {studio.thumbnails[p.key] ? <img src={studio.thumbnails[p.key]} alt="" className="h-16 w-16" draggable={false} /> : <span className="flex h-16 items-center text-3xl">{p.icon}</span>}
            <span className="w-full truncate text-xs">{p.label}</span>
          </button>
        ))}
        {!list.length && <p className="col-span-2 p-3 text-center text-parch/60">No assets match.</p>}
      </div>
    </div>
  );
}

function WorldPanel({ studio }: { studio: Studio }) {
  const env = studio.store.doc.env;
  const clock = `${String(Math.floor(env.time)).padStart(2, "0")}:${String(Math.floor((env.time % 1) * 60)).padStart(2, "0")}`;
  const counts = new Map<string, number>();
  studio.store.doc.entities.forEach((e) => counts.set(e.prefab, (counts.get(e.prefab) ?? 0) + 1));
  return (
    <div className="space-y-3 p-2.5">
      <div>
        <p className="eyebrow">Time of day · {clock}</p>
        <input type="range" min={0} max={23.9} step={0.1} value={env.time} aria-label="Time of day" onChange={(e) => studio.setEnv({ time: +e.target.value })} />
        <div className="grid grid-cols-4 gap-1">
          {([["Dawn", 6.6], ["Noon", 12], ["Golden", 18.2], ["Night", 22]] as const).map(([l, t]) => <button key={l} className={`btn !px-1 text-sm ${Math.abs(env.time - t) < 0.05 ? "on" : ""}`} onClick={() => studio.setEnv({ time: t })}>{l}</button>)}
        </div>
      </div>
      <div>
        <p className="eyebrow">Weather</p>
        <div className="grid grid-cols-3 gap-1">
          {(["clear", "mist", "rain"] as Weather[]).map((w) => <button key={w} className={`btn capitalize ${env.weather === w ? "on" : ""}`} onClick={() => studio.setEnv({ weather: w })}>{w}</button>)}
        </div>
      </div>
      <label className="flex items-center gap-2"><input type="checkbox" checked={env.dayCycle} onChange={(e) => studio.setEnv({ dayCycle: e.target.checked })} />Day–night cycle during play</label>
      <div>
        <p className="eyebrow">Scene name</p>
        <input className="field" value={studio.store.doc.name} aria-label="Scene name" onChange={(e) => { studio.store.doc.name = e.target.value; studio.store.emit({ type: "env" }); studio.ui.emit(); }} />
      </div>
      <div>
        <p className="eyebrow">Objects · {studio.store.doc.entities.length} entities · {studio.world.forest.count} scattered</p>
        <div className="grid grid-cols-2 gap-x-2 font-sans text-xs">
          {[...counts].sort((a, b) => b[1] - a[1]).map(([k, v]) => <div key={k} className="flex justify-between border-b border-white/5"><span>{k}</span><span className="text-gold-bright">{v}</span></div>)}
        </div>
      </div>
    </div>
  );
}

function ValidationPanel({ studio }: { studio: Studio }) {
  const issues = studio.validate();
  const meters: Array<[string, number, number]> = [
    ["Entities", studio.store.doc.entities.length, BUDGETS.entities],
    ["Draw calls", studio.pipeline.drawCalls, BUDGETS.drawCalls],
    ["Triangles", studio.pipeline.triangles, BUDGETS.triangles],
  ];
  return (
    <div className="space-y-2 p-2.5">
      {meters.map(([label, v, max]) => (
        <div key={label}>
          <div className="flex justify-between font-sans text-xs"><span>{label}</span><span>{v.toLocaleString()} / {max.toLocaleString()}</span></div>
          <div className="h-1.5 rounded bg-black/40"><div className={`h-full rounded ${v > max ? "bg-[#ff6a5a]" : "bg-gold"}`} style={{ width: `${Math.min(100, (v / max) * 100)}%` }} /></div>
        </div>
      ))}
      {!issues.length && <p className="rounded border border-[#7fbf6a]/50 bg-[#7fbf6a]/10 p-2">✓ Scene passes all checks.</p>}
      {issues.map((i, n) => (
        <button
          key={n}
          className={`block w-full rounded border p-1.5 text-left text-sm ${i.level === "error" ? "border-[#ff6a5a]/60 bg-[#ff6a5a]/10" : "border-gold/40 bg-gold/10"} ${i.id ? "cursor-pointer" : "cursor-default"}`}
          onClick={() => { if (i.id) { studio.editor.select(i.id); studio.editor.focus(i.id); } }}
        >
          {i.level === "error" ? "⛔" : "⚠️"} {i.message}
        </button>
      ))}
    </div>
  );
}

export function EditorUI({ studio, play }: { studio: Studio; play: (at?: { x: number; z: number }) => void }) {
  const version = useChannel(studio.ui);
  useChannel(studio.frame);
  const [left, setLeft] = useState<"scene" | "assets">("scene");
  const [right, setRight] = useState<"inspect" | "world" | "validate">("inspect");
  const [showLeft, setShowLeft] = useState(() => window.innerWidth >= 900);
  const [showRight, setShowRight] = useState(() => window.innerWidth >= 900);
  const ed = studio.editor;
  const issues = useMemo(() => studio.validate(), [studio, version]);
  const errors = issues.filter((i) => i.level === "error").length;
  const tab = (on: boolean) => `btn flex-1 !rounded-none !border-0 !border-b-2 text-sm ${on ? "!border-b-gold text-gold-bright" : "!border-b-transparent opacity-70"}`;
  const brushing = ed.tool === "sculpt" || ed.tool === "paint";

  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      {showLeft && (
        <aside className="panel pointer-events-auto absolute bottom-10 left-2 top-[62px] z-10 flex w-60 flex-col">
          <div className="flex">
            <button className={tab(left === "scene")} onClick={() => setLeft("scene")}>Hierarchy</button>
            <button className={tab(left === "assets")} onClick={() => setLeft("assets")}>Palette</button>
          </div>
          {left === "scene" ? <Hierarchy studio={studio} /> : <Palette studio={studio} />}
        </aside>
      )}
      {showRight && (
        <aside className="panel pointer-events-auto absolute bottom-10 right-2 top-[62px] z-10 flex w-[268px] flex-col">
          <div className="flex">
            <button className={tab(right === "inspect")} onClick={() => setRight("inspect")}>Inspector</button>
            <button className={tab(right === "world")} onClick={() => setRight("world")}>World</button>
            <button className={tab(right === "validate")} onClick={() => setRight("validate")}>Checks{issues.length ? ` ${issues.length}` : ""}</button>
          </div>
          <div className="scroll min-h-0 flex-1">
            {right === "inspect" ? <Inspector studio={studio} /> : right === "world" ? <WorldPanel studio={studio} /> : <ValidationPanel studio={studio} />}
          </div>
        </aside>
      )}

      <div className={`absolute top-[62px] flex flex-col items-center gap-1.5 ${showLeft ? "left-[254px]" : "left-2"} ${showRight ? "right-[282px]" : "right-2"}`}>
        <div className="panel pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1 p-1 [&_.btn]:!gap-1 [&_.btn]:!px-2 [&_.btn]:text-[15px]">
          <button className={`btn ${showLeft ? "on" : ""}`} title="Toggle hierarchy / palette" aria-label="Toggle left panel" onClick={() => setShowLeft(!showLeft)}>☰</button>
          <button className={`btn ${ed.tool === "select" ? "on" : ""}`} onClick={() => ed.setTool("select")} title="Select & move (V)" aria-label="Select">➤<span className="hidden min-[1360px]:inline">Select</span></button>
          <button className={`btn ${ed.tool === "place" ? "on" : ""}`} onClick={() => { setLeft("assets"); setShowLeft(true); ed.setTool("place", ed.placePrefab ?? "house"); }} title="Place assets" aria-label="Place">＋<span className="hidden min-[1360px]:inline">Place</span></button>
          <button className={`btn ${ed.tool === "sculpt" ? "on" : ""}`} onClick={() => ed.setTool("sculpt")} title="Sculpt terrain (B)" aria-label="Sculpt">⛰<span className="hidden min-[1360px]:inline">Sculpt</span></button>
          <button className={`btn ${ed.tool === "paint" ? "on" : ""}`} onClick={() => ed.setTool("paint")} title="Paint terrain (N)" aria-label="Paint">🖌<span className="hidden min-[1360px]:inline">Paint</span></button>
          <button className={`btn ${ed.showGrid ? "on" : ""}`} onClick={() => { ed.showGrid = !ed.showGrid; studio.ui.emit(); }} title="Grid (G)" aria-label="Grid">▦<span className="hidden min-[1360px]:inline">Grid</span></button>
          <select className="field !w-auto" value={ed.snap} onChange={(e) => { ed.snap = +e.target.value; studio.ui.emit(); }} aria-label="Snap" title="Snap (X)">
            <option value={0}>Snap off</option><option value={1}>Snap 1m</option><option value={2}>Snap 2m</option><option value={4}>Snap 4m</option>
          </select>
          <button className="btn" disabled={!studio.history.undoLabel} onClick={() => studio.doHistory("undo")} title={`Undo ${studio.history.undoLabel ?? ""} (Ctrl+Z)`}>↶</button>
          <button className="btn" disabled={!studio.history.redoLabel} onClick={() => studio.doHistory("redo")} title={`Redo ${studio.history.redoLabel ?? ""} (Ctrl+Y)`}>↷</button>
          <button className="btn btn-gold" onClick={() => play()} title="Test as the character (Tab)">▶ Play</button>
          <button className="btn" onClick={() => play({ x: ed.target.x, z: ed.target.z })} title="Spawn at the camera focus point">▶ Here</button>
          <button className={`btn ${showRight ? "on" : ""}`} title="Toggle inspector" aria-label="Toggle right panel" onClick={() => setShowRight(!showRight)}>ⓘ</button>
        </div>
        {brushing && (
          <div className="panel pointer-events-auto flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 text-sm">
            {ed.tool === "sculpt" ? (
              (["raise", "lower", "smooth", "flatten"] as const).map((m) => <button key={m} className={`btn capitalize ${ed.brush.mode === m ? "on" : ""}`} onClick={() => { ed.brush.mode = m; studio.ui.emit(); }}>{m}</button>)
            ) : (
              PAINTS.map((p) => (
                <button key={p.id} className={`h-7 w-7 rounded-md border-2 ${ed.brush.paint === p.id ? "border-white" : "border-transparent"}`} style={{ background: p.id ? p.color : "repeating-linear-gradient(45deg,#555 0 5px,#999 5px 10px)" }} title={p.id ? p.name : "Erase paint"} aria-label={p.name} onClick={() => { ed.brush.paint = p.id; studio.ui.emit(); }} />
              ))
            )}
            <label className="flex items-center gap-1">Size {ed.brush.radius}<input className="!w-24" type="range" min={3} max={28} value={ed.brush.radius} onChange={(e) => { ed.brush.radius = +e.target.value; studio.ui.emit(); }} /></label>
            {ed.tool === "sculpt" && <label className="flex items-center gap-1">Strength<input className="!w-24" type="range" min={0.1} max={1.5} step={0.1} value={ed.brush.strength} onChange={(e) => { ed.brush.strength = +e.target.value; studio.ui.emit(); }} /></label>}
          </div>
        )}
      </div>

      <div className={`absolute bottom-12 hidden md:block ${showRight ? "right-[282px]" : "right-2"}`}>
        <Minimap studio={studio} size={140} />
      </div>

      <footer className="panel pointer-events-auto absolute inset-x-2 bottom-1 flex h-8 items-center gap-3 overflow-hidden whitespace-nowrap px-3 font-sans text-[11px] text-parch/75">
        <span>{studio.store.doc.entities.length} entities</span>
        <span>{studio.world.forest.count} foliage</span>
        <span className={errors ? "text-[#ff8a7a]" : "text-[#a9d67a]"}>{errors ? `⛔ ${errors} errors` : "✓ valid"}</span>
        <span>{studio.fps} fps · {studio.pipeline.drawCalls} draws</span>
        <span>{studio.savedAt ? `Autosaved ${new Date(studio.savedAt).toLocaleTimeString()}` : "Autosave ready"}</span>
        <span className="ml-auto truncate">
          {ed.tool === "place" ? `Placing ${ed.placePrefab} — click terrain · R rotates · Esc done` : brushing ? "Drag to brush · Right-drag orbit · Esc done" : "Click select · drag move · right-drag orbit · shift-drag pan · wheel zoom"}
        </span>
      </footer>
    </div>
  );
}
