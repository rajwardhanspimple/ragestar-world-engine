/**
 * @purpose 2.5D collision: circle and oriented-box colliders in a spatial hash.
 */

export type Collider =
  | { kind: "circle"; x: number; z: number; r: number }
  | { kind: "box"; x: number; z: number; hx: number; hz: number; yaw: number };

const CELL = 10;

export class CollisionGrid {
  private cells = new Map<number, Collider[]>();

  clear() {
    this.cells.clear();
  }

  private key(cx: number, cz: number) {
    return (cx + 512) * 1024 + (cz + 512);
  }

  add(c: Collider) {
    const reach = c.kind === "circle" ? c.r : Math.hypot(c.hx, c.hz);
    for (let cx = Math.floor((c.x - reach) / CELL); cx <= Math.floor((c.x + reach) / CELL); cx++) {
      for (let cz = Math.floor((c.z - reach) / CELL); cz <= Math.floor((c.z + reach) / CELL); cz++) {
        const k = this.key(cx, cz);
        const list = this.cells.get(k);
        if (list) list.push(c);
        else this.cells.set(k, [c]);
      }
    }
  }

  /** True when the point is within a box collider (buildings and walls). */
  insideBox(x: number, z: number): boolean {
    for (const c of this.cells.get(this.key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) {
      if (c.kind !== "box") continue;
      const cos = Math.cos(c.yaw);
      const sin = Math.sin(c.yaw);
      const dx = x - c.x;
      const dz = z - c.z;
      if (Math.abs(dx * cos - dz * sin) < c.hx && Math.abs(dx * sin + dz * cos) < c.hz) return true;
    }
    return false;
  }

  /** Push a circle of radius `r` out of every overlapping collider. */
  resolve(x: number, z: number, r: number): [number, number] {
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    for (let i = cx - 1; i <= cx + 1; i++) {
      for (let j = cz - 1; j <= cz + 1; j++) {
        for (const c of this.cells.get(this.key(i, j)) ?? []) {
          if (c.kind === "circle") {
            const dx = x - c.x;
            const dz = z - c.z;
            const d = Math.hypot(dx, dz);
            const min = c.r + r;
            if (d < min && d > 1e-5) {
              x = c.x + (dx / d) * min;
              z = c.z + (dz / d) * min;
            }
          } else {
            const cos = Math.cos(c.yaw);
            const sin = Math.sin(c.yaw);
            const dx = x - c.x;
            const dz = z - c.z;
            let lx = dx * cos - dz * sin;
            let lz = dx * sin + dz * cos;
            const ox = c.hx + r - Math.abs(lx);
            const oz = c.hz + r - Math.abs(lz);
            if (ox > 0 && oz > 0) {
              if (ox < oz) lx = (Math.sign(lx) || 1) * (c.hx + r);
              else lz = (Math.sign(lz) || 1) * (c.hz + r);
              x = c.x + lx * cos + lz * sin;
              z = c.z - lx * sin + lz * cos;
            }
          }
        }
      }
    }
    return [x, z];
  }
}
