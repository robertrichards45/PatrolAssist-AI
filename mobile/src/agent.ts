/** Wires the conversational agent (core/agentCore) to the phone: storage, reminders and the server. */
import { AgentMsg, api } from "./api";
import { converse, Ctx, Io, TurnResult } from "./core/agentCore";
import type { LawLibrary } from "./core/lawSync";
import { remindOn } from "./notify";
import { readKey, uid, writeKey } from "./store";

export type { Effect, LawCard } from "./core/agentCore";
const io: Io = { read: readKey, write: writeKey, remind: remindOn, uid, caseLaw: api.caseLaw };

export function askAgent(transcript: AgentMsg[], lib: LawLibrary, juris: string[], agency: string): Promise<TurnResult> {
  const ctx: Ctx = { lib, juris, io };
  return converse(transcript, ctx, (m) => api.aiAgent(m, juris, agency, new Date().toISOString().slice(0, 10)));
}
