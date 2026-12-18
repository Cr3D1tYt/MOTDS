// Chat integration. `world.beforeEvents.chatSend` is a BETA API in every 2.x release,
// so this module quietly does nothing on the stable build.
//   - "!command" chat commands
//   - rank prefixes in chat messages

import { world, system } from "@minecraft/server";
import { CONFIG } from "./config.js";
import { parseArgs } from "./utils.js";
import { getPrefix } from "./ranks.js";
import { runCommand } from "./commands.js";

export function initChat() {
  const signal = /** @type {any} */ (world.beforeEvents).chatSend;
  if (!signal) {
    console.warn("[smp] chatSend is unavailable (stable build): chat prefixes and !commands are off. Use /smp:<command> or scriptevents.");
    return false;
  }
  signal.subscribe((ev) => {
    const sender = ev.sender;
    const message = String(ev.message);

    if (message.startsWith(CONFIG.commandPrefix) && message.length > CONFIG.commandPrefix.length) {
      ev.cancel = true;
      const [name, ...args] = parseArgs(message.slice(CONFIG.commandPrefix.length));
      if (name) system.run(() => runCommand(name, args, sender));
      return;
    }

    if (CONFIG.chat.formatRanks) {
      ev.cancel = true;
      const prefix = getPrefix(sender);
      const text = CONFIG.chat.format
        .replace("{prefix}", () => (prefix ? `${prefix}§r ` : ""))
        .replace("{name}", () => sender.name)
        .replace("{message}", () => message);
      system.run(() => world.sendMessage(text));
    }
  });
  console.warn("[smp] chat commands and rank prefixes enabled.");
  return true;
}
