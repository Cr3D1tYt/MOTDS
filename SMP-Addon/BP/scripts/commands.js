// One command table, three entry points:
//   1. Custom slash commands  /smp:<command>      (stable API, no chat needed)
//   2. Scriptevents           /scriptevent smp:<command> <args>
//   3. Chat commands          !<command> <args>   (Beta build only, see chat.js)

import { world, system, CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus } from "@minecraft/server";
import { CONFIG } from "./config.js";
import { parseArgs, findPlayer, isPlayer, logError } from "./utils.js";
import { getBalance, addBalance, setBalance, removeBalance, pay, fmt } from "./economy.js";
import { findItem, buyItem, sellItem, sellHand, openShop, getCatalog } from "./shop.js";
import { sendRequest, acceptRequest, denyRequest, cancelOutgoing } from "./tpa.js";
import { setHome, deleteHome, teleportHome, homeNames, getHomes, describeHome } from "./homes.js";
import { isAdmin, getAllRanks, getPlayerRank, setPlayerRank, removePlayerRank, upsertRank, deleteRank } from "./ranks.js";
import { setTitle, resetTitle, getTitle, isHudOn, setHud } from "./scoreboard.js";
import { openMainMenu, openAdminMenu, openHomesMenu, openTpaMenu, openPayMenu, openRankManager } from "./ui.js";

/**
 * @typedef {{player?: import("@minecraft/server").Player, args: string[], say: (t: string) => void}} Ctx
 * @typedef {{name: string, aliases?: string[], usage: string, desc: string, admin?: boolean, needsPlayer?: boolean,
 *   run: (ctx: Ctx) => void | Promise<void>}} Command
 */

/** @type {Map<string, Command>} */
const commands = new Map();
/** @type {Map<string, Command>} */
const aliasIndex = new Map();

function def(cmd) {
  cmd.needsPlayer ??= true;
  commands.set(cmd.name, cmd);
  aliasIndex.set(cmd.name, cmd);
  for (const a of cmd.aliases ?? []) aliasIndex.set(a, cmd);
}

const reply = (ctx, r) => {
  if (r && r.message) ctx.say(r.ok ? `§a${r.message}` : `§c${r.message}`);
};

function needPlayerArg(ctx, name) {
  const p = findPlayer(name);
  if (!p) ctx.say(`§cPlayer "${name ?? ""}" is not online.`);
  return p;
}

/** Split trailing amount ("5" or "all") off an item query: ["iron","ingot","5"] -> {query:"iron ingot", amount:5} */
function splitAmount(args) {
  const rest = [...args];
  /** @type {number | "all"} */
  let amount = 1;
  const last = rest[rest.length - 1];
  if (last !== undefined && (/^\d+$/.test(last) || last.toLowerCase() === "all") && rest.length > 1) {
    amount = last.toLowerCase() === "all" ? "all" : parseInt(last, 10);
    rest.pop();
  }
  return { query: rest.join(" "), amount };
}

// ---------- general ----------

def({
  name: "help", aliases: ["?"], usage: "help", desc: "List commands", needsPlayer: false,
  run(ctx) {
    const admin = ctx.player ? isAdmin(ctx.player) : true;
    const lines = [...commands.values()]
      .filter((c) => admin || !c.admin)
      .map((c) => `§f${CONFIG.commandPrefix}${c.usage} §7- ${c.desc}`);
    ctx.say("§eCommands (also /" + CONFIG.namespace + ":<command> and /scriptevent " + CONFIG.namespace + ":<command>):\n" + lines.join("\n"));
  },
});
def({ name: "menu", aliases: ["m"], usage: "menu", desc: "Open the main menu", run: (ctx) => openMainMenu(ctx.player) });
def({ name: "admin", usage: "admin", desc: "Open the admin panel", admin: true, run: (ctx) => openAdminMenu(ctx.player) });
def({
  name: "hud", usage: "hud [on|off]", desc: "Toggle your action-bar HUD",
  run(ctx) {
    const a = (ctx.args[0] ?? "").toLowerCase();
    const on = a === "on" ? true : a === "off" ? false : !isHudOn(ctx.player);
    setHud(ctx.player, on);
    ctx.say(`§aHUD ${on ? "on" : "off"}.`);
  },
});

// ---------- economy & shop ----------

