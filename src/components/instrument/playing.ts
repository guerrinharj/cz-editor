import { keyboardOn, keyboardOff, useMidi } from "../../store";
export const keyNumbers = Array.from({ length: 49 }, (_, i) => 36 + i);
export const qwerty = "awsedftgyhujk";
export function midiFromKey(name: string) {
  const match = /^key_midi_(\d{3})$/.exec(name);
  return match && keyNumbers.includes(+match[1]) ? +match[1] : undefined;
}
export function transposed(note: number, oct: number) {
  return note + oct - 48;
}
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
