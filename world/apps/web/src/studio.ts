/**
 * @purpose Composition root: wires engine, world, runtime and editor into one app and exposes it to React.
 */
import * as THREE from "three";
import { applyDiff, decodeShare, diffScene, encodeShare, parseScene, SceneStore } from "../../../packages/shared/src";
import type { EnvironmentState, SceneDocument } from "../../../packages/shared/src";
import { AudioEngine, GameLoop, Input, isTyping, QUALITY, RenderPipeline } from "../../../packages/engine/src";
import type { QualityName } from "../../../packages/engine/src";
import { DEFAULT_SEED, GameWorld, generateScene, getPrefab } from "../../../packages/world/src";
import { GameSession } from "../../../packages/runtime/src";
import type { Toast } from "../../../packages/runtime/src";
import { EditorController, History, renderThumbnails, validateScene } from "../../../packages/editor/src";

export type Mode = "title" | "play" | "editor" | "architecture" | "plan";

export interface ToastItem extends Toast {
  id: number;
}

const AUTOSAVE = "auric:autosave";
const SETTINGS = "auric:settings";

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
};

function channel() {
  const listeners = new Set<() => void>();
  let version = 0;
  return {
    subscribe: (fn: () => void) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    get: () => version,
    emit: () => {
      version++;
      listeners.forEach((l) => l());
    },
  };
}

/** Initial document: share link first, then autosave, then a fresh seed. */
function savedScene(): SceneDocument | null {
  try {
    const diff = JSON.parse(read(AUTOSAVE)!);
    return applyDiff(generateScene(diff.seed), diff);
  } catch {
    return null;
  }
}

/** Once a shared world is adopted into autosave, drop the hash so reloads keep later edits. */
function clearShareHash() {
  try {
    history.replaceState(null, "", location.href.split("#")[0]);
  } catch {
    /* sandboxed frames may forbid this */
  }
}

