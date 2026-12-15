export const keyNumbers = Array.from({ length: 49 }, (_, i) => 36 + i);
export const qwerty = "awsedftgyhujk";
export function midiFromKey(name: string) {
  const match = /^key_midi_(\d{3})$/.exec(name);
  return match && keyNumbers.includes(+match[1]) ? +match[1] : undefined;
}
export function transposed(note: number, oct: number) {
  return note + oct - 48;
}
