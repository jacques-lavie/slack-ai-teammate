import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

/** A small JSON file, written atomically. Enough for one agent process. */
export class JsonStore<T> {
  constructor(
    private readonly file: string,
    private readonly fallback: () => T,
  ) {}

  read(): T {
    if (!existsSync(this.file)) return this.fallback();
    try {
      return JSON.parse(readFileSync(this.file, "utf8")) as T;
    } catch {
      return this.fallback();
    }
  }

  write(value: T): void {
    mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(value, null, 2));
    renameSync(tmp, this.file);
  }

  update(fn: (value: T) => T): T {
    const next = fn(this.read());
    this.write(next);
    return next;
  }
}

/** Same interface, kept in memory. Used by tests and the dry run. */
export class MemoryStore<T> extends JsonStore<T> {
  private value: T;
  constructor(initial: () => T) {
    super("", initial);
    this.value = initial();
  }
  override read(): T {
    return this.value;
  }
  override write(value: T): void {
    this.value = value;
  }
}
