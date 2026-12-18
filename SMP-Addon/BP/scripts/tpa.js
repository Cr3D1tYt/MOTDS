import { world, system } from "@minecraft/server";
import { CONFIG } from "./config.js";
import { startTeleport } from "./teleport.js";
import { findPlayer, getPlayerById } from "./utils.js";

/**
 * @typedef {{fromId: string, fromName: string, toId: string, here: boolean, expires: number}} TpaRequest
 * `here` = true means "tpahere": the target is the one who moves.
 */

/** @type {TpaRequest[]} */
let requests = [];
/** @type {Map<string, number>} */
const lastSent = new Map();

export function pendingFor(player) {
  return requests.filter((r) => r.toId === player.id);
}

export function sendRequest(from, targetName, here = false) {
  const target = findPlayer(targetName);
  if (!target) return { ok: false, message: `Player "${targetName}" is not online.` };
  if (target.id === from.id) return { ok: false, message: "You cannot teleport to yourself." };

  const last = lastSent.get(from.id) ?? -Infinity;
  const wait = Math.ceil((last + CONFIG.tpa.cooldownSec * 20 - system.currentTick) / 20);
  if (wait > 0) return { ok: false, message: `Please wait ${wait}s before sending another request.` };

  // One outgoing request per sender: a new one replaces the old.
  requests = requests.filter((r) => r.fromId !== from.id);
  requests.push({
    fromId: from.id,
    fromName: from.name,
    toId: target.id,
    here,
    expires: system.currentTick + CONFIG.tpa.requestTimeoutSec * 20,
  });
  lastSent.set(from.id, system.currentTick);

  const what = here ? "wants you to teleport to them" : "wants to teleport to you";
  target.sendMessage(
    `§e${from.name} ${what}.\n§7Type §f${CONFIG.commandPrefix}tpaccept §7or §f/${CONFIG.namespace}:tpaccept §7(or use the menu). Expires in ${CONFIG.tpa.requestTimeoutSec}s.`,
  );
  return { ok: true, message: `Request sent to ${target.name}.` };
}

function pickRequest(target, fromName) {
  const mine = pendingFor(target);
  if (mine.length === 0) return { error: "You have no pending teleport requests." };
  if (!fromName) return { req: mine[mine.length - 1] };
  const q = fromName.toLowerCase();
  const req = mine.find((r) => r.fromName.toLowerCase() === q) ?? mine.find((r) => r.fromName.toLowerCase().startsWith(q));
  return req ? { req } : { error: `No request from "${fromName}".` };
}

export function acceptRequest(target, fromName) {
  const { req, error } = pickRequest(target, fromName);
  if (!req) return { ok: false, message: error };
  requests = requests.filter((r) => r !== req);

  const from = getPlayerById(req.fromId);
  if (!from) return { ok: false, message: `${req.fromName} is no longer online.` };

  const mover = req.here ? target : from;
  const anchor = req.here ? from : target; // whoever stays put
  mover.sendMessage(`§aRequest accepted.`);
  (req.here ? from : target).sendMessage(`§a${mover.name} is teleporting to ${anchor.name}.`);

  startTeleport(
    mover,
    () => {
      const a = getPlayerById(anchor.id);
      return a ? { dimension: a.dimension, location: { ...a.location } } : undefined;
    },
    CONFIG.tpa.delaySec,
    anchor.name,
  );
  return { ok: true, message: `Accepted ${req.fromName}'s request.` };
}

export function denyRequest(target, fromName) {
  const { req, error } = pickRequest(target, fromName);
  if (!req) return { ok: false, message: error };
  requests = requests.filter((r) => r !== req);
  getPlayerById(req.fromId)?.sendMessage(`§c${target.name} denied your teleport request.`);
  return { ok: true, message: `Denied ${req.fromName}'s request.` };
}

export function cancelOutgoing(from) {
  const had = requests.some((r) => r.fromId === from.id);
  requests = requests.filter((r) => r.fromId !== from.id);
  return had
    ? { ok: true, message: "Teleport request cancelled." }
    : { ok: false, message: "You have no outgoing request." };
}

export function initTpa() {
  system.runInterval(() => {
    const now = system.currentTick;
    const expired = requests.filter((r) => r.expires <= now);
    if (expired.length === 0) return;
    requests = requests.filter((r) => r.expires > now);
    for (const r of expired) {
      getPlayerById(r.fromId)?.sendMessage("§cYour teleport request expired.");
      getPlayerById(r.toId)?.sendMessage(`§7The request from ${r.fromName} expired.`);
    }
  }, 20);
  world.afterEvents.playerLeave.subscribe((ev) => {
    requests = requests.filter((r) => r.fromId !== ev.playerId && r.toId !== ev.playerId);
    lastSent.delete(ev.playerId);
  });
}
