/**
 * @purpose Transform and property inspector for the selected entity.
 */
import { useEffect, useState } from "react";
import { getPrefab } from "../../../../packages/world/src";
import type { Vec3 } from "../../../../packages/shared/src";
import { DIALOGUE_REFS } from "../../../../packages/editor/src";
import type { Studio } from "../studio";

/** Commits on every valid keystroke, but lets the user type "-" or "" freely. */
function Num({ value, step, onChange, label, disabled }: { value: number; step: number; onChange: (v: number) => void; label: string; disabled: boolean }) {
  const [text, setText] = useState(String(value));
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    if (!focus) setText(String(Math.round(value * 100) / 100));
  }, [value, focus]);
  return (
    <input
      className="field"
      type="number"
      step={step}
      value={text}
      disabled={disabled}
      aria-label={label}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      onChange={(e) => {
        setText(e.target.value);
        const n = Number(e.target.value);
        if (e.target.value !== "" && Number.isFinite(n)) onChange(n);
      }}
    />
  );
}

export function Inspector({ studio }: { studio: Studio }) {
  const ed = studio.editor;
  const e = ed.selectedId ? studio.store.get(ed.selectedId) : null;
  const [uniform, setUniform] = useState(true);
  if (!e) {
    return (
      <div className="p-3 text-center text-parch/70">
        <p className="text-4xl">◇</p>
        <p className="text-lg">Nothing selected</p>
        <p className="text-sm">Click an object in the viewport or hierarchy.</p>
      </div>
    );
  }
  const locked = e.locked;
  const def = getPrefab(e.prefab);
  const vec = (key: "position" | "rotation" | "scale", i: number, v: number) => {
    const next = [...e[key]] as Vec3;
    if (key === "scale") {
      const s = Math.min(20, Math.max(0.05, v));
      if (uniform) {
        const ratio = s / (next[i] || 1);
        next.forEach((n, j) => (next[j] = Math.round(n * ratio * 1000) / 1000));
      } else next[i] = s;
    } else if (key === "position") next[i] = i === 1 ? Math.min(80, Math.max(-20, v)) : Math.min(190, Math.max(-190, v));
    else next[i] = v % 360;
    ed.update({ [key]: next }, "Transform", `${key}${i}`);
  };
  const row = (label: string, key: "position" | "rotation" | "scale", step: number) => (
    <div>
      <p className="eyebrow">{label}</p>
      <div className="grid grid-cols-3 gap-1">
        {["X", "Y", "Z"].map((axis, i) => (
          <label key={axis} className="flex items-center gap-1 text-[11px] text-parch/60">
            {axis}
            <Num key={`${e.id}${key}${i}`} label={`${label} ${axis}`} value={e[key][i]} step={step} disabled={locked} onChange={(v) => vec(key, i, v)} />
          </label>
        ))}
      </div>
    </div>
  );
  return (
    <div className="space-y-2.5 p-2.5">
      <div>
        <p className="eyebrow">Name</p>
        <input className="field" value={e.name} disabled={locked} aria-label="Name" onChange={(ev) => ed.update({ name: ev.target.value }, "Rename", "name")} />
        <p className="mt-0.5 font-mono text-[11px] text-parch/50">{def?.icon} {e.prefab} · {e.id}</p>
      </div>
      {row("Position (Y above ground)", "position", ed.snap || 0.5)}
      {row("Rotation °", "rotation", 15)}
      {row("Scale", "scale", 0.1)}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={uniform} onChange={(ev) => setUniform(ev.target.checked)} />Uniform scale</label>
      <div>
        <p className="eyebrow">Colour {def?.actor && e.prefab !== "shard" ? "(robe)" : "(tint)"}</p>
        <div className="flex gap-1">
          <input type="color" aria-label="Colour" disabled={locked || e.prefab === "shard"} value={e.color ?? def?.defaultColor ?? "#ffffff"} onChange={(ev) => ed.update({ color: ev.target.value }, "Recolour", "color")} className="h-8 w-12 cursor-pointer bg-transparent" />
          <button className="btn" disabled={locked || !e.color} onClick={() => ed.update({ color: undefined }, "Reset colour of")}>Reset</button>
        </div>
      </div>
      <div>
        <p className="eyebrow">Folder</p>
        <input className="field" value={e.group} disabled={locked} aria-label="Folder" onChange={(ev) => ed.update({ group: ev.target.value || "Placed" }, "Regroup", "group")} />
      </div>
      {e.prefab === "npc" && (
        <div>
          <p className="eyebrow">Dialogue ref</p>
          <select className="field" value={e.ref ?? ""} disabled={locked} onChange={(ev) => ed.update({ ref: ev.target.value || undefined }, "Set dialogue of")}>
            <option value="">(generic greeting)</option>
            {DIALOGUE_REFS.map((r) => <option key={r}>{r}</option>)}
          </select>
        </div>
      )}
      <div className="flex gap-4 text-sm">
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={e.visible} onChange={(ev) => ed.update({ visible: ev.target.checked }, "Toggle visibility of")} />Visible</label>
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={e.locked} onChange={(ev) => ed.update({ locked: ev.target.checked }, "Toggle lock of")} />Locked</label>
      </div>
      <div className="grid grid-cols-3 gap-1">
        <button className="btn" onClick={() => ed.focus()} title="Focus (F)">Focus</button>
        <button className="btn" onClick={() => ed.duplicate()} title="Ctrl+D">Duplicate</button>
        <button className="btn" disabled={locked} onClick={() => ed.remove()} title="Delete">Delete</button>
      </div>
    </div>
  );
}
