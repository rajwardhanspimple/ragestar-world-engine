/**
 * @purpose Persistent top navigation: workspaces, share, project files, settings and help.
 */
import { useRef } from "react";
import type { Mode, Studio } from "../studio";
import { download, useChannel } from "./common";

export type ModalName = "share" | "help" | "settings" | "inventory" | null;

const TABS: Array<{ mode: Mode; label: string; short: string }> = [
  { mode: "play", label: "World", short: "⚔" },
  { mode: "editor", label: "Editor", short: "✎" },
  { mode: "architecture", label: "Architecture", short: "⌘" },
  { mode: "plan", label: "Merge Plan", short: "◈" },
];

export function TopBar({ studio, mode, setMode, open }: { studio: Studio | null; mode: Mode; setMode: (m: Mode) => void; open: (m: ModalName) => void }) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <header className="panel absolute inset-x-2 top-2 z-30 flex items-center gap-2 px-2 py-1.5 max-sm:gap-1 max-sm:px-1 max-sm:[&_.btn]:px-1.5">
      <button className="flex items-center gap-2 px-1" onClick={() => setMode("title")} title="Title screen">
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden>
          <path d="M12 1 15 9l8 3-8 3-3 8-3-8-8-3 8-3z" fill="#e2b75a" />
          <circle cx="12" cy="12" r="2.4" fill="#fff3cc" />
        </svg>
        <span className="hidden font-display text-sm tracking-[0.2em] text-gold-bright lg:inline">THE AURIC ROAD</span>
      </button>
      <nav className="flex items-center gap-1" aria-label="Workspaces">
        {TABS.map((t) => (
          <button key={t.mode} className={`btn ${mode === t.mode ? "on" : ""}`} onClick={() => setMode(t.mode)} disabled={!studio && (t.mode === "play" || t.mode === "editor")} title={t.label} aria-label={t.label}>
            <span className="md:hidden">{t.short}</span>
            <span className="hidden md:inline">{t.label}</span>
          </button>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-1">
        {studio && (
          <>
            <button className="btn btn-gold max-sm:!px-2 max-sm:!text-xs" onClick={() => open("share")}>Share</button>
            <button className="btn hidden sm:inline-flex" title="Download project as JSON" onClick={() => download(`auric-road-${studio.store.doc.seed}.json`, studio.projectJson(), "application/json")}>Export</button>
            <button className="btn hidden sm:inline-flex" title="Load a project JSON" onClick={() => file.current?.click()}>Import</button>
            <input
              ref={file}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) studio.importProject(await f.text());
                e.target.value = "";
              }}
            />
            <MuteButton studio={studio} />
            <button className="btn" title="Settings" aria-label="Settings" onClick={() => open("settings")}>⚙</button>
          </>
        )}
        <button className="btn" title="Keyboard shortcuts (?)" aria-label="Help" onClick={() => open("help")}>?</button>
      </div>
    </header>
  );
}

function MuteButton({ studio }: { studio: Studio }) {
  useChannel(studio.ui);
  const muted = studio.audio.muted;
  return (
    <button className="btn" title={muted ? "Unmute (M)" : "Mute (M)"} aria-label="Toggle sound" aria-pressed={muted} onClick={() => studio.setSetting({ muted: !muted })}>
      {muted ? "🔇" : "🔊"}
    </button>
  );
}
