import { world, ItemStack } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { CONFIG } from "./config.js";
import { getJSON, setJSON } from "./storage.js";
import { getBalance, addBalance, removeBalance, fmt } from "./economy.js";
import { isAdmin } from "./ranks.js";
import { showForm } from "./forms.js";

/** @typedef {{id: string, name: string, buy: number | null, sell: number | null, category: string}} ShopItem */

const MAX_PER_TRADE = 2304; // 36 stacks of 64

// ---------- data ----------

/** Price overrides saved by admins: { [itemId]: {buy: number|null, sell: number|null} } */
function overrides() {
  return getJSON(world, "shop", {});
}

/** @returns {{id: string, name: string, items: ShopItem[]}[]} */
export function getCatalog() {
  const ov = overrides();
  return CONFIG.shop.categories.map((c) => ({
    id: c.id,
    name: c.name,
    items: c.items.map((i) => {
      const o = ov[i.id] ?? {};
      return {
        id: i.id,
        name: i.name,
        category: c.id,
        buy: "buy" in o ? o.buy : (i.buy ?? null),
        sell: "sell" in o ? o.sell : (i.sell ?? null),
      };
    }),
  }));
}

export function allItems() {
  return getCatalog().flatMap((c) => c.items);
}

/** Find by item id ("diamond", "minecraft:diamond") or display name ("iron ingot"). */
export function findItem(query) {
  const q = String(query ?? "").toLowerCase().replace(/^minecraft:/, "").replace(/[\s-]+/g, "_");
  if (!q) return undefined;
  const items = allItems();
  const key = (i) => i.id.replace("minecraft:", "");
  const nameKey = (i) => i.name.toLowerCase().replace(/[\s-]+/g, "_");
  return (
    items.find((i) => key(i) === q || nameKey(i) === q) ??
    items.find((i) => key(i).startsWith(q) || nameKey(i).startsWith(q))
  );
}

export function setPriceOverride(itemId, buy, sell) {
  const ov = overrides();
  ov[itemId] = { buy, sell };
  setJSON(world, "shop", ov);
}

// ---------- inventory helpers ----------

function container(player) {
  return player.getComponent("inventory")?.container;
}

/** Plain items only: named, lored or enchanted items are never bought up by the shop. */
function isPlain(stack) {
  if (stack.nameTag) return false;
  if (stack.getLore().length > 0) return false;
  try {
    const ench = stack.getComponent("enchantable");
    if (ench && ench.getEnchantments().length > 0) return false;
  } catch (e) {
    /* component missing = fine */
  }
  return true;
}

export function countItem(player, typeId) {
  const c = container(player);
  if (!c) return 0;
  let n = 0;
  for (let i = 0; i < c.size; i++) {
    const s = c.getItem(i);
    if (s && s.typeId === typeId && isPlain(s)) n += s.amount;
  }
  return n;
}

function takeItems(player, typeId, amount) {
  const c = container(player);
  if (!c) return false;
  let need = amount;
  for (let i = 0; i < c.size && need > 0; i++) {
    const s = c.getItem(i);
    if (!s || s.typeId !== typeId || !isPlain(s)) continue;
    if (s.amount <= need) {
      need -= s.amount;
      c.setItem(i, undefined);
    } else {
      s.amount -= need;
      c.setItem(i, s);
      need = 0;
    }
  }
  return need === 0;
}

function giveItems(player, typeId, amount) {
  const c = container(player);
  const max = new ItemStack(typeId, 1).maxAmount;
  let left = amount;
  while (left > 0) {
    const n = Math.min(left, max);
    const overflow = c?.addItem(new ItemStack(typeId, n));
    if (overflow) player.dimension.spawnItem(overflow, player.location); // inventory full -> drop at feet
    left -= n;
  }
}

// ---------- trading ----------

/** @returns {{ok: boolean, message: string}} */
export function buyItem(player, item, amount) {
  amount = Math.floor(Number(amount));
  if (!item) return { ok: false, message: "Unknown item." };
  if (item.buy == null) return { ok: false, message: `${item.name} is not for sale.` };
  if (!Number.isFinite(amount) || amount < 1 || amount > MAX_PER_TRADE) {
    return { ok: false, message: `Amount must be 1-${MAX_PER_TRADE}.` };
  }
  try {
    new ItemStack(item.id, 1);
  } catch (e) {
    return { ok: false, message: `${item.name} is not available on this version (${item.id}).` };
  }
  const total = item.buy * amount;
  if (!removeBalance(player, total)) {
    return { ok: false, message: `You need ${fmt(total)} but only have ${fmt(getBalance(player))}.` };
  }
  giveItems(player, item.id, amount);
  return { ok: true, message: `Bought ${amount}x ${item.name} for ${fmt(total)}. Balance: ${fmt(getBalance(player))}` };
}

/** @param {number | "all"} amount */
export function sellItem(player, item, amount) {
  if (!item) return { ok: false, message: "Unknown item." };
  if (item.sell == null) return { ok: false, message: `${item.name} cannot be sold.` };
  const have = countItem(player, item.id);
  const n = amount === "all" ? have : Math.floor(Number(amount));
  if (!Number.isFinite(n) || n < 1) return { ok: false, message: "Amount must be at least 1." };
  if (have < n) return { ok: false, message: `You only have ${have}x ${item.name}.` };
  if (!takeItems(player, item.id, n)) return { ok: false, message: "Could not take the items." };
  const total = item.sell * n;
  addBalance(player, total);
  return { ok: true, message: `Sold ${n}x ${item.name} for ${fmt(total)}. Balance: ${fmt(getBalance(player))}` };
}

