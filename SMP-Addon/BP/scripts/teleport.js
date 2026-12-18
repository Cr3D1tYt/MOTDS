import { world, system } from "@minecraft/server";
import { CONFIG } from "./config.js";
import { shortDimension, logError } from "./utils.js";

/**
 * Delayed, cancellable, dimension-safe teleports shared by TPA and homes.
 * @typedef {{dimension: import("@minecraft/server").Dimension, location: import("@minecraft/server").Vector3}} Destination
 * @typedef {{player: import("@minecraft/server").Player, start: import("@minecraft/server").Vector3, startDim: string,
 *   endTick: number, lastShown: number, label: string, resolve: () => Destination | undefined}} Pending
 */

/** @type {Map<string, Pending>} */
const pending = new Map();

export function isTeleporting(player) {
  return pending.has(player.id);
}

/**
 * @param {import("@minecraft/server").Player} player
 * @param {() => Destination | undefined} resolve  called when the countdown ends (return undefined to abort)
 */
export function startTeleport(player, resolve, delaySec, label) {
  cancelTeleport(player, false);
  if (delaySec <= 0) {
    finish(player, resolve, label);
    return;
  }
  pending.set(player.id, {
    player,
    start: { ...player.location },
    startDim: player.dimension.id,
    endTick: system.currentTick + delaySec * 20,
    lastShown: -1,
    label,
    resolve,
  });
  player.sendMessage(
    `§7Teleporting to ${label} in ${delaySec}s` + (CONFIG.teleport.cancelOnMove ? " - don't move." : "."),
  );
}

export function cancelTeleport(player, notify = true, reason = "Teleport cancelled.") {
  const had = pending.delete(player.id);
  if (had && notify) {
    player.sendMessage(`§c${reason}`);
    player.onScreenDisplay.setActionBar("§cTeleport cancelled");
  }
  return had;
}

function finish(player, resolve, label) {
  const dest = resolve();
  if (!dest) {
    player.sendMessage("§cTeleport failed: the destination is no longer available.");
    return;
  }
  const opts = { dimension: dest.dimension, keepVelocity: false };
  let done = false;
  try {
    player.teleport(dest.location, opts);
    done = true;
  } catch (e) {
    // Destination chunk may be unloaded; /execute in <dim> run tp loads it for us.
    try {
      const { x, y, z } = dest.location;
      const r = player.runCommand(`execute in ${shortDimension(dest.dimension.id)} run tp @s ${x} ${y} ${z}`);
      done = r.successCount > 0;
    } catch (e2) {
      logError("teleport fallback", e2);
    }
  }
  if (!done) {
    player.sendMessage("§cTeleport failed (destination could not be loaded). Try again.");
    return;
  }
  const sec = CONFIG.teleport.arrivalProtectionSec;
  if (sec > 0) {
    try {
      player.addEffect("resistance", sec * 20, { amplifier: 4, showParticles: false });
      player.addEffect("slow_falling", sec * 20, { amplifier: 0, showParticles: false });
    } catch (e) {
      /* effects are a nicety only */
    }
  }
  player.sendMessage(`§aTeleported to ${label}.`);
}

function tick() {
  for (const [id, t] of pending) {
    const p = t.player;
    if (!p.isValid) {
      pending.delete(id);
      continue;
    }
    if (CONFIG.teleport.cancelOnMove) {
      const dx = p.location.x - t.start.x;
      const dy = p.location.y - t.start.y;
      const dz = p.location.z - t.start.z;
      if (p.dimension.id !== t.startDim || Math.sqrt(dx * dx + dy * dy + dz * dz) > CONFIG.teleport.moveTolerance) {
        cancelTeleport(p, true, "Teleport cancelled because you moved.");
        continue;
      }
    }
    const remaining = Math.ceil((t.endTick - system.currentTick) / 20);
    if (remaining <= 0) {
      pending.delete(id);
      finish(p, t.resolve, t.label);
    } else if (remaining !== t.lastShown) {
      t.lastShown = remaining;
      p.onScreenDisplay.setActionBar(`§eTeleporting in ${remaining}...`);
    }
  }
}

export function initTeleport() {
  system.runInterval(tick, 5);
  world.afterEvents.entityHurt.subscribe((ev) => {
    if (!CONFIG.teleport.cancelOnHurt) return;
    const e = ev.hurtEntity;
    if (e.typeId === "minecraft:player" && pending.has(e.id)) {
      cancelTeleport(/** @type {any} */ (e), true, "Teleport cancelled because you were hurt.");
    }
  });
  world.afterEvents.playerLeave.subscribe((ev) => pending.delete(ev.playerId));
}