def({
  name: "balance", aliases: ["bal", "money"], usage: "balance [player]", desc: "Show a balance",
  run(ctx) {
    const target = ctx.args[0] ? needPlayerArg(ctx, ctx.args[0]) : ctx.player;
    if (target) ctx.say(`§e${target.name}§7: ${fmt(getBalance(target))}`);
  },
});
def({
  name: "pay", usage: "pay <player> <amount>", desc: "Send money",
  run(ctx) {
    const to = needPlayerArg(ctx, ctx.args[0]);
    if (to) reply(ctx, pay(ctx.player, to, ctx.args[1]));
  },
});
def({
  name: "eco", usage: "eco <give|take|set> <player> <amount>", desc: "Edit balances", admin: true, needsPlayer: false,
  run(ctx) {
    const [sub, who, amt] = ctx.args;
    const target = needPlayerArg(ctx, who);
    const n = Math.floor(Number(amt));
    if (!target) return;
    if (!["give", "take", "set"].includes(sub) || !Number.isFinite(n) || n < 0) {
      return ctx.say("§cUsage: eco <give|take|set> <player> <amount>");
    }
    if (sub === "give") addBalance(target, n);
    else if (sub === "take") removeBalance(target, Math.min(n, getBalance(target)));
    else setBalance(target, n);
    ctx.say(`§a${target.name} now has ${fmt(getBalance(target))}.`);
  },
});
def({ name: "shop", aliases: ["store"], usage: "shop", desc: "Open the shop", run: (ctx) => openShop(ctx.player) });
def({
  name: "buy", usage: "buy [item] [amount]", desc: "Buy an item (no args: open the buy menu)",
  run(ctx) {
    if (ctx.args.length === 0) return openShop(ctx.player);
    const { query, amount } = splitAmount(ctx.args);
    const item = findItem(query);
    if (!item) return ctx.say(`§cNo shop item matches "${query}". Items: ${getCatalog().flatMap((c) => c.items.filter((i) => i.buy != null).map((i) => i.id.replace("minecraft:", ""))).join(", ")}`);
    reply(ctx, buyItem(ctx.player, item, amount === "all" ? 64 : amount));
  },
});
def({
  name: "sell", usage: "sell [item] [amount|all]", desc: "Sell an item (no args: open the sell menu)",
  run(ctx) {
    if (ctx.args.length === 0) return openShop(ctx.player);
    const { query, amount } = splitAmount(ctx.args);
    const item = findItem(query);
    if (!item) return ctx.say(`§cNo shop item matches "${query}".`);
    reply(ctx, sellItem(ctx.player, item, amount));
  },
});
def({ name: "sellhand", usage: "sellhand", desc: "Sell the stack in your hand", run: (ctx) => reply(ctx, sellHand(ctx.player)) });

// ---------- teleport requests ----------

def({
  name: "tpa", usage: "tpa <player>", desc: "Ask to teleport to a player",
  run(ctx) {
    if (!ctx.args[0]) return openTpaMenu(ctx.player);
    reply(ctx, sendRequest(ctx.player, ctx.args.join(" "), false));
  },
});
def({
  name: "tpahere", usage: "tpahere <player>", desc: "Ask a player to teleport to you",
  run(ctx) {
    if (!ctx.args[0]) return openTpaMenu(ctx.player);
    reply(ctx, sendRequest(ctx.player, ctx.args.join(" "), true));
  },
});
def({ name: "tpaccept", aliases: ["tpyes"], usage: "tpaccept [player]", desc: "Accept a request", run: (ctx) => reply(ctx, acceptRequest(ctx.player, ctx.args.join(" "))) });
def({ name: "tpdeny", aliases: ["tpno"], usage: "tpdeny [player]", desc: "Deny a request", run: (ctx) => reply(ctx, denyRequest(ctx.player, ctx.args.join(" "))) });
def({ name: "tpcancel", usage: "tpcancel", desc: "Cancel your outgoing request", run: (ctx) => reply(ctx, cancelOutgoing(ctx.player)) });

// ---------- homes ----------

def({ name: "sethome", usage: "sethome [name]", desc: "Set a home here", run: (ctx) => reply(ctx, setHome(ctx.player, ctx.args[0])) });
def({
  name: "home", usage: "home [name]", desc: "Teleport to a home",
  run(ctx) {
    const names = homeNames(ctx.player);
    if (!ctx.args[0] && names.length > 1 && !names.includes("home")) return openHomesMenu(ctx.player);
    reply(ctx, teleportHome(ctx.player, ctx.args[0]));
  },
});
def({
  name: "homes", usage: "homes", desc: "List and manage homes",
  run(ctx) {
    const homes = getHomes(ctx.player);
    const names = Object.keys(homes);
    if (names.length) ctx.say("§eHomes: §7" + names.map((n) => `${n} (${describeHome(homes[n])})`).join(", "));
    return openHomesMenu(ctx.player);
  },
});
def({ name: "delhome", aliases: ["rmhome"], usage: "delhome <name>", desc: "Delete a home", run: (ctx) => reply(ctx, deleteHome(ctx.player, ctx.args[0])) });

// ---------- ranks ----------

