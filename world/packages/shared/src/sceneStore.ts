/**
 * @purpose Observable scene document — the single source of truth that editor writes and runtime reads.
 */
import type { SceneDocument, SceneEntity } from "./types";

export type SceneChange =
  | { type: "reset" }
  | { type: "entities"; ids: string[] }
  | { type: "terrain"; indices: number[] }
  | { type: "env" };

export class SceneStore {
  doc: SceneDocument;
  private index = new Map<string, SceneEntity>();
  private listeners = new Set<(c: SceneChange) => void>();

  constructor(doc: SceneDocument) {
    this.doc = doc;
    this.reindex();
  }

  private reindex() {
    this.index = new Map(this.doc.entities.map((e) => [e.id, e]));
  }

  subscribe(fn: (c: SceneChange) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(change: SceneChange) {
    this.listeners.forEach((l) => l(change));
  }

  load(doc: SceneDocument) {
    this.doc = doc;
    this.reindex();
    this.emit({ type: "reset" });
  }

  get(id: string): SceneEntity | undefined {
    return this.index.get(id);
  }

  /** Upsert (entity) or delete (null) a batch of entities and notify once. */
  apply(changes: Array<[string, SceneEntity | null]>) {
    let removed = false;
    for (const [id, next] of changes) {
      const current = this.index.get(id);
      if (!next) {
        if (current) {
          this.index.delete(id);
          removed = true;
        }
      } else if (current) {
        Object.assign(current, next);
        if (next.color === undefined) delete current.color;
      } else {
        const copy = { ...next };
        this.doc.entities.push(copy);
        this.index.set(id, copy);
      }
    }
    if (removed) this.doc.entities = this.doc.entities.filter((e) => this.index.has(e.id));
    this.emit({ type: "entities", ids: changes.map((c) => c[0]) });
  }

  nextId(prefab: string): string {
    let n = this.doc.entities.length + 1;
    while (this.index.has(`${prefab}-u${n}`)) n++;
    return `${prefab}-u${n}`;
  }
}

export const cloneEntity = (e: SceneEntity): SceneEntity => ({
  ...e,
  position: [...e.position],
  rotation: [...e.rotation],
  scale: [...e.scale],
});
