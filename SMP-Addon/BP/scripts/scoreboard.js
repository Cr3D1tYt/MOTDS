import { world, system, DisplaySlotId, ObjectiveSortOrder } from "@minecraft/server";
import { CONFIG } from "./config.js";
import { getProp, setProp, getJSON, setJSON } from "./storage.js";
import { getBalance, fmt } from "./economy.js";
import { getPlayerRank, getPrefix, applyNameTag, getMaxHomes } from "./ranks.js";
import { getHomes } from "./homes.js";
import { isTeleporting } from "./teleport.js";
import { color } from "./utils.js";

const SB = CONFIG.scoreboard;
let lastKey = "";
let shownTitle = "";

// ---------- title (persisted) ----------

export function getTitle() {
  const s = getJSON(world, "settings", {});
  return typeof s.title === "string" && s.title ? s.title : SB.defaultTitle;
}

export function setTitle(text) {
  const clean = color(String(text ?? "")).trim().slice(0, 24);
  if (!clean) return { ok: false, message: "Title cannot be empty." };
  const s = getJSON(world, "settings", {});
  s.title = clean;
  setJSON(world, "settings", s);
  lastKey = ""; // force redraw
  refreshSidebar();
  return { ok: true, message: `Scoreboard title is now "${clean}§r".` };
}

export function resetTitle() {
  const s = getJSON(world, "settings", {});
  delete s.title;
  setJSON(world, "settings", s);
  lastKey = "";
  refreshSidebar();
  return { ok: true, message: `Scoreboard title reset to "${SB.defaultTitle}".` };
}

// ---------- sidebar (global: Bedrock cannot show a different sidebar per player) ----------

function wantedTitle(online) {
  const base = getTitle();
  return SB.showOnlineInTitle ? `${base}§r §7· ${online} online` : base;
}

function ensureObjective(title) {
  const sb = world.scoreboard;
  let obj = sb.getObjective(SB.objectiveId);
  // displayName is read-only, so a rename means recreating the objective.
  if (obj && shownTitle !== title) {
    sb.removeObjective(obj);
    obj = undefined;
  }
  if (!obj) {
    obj = sb.addObjective(SB.objectiveId, title);
    shownTitle = title;
    sb.setObjectiveAtDisplaySlot(DisplaySlotId.Sidebar, {
      objective: obj,
      sortOrder: ObjectiveSortOrder.Descending,
    });
  }
  return obj;
}

export function refreshSidebar() {
  const players = world.getAllPlayers();
  const title = wantedTitle(players.length);
  const rows = players
    .map((p) => {
      const prefix = getPrefix(p);
      return { name: prefix ? `${prefix}§r ${p.name}` : p.name, bal: getBalance(p) };
    })
    .sort((a, b) => b.bal - a.bal)
    .slice(0, SB.maxLines);

  const key = title + "|" + rows.map((r) => `${r.name}=${r.bal}`).join("|");
  if (key === lastKey && world.scoreboard.getObjective(SB.objectiveId)) return;
  lastKey = key;

  const obj = ensureObjective(title);
  const wanted = new Set(rows.map((r) => r.name));
  for (const part of obj.getParticipants()) {
    if (!wanted.has(part.displayName)) obj.removeParticipant(part);
  }
  for (const r of rows) obj.setScore(r.name, r.bal);
}

// ---------- per-player HUD (action bar) ----------

export function isHudOn(player) {
  const v = getProp(player, "hud");
  return v === undefined ? SB.hud.enabledByDefault : !!v;
}

export function setHud(player, on) {
  setProp(player, "hud", !!on);
  if (!on) player.onScreenDisplay.setActionBar("");
}

function hudText(player, online) {
  const rank = getPlayerRank(player);
  const homes = Object.keys(getHomes(player)).length;
  const parts = [
    rank.label,
    fmt(getBalance(player)),
    `Homes ${homes}/${getMaxHomes(player)}`,
  ];
  if (SB.hud.showCoords) {
    const l = player.location;
    parts.push(`${Math.floor(l.x)}, ${Math.floor(l.y)}, ${Math.floor(l.z)}`);
  }
  parts.push(`${online} online`);
  return "§7" + parts.join(" §8|§7 ");
}

function refreshHud() {
  const online = world.getAllPlayers().length;
  for (const p of world.getAllPlayers()) {
    if (!isHudOn(p) || isTeleporting(p)) continue;
    p.onScreenDisplay.setActionBar(hudText(p, online));
  }
}

export function initScoreboard() {
  refreshSidebar();
  system.runInterval(() => {
    for (const p of world.getAllPlayers()) applyNameTag(p);
    refreshSidebar();
  }, SB.refreshTicks);
  system.runInterval(refreshHud, SB.hud.refreshTicks);
}
