/**
 * @purpose requestAnimationFrame game loop with clamped delta and rolling FPS statistics.
 */

export type System = (dt: number, elapsed: number) => void;

export class GameLoop {
  private systems: System[] = [];
  private raf = 0;
  private last = 0;
  private frames = 0;
  private acc = 0;
  elapsed = 0;
  fps = 60;
  running = false;

  add(system: System) {
    this.systems.push(system);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const tick = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(tick);
      const real = Math.max(0, (now - this.last) / 1000);
      this.last = now;
      // Clamp so tab switches don't teleport the player; sub-step for stability.
      const dt = Math.min(real, 0.1);
      this.elapsed += dt;
      this.frames++;
      this.acc += real;
      if (this.acc >= 0.5) {
        this.fps = Math.round(this.frames / this.acc);
        this.frames = 0;
        this.acc = 0;
      }
      for (const s of this.systems) s(dt, this.elapsed);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }
}
