export interface PoolItem { active: boolean }

/** Objects are allocated only during construction. A full pool drops new effects. */
export class ObjectPool<T extends PoolItem> {
  readonly items: T[];
  private cursor = 0;
  constructor(capacity: number, factory: () => T) {
    this.items = Array.from({ length: capacity }, factory);
  }
  acquire(): T | undefined {
    for (let i = 0; i < this.items.length; i++) {
      const index = (this.cursor + i) % this.items.length;
      const item = this.items[index];
      if (!item.active) {
        item.active = true;
        this.cursor = (index + 1) % this.items.length;
        return item;
      }
    }
    return undefined;
  }
  clear(): void {
    for (const item of this.items) item.active = false;
    this.cursor = 0;
  }
}
