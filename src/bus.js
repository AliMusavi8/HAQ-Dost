import { EventEmitter } from "node:events";
// Decouples action execution from the agent: when an approved action finishes (or 8171 replies),
// the agent is woken up to tell the user what happened.
export const bus = new EventEmitter();
