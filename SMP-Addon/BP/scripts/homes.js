import { world } from "@minecraft/server";
import { CONFIG } from "./config.js";
import { getJSON, setJSON } from "./storage.js";
import { getMaxHomes } from "./ranks.js";
import { startTeleport } from "./teleport.js";
import { shortDimension } from "./utils.js";

/** @typedef {{x: number, y: number, z: number, dim: string}} Home */

const NAME_RE = /^[A-Za-z0-9_-]+$/;

/** @returns {Record<string, Home>} */
export function getHomes(player) {
  return getJSON(player, "homes", {});
}

export function homeNames(player) {
  return Object.keys(getHomes(player)).sort();
}

export function setHome(player, rawName) {
  const name = (rawName || "home").toLowerCase();
  if (name.length > CONFIG.homes.nameMaxLength || !NAME_RE.test(name)) {
    return { ok: false, message: `Home names: letters, numbers, - _ (max ${CONFIG.homes.nameMaxLength}).` };
  }
  const homes = getHomes(player);
  const max = getMaxHomes(player);
  if (!homes[name] && Object.keys(homes).length >= max) {
    return { ok: false, message: `You have reached your limit of ${max} homes. Delete one or get a higher rank.` };
  }
  const l = player.location;
  homes[name] = {
    x: Math.round(l.x * 10) / 10,
    y: Math.round(l.y * 10) / 10,
    z: Math.round(l.z * 10) / 10,
    dim: player.dimension.id,
  };
  setJSON(player, "homes", homes);
  return { ok: true, message: `Home "${name}" set (${Object.keys(homes).length}/${max}).` };
}

export function deleteHome(player, rawName) {
  const name = String(rawName ?? "").toLowerCase();
  const homes = getHomes(player);
  if (!homes[name]) return { ok: false, message: `You have no home named "${name}".` };
  delete homes[name];
  setJSON(player, "homes", homes);
  return { ok: true, message: `Home "${name}" deleted.` };
}

export function describeHome(h) {
  const dim = shortDimension(h.dim);
  return `${Math.round(h.x)}, ${Math.round(h.y)}, ${Math.round(h.z)} (${dim})`;
}

export function teleportHome(player, rawName) {
  const homes = getHomes(player);
  const names = Object.keys(homes);
  if (names.length === 0) return { ok: false, message: `You have no homes. Use ${CONFIG.commandPrefix}sethome.` };
  let name = rawName ? rawName.toLowerCase() : names.includes("home") ? "home" : names.length === 1 ? names[0] : "";
  if (!name) return { ok: false, message: `Pick a home: ${names.join(", ")}` };
  const home = homes[name];
  if (!home) return { ok: false, message: `No home named "${name}". Your homes: ${names.join(", ")}` };

  startTeleport(
    player,
    () => {
      const dimension = world.getDimension(home.dim);
      return { dimension, location: { x: home.x, y: home.y, z: home.z } };
    },
    CONFIG.homes.delaySec,
    `home "${name}"`,
  );
  return { ok: true, message: "" };
}
