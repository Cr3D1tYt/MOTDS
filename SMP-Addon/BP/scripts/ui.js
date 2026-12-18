import { world } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { showForm } from "./forms.js";
import { getBalance, addBalance, setBalance, removeBalance, pay, fmt } from "./economy.js";
import { openShop } from "./shop.js";
import { getHomes, homeNames, setHome, deleteHome, teleportHome, describeHome } from "./homes.js";
import { getMaxHomes, getAllRanks, getPlayerRank, setPlayerRank, removePlayerRank, upsertRank, deleteRank, isAdmin } from "./ranks.js";
import { sendRequest, pendingFor, acceptRequest, denyRequest, cancelOutgoing } from "./tpa.js";
import { getTitle, setTitle, resetTitle, isHudOn, setHud } from "./scoreboard.js";

const tell = (player, r) => {
  if (r && r.message) player.sendMessage(r.ok ? `§a${r.message}` : `§c${r.message}`);
};

function otherPlayers(player) {
  return world.getAllPlayers().filter((p) => p.id !== player.id);
}

// ---------- main menu ----------

export async function openMainMenu(player) {
  const admin = isAdmin(player);
  const rank = getPlayerRank(player);
  const form = new ActionFormData()
    .title(getTitle())
    .body(`${rank.label}  |  Balance ${fmt(getBalance(player))}`)
    .button("Shop")
    .button("Homes")
    .button("Teleport requests")
    .button("Pay a player")
    .button(isHudOn(player) ? "Turn HUD off" : "Turn HUD on");
  if (admin) form.button("Admin panel");
  const res = await showForm(player, form);
  if (res.canceled) return;
  switch (res.selection) {
    case 0: return openShop(player);
    case 1: return openHomesMenu(player);
    case 2: return openTpaMenu(player);
    case 3: return openPayMenu(player);
    case 4: setHud(player, !isHudOn(player)); return;
    case 5: if (admin) return openAdminMenu(player);
  }
}

// ---------- homes ----------

export async function openHomesMenu(player) {
  const names = homeNames(player);
  const homes = getHomes(player);
  const form = new ActionFormData()
    .title("Homes")
    .body(`${names.length}/${getMaxHomes(player)} homes used`);
  for (const n of names) form.button(`${n}\n${describeHome(homes[n])}`);
  form.button("Set home here");
  const res = await showForm(player, form);
  if (res.canceled) return;
  if (res.selection === names.length) return openSetHome(player);

  const name = names[res.selection];
  const f2 = new ActionFormData()
    .title(`Home: ${name}`)
    .body(describeHome(homes[name]))
    .button("Teleport")
    .button("Delete")
    .button("Back");
  const r2 = await showForm(player, f2);
  if (r2.canceled) return;
  if (r2.selection === 0) tell(player, teleportHome(player, name));
  else if (r2.selection === 1) {
    tell(player, deleteHome(player, name));
    return openHomesMenu(player);
  } else return openHomesMenu(player);
}

async function openSetHome(player) {
  const form = new ModalFormData()
    .title("Set home")
    .textField("Home name", "home", { defaultValue: "home" });
  const res = await showForm(player, form);
  if (res.canceled) return;
  tell(player, setHome(player, String(res.formValues[0]).trim() || "home"));
}

// ---------- TPA ----------

export async function openTpaMenu(player) {
  const incoming = pendingFor(player);
  const form = new ActionFormData()
    .title("Teleport requests")
    .button("Request a teleport")
    .button(`Incoming requests (${incoming.length})`)
    .button("Cancel my outgoing request");
  const res = await showForm(player, form);
  if (res.canceled) return;

  if (res.selection === 0) {
    const others = otherPlayers(player);
    if (others.length === 0) return player.sendMessage("§cNo other players are online.");
    const f = new ModalFormData()
      .title("Request teleport")
      .dropdown("Player", others.map((p) => p.name))
      .toggle("Bring them to me instead (tpahere)", { defaultValue: false });
    const r = await showForm(player, f);
    if (r.canceled) return;
    tell(player, sendRequest(player, others[r.formValues[0]].name, !!r.formValues[1]));
  } else if (res.selection === 1) {
    if (incoming.length === 0) return player.sendMessage("§7You have no pending requests.");
    const f = new ActionFormData().title("Incoming requests");
    for (const r of incoming) f.button(`${r.fromName}\n${r.here ? "wants you to come to them" : "wants to come to you"}`);
    const r1 = await showForm(player, f);
    if (r1.canceled) return;
    const req = incoming[r1.selection];
    const f2 = new ActionFormData().title(req.fromName).button("Accept").button("Deny");
    const r2 = await showForm(player, f2);
    if (r2.canceled) return;
    tell(player, r2.selection === 0 ? acceptRequest(player, req.fromName) : denyRequest(player, req.fromName));
  } else {
    tell(player, cancelOutgoing(player));
  }
}

// ---------- pay ----------

export async function openPayMenu(player) {
  const others = otherPlayers(player);
  if (others.length === 0) return player.sendMessage("§cNo other players are online.");
  const form = new ModalFormData()
    .title("Pay a player")
    .dropdown(`Player (you have ${fmt(getBalance(player))})`, others.map((p) => p.name))
    .textField("Amount", "e.g. 100");
  const res = await showForm(player, form);
  if (res.canceled) return;
  tell(player, pay(player, others[res.formValues[0]], res.formValues[1]));
}

