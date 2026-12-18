import { world } from "@minecraft/server";
import { CONFIG } from "./config.js";
import { getProp, setProp } from "./storage.js";
import { formatNumber } from "./utils.js";

const E = CONFIG.economy;

export function initEconomy() {
  const sb = world.scoreboard;
  if (!sb.getObjective(E.objective)) sb.addObjective(E.objective, E.objectiveDisplay);
}

export function fmt(amount) {
  return `${E.symbol}${formatNumber(amount)}`;
}

function syncScore(player, value) {
  try {
    world.scoreboard.getObjective(E.objective)?.setScore(player, value);
  } catch (e) {
    // Player may be mid-spawn; the next write fixes it.
  }
}

/** Create the account (starting balance) the first time we see a player. */
export function ensureAccount(player) {
  if (getProp(player, "balance") === undefined) {
    setBalance(player, E.startingBalance);
  } else {
    syncScore(player, getBalance(player));
  }
}

export function getBalance(player) {
  const v = getProp(player, "balance");
  return typeof v === "number" ? v : 0;
}

export function setBalance(player, amount) {
  const v = Math.max(0, Math.min(E.maxBalance, Math.floor(Number(amount) || 0)));
  setProp(player, "balance", v);
  syncScore(player, v);
  return v;
}

export function addBalance(player, amount) {
  return setBalance(player, getBalance(player) + Math.floor(amount));
}

/** @returns {boolean} false (and no change) when the player cannot afford it. */
export function removeBalance(player, amount) {
  amount = Math.floor(amount);
  if (getBalance(player) < amount) return false;
  setBalance(player, getBalance(player) - amount);
  return true;
}

/** @returns {{ok: boolean, message: string}} */
export function pay(from, to, amount) {
  amount = Math.floor(Number(amount));
  if (!Number.isFinite(amount) || amount < 1) return { ok: false, message: "Amount must be at least 1." };
  if (from.id === to.id) return { ok: false, message: "You cannot pay yourself." };
  if (getBalance(from) < amount) return { ok: false, message: `You only have ${fmt(getBalance(from))}.` };
  if (getBalance(to) + amount > E.maxBalance) return { ok: false, message: `${to.name} cannot hold that much.` };
  removeBalance(from, amount);
  addBalance(to, amount);
  to.sendMessage(`§a${from.name} sent you ${fmt(amount)}.`);
  return { ok: true, message: `Sent ${fmt(amount)} to ${to.name}.` };
}
