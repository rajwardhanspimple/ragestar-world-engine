/**
 * @purpose Undo/redo for entity and terrain edits, with coalescing for continuous gestures.
 */
import { cloneEntity } from "../../shared/src";
import type { SceneEntity, SceneStore } from "../../shared/src";

export type EntityChanges = Array<[string, SceneEntity | null]>;
export type CellValues = Record<string, number | null>;

export type Command =
  | { kind: "entities"; label: string; key?: string; at: number; before: EntityChanges; after: EntityChanges }
  | { kind: "terrain"; label: string; channel: "h" | "p"; before: CellValues; after: CellValues };

const LIMIT = 120;

export class History {
  private undoStack: Command[] = [];
  private redoStack: Command[] = [];
  onChange: () => void = () => {};

  constructor(private store: SceneStore) {}

  /** Apply entity changes and record them. Calls sharing `key` within 900 ms merge into one step. */
  commit(label: string, changes: EntityChanges, key?: string) {
    const before: EntityChanges = changes.map(([id]) => {
      const e = this.store.get(id);
      return [id, e ? cloneEntity(e) : null];
    });
    const after: EntityChanges = changes.map(([id, e]) => [id, e ? cloneEntity(e) : null]);
    this.store.apply(changes);
    const last = this.undoStack[this.undoStack.length - 1];
    const now = Date.now();
    if (key && last?.kind === "entities" && last.key === key && now - last.at < 900) {
      last.after = after;
      last.at = now;
      this.redoStack = [];
      this.onChange();
    } else this.push({ kind: "entities", label, key, at: now, before, after });
  }

  /** Record an edit that has already been applied (brush strokes, drags). */
  push(command: Command) {
    this.undoStack.push(command);
    if (this.undoStack.length > LIMIT) this.undoStack.shift();
    this.redoStack = [];
    this.onChange();
  }

  private run(c: Command, direction: "before" | "after") {
    if (c.kind === "entities") {
      this.store.apply(c[direction].map(([id, e]) => [id, e ? cloneEntity(e) : null]));
    } else {
      const target = this.store.doc.terrain[c.channel];
      const indices: number[] = [];
      for (const [k, v] of Object.entries(c[direction])) {
        if (v === null) delete target[k];
        else target[k] = v;
        indices.push(+k);
      }
      this.store.emit({ type: "terrain", indices });
    }
  }

  undo(): string | null {
    const c = this.undoStack.pop();
    if (!c) return null;
    this.run(c, "before");
    this.redoStack.push(c);
    this.onChange();
    return c.label;
  }

  redo(): string | null {
    const c = this.redoStack.pop();
    if (!c) return null;
    this.run(c, "after");
    this.undoStack.push(c);
    this.onChange();
    return c.label;
  }

  clear() {
    this.undoStack = [];
    this.redoStack = [];
    this.onChange();
  }

  get undoLabel() {
    return this.undoStack[this.undoStack.length - 1]?.label ?? null;
  }

  get redoLabel() {
    return this.redoStack[this.redoStack.length - 1]?.label ?? null;
  }
}
