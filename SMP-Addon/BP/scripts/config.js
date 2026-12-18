// Central configuration. Edit values here, then re-import / reload the world.
// Runtime-editable values (scoreboard title, custom ranks, shop price overrides)
// are stored in dynamic properties and win over these defaults.

export const CONFIG = {
  /** Chat command prefix (chat commands need the Beta build, see README). */
  commandPrefix: "!",
  /** Namespace used for scriptevents (smp:shop) and slash commands (/smp:shop). */
  namespace: "smp",

  scoreboard: {
    defaultTitle: "SMP",
    objectiveId: "smp_board",
    refreshTicks: 40,
    /** Max players listed in the sidebar. */
    maxLines: 12,
    /** Append "· N online" to the sidebar title. */
    showOnlineInTitle: true,
    /** Per-player action-bar line: rank, money, homes, coordinates, online. */
    hud: {
      enabledByDefault: true,
      refreshTicks: 20,
      showCoords: true,
    },
  },

  economy: {
    /** Scoreboard objective mirroring each player's balance (other packs can read it). */
    objective: "money",
    objectiveDisplay: "Money",
    startingBalance: 100,
    symbol: "$",
    maxBalance: 2000000000,
  },

  shop: {
    /** buy = price the player pays, sell = payout. Omit/null to disable that direction. */
    categories: [
      {
        id: "blocks",
        name: "Building Blocks",
        items: [
          { id: "minecraft:cobblestone", name: "Cobblestone", buy: 4, sell: 1 },
          { id: "minecraft:oak_log", name: "Oak Log", buy: 8, sell: 2 },
          { id: "minecraft:oak_planks", name: "Oak Planks", buy: 3, sell: 1 },
          { id: "minecraft:sand", name: "Sand", buy: 4, sell: 1 },
          { id: "minecraft:glass", name: "Glass", buy: 8, sell: 2 },
          { id: "minecraft:obsidian", name: "Obsidian", buy: 120, sell: 30 },
        ],
      },
      {
        id: "ores",
        name: "Ores and Minerals",
        items: [
          { id: "minecraft:coal", name: "Coal", buy: 20, sell: 5 },
          { id: "minecraft:copper_ingot", name: "Copper Ingot", buy: 15, sell: 4 },
          { id: "minecraft:iron_ingot", name: "Iron Ingot", buy: 60, sell: 15 },
          { id: "minecraft:gold_ingot", name: "Gold Ingot", buy: 100, sell: 25 },
          { id: "minecraft:redstone", name: "Redstone", buy: 20, sell: 5 },
          { id: "minecraft:lapis_lazuli", name: "Lapis Lazuli", buy: 20, sell: 5 },
          { id: "minecraft:emerald", name: "Emerald", buy: 300, sell: 75 },
          { id: "minecraft:diamond", name: "Diamond", buy: 500, sell: 125 },
          { id: "minecraft:netherite_ingot", name: "Netherite Ingot", buy: 10000, sell: 2500 },
        ],
      },
      {
        id: "food",
        name: "Food",
        items: [
          { id: "minecraft:bread", name: "Bread", buy: 20, sell: 5 },
          { id: "minecraft:cooked_beef", name: "Steak", buy: 30, sell: 8 },
          { id: "minecraft:golden_carrot", name: "Golden Carrot", buy: 60, sell: 15 },
          { id: "minecraft:golden_apple", name: "Golden Apple", buy: 400, sell: 100 },
        ],
      },
      {
        id: "misc",
        name: "Miscellaneous",
        items: [
          { id: "minecraft:arrow", name: "Arrow", buy: 4, sell: 1 },
          { id: "minecraft:ender_pearl", name: "Ender Pearl", buy: 200, sell: 50 },
          { id: "minecraft:experience_bottle", name: "Bottle o' Enchanting", buy: 80, sell: 20 },
          { id: "minecraft:name_tag", name: "Name Tag", buy: 250, sell: null },
          { id: "minecraft:saddle", name: "Saddle", buy: 300, sell: null },
        ],
      },
    ],
  },

  tpa: {
    requestTimeoutSec: 60,
    /** Countdown after a request is accepted. 0 = instant. */
    delaySec: 5,
    /** Seconds before the same player may send another request. */
    cooldownSec: 10,
  },

  homes: {
    delaySec: 3,
    nameMaxLength: 16,
  },

  /** Cancel a pending teleport when the player moves more than this many blocks or is hurt. */
  teleport: {
    cancelOnMove: true,
    cancelOnHurt: true,
    moveTolerance: 0.6,
    /** Seconds of resistance + slow falling after arriving. 0 to disable. */
    arrivalProtectionSec: 5,
  },

  ranks: {
    defaultRank: "none",
    /** Players with the vanilla operator permission count as admins (handy for bootstrapping). */
    opsAreAdmins: true,
    /** Built-in ranks. prefix/label/maxHomes can be edited in-game; admin flag is fixed. */
    builtIn: {
      none: { label: "Member", prefix: "", maxHomes: 2, admin: false },
      admin: { label: "Admin", prefix: "§c[Admin]", maxHomes: 10, admin: true },
      dev: { label: "Dev", prefix: "§b[Dev]", maxHomes: 15, admin: true },
      owner: { label: "Owner", prefix: "§6[Owner]", maxHomes: 50, admin: true },
    },
  },

  chat: {
    /** Needs the Beta build (chatSend event). Placeholders: {prefix} {name} {message} */
    formatRanks: true,
    format: "{prefix}{name}§r: {message}",
    /** Show the rank prefix above players' heads. */
    nameTags: true,
  },
};
