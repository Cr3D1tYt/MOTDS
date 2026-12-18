import { world, system } from "@minecraft/server";
import { CONFIG } from "./config.js";
import { initEconomy, ensureAccount } from "./economy.js";
import { applyNameTag } from "./ranks.js";
import { initTeleport } from "./teleport.js";
import { initTpa } from "./tpa.js";
import { initScoreboard } from "./scoreboard.js";
import { registerSlashCommands, initScriptEvents } from "./commands.js";
import { initChat } from "./chat.js";
import { logError } from "./utils.js";

// Custom slash commands must be registered during the startup event.
system.beforeEvents.startup.subscribe((ev) => {
  try {
    registerSlashCommands(ev.customCommandRegistry);
  } catch (e) {
    logError("slash command registration", e);
  }
});

function onJoin(player) {
  ensureAccount(player);
  applyNameTag(player);
}

world.afterEvents.worldLoad.subscribe(() => {
  try {
    initEconomy();
    for (const p of world.getAllPlayers()) onJoin(p);
    initTeleport();
    initTpa();
    initScoreboard();
    initScriptEvents();
    initChat();
    world.afterEvents.playerSpawn.subscribe((ev) => {
      if (ev.initialSpawn) {
        onJoin(ev.player);
        ev.player.sendMessage(`§7Welcome! Type §f${CONFIG.commandPrefix}menu §7or §f/${CONFIG.namespace}:menu §7to get started.`);
      }
    });
    console.warn("[smp] SMP Core loaded.");
  } catch (e) {
    logError("startup", e);
  }
});
