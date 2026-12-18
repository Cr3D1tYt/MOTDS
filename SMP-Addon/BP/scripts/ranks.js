import { world, PlayerPermissionLevel } from "@minecraft/server";
import { CONFIG } from "./config.js";
import { getJSON, setJSON, getProp, setProp, clearProp } from "./storage.js";
import { color } from "./utils.js";

/**
 * @typedef {{id: string, label: string, prefix: string, maxHomes: number, admin: boolean, builtIn: boolean}} Rank
 */

const ID_RE = /^[a-z0-9_]{1,16}$/;
const DEFAULT = CONFIG.ranks.defaultRank;

/** Custom ranks and edits to built-ins live in world storage: { [id]: {label,prefix,maxHomes,admin} } */
function readCustom() {
  return getJSON(world, "ranks", {});
}

/** @returns {Record<string, Rank>} */
export function getAllRanks() {
  const custom = readCustom();
  /** @type {Record<string, Rank>} */
  const out = {};
  for (const [id, def] of Object.entries(CONFIG.ranks.builtIn)) {
    const o = custom[id] ?? {};
    out[id] = {
      id,
      label: o.label ?? def.label,
      prefix: o.prefix ?? def.prefix,
      maxHomes: o.maxHomes ?? def.maxHomes,
      admin: def.admin, // fixed for built-ins
      builtIn: true,
    };
  }
  for (const [id, o] of Object.entries(custom)) {
    if (out[id]) continue;
    out[id] = {
      id,
      label: o.label ?? id,
      prefix: o.prefix ?? "",
      maxHomes: o.maxHomes ?? 2,
      admin: !!o.admin,
      builtIn: false,
    };
  }
  return out;
}

export function getRank(id) {
  const all = getAllRanks();
  return all[id] ?? all[DEFAULT];
}

export function getPlayerRankId(player) {
  const id = getProp(player, "rank");
  return typeof id === "string" && getAllRanks()[id] ? id : DEFAULT;
}

export function getPlayerRank(player) {
  return getRank(getPlayerRankId(player));
}

export function setPlayerRank(player, rankId) {
  const rank = getAllRanks()[rankId];
  if (!rank) return false;
  if (rankId === DEFAULT) clearProp(player, "rank");
  else setProp(player, "rank", rankId);
  applyNameTag(player);
  return true;
}

export function removePlayerRank(player) {
  return setPlayerRank(player, DEFAULT);
}

export function isAdmin(player) {
  if (getPlayerRank(player).admin) return true;
  if (player.hasTag("smp_admin")) return true;
  return CONFIG.ranks.opsAreAdmins && player.playerPermissionLevel === PlayerPermissionLevel.Operator;
}

export function getMaxHomes(player) {
  return getPlayerRank(player).maxHomes;
}

/** Prefix as shown in chat/sidebar, e.g. "§c[Admin]" (empty for no prefix). */
export function getPrefix(player) {
  return getPlayerRank(player).prefix;
}

/** "§c[Admin]§r Steve" or just "Steve". */
export function displayName(player) {
  const p = getPrefix(player);
  return p ? `${p}§r ${player.name}` : player.name;
}

export function applyNameTag(player) {
  if (!CONFIG.chat.nameTags) return;
  const want = displayName(player);
  if (player.nameTag !== want) player.nameTag = want;
}

/** Create or update a rank. Built-ins only accept label/prefix/maxHomes changes. */
export function upsertRank({ id, label, prefix, maxHomes, admin }) {
  id = String(id ?? "").toLowerCase();
  if (!ID_RE.test(id)) return { ok: false, message: "Rank id: 1-16 chars, a-z 0-9 _" };
  const custom = readCustom();
  const builtIn = CONFIG.ranks.builtIn[id];
  const prev = custom[id] ?? {};
  const mh = Math.max(0, Math.min(500, Math.floor(Number(maxHomes ?? prev.maxHomes ?? builtIn?.maxHomes ?? 2))));
  custom[id] = {
    label: String(label ?? prev.label ?? builtIn?.label ?? id).slice(0, 24),
    prefix: color(prefix ?? prev.prefix ?? builtIn?.prefix ?? "").slice(0, 32),
    maxHomes: Number.isFinite(mh) ? mh : 2,
  };
  if (!builtIn) custom[id].admin = !!(admin ?? prev.admin);
  setJSON(world, "ranks", custom);
  for (const p of world.getAllPlayers()) applyNameTag(p);
  return { ok: true, message: `Rank "${id}" saved.` };
}

export function deleteRank(id) {
  id = String(id).toLowerCase();
  if (CONFIG.ranks.builtIn[id]) return { ok: false, message: "Built-in ranks cannot be deleted." };
  const custom = readCustom();
  if (!custom[id]) return { ok: false, message: `No such rank "${id}".` };
  delete custom[id];
  setJSON(world, "ranks", custom);
  // Players holding it fall back to the default rank automatically (see getPlayerRankId).
  for (const p of world.getAllPlayers()) applyNameTag(p);
  return { ok: true, message: `Rank "${id}" deleted.` };
}