/** Sell whatever the player holds in their main hand. */
export function sellHand(player) {
  const c = container(player);
  const held = c?.getItem(player.selectedSlotIndex);
  if (!held) return { ok: false, message: "Hold the item you want to sell." };
  const item = allItems().find((i) => i.id === held.typeId);
  if (!item || item.sell == null) return { ok: false, message: "The shop does not buy that item." };
  return sellItem(player, item, held.amount);
}

// ---------- UI ----------

const tell = (player, r) => player.sendMessage(r.ok ? `§a${r.message}` : `§c${r.message}`);

export async function openShop(player) {
  const form = new ActionFormData()
    .title("Shop")
    .body(`Balance: ${fmt(getBalance(player))}`)
    .button("Buy items")
    .button("Sell items");
  const admin = isAdmin(player);
  if (admin) form.button("Edit prices (admin)");
  const res = await showForm(player, form);
  if (res.canceled) return;
  if (res.selection === 0) return openBuy(player);
  if (res.selection === 1) return openSell(player);
  if (admin && res.selection === 2) return openPriceEditor(player);
}

async function pickCategory(player, title, filter) {
  const cats = getCatalog()
    .map((c) => ({ ...c, items: c.items.filter(filter) }))
    .filter((c) => c.items.length > 0);
  if (cats.length === 0) {
    player.sendMessage("§cNothing available here right now.");
    return undefined;
  }
  const form = new ActionFormData().title(title).body(`Balance: ${fmt(getBalance(player))}`);
  for (const c of cats) form.button(`${c.name} (${c.items.length})`);
  form.button("Back");
  const res = await showForm(player, form);
  if (res.canceled || res.selection === cats.length) return undefined;
  return cats[res.selection];
}

export async function openBuy(player) {
  const cat = await pickCategory(player, "Buy", (i) => i.buy != null);
  if (!cat) return openShop(player);
  const form = new ActionFormData().title(`Buy - ${cat.name}`).body(`Balance: ${fmt(getBalance(player))}`);
  for (const i of cat.items) form.button(`${i.name}\n${fmt(i.buy)} each`);
  form.button("Back");
  const res = await showForm(player, form);
  if (res.canceled) return;
  if (res.selection === cat.items.length) return openBuy(player);
  const item = cat.items[res.selection];

  const modal = new ModalFormData()
    .title(`Buy ${item.name}`)
    .slider(`Amount (${fmt(item.buy)} each)`, 1, 64, { valueStep: 1, defaultValue: 1 })
    .toggle("Buy 5 stacks instead (ignores slider)", { defaultValue: false });
  const r2 = await showForm(player, modal);
  if (r2.canceled) return openBuy(player);
  const [amt, bulk] = r2.formValues;
  const max = new ItemStack(item.id, 1).maxAmount;
  tell(player, buyItem(player, item, bulk ? max * 5 : amt));
}

export async function openSell(player) {
  const sellable = allItems().filter((i) => i.sell != null && countItem(player, i.id) > 0);
  if (sellable.length === 0) {
    player.sendMessage("§cYou have nothing the shop will buy.");
    return;
  }
  const form = new ActionFormData().title("Sell").body(`Balance: ${fmt(getBalance(player))}`);
  for (const i of sellable) form.button(`${i.name} x${countItem(player, i.id)}\n${fmt(i.sell)} each`);
  form.button("Back");
  const res = await showForm(player, form);
  if (res.canceled) return;
  if (res.selection === sellable.length) return openShop(player);
  const item = sellable[res.selection];
  const have = countItem(player, item.id);

  const modal = new ModalFormData()
    .title(`Sell ${item.name}`)
    .slider(`Amount (you have ${have}, ${fmt(item.sell)} each)`, 1, Math.max(2, Math.min(have, MAX_PER_TRADE)), {
      valueStep: 1,
      defaultValue: Math.min(have, 1),
    })
    .toggle(`Sell all ${have}`, { defaultValue: false });
  const r2 = await showForm(player, modal);
  if (r2.canceled) return openSell(player);
  const [amt, all] = r2.formValues;
  tell(player, sellItem(player, item, all ? "all" : Math.min(amt, have)));
}

async function openPriceEditor(player) {
  if (!isAdmin(player)) return;
  const cats = getCatalog();
  const f1 = new ActionFormData().title("Edit prices").body("Choose a category");
  for (const c of cats) f1.button(c.name);
  const r1 = await showForm(player, f1);
  if (r1.canceled) return;
  const cat = cats[r1.selection];

  const f2 = new ActionFormData().title(cat.name);
  for (const i of cat.items) f2.button(`${i.name}\nbuy ${i.buy ?? "-"} / sell ${i.sell ?? "-"}`);
  const r2 = await showForm(player, f2);
  if (r2.canceled) return;
  const item = cat.items[r2.selection];

  const f3 = new ModalFormData()
    .title(`Prices: ${item.name}`)
    .textField("Buy price (empty = not for sale)", "e.g. 50", { defaultValue: item.buy == null ? "" : String(item.buy) })
    .textField("Sell price (empty = cannot sell)", "e.g. 10", { defaultValue: item.sell == null ? "" : String(item.sell) });
  const r3 = await showForm(player, f3);
  if (r3.canceled) return;
  const parse = (s) => {
    const t = String(s).trim();
    if (t === "") return null;
    const n = Math.floor(Number(t));
    return Number.isFinite(n) && n >= 0 ? n : undefined;
  };
  const buy = parse(r3.formValues[0]);
  const sell = parse(r3.formValues[1]);
  if (buy === undefined || sell === undefined) {
    player.sendMessage("§cPrices must be whole numbers.");
    return;
  }
  setPriceOverride(item.id, buy, sell);
  player.sendMessage(`§aSaved prices for ${item.name}: buy ${buy ?? "-"}, sell ${sell ?? "-"}.`);
}
