export abstract class Notes {
  hold = false;
  voiceLimit = () => 8;
  notes = new Map<number, Set<string>>();
  constructor(private activity: (notes: number[]) => void) {}
  protected abstract start(n: number, velocity: number): boolean;
  protected abstract end(n: number): void;
  protected retriggerKey(n: number, velocity: number) {
    this.end(n);
    this.start(n, velocity);
  }
  trim(limit: number) {
    while (this.notes.size > limit)
      this.off(this.notes.keys().next().value!, "", true);
  }
  on(n: number, id: string, velocity = 100) {
    const held = this.notes.get(n);
    if (held) {
      if (id !== "seq" && this.hold && held.has("latched"))
        this.off(n, "latched");
      else {
        if (held.has(id)) this.retriggerKey(n, velocity);
        held.add(id);
      }
      return;
    }
    while (this.notes.size >= this.voiceLimit()) {
      const oldest = this.notes.keys().next().value;
      if (oldest === undefined) break;
      this.off(oldest, "", true);
    }
    if (this.start(n, velocity)) {
      this.notes.set(n, new Set([id]));
      this.activity([...this.notes.keys()]);
    }
  }
  off(n: number, id: string, force = false) {
    const held = this.notes.get(n);
    if (!held) return;
    if (!force && !held.has(id)) return;
    held.delete(id);
    if (
      !force &&
      this.hold &&
      id !== "seq" &&
      id !== "latched" &&
      id !== "test"
    )
      held.add("latched");
    if (!force && held.size) return;
    this.end(n);
    this.notes.delete(n);
    this.activity([...this.notes.keys()]);
  }
}
