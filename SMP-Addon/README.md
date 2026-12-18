# SMP Core: Bedrock SMP add-on (Script API 2.x)

Scoreboard, economy, shop, TPA, homes and ranks for a Bedrock SMP. It is a Behavior Pack plus a small Resource Pack, written in plain JavaScript with no build step.

```
SMP-Addon/
  BP/manifest.json            script module + @minecraft/server 2.1.0 + @minecraft/server-ui 2.0.0
  BP/scripts/
    main.js        entry point / wiring
    config.js      ALL defaults: prices, ranks, timeouts, scoreboard, chat format
    storage.js     dynamic-property helpers (persistence)
    utils.js       arg parsing, player lookup, formatting
    economy.js     balances (+ "money" scoreboard objective), pay
    shop.js        catalog, buy/sell logic, shop + admin price UI
    teleport.js    delayed, cancel-on-move, dimension-safe teleport engine
    tpa.js         request / accept / deny / expire
    homes.js       per-player homes, per-rank limits
    ranks.js       built-in + custom ranks, prefixes, admin check
    scoreboard.js  sidebar, configurable title, action-bar HUD
    commands.js    ONE command table -> slash commands + scriptevents (+ chat)
    chat.js        chat "!commands" + rank prefixes (Beta API, auto-disables on stable)
    ui.js          main menu, homes/TPA/pay menus, admin panel, rank manager
    forms.js       form helper (retries while chat is open)
  RP/manifest.json, texts/    companion resource pack (BP depends on it)
  tools/build.mjs             validate JSON/manifests/scripts and build the .mcaddon
  dist/                       prebuilt SMP_Core.mcaddon (stable) and SMP_Core_Beta.mcaddon
```

## Which build do I need?

| | Stable build (`SMP_Core.mcaddon`) | Beta build (`SMP_Core_Beta.mcaddon`) |
|---|---|---|
| Experiments to enable | **None** | **Beta APIs** |
| Slash commands `/smp:shop` etc. | yes | yes |
| `/scriptevent smp:...` | yes | yes |
| UI menus (`/smp:menu`) | yes | yes |
| Chat commands `!shop` | no | yes |
| Rank prefixes in chat messages | no (nametag and sidebar only) | yes |

`world.beforeEvents.chatSend` is Beta-only in every `@minecraft/server` 2.x release (I checked the published type definitions). The stable build therefore cannot intercept chat. It still shows ranks above players' heads and on the sidebar. If you want rank prefixes in chat, use the Beta build.

**Enabling the experiment:** world settings, then Experiments, then turn on **Beta APIs**. This is only needed for the Beta build, and it permanently marks that world as using experiments. Enable *both* packs (BP and RP) under Add-ons, Behavior/Resource Packs.

**Beta module versions** must match your game version. `build.mjs --beta` defaults to `2.13.0-beta` / `2.5.0-beta`. If the Content Log says the module version isn't available, rebuild with the versions it lists: `node tools/build.mjs --beta --server=2.X.0-beta --ui=2.Y.0-beta`.

**Dedicated server (BDS):** put the packs in `behavior_packs/` and `resource_packs/`, reference them in the world's `world_behavior_packs.json` / `world_resource_packs.json`, and allow the modules in `config/default/permissions.json`:
```json
{ "allowed_modules": ["@minecraft/server", "@minecraft/server-ui"] }
```

## Commands

Every feature is reachable three ways. Use whichever your setup allows:

* **Slash command:** `/smp:<command> [args]` (custom command, no cheats required, tab-completes)
* **Scriptevent:** `/scriptevent smp:<command> [args]` (needs operator/cheats; as another player: `/execute as <player> run scriptevent smp:shop`)
* **Chat (Beta build only):** `!<command> [args]`

| Action | Command |
|---|---|
| Main menu / help | `menu`, `help` |
| **Open shop** | `shop` |
| **Buy** (menu / direct) | `buy` / `buy diamond 5` / `buy iron ingot 16` |
| **Sell** (menu / direct) | `sell` / `sell cobblestone all` / `sell diamond 3`, `sellhand` |
| Balance / pay | `balance [player]`, `pay <player> <amount>` |
| **TPA** | `tpa <player>`, `tpahere <player>`, `tpaccept [player]`, `tpdeny [player]`, `tpcancel` |
| **Homes** | `sethome [name]`, `home [name]`, `homes`, `delhome <name>` |
| **Set rank** (admin) | `rank set <player> <rank>`, `rank remove <player>`, `rank list`, `rank ui` |
| Custom ranks (admin) | `rank create <id> "&a[VIP]" <maxHomes> [admin]`, `rank delete <id>` |
| **Rename scoreboard** (admin) | `title My Server Name`, `title reset` (colour codes with `&`) |
| Admin panel / money | `admin`, `eco <give\|take\|set> <player> <amount>` |
| HUD toggle | `hud [on\|off]` |

Examples: `/smp:shop`, `/scriptevent smp:rank set Steve admin`, `/scriptevent smp:title &6Cool SMP`, `!tpa Alex` (Beta).
Slash arguments with spaces need quotes, e.g. `/smp:title "My SMP"` or `/smp:buy "iron ingot" 16`.

### First admin (bootstrap)
Players with the vanilla **operator** permission count as admins automatically (`ranks.opsAreAdmins` in `config.js`). So an op can run `/scriptevent smp:rank set <name> owner` or `/smp:rank set <name> owner`. Alternatively `/tag <name> add smp_admin` grants admin powers without a rank. Ranks can only be assigned to **online** players.

### Ranks
Built-in: `none` (Member), `admin`, `dev`, `owner`. The admin, dev and owner ranks have admin powers. Edit prefix, label and max homes in `config.js` or in-game (`rank ui`). Custom ranks are stored in the world and can have any max homes and an optional admin flag. Deleting a rank drops its holders back to `none`. Max homes by default: 2 / 10 / 15 / 50.

