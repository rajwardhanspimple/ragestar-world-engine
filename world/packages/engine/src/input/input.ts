/**
 * @purpose Unified keyboard, mouse, wheel, pointer-lock and virtual (touch) input.
 */

export class Input {
  private down = new Set<string>();
  private pressed = new Set<string>();
  /** Look deltas accumulated since last frame. */
  lookX = 0;
  lookY = 0;
  wheel = 0;
  /** Virtual stick from touch controls, -1..1. */
  stickX = 0;
  stickY = 0;
  private dragging = false;
  private moved = 0;
  private cleanup: Array<() => void> = [];
  enabled = true;

  constructor(private canvas: HTMLCanvasElement) {
    const on = <K extends keyof WindowEventMap>(
      target: Window | HTMLElement | Document,
      type: K,
      fn: (e: WindowEventMap[K]) => void,
      opts?: AddEventListenerOptions,
    ) => {
      target.addEventListener(type, fn as EventListener, opts);
      this.cleanup.push(() => target.removeEventListener(type, fn as EventListener, opts));
    };
    on(window, "keydown", (e) => {
      if (isTyping(e.target) || e.ctrlKey || e.metaKey) return;
      if (!e.repeat) this.pressed.add(e.code);
      this.down.add(e.code);
      if (e.code === "Space" && !(e.target instanceof HTMLButtonElement)) e.preventDefault();
    });
    on(window, "keyup", (e) => this.down.delete(e.code));
    on(window, "blur", () => this.reset());
    on(canvas, "pointerdown", (e) => {
      this.dragging = true;
      this.moved = 0;
      canvas.setPointerCapture?.(e.pointerId);
      (document.activeElement as HTMLElement | null)?.blur?.();
    });
    on(canvas, "pointermove", (e) => {
      const locked = document.pointerLockElement === canvas;
      if (!locked && !this.dragging) return;
      this.lookX += e.movementX;
      this.lookY += e.movementY;
      this.moved += Math.abs(e.movementX) + Math.abs(e.movementY);
    });
    on(canvas, "pointerup", (e) => {
      // A click without a drag is an attack.
      if (this.dragging && this.moved < 6 && e.button === 0) this.pressed.add("Mouse0");
      this.dragging = false;
    });
    on(canvas, "wheel", (e) => {
      this.wheel += Math.sign(e.deltaY);
      e.preventDefault();
    }, { passive: false });
    on(canvas, "contextmenu", (e) => e.preventDefault());
  }

  get locked() {
    return document.pointerLockElement === this.canvas;
  }

  toggleLock() {
    if (this.locked) document.exitPointerLock();
    else {
      try {
        const r = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        r?.catch?.(() => {});
      } catch {
        /* unsupported (e.g. sandboxed iframe) — drag-to-look still works */
      }
    }
  }

  held(code: string) {
    return this.enabled && this.down.has(code);
  }

  consume(code: string) {
    const had = this.pressed.has(code);
    this.pressed.delete(code);
    return this.enabled && had;
  }

  /** Inject a virtual key press (touch buttons, HUD buttons). */
  tap(code: string) {
    this.pressed.add(code);
  }

  endFrame() {
    this.pressed.clear();
    this.lookX = this.lookY = this.wheel = 0;
  }

  reset() {
    this.down.clear();
    this.pressed.clear();
    this.dragging = false;
    this.stickX = this.stickY = 0;
  }

  dispose() {
    this.cleanup.forEach((f) => f());
  }
}

export function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  if (el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable) return true;
  return el.tagName === "INPUT" && !["checkbox", "button", "range"].includes((el as HTMLInputElement).type);
}
