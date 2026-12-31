/**
 * @purpose Minimal typed entity-component store used for live runtime actors.
 */

export type EntityId = number;

export class World<C extends object> {
  private next = 1;
  private records = new Map<EntityId, Partial<C>>();

  spawn(components: Partial<C>): EntityId {
    const id = this.next++;
    this.records.set(id, components);
    return id;
  }

  destroy(id: EntityId) {
    this.records.delete(id);
  }

  get(id: EntityId) {
    return this.records.get(id);
  }

  clear() {
    this.records.clear();
  }

  /** All entities that own every requested component. */
  query<K extends keyof C>(...keys: K[]): Array<Partial<C> & Pick<C, K> & { id: EntityId }> {
    const out: Array<Partial<C> & Pick<C, K> & { id: EntityId }> = [];
    this.records.forEach((r, id) => {
      if (keys.every((k) => r[k] !== undefined)) {
        out.push(Object.assign(r, { id }) as Partial<C> & Pick<C, K> & { id: EntityId });
      }
    });
    return out;
  }
}