### Scoreboard
* **Sidebar** (global): title (default `SMP · N online`) plus online players sorted by balance, rank prefix + name with the balance as the score. Rename it via `title`, the admin panel, or `config.js`. It is saved in the world and survives reloads.
* **HUD** (per player, action bar): `Rank | $money | Homes 1/10 | x, y, z | N online`. Toggle with `hud`. The HUD pauses during teleport countdowns.
* **Limitation:** Bedrock has one sidebar for everybody. It cannot show different lines per viewer, which is why the personal info is on the action bar.
* A real `money` objective mirrors balances (for other packs, `/scoreboard players list`, etc.). The dynamic property is the source of truth. If you edit the objective by hand, the next transaction overwrites it.

### Shop
Prices live in `config.js` (`shop.categories`). Admins can also override prices in-game (shop menu, then **Edit prices**) and the overrides persist in the world. Leave a price empty to disable buying or selling that item. Only plain items sell back: items with names, lore or enchantments are never bought. If the inventory is full, bought items drop at the player's feet.

### Teleports
TPA requests expire after 60 s; the accepted teleport has a 5 s countdown that cancels if the player moves or is hurt; there is a 10 s request cooldown. Homes use a 3 s countdown. Homes store the dimension, and teleports across dimensions fall back to `/execute in <dim> run tp` if the target chunk isn't loaded. Arrival gives 5 s of resistance and slow falling. All of this is configurable in `config.js`.

## Build the `.mcaddon`

Prebuilt files are in `dist/`. To rebuild after editing (Node 18+):

```bash
node tools/build.mjs            # validates, then writes dist/SMP_Core.mcaddon
node tools/build.mjs --beta     # dist/SMP_Core_Beta.mcaddon (Beta module versions)
node tools/build.mjs --check    # validation only
```
The build checks that every JSON file parses, the manifest UUIDs are valid v4 and unique, the BP and RP depend on each other, the script entry exists, every script parses, and every relative import resolves. The `.mcaddon` is a zip containing `SMP_Core_BP/` and `SMP_Core_RP/`. You can also zip those folders yourself and rename the file to `.mcaddon`. Double-click it to import into Minecraft, or copy the folders into `development_behavior_packs` / `development_resource_packs`.

**Changing UUIDs:** the shipped UUIDs are fresh v4 values. Don't reuse them for a different pack. If you fork this, generate new ones (`node -e "console.log(crypto.randomUUID())"`).

## Bedrock limitations worth knowing
* **Custom slash commands** are namespaced (`/smp:shop`) and cannot override vanilla commands. They take typed parameters, not free text, so multi-word arguments need quotes.
* **Chat commands** (`!shop`) and chat rank prefixes need the Beta `chatSend` event; the stable API can't read or cancel chat.
* **Scriptevents** require operator/cheats, so they aren't suitable for ordinary players on a no-cheats server. Use the slash commands there.
* Forms can't open while the chat window is up. The pack retries for about 5 s, so close chat and the menu appears.
* `nameTag` prefixes can be overwritten by other packs that set nameTags.
* Script state is lost on reload for pending TPA requests and countdowns (by design). Balances, homes, ranks, title and shop prices are persisted.

## Content Log checklist
Enable it in Settings, then Creator, then **Content Log GUI** (and **Content Log File**). Watch for:

- [ ] `Missing dependency` / `Module [@minecraft/server] version X not found`: manifest version isn't available in your game version (adjust or use the beta flags).
- [ ] `Pack dependency ... not found`: the RP isn't installed or enabled, or its UUID/version doesn't match the BP dependency.
- [ ] `Duplicate UUID` / pack not showing up: a copied pack reused a UUID; all header and module UUIDs must be unique.
- [ ] `Unrecognised/Failed to parse manifest.json`: JSON syntax (trailing comma) or wrong `format_version` (this pack uses 2).
- [ ] `Entry point not found` / `Cannot find module './x.js'`: path or case mismatch (Linux servers are case-sensitive; imports need the `.js` extension).
- [ ] `ReferenceError`/`TypeError ... is not a function`: API not in this module version, e.g. `world.beforeEvents.chatSend` on the stable build (expected; the log prints "chatSend is unavailable").
- [ ] `Native function ... called in read-only mode`: world changes made inside a `beforeEvents` / custom-command callback; this pack defers them with `system.run`. Keep that pattern in your edits.
- [ ] `Failed to register command` / `name already registered`: a command name collision, or the registry was used outside `system.beforeEvents.startup`.
- [ ] `UserBusy`: a form was requested while chat is open (handled by the retry).
- [ ] `Unknown item ... minecraft:xyz` in the shop: wrong or version-dependent item id; the shop reports it and charges nothing.
- [ ] `Dynamic property ... exceeds` / too large: only if you stuff huge data into a property (limit about 32 KB).
- [ ] Scripts not running at all: BP not enabled on the world, "Beta APIs" off when using the Beta build, or on BDS the modules missing from `permissions.json`.

## Testing status
Validated offline: all JSON and manifests (`tools/build.mjs`), TypeScript type-check of every script against the published `@minecraft/server` 2.1.0 / 2.12.0 / beta and `@minecraft/server-ui` 2.0.0 type definitions with no errors, and a mocked-API run exercising economy, shop buy/sell, ranks, homes, TPA, teleport countdown/cancel, scoreboard, slash and scriptevent routing, and chat. **Not yet run inside a real Minecraft client or server.** `min_engine_version` is set to 1.21.100 as a conservative guess; if your game rejects the pack, check which game versions support `@minecraft/server` 2.1.0 and adjust.
