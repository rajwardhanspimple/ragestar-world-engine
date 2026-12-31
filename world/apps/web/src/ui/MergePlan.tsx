/**
 * @purpose Merge Plan workspace: interactive roadmap with persisted acceptance checklists.
 */
import { useState } from "react";
import { BRANCHING, DONE, mergePlanMarkdown, PHASES, RACI, ROLES } from "../data/mergePlan";
import { CopyButton, download, Markdown } from "./common";

const KEY = "auric:plan";

export function MergePlan() {
  const [open, setOpen] = useState(0);
  const [checked, setChecked] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? "{}");
    } catch {
      return {};
    }
  });
  const toggle = (k: string) => {
    const next = { ...checked, [k]: !checked[k] };
    setChecked(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* private mode */
    }
  };
  const total = PHASES.reduce((n, p) => n + p.acceptance.length, 0);
  const done = Object.values(checked).filter(Boolean).length;
  const weeks = PHASES.reduce((n, p) => n + p.weeks, 0);
  const days = PHASES.reduce((n, p) => n + parseInt(p.effort), 0);
  const phase = PHASES[open];
  const status = (s: string) => (s === "Prototype in repo" ? "text-[#a9d67a]" : s === "Partial" ? "text-gold" : "text-parch/55");
  const section = (title: string, items: string[]) => (
    <section>
      <p className="eyebrow mb-1">{title}</p>
      <ul className="list-disc space-y-0.5 pl-5 text-[16px] leading-snug">{items.map((i) => <li key={i}>{i}</li>)}</ul>
    </section>
  );

  return (
    <div className="scroll absolute inset-0 z-20 bg-[#0c0b12]/85 px-3 pb-8 pt-[64px] backdrop-blur-md">
      <div className="mx-auto max-w-5xl space-y-4">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Engine · Editor · Runtime</p>
            <h1 className="gold-text font-display text-3xl">The Merge Plan</h1>
            <p className="text-lg italic text-parch/80">7 phases · ~{weeks} weeks sequential · {days} engineer-days (planning estimates, to be re-sized by the team)</p>
          </div>
          <div className="flex gap-1">
            <button className="btn btn-gold" onClick={() => download("MERGE_PLAN.md", mergePlanMarkdown(checked))}>⬇ MERGE_PLAN.md</button>
            <CopyButton text={() => mergePlanMarkdown(checked)} />
          </div>
        </header>
        <div className="h-2 overflow-hidden rounded bg-black/50" role="progressbar" aria-valuenow={done} aria-valuemax={total} aria-label="Acceptance progress">
          <div className="h-full bg-gradient-to-r from-[#a9761f] to-[#ffe3a1] transition-all" style={{ width: `${(done / total) * 100}%` }} />
        </div>
        <p className="-mt-2 text-sm text-parch/60">{done} of {total} acceptance criteria ticked (saved in this browser)</p>

        <div className="grid grid-cols-4 gap-1.5 md:grid-cols-7">
          {PHASES.map((p) => (
            <button key={p.n} onClick={() => setOpen(p.n)} aria-pressed={open === p.n} className={`panel p-2 text-left transition hover:-translate-y-1 ${open === p.n ? "!border-gold-bright !bg-[#3a2d12]" : ""}`}>
              <p className="font-display text-xl text-gold-bright">{p.n}</p>
              <p className="text-sm font-bold leading-tight">{p.title}</p>
              <p className={`mt-1 text-xs ${status(p.status)}`}>● {p.status}</p>
            </button>
          ))}
        </div>

        <article key={phase.n} className="panel rise grid gap-4 p-5 md:grid-cols-2">
          <div className="md:col-span-2">
            <h2 className="font-display text-xl text-gold-bright">Phase {phase.n} · {phase.title}</h2>
            <p className="text-parch/70">{phase.effort} · about {phase.weeks} week{phase.weeks > 1 ? "s" : ""} · <span className={status(phase.status)}>{phase.status}</span></p>
          </div>
          {section("Goals", phase.goals)}
          {section("Deliverables", phase.deliverables)}
          <section>
            <p className="eyebrow mb-1">Files touched</p>
            {phase.files.map((f) => <p key={f} className="font-mono text-xs leading-6">{f}</p>)}
          </section>
          <section>
            <p className="eyebrow mb-1">Acceptance criteria</p>
            {phase.acceptance.map((a, i) => (
              <label key={a} className="flex cursor-pointer gap-2 text-[16px] leading-snug">
                <input type="checkbox" className="mt-1" checked={!!checked[`${phase.n}.${i}`]} onChange={() => toggle(`${phase.n}.${i}`)} />
                <span className={checked[`${phase.n}.${i}`] ? "text-parch/50 line-through" : ""}>{a}</span>
              </label>
            ))}
          </section>
          <section className="md:col-span-2">
            <p className="eyebrow mb-1">Risks &amp; mitigations</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {phase.risks.map(([r, m]) => (
                <div key={r} className="rounded-lg border border-gold/20 bg-black/25 p-2">
                  <p className="font-bold text-[#ffb59a]">⚠ {r}</p>
                  <p className="leading-snug">→ {m}</p>
                </div>
              ))}
            </div>
          </section>
          <div className="flex justify-between md:col-span-2">
            <button className="btn" disabled={open === 0} onClick={() => setOpen(open - 1)}>← Previous phase</button>
            <button className="btn" disabled={open === PHASES.length - 1} onClick={() => setOpen(open + 1)}>Next phase →</button>
          </div>
        </article>

        <section className="panel scroll p-4">
          <p className="eyebrow mb-2">RACI / ownership — R responsible · A accountable · C consulted · I informed</p>
          <table className="w-full min-w-[560px] text-center">
            <thead><tr><th className="text-left font-display text-sm">Phase</th>{ROLES.map((r) => <th key={r} className="font-display text-xs font-normal">{r}</th>)}</tr></thead>
            <tbody>
              {RACI.map((row, i) => (
                <tr key={i} className={`cursor-pointer border-t border-gold/15 ${i === open ? "bg-gold/15" : "hover:bg-white/5"}`} onClick={() => setOpen(i)}>
                  <td className="py-1 text-left">{i}. {PHASES[i].title}</td>
                  {row.map((c, j) => <td key={j} className={c === "A" ? "font-bold text-[#ffb59a]" : c === "R" ? "font-bold text-gold-bright" : "text-parch/55"}>{c}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <div className="grid gap-4 md:grid-cols-2">
          <section className="panel p-4"><p className="eyebrow mb-1">Branching strategy</p><Markdown source={BRANCHING.map((b) => `- ${b}`).join("\n")} /></section>
          <section className="panel p-4"><p className="eyebrow mb-1">Definition of done</p><Markdown source={DONE.map((b) => `- ${b}`).join("\n")} /></section>
        </div>
      </div>
    </div>
  );
}