def({
  name: "rank", usage: "rank <set|remove|list|create|delete|ui> ...", desc: "Rank management (admin) / show your rank", needsPlayer: false,
  run(ctx) {
    const [sub, a, b, c, d] = ctx.args;
    const admin = ctx.player ? isAdmin(ctx.player) : true;
    if (!sub || sub === "list") {
      if (sub === "list" || !ctx.player) {
        return ctx.say("§eRanks:\n" + Object.values(getAllRanks()).map((r) => `§7${r.id}: ${r.prefix || "(no prefix)"}§r §7- ${r.maxHomes} homes${r.admin ? ", admin" : ""}`).join("\n"));
      }
      if (!admin) return ctx.say(`§eYour rank: §f${getPlayerRank(ctx.player).label}`);
      return openRankManager(ctx.player);
    }
    if (!admin) return ctx.say("§cAdmins only.");
    switch (sub) {
      case "ui":
        return ctx.player ? openRankManager(ctx.player) : ctx.say("§cRun this in-game.");
      case "set": {
        const target = needPlayerArg(ctx, a);
        const rank = getAllRanks()[String(b).toLowerCase()];
        if (!target) return;
        if (!rank) return ctx.say(`§cUnknown rank "${b}". Use rank list.`);
        setPlayerRank(target, rank.id);
        target.sendMessage(`§aYour rank is now ${rank.label}.`);
        return ctx.say(`§a${target.name} is now ${rank.label}.`);
      }
      case "remove": {
        const target = needPlayerArg(ctx, a);
        if (!target) return;
        removePlayerRank(target);
        return ctx.say(`§a${target.name} is now ${getPlayerRank(target).label}.`);
      }
      case "create":
      case "edit": // rank create <id> "<prefix>" [maxHomes] [admin]
        return reply(ctx, upsertRank({ id: a, label: a, prefix: b, maxHomes: c === undefined ? undefined : Number(c), admin: String(d).toLowerCase() === "admin" || d === "true" }));
      case "delete":
        return reply(ctx, deleteRank(a));
      default:
        return ctx.say("§cUsage: rank <set <player> <rank>|remove <player>|list|create <id> \"&c[Tag]\" [maxHomes] [admin]|delete <id>|ui>");
    }
  },
});

def({
  name: "title", aliases: ["scoreboard"], usage: "title <text|reset>", desc: "Rename the SMP scoreboard", admin: true, needsPlayer: false,
  run(ctx) {
    const text = ctx.args.join(" ").trim();
    if (!text) return ctx.say(`§eScoreboard title: §f${getTitle()}§r §7(use "title <text>" or "title reset")`);
    reply(ctx, text.toLowerCase() === "reset" ? resetTitle() : setTitle(text));
  },
});

// ---------- dispatch ----------

/**
 * @param {string} name
 * @param {string[]} args
 * @param {import("@minecraft/server").Player | undefined} player  undefined = console / command block
 */
export function runCommand(name, args, player) {
  const say = (text) => {
    if (player?.isValid) return player.sendMessage(text);
    console.warn(`[smp] ${text.replace(/§./g, "")}`);
    for (const p of world.getAllPlayers()) if (isAdmin(p)) p.sendMessage(text);
  };
  const cmd = aliasIndex.get(String(name).toLowerCase());
  if (!cmd) return say(`§cUnknown command "${name}". Try ${CONFIG.commandPrefix}help`);
  if (cmd.admin && player && !isAdmin(player)) return say("§cYou do not have permission to use that.");
  if (cmd.needsPlayer && !player) return say(`§cThat command needs a player. Use: /execute as <player> run scriptevent ${CONFIG.namespace}:${cmd.name}`);
  try {
    const out = cmd.run({ player, args, say });
    if (out && typeof out.catch === "function") out.catch((e) => logError(`command ${cmd.name}`, e));
  } catch (e) {
    logError(`command ${cmd.name}`, e);
    say("§cSomething went wrong running that command (see the content log).");
  }
}

// ---------- entry point 1: custom slash commands ----------

/** Call from system.beforeEvents.startup. */
export function registerSlashCommands(registry) {
  const optional = ["arg1", "arg2", "arg3", "arg4", "arg5"].map((name) => ({ name, type: CustomCommandParamType.String }));
  for (const cmd of commands.values()) {
    try {
      registry.registerCommand(
        {
          name: `${CONFIG.namespace}:${cmd.name}`,
          description: `${cmd.desc} (usage: ${cmd.usage})`,
          permissionLevel: CommandPermissionLevel.Any, // real permission check happens in runCommand
          cheatsRequired: false,
          optionalParameters: optional,
        },
        (origin, ...raw) => {
          const entity = origin.sourceEntity;
          const player = isPlayer(entity) ? /** @type {any} */ (entity) : undefined;
          const args = raw.filter((v) => v !== undefined && v !== "").map(String);
          // Custom command callbacks run in read-only mode; defer the real work.
          system.run(() => runCommand(cmd.name, args, player));
          return { status: CustomCommandStatus.Success };
        },
      );
    } catch (e) {
      logError(`register /${CONFIG.namespace}:${cmd.name}`, e);
    }
  }
}

// ---------- entry point 2: scriptevents ----------

export function initScriptEvents() {
  const prefix = CONFIG.namespace + ":";
  system.afterEvents.scriptEventReceive.subscribe((ev) => {
    if (!ev.id.startsWith(prefix)) return;
    const player = isPlayer(ev.sourceEntity) ? /** @type {any} */ (ev.sourceEntity) : undefined;
    runCommand(ev.id.slice(prefix.length), parseArgs(ev.message), player);
  });
}