function initialScene(): { doc: SceneDocument; notice: string | null; shared?: boolean } {
  const hash = location.hash.match(/[#&]w=([A-Za-z0-9_-]+)/)?.[1];
  if (hash) {
    try {
      const diff = decodeShare(hash);
      return { doc: applyDiff(generateScene(diff.seed), diff), notice: `Shared world opened · seed “${diff.seed}”`, shared: true };
    } catch {
      return { doc: generateScene(DEFAULT_SEED), notice: "That share link is damaged — loaded the default realm." };
    }
  }
  const saved = savedScene();
  if (saved) return { doc: saved, notice: "Restored your autosaved world" };
  return { doc: generateScene(DEFAULT_SEED), notice: null };
}

export class Studio {
  readonly ui = channel();
  readonly frame = channel();
  readonly store: SceneStore;
  readonly world: GameWorld;
  readonly session: GameSession;
  readonly editor: EditorController;
  readonly history: History;
  readonly input: Input;
  readonly audio = new AudioEngine();
  readonly pipeline: RenderPipeline;
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.3, 2000);
  private loop = new GameLoop();
  private base: SceneDocument;
  mode: Mode = "title";
  paused = false;
  quality: QualityName = "high";
  autoQuality = true;
  showStats = true;
  toasts: ToastItem[] = [];
  thumbnails: Record<string, string> = {};
  savedAt: number | null = null;
  contextLost = false;
  /** Runtime clock, separate from the authored time so play never edits the scene. */
  clock = 18.2;
  previousWorld: SceneDocument | null = null;
  private toastId = 0;
  private frameTimer = 0;
  private slowFor = 0;
  private saveHandle = 0;
  private cleanup: Array<() => void> = [];
  private titleT = 0;

  constructor(private canvas: HTMLCanvasElement) {
    const { doc, notice, shared } = initialScene();
    this.base = generateScene(doc.seed);
    this.store = new SceneStore(doc);
    this.clock = doc.env.time;
    this.world = new GameWorld(this.store);
    this.pipeline = new RenderPipeline(canvas, this.world.scene, this.camera);
    this.input = new Input(canvas);
    this.history = new History(this.store);
    this.session = new GameSession(this.world, this.input, this.audio, (t) => this.toast(t));
    this.editor = new EditorController(
      this.world, canvas, this.camera, this.store, this.history,
      () => this.ui.emit(),
      (m) => this.toast({ kind: "info", title: m }),
    );
    this.world.scene.add(this.session.group, this.editor.group);
    this.history.onChange = () => this.ui.emit();

    const coarse = window.matchMedia?.("(pointer: coarse)").matches;
    this.quality = this.pipeline.software ? "low" : coarse ? "medium" : "high";
    try {
      const s = JSON.parse(read(SETTINGS) ?? "{}");
      if (s.quality in QUALITY) this.quality = s.quality;
      if (typeof s.autoQuality === "boolean") this.autoQuality = s.autoQuality;
      if (typeof s.showStats === "boolean") this.showStats = s.showStats;
      if (typeof s.muted === "boolean") this.audio.muted = s.muted;
      if (typeof s.volume === "number") this.audio.volume = s.volume;
    } catch {
      /* ignore corrupt settings */
    }
    this.applyQuality();

    const resize = () => this.pipeline.resize(canvas.clientWidth, canvas.clientHeight);
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    const unlock = () => this.audio.unlock();
    const lost = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
      this.ui.emit();
    };
    const restored = () => {
      this.contextLost = false;
      this.applyQuality();
      this.ui.emit();
    };
    const hashchange = () => this.loadHash();
    const flush = () => this.saveHandle && this.saveNow();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    window.addEventListener("hashchange", hashchange);
    window.addEventListener("beforeunload", flush);
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", restored);
    const unsubscribe = this.store.subscribe((c) => {
      if (c.type !== "reset") this.scheduleSave();
    });
    this.cleanup.push(() => {
      observer.disconnect();
      unsubscribe();
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("hashchange", hashchange);
      window.removeEventListener("beforeunload", flush);
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
    });

    this.loop.add((dt, elapsed) => this.tick(dt, elapsed));
    this.loop.start();
    if (shared) {
      this.previousWorld = savedScene();
      if (this.saveNow()) clearShareHash();
    }
    if (notice) window.setTimeout(() => this.toast({ kind: "info", title: notice }), 600);
  }

  get fps() {
    return this.loop.fps;
  }

  private tick(dt: number, elapsed: number) {
    if (this.contextLost || this.mode === "architecture" || this.mode === "plan") {
      this.input.endFrame();
      return;
    }
    const env = this.store.doc.env;
    let focus: THREE.Vector3;
    if (this.mode === "play") {
      if (env.dayCycle && !this.paused) this.clock = (this.clock + dt * 0.1) % 24;
      this.session.update(dt, elapsed, this.paused);
      this.session.player.updateCamera(this.camera, dt);
      focus = this.session.player.position;
      this.audio.setWaterProximity(this.world.waterProximity(focus.x, focus.z));
    } else {
      this.clock = env.time;
      if (this.mode === "editor") {
        this.editor.frame(dt, this.input);
        focus = this.editor.target;
      } else {
        // cinematic drift up the Gilded Road
        this.titleT += dt;
        const x = 5 + Math.sin(this.titleT * 0.07) * 3.5;
        const z = 119 - Math.sin(this.titleT * 0.045) * 4;
        this.camera.position.set(x, this.world.terrain.heightAt(x, z) + 7.5, z);
        const narrow = this.camera.aspect < 1;
        this.camera.lookAt(narrow ? 6 : -1, 23, -55);
        focus = new THREE.Vector3(2, 6, 70);
      }
    }
    const view = this.mode === "play" ? { ...env, time: this.clock } : env;
    this.audio.night = view.time < 6 || view.time > 20;
    this.audio.raining = view.weather === "rain";
    this.world.update(dt, elapsed, this.camera, focus, this.mode === "play" ? focus : undefined, view);
    const atm = this.world.atmosphere;
    this.pipeline.renderer.toneMappingExposure = atm.exposure * (this.mode === "editor" ? 1.18 : 1);
    this.pipeline.flash = this.mode === "play" ? this.session.flash : 0;
    this.pipeline.hurt = this.mode === "play" ? this.session.hurt : 0;
    this.pipeline.render(atm.sunDir, atm.sunStrength);
    this.input.endFrame();

    this.frameTimer += dt;
    if (this.frameTimer > (this.mode === "play" ? 0.08 : 0.4)) {
      this.frameTimer = 0;
      this.frame.emit();
    }
    // step quality down if the machine can't keep up
    if (this.autoQuality && this.quality !== "low" && elapsed > 8 && this.fps < 24 && !document.hidden) {
      this.slowFor += dt;
      if (this.slowFor > 5) {
        const next: QualityName = this.quality === "ultra" ? "high" : this.quality === "high" ? "medium" : "low";
        this.slowFor = 0;
        this.setQuality(next, true);
        this.toast({ kind: "info", title: `Quality lowered to ${next} to keep things smooth` });
      }
    } else this.slowFor = 0;
  }

  // ── modes ──────────────────────────────────────────────
  setMode(mode: Mode, at?: { x: number; z: number }) {
    if (mode === this.mode && !at) return;
    if (this.mode === "play") {
      this.session.exit();
      if (document.pointerLockElement) document.exitPointerLock();
    }
    this.input.reset();
    this.paused = false;
    this.mode = mode;
    this.editor.enabled = mode === "editor";
    this.editor.group.visible = mode === "editor";
    if (mode === "play") {
      this.clock = this.store.doc.env.time;
      this.session.enter(at);
      this.session.player.updateCamera(this.camera, 1);
    } else this.world.entities.sync(this.store.doc.entities);
    if (mode === "editor" && !Object.keys(this.thumbnails).length) {
      window.setTimeout(() => {
        this.thumbnails = renderThumbnails();
        this.ui.emit();
      }, 60);
    }
    this.ui.emit();
  }

  setPaused(p: boolean) {
    this.paused = p;
    if (p) {
      this.input.reset();
      this.session.persist();
      if (document.pointerLockElement) document.exitPointerLock();
    }
    this.ui.emit();
  }

  // ── settings ───────────────────────────────────────────
  private persistSettings() {
    write(SETTINGS, JSON.stringify({ quality: this.quality, autoQuality: this.autoQuality, showStats: this.showStats, muted: this.audio.muted, volume: this.audio.volume }));
  }

  private applyQuality() {
    const q = QUALITY[this.quality];
    this.pipeline.setQuality(q);
    this.world.setQuality(q);
  }

  setQuality(name: QualityName, automatic = false) {
    this.quality = name;
    if (!automatic) this.autoQuality = false;
    this.applyQuality();
    this.persistSettings();
    this.ui.emit();
  }

  setSetting(patch: { muted?: boolean; volume?: number; showStats?: boolean; autoQuality?: boolean }) {
    if (patch.muted !== undefined) this.audio.setMuted(patch.muted);
    if (patch.volume !== undefined) this.audio.setVolume(patch.volume);
    if (patch.showStats !== undefined) this.showStats = patch.showStats;
    if (patch.autoQuality !== undefined) this.autoQuality = patch.autoQuality;
    this.persistSettings();
    this.ui.emit();
  }

  setEnv(patch: Partial<EnvironmentState>) {
    Object.assign(this.store.doc.env, patch);
    if (patch.time !== undefined) this.clock = patch.time;
    this.store.emit({ type: "env" });
    this.ui.emit();
  }

  toast(t: Toast) {
    const id = ++this.toastId;
    this.toasts = [...this.toasts.filter((x) => x.title !== t.title), { ...t, id }].slice(-4);
    this.ui.emit();
    window.setTimeout(() => {
      this.toasts = this.toasts.filter((x) => x.id !== id);
      this.ui.emit();
    }, t.kind === "info" ? 3000 : 4500);
  }

  // ── persistence & sharing ──────────────────────────────
  private scheduleSave() {
    clearTimeout(this.saveHandle);
    this.saveHandle = window.setTimeout(() => this.saveNow(), 700);
  }

  saveNow() {
    clearTimeout(this.saveHandle);
    this.saveHandle = 0;
    const ok = write(AUTOSAVE, JSON.stringify(this.diff()));
    if (ok) this.savedAt = Date.now();
    this.ui.emit();
    return ok;
  }

  diff() {
    return diffScene(this.base, this.store.doc);
  }

  shareUrl() {
    return `${location.href.split("#")[0]}#w=${encodeShare(this.diff())}`;
  }

  private replaceWorld(doc: SceneDocument) {
    this.setMode(this.mode === "play" ? "title" : this.mode);
    this.editor.select(null);
    this.previousWorld = JSON.parse(JSON.stringify(this.store.doc));
    this.base = generateScene(doc.seed);
    this.store.load(doc);
    this.editor.invalidate();
    this.history.clear();
    this.clock = doc.env.time;
    this.saveNow();
  }

  regenerate(seed: string) {
    const clean = seed.trim().slice(0, 40) || DEFAULT_SEED;
    const next = generateScene(clean);
    next.env = { ...this.store.doc.env };
    this.replaceWorld(next);
    this.toast({ kind: "info", title: `World forged from seed “${clean}”` });
  }

  restorePrevious() {
    if (this.previousWorld) this.replaceWorld(this.previousWorld);
  }

  loadHash() {
    const hash = location.hash.match(/[#&]w=([A-Za-z0-9_-]+)/)?.[1];
    if (!hash) return;
    try {
      const diff = decodeShare(hash);
      this.replaceWorld(applyDiff(generateScene(diff.seed), diff));
      clearShareHash();
      this.toast({ kind: "info", title: "Shared world loaded" });
    } catch {
      this.toast({ kind: "info", title: "Could not read that share link" });
    }
  }

  projectJson() {
    return JSON.stringify({ format: "auric-road-project", exportedAt: new Date().toISOString(), scene: this.store.doc }, null, 2);
  }

  importProject(text: string) {
    try {
      const raw = JSON.parse(text);
      const doc = parseScene(raw?.scene ?? raw);
      this.replaceWorld(doc);
      this.toast({ kind: "info", title: `Imported “${doc.name}” · ${doc.entities.length} entities` });
    } catch (e) {
      this.toast({ kind: "info", title: "Import failed", text: e instanceof Error ? e.message : String(e) });
    }
  }

  validate() {
    return validateScene(this.store.doc, (k) => !!getPrefab(k), (x, z) => this.world.walkHeight(x, z), {
      drawCalls: this.pipeline.drawCalls,
      triangles: this.pipeline.triangles,
    });
  }

  // ── keyboard ───────────────────────────────────────────
  /** Editor shortcuts; returns true when handled. */
  editorKey(e: KeyboardEvent): boolean {
    if (isTyping(e.target)) return false;
    const ed = this.editor;
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (mod && k === "z") this.doHistory(e.shiftKey ? "redo" : "undo");
    else if (mod && k === "y") this.doHistory("redo");
    else if (mod && k === "d") ed.duplicate();
    else if (mod && k === "s") {
      if (this.saveNow()) this.toast({ kind: "info", title: "World saved to this browser" });
    } else if (mod) return false;
    else if (k === "delete" || k === "backspace") ed.remove();
    else if (k === "v") ed.setTool("select");
    else if (k === "b") ed.setTool("sculpt");
    else if (k === "n") ed.setTool("paint");
    else if (k === "g") {
      ed.showGrid = !ed.showGrid;
      this.ui.emit();
    } else if (k === "x") {
      ed.snap = ed.snap === 0 ? 1 : ed.snap === 1 ? 2 : ed.snap === 2 ? 4 : 0;
      this.ui.emit();
    } else if (k === "f") ed.focus();
    else if (k === "r") ed.rotate(e.shiftKey ? -15 : 15);
    else if (k === "arrowleft") ed.nudge(-1, 0);
    else if (k === "arrowright") ed.nudge(1, 0);
    else if (k === "arrowup") ed.nudge(0, -1);
    else if (k === "arrowdown") ed.nudge(0, 1);
    else return false;
    return true;
  }

  doHistory(direction: "undo" | "redo") {
    const label = this.history[direction]();
    if (label) {
      if (this.editor.selectedId && !this.store.get(this.editor.selectedId)) this.editor.select(null);
      this.toast({ kind: "info", title: `${direction === "undo" ? "Undid" : "Redid"}: ${label}` });
    }
  }

  dispose() {
    this.loop.stop();
    this.cleanup.forEach((f) => f());
    this.editor.dispose();
    this.input.dispose();
    this.audio.dispose();
    this.world.dispose();
    this.pipeline.dispose();
    void this.canvas;
  }
}
