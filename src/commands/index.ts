import type { Command } from "../context.js";
import { mailbox } from "./mailbox.js";
import { send } from "./send.js";
import { queue } from "./queue.js";
import { schedule } from "./schedule.js";
import { passTurnCmd } from "./turn.js";
import { action } from "./action.js";
import { actions } from "./actions.js";
import { broadcastCmd } from "./broadcast.js";
import { statusCmd } from "./status.js";
import { deadline } from "./deadline.js";
import { configCmd } from "./config.js";
import { wiki } from "./wiki.js";
import { backupCmd } from "./backup.js";
import { auditCmd } from "./audit.js";
import { debug } from "./debug.js";
import { help } from "./help.js";
import { roster } from "./roster.js";
import { roll } from "./roll.js";
import { whisper } from "./whisper.js";
import { stats } from "./stats.js";

export const commands: Command[] = [
  help,
  mailbox,
  send,
  queue,
  schedule,
  passTurnCmd,
  action,
  actions,
  broadcastCmd,
  statusCmd,
  deadline,
  configCmd,
  wiki,
  backupCmd,
  auditCmd,
  debug,
  roster,
  roll,
  whisper,
  stats,
];

export const commandMap = new Map(commands.map((c) => [c.data.name, c]));
