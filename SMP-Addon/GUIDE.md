# SMP Core: Setup and Usage Guide

## 1. Pick your file
| File | Use it when |
|---|---|
| `SMP_Core.mcaddon` | You want zero experiments. Slash commands and menus only. **Start here.** |
| `SMP_Core_Beta.mcaddon` | You also want `!commands` in chat and rank prefixes in chat messages (needs the Beta APIs experiment). |

## 2. Install

### A. Single-player / Realms-style world (Windows, Android, iOS, console with file access)
1. Download the `.mcaddon` and open it. Minecraft imports both packs ("SMP Core (Behavior)" and "SMP Core (Resources)").
2. Create or edit your world, then **Add-ons**: turn on the Behavior Pack, then the Resource Pack.
3. **Beta build only:** in world settings, then **Experiments**, turn on **Beta APIs**.
4. Settings, then **Creator**: turn on **Content Log GUI** so you can see script errors.
5. Load the world. You should see `[smp] SMP Core loaded.` in the Content Log, and the sidebar appears.

### B. Dedicated server (BDS)
1. Unzip the `.mcaddon` (it is a zip). Copy `SMP_Core_BP` into `behavior_packs/` and `SMP_Core_RP` into `resource_packs/`.
2. In `worlds/<world>/world_behavior_packs.json`:
   ```json
   [{ "pack_id": "b7640b79-b556-43f7-8140-73171f5e0d70", "version": [1, 0, 0] }]
   ```
   In `worlds/<world>/world_resource_packs.json`:
   ```json
   [{ "pack_id": "1d2c9f68-823a-4145-a1a4-e83e15531aa9", "version": [1, 0, 0] }]
   ```
3. Allow the script modules in `config/default/permissions.json`:
   ```json
   { "allowed_modules": ["@minecraft/server", "@minecraft/server-ui"] }
   ```
4. Beta build only: set `"experiments": { "beta_apis": true }` in `level.dat` settings (or enable Beta APIs in the world before uploading it).
5. Restart the server. Look for `[smp] SMP Core loaded.` in the console.

## 3. First-time admin setup
1. Make yourself an operator (`/op <name>`, or via the world's permission settings). Operators count as admins automatically.
2. Give yourself the owner rank:
   `/smp:rank set <yourname> owner`
   (or `/scriptevent smp:rank set <yourname> owner`)
   Your name tag now shows `[Owner]`.
3. Rename the scoreboard: `/smp:title "&6My Server"` (reset with `/smp:title reset`).
4. Open the admin panel: `/smp:admin`. From there you can rename the scoreboard, assign and remove ranks, create and edit ranks, edit player money, and edit shop prices.
5. Give other staff ranks: `/smp:rank set <name> admin`. Players must be online.

## 4. Player quick start
Type `/smp:menu` and use the buttons, or use the commands below. **Close the chat window** after pressing Enter and the menu appears. In the Beta build, replace `/smp:` with `!`.

| I want to... | Command |
|---|---|
| Open the shop | `/smp:shop` |
| Buy / sell | `/smp:buy diamond 5`, `/smp:sell cobblestone all`, `/smp:sellhand` |
| Check or send money | `/smp:balance`, `/smp:pay <player> <amount>` |
| Teleport to a player | `/smp:tpa <player>`; they run `/smp:tpaccept` or `/smp:tpdeny` |
| Bring a player to me | `/smp:tpahere <player>` |
| Cancel my request | `/smp:tpcancel` |
| Set / go to a home | `/smp:sethome base`, `/smp:home base` |
| List / delete homes | `/smp:homes`, `/smp:delhome base` |
| Toggle the action-bar HUD | `/smp:hud` |

After you accept a teleport, stand still for the countdown (5 s for TPA, 3 s for homes). Moving or taking damage cancels it.

## 5. Common admin tasks
| Task | Command |
|---|---|
| Assign / remove a rank | `/smp:rank set Steve admin`, `/smp:rank remove Steve` |
| List ranks | `/smp:rank list` |
| Create a VIP rank with 5 homes | `/smp:rank create vip "&a[VIP]" 5` |
| Delete a custom rank | `/smp:rank delete vip` |
| Give / take / set money | `/smp:eco give Steve 1000` (also `take`, `set`) |
| Change shop prices | `/smp:shop`, then **Edit prices (admin)** |
| Rename scoreboard | `/smp:title New Name` |

Colour codes: use `&` plus a code, e.g. `&c` is red, `&6` is gold, `&a` is green, `&l` is bold.

## 6. Customising defaults
Edit `BP/scripts/config.js`, then rebuild (`node tools/build.mjs`) and re-import. It holds the starting balance and currency symbol, shop items and prices, TPA timeout, delay and cooldown, home delay, built-in rank prefixes and max homes, the chat format, and HUD options. Changes made in-game (scoreboard title, custom ranks, shop price overrides) are saved in the world and win over `config.js`.

## 7. Troubleshooting
| Symptom | Fix |
|---|---|
| Nothing happens, no sidebar | Behavior Pack not enabled on this world, or (BDS) modules missing in `permissions.json`. Check the Content Log. |
| `Module version not found` | Your game doesn't offer that module version. Beta build: rebuild with `--server=` / `--ui=` set to the versions the log lists. |
| `Pack dependency not found` | Enable the Resource Pack too. |
| `/smp:` commands don't autocomplete | The pack didn't load or registration failed. Look for `Failed to register` in the Content Log. |
| `!shop` does nothing | You're on the stable build. Use `/smp:shop`, or install the Beta build with Beta APIs on. |
| Menu doesn't appear | Close the chat window. The pack retries for about 5 s. |
| `/scriptevent` says no permission | It needs operator/cheats. Players should use the `/smp:` commands. |
| "Unknown item" when buying | That item id doesn't exist in your game version. Fix or remove it in `config.js`. |

More error patterns are in `README.md` under "Content Log checklist".
