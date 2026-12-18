import { world } from "@minecraft/server";

/** Convert &c style colour codes to section signs. */
export function color(text) {
  return String(text).replace(/&([0-9a-fk-or])/gi, "§$1");
}

export function stripColor(text) {
  return String(text).replace(/§./g, "");
}

export const ok = (t) => `§a${t}`;
export const bad = (t) => `§c${t}`;
export const note = (t) => `§7${t}`;

/** Split a command string into args; "double quotes" keep spaces together. */
export function parseArgs(str) {
  const out = [];
  const re = /"([^"]*)"|(\S+)/g;
  let m;
  while ((m = re.exec(String(str ?? ""))) !== null) out.push(m[1] ?? m[2]);
  return out;
}

export function formatNumber(n) {
  const sign = n < 0 ? "-" : "";
  return sign + String(Math.abs(Math.trunc(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function isPlayer(entity) {
  return !!entity && entity.typeId === "minecraft:player";
}

export function getPlayerById(id) {
  return world.getAllPlayers().find((p) => p.id === id);
}

/** Find an online player by exact name, then unique prefix, then unique substring. */
export function findPlayer(query) {
  if (!query) return undefined;
  const q = stripColor(query).toLowerCase();
  const all = world.getAllPlayers();
  const exact = all.find((p) => p.name.toLowerCase() === q);
  if (exact) return exact;
  const starts = all.filter((p) => p.name.toLowerCase().startsWith(q));
  if (starts.length === 1) return starts[0];
  const has = all.filter((p) => p.name.toLowerCase().includes(q));
  return has.length === 1 ? has[0] : undefined;
}

/** "minecraft:overworld" -> "overworld" (usable in /execute in <dim>). */
export function shortDimension(id) {
  return String(id).replace(/^minecraft:/, "");
}

export function round1(n) {
  return Math.round(n * 10) / 10;
}

export function logError(label, err) {
  console.warn(`[smp] ${label}: ${err && err.stack ? err.stack : err}`);
}
