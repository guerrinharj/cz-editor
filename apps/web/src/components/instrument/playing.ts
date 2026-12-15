import { keyboardOn, keyboardOff, useMidi } from "../../store";
import { transposed } from "@cz/ui/keys";
export * from "@cz/ui/keys";
export class Playing {
  private pressed = new Map<string, number>();
  constructor(
    private down = keyboardOn,
    private up = keyboardOff,
  ) {}
  move(id: string, n?: number) {
    const old = this.pressed.get(id);
    if (old === n) return;
    if (old !== undefined) {
      this.pressed.delete(id);
      this.up(old, id);
    }
    if (n !== undefined) {
      this.pressed.set(id, n);
      this.down(n, id);
    }
  }
  release() {
    for (const id of this.pressed.keys()) this.move(id);
  }
}
export const playing = new Playing();
export function movePointer(pointerId: number, n?: number) {
  playing.move(
    "touch" + pointerId,
    n === undefined ? undefined : transposed(n, useMidi.getState().oct),
  );
}
