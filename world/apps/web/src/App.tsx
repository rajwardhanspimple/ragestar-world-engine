/**
 * @purpose Application shell: boots the studio, routes workspaces and owns global shortcuts.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { isTyping } from "../../../packages/engine/src";
import { Studio } from "./studio";
import type { Mode } from "./studio";
import "./styles.css";
import { TopBar } from "./ui/TopBar";
import type { ModalName } from "./ui/TopBar";
import { TitleScreen } from "./ui/TitleScreen";
import { Hud } from "./ui/Hud";
import { EditorUI } from "./ui/EditorUI";
import { Architecture } from "./ui/Architecture";
import { MergePlan } from "./ui/MergePlan";
import { HelpModal, InventoryModal, Onboarding, SettingsModal, ShareModal } from "./ui/Modals";
import { useChannel } from "./ui/common";

const idle = { subscribe: () => () => {}, get: () => 0 };

function Toasts({ studio }: { studio: Studio }) {
  useChannel(studio.ui);
  return (
    <div className="pointer-events-none absolute left-1/2 top-[118px] z-40 flex -translate-x-1/2 flex-col items-center gap-1.5" aria-live="polite">
      {studio.toasts.filter((t) => t.kind !== "area" || studio.mode !== "play").map((t) => (
        <div key={t.id} className={`panel rise max-w-[90vw] px-4 py-1.5 text-center ${t.kind === "achievement" || t.kind === "quest" ? "!border-gold-bright" : ""}`}>
          {t.kind === "achievement" && <p className="eyebrow">★ Achievement</p>}
          <p className={t.kind === "info" ? "text-[16px]" : "font-display text-sm text-gold-bright"}>{t.title}</p>
          {t.text && <p className="text-sm text-parch/80">{t.text}</p>}
        </div>
      ))}
    </div>
  );
}

function Stats({ studio }: { studio: Studio }) {
  useChannel(studio.frame);
  useChannel(studio.ui);
  if (!studio.showStats) return null;
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden rounded-md bg-black/45 px-2 py-1 font-mono text-[11px] text-parch/85 sm:block" aria-label="Performance">
      {studio.fps} FPS · {studio.pipeline.drawCalls} draws · {(studio.pipeline.triangles / 1000).toFixed(0)}k tris · <span className="capitalize">{studio.quality}</span>
    </div>
  );
}

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [studio, setStudio] = useState<Studio | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [mode, setModeState] = useState<Mode>("title");
  const [modal, setModal] = useState<ModalName>(null);
  const [tipsRun, setTipsRun] = useState(0);
  useChannel(studio?.ui ?? idle);

  useEffect(() => {
    let instance: Studio | null = null;
    // let the loading screen paint before the (synchronous) world build
    const timer = window.setTimeout(() => {
      try {
        instance = new Studio(canvas.current!);
        setStudio(instance);
      } catch (e) {
        console.error(e);
        setFailed(e instanceof Error ? e.message : String(e));
        setModeState("architecture");
      }
    }, 60);
    return () => {
      clearTimeout(timer);
      instance?.dispose();
    };
  }, []);

  const setMode = useCallback(
    (next: Mode, at?: { x: number; z: number }) => {
      studio?.setMode(next, at);
      studio?.audio.play("ui");
      setModeState(next);
      setModal(null);
    },
    [studio],
  );

  const open = useCallback(
    (name: ModalName) => {
      if (name && studio?.mode === "play") studio.setPaused(true);
      setModal(name);
    },
    [studio],
  );

  const close = useCallback(() => {
    setModal(null);
    if (studio?.mode === "play") studio.setPaused(false);
  }, [studio]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target)) {
        if (e.key === "Escape") (e.target as HTMLElement).blur();
        return;
      }
      const m = studio?.mode ?? mode;
      if (e.key === "Escape") {
        if (modal) close();
        else if (m === "play" && studio) {
          if (studio.session.talking) studio.session.talking = null;
          else studio.setPaused(!studio.paused);
          studio.ui.emit();
        } else if (m === "editor") studio?.editor.cancel();
        else if (m === "architecture" || m === "plan") setMode(studio ? "title" : "architecture");
        return;
      }
      if (modal && e.key !== "?") {
        if (modal === "inventory" && e.key.toLowerCase() === "i") close();
        return;
      }
      if (e.key === "Tab" && studio) {
        e.preventDefault();
        setMode(m === "editor" ? "play" : "editor");
        return;
      }
      if (e.key === "?") return modal === "help" ? close() : open("help");
      if (!studio) return;
      if (m === "editor" && studio.editorKey(e)) return e.preventDefault();
      if (e.ctrlKey || e.metaKey || e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === "m") studio.setSetting({ muted: !studio.audio.muted });
      else if (m === "play" && k === "i") open("inventory");
      else if (m === "play" && k === "p") studio.input.toggleLock();
      else if (m === "title" && e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) setMode("play");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [studio, mode, modal, setMode, open, close]);

  const docs = mode === "architecture" || mode === "plan";

  return (
    <main className="relative h-full w-full overflow-hidden">
      <canvas ref={canvas} className="absolute inset-0 block h-full w-full" style={{ cursor: mode === "editor" ? (studio?.editor.tool === "select" ? "default" : "crosshair") : "grab" }} aria-label="3D world viewport" />
      {!docs && <div className="vignette absolute inset-0" />}

      {!studio && !failed && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[radial-gradient(circle_at_50%_60%,#3b2a14,#0c0b12_65%)]">
          <h1 className="gold-text font-display text-4xl tracking-widest">THE AURIC ROAD</h1>
          <p className="mt-3 animate-pulse text-lg italic text-parch/70">Raising the highlands…</p>
        </div>
      )}
      {failed && !docs && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
          <h1 className="font-display text-2xl text-gold-bright">The 3D world can't start here</h1>
          <p className="max-w-md text-lg">WebGL 2 is unavailable ({failed}). Try a recent browser with hardware acceleration. The Architecture and Merge Plan workspaces still work.</p>
        </div>
      )}

      {(studio || failed) && <TopBar studio={studio} mode={mode} setMode={setMode} open={open} />}
      {studio && mode === "title" && <TitleScreen studio={studio} setMode={setMode} open={open} />}
      {studio && mode === "play" && <Hud studio={studio} open={open} exit={() => setMode("title")} />}
      {studio && mode === "editor" && <EditorUI studio={studio} play={(at) => setMode("play", at)} />}
      {mode === "architecture" && <Architecture />}
      {mode === "plan" && <MergePlan />}
      {studio && (mode === "play" || mode === "title") && <Stats studio={studio} />}
      {studio && (mode === "play" || mode === "editor") && !modal && <Onboarding key={`${mode}${tipsRun}`} mode={mode} />}
      {studio && <Toasts studio={studio} />}

      {studio?.contextLost && <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 text-xl">Graphics context lost — restoring…</div>}

      {modal === "share" && studio && <ShareModal studio={studio} onClose={close} />}
      {modal === "settings" && studio && <SettingsModal studio={studio} onClose={close} />}
      {modal === "inventory" && studio && <InventoryModal studio={studio} onClose={close} />}
      {modal === "help" && (
        <HelpModal
          onClose={close}
          replay={() => {
            try {
              localStorage.removeItem("auric:tips:play");
              localStorage.removeItem("auric:tips:editor");
            } catch {
              /* ignore */
            }
            setTipsRun((n) => n + 1);
            close();
            if (studio && mode !== "play" && mode !== "editor") setMode("play");
          }}
        />
      )}
    </main>
  );
}