// ---------- admin ----------

export async function openAdminMenu(player) {
  if (!isAdmin(player)) return player.sendMessage("§cAdmins only.");
  const form = new ActionFormData()
    .title("Admin panel")
    .button("Rename scoreboard")
    .button("Assign rank")
    .button("Remove rank")
    .button("Manage ranks")
    .button("Edit player money")
    .button("Edit shop prices");
  const res = await showForm(player, form);
  if (res.canceled) return;
  switch (res.selection) {
    case 0: return openTitleEditor(player);
    case 1: return openRankAssign(player, false);
    case 2: return openRankAssign(player, true);
    case 3: return openRankManager(player);
    case 4: return openEconomyAdmin(player);
    case 5: return openShop(player); // admins get the "Edit prices" button there
  }
}

export async function openTitleEditor(player) {
  if (!isAdmin(player)) return;
  const form = new ModalFormData()
    .title("Scoreboard title")
    .textField("Title (use & for colours, max 24 chars)", "SMP", { defaultValue: getTitle().replace(/§/g, "&") })
    .toggle("Reset to default instead", { defaultValue: false });
  const res = await showForm(player, form);
  if (res.canceled) return;
  tell(player, res.formValues[1] ? resetTitle() : setTitle(res.formValues[0]));
}

export async function openRankAssign(player, remove) {
  if (!isAdmin(player)) return;
  const players = world.getAllPlayers();
  const ranks = Object.values(getAllRanks());
  const form = new ModalFormData()
    .title(remove ? "Remove rank" : "Assign rank")
    .dropdown("Player", players.map((p) => `${p.name} (${getPlayerRank(p).label})`));
  if (!remove) form.dropdown("Rank", ranks.map((r) => `${r.label} [${r.id}]`));
  const res = await showForm(player, form);
  if (res.canceled) return;
  const target = players[res.formValues[0]];
  if (!target?.isValid) return player.sendMessage("§cThat player left.");
  if (remove) {
    removePlayerRank(target);
    player.sendMessage(`§a${target.name} is now ${getPlayerRank(target).label}.`);
  } else {
    const rank = ranks[res.formValues[1]];
    setPlayerRank(target, rank.id);
    player.sendMessage(`§a${target.name} is now ${rank.label}.`);
    target.sendMessage(`§aYour rank is now ${rank.label}.`);
  }
}

export async function openRankManager(player) {
  if (!isAdmin(player)) return;
  const ranks = Object.values(getAllRanks());
  const form = new ActionFormData().title("Manage ranks").body("Edit a rank or create a new one.");
  for (const r of ranks) form.button(`${r.prefix || r.label}§r\n${r.id} | ${r.maxHomes} homes${r.admin ? " | admin" : ""}`);
  form.button("Create new rank");
  const res = await showForm(player, form);
  if (res.canceled) return;

  const creating = res.selection === ranks.length;
  const rank = creating ? { id: "", label: "", prefix: "", maxHomes: 2, admin: false, builtIn: false } : ranks[res.selection];

  const f = new ModalFormData().title(creating ? "New rank" : `Edit ${rank.id}`);
  const fields = [];
  if (creating) {
    f.textField("Rank id (a-z 0-9 _)", "vip");
    fields.push("id");
  }
  f.textField("Label", "VIP", { defaultValue: rank.label });
  fields.push("label");
  f.textField("Chat prefix (use & for colours)", "&a[VIP]", { defaultValue: rank.prefix.replace(/§/g, "&") });
  fields.push("prefix");
  f.slider("Max homes", 0, 100, { valueStep: 1, defaultValue: Math.min(100, rank.maxHomes) });
  fields.push("maxHomes");
  if (!rank.builtIn) {
    f.toggle("Admin powers", { defaultValue: rank.admin });
    fields.push("admin");
    if (!creating) {
      f.toggle("Delete this rank", { defaultValue: false });
      fields.push("delete");
    }
  }
  const r2 = await showForm(player, f);
  if (r2.canceled) return;
  const v = {};
  fields.forEach((k, i) => (v[k] = r2.formValues[i]));
  if (v.delete) return tell(player, deleteRank(rank.id));
  tell(player, upsertRank({ id: creating ? v.id : rank.id, label: v.label, prefix: v.prefix, maxHomes: v.maxHomes, admin: v.admin }));
}

export async function openEconomyAdmin(player) {
  if (!isAdmin(player)) return;
  const players = world.getAllPlayers();
  const form = new ModalFormData()
    .title("Edit player money")
    .dropdown("Player", players.map((p) => `${p.name} (${fmt(getBalance(p))})`))
    .dropdown("Action", ["Give", "Take", "Set to"])
    .textField("Amount", "e.g. 500");
  const res = await showForm(player, form);
  if (res.canceled) return;
  const target = players[res.formValues[0]];
  const amount = Math.floor(Number(res.formValues[2]));
  if (!target?.isValid || !Number.isFinite(amount) || amount < 0) return player.sendMessage("§cInvalid player or amount.");
  const action = res.formValues[1];
  if (action === 0) addBalance(target, amount);
  else if (action === 1) removeBalance(target, Math.min(amount, getBalance(target)));
  else setBalance(target, amount);
  player.sendMessage(`§a${target.name} now has ${fmt(getBalance(target))}.`);
}
