export async function connect(refresh: (access: MIDIAccess) => void) {
  if (!navigator.requestMIDIAccess)
    throw Error("Web MIDI unavailable · use Chrome or Edge on HTTPS");
  const access = await navigator.requestMIDIAccess({ sysex: true });
  if (!access.sysexEnabled) throw Error("SysEx permission denied");
  access.onstatechange = () => refresh(access);
  refresh(access);
  return access;
}
