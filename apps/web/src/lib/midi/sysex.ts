import type { CzSysEx } from "@cz/platform/services";
import { currentSoundRequest, currentSoundReply } from "@cz/sysex/codec";
import { czFrame } from "@cz/sysex/czFrame";
export const sysex: CzSysEx = {
  temporary: czFrame,
  request: currentSoundRequest,
  reply: currentSoundReply,
};
