import { system } from "@minecraft/server";
import { FormCancelationReason } from "@minecraft/server-ui";

/**
 * Show any ActionFormData/ModalFormData/MessageFormData.
 * Forms opened while the chat window is open come back as "UserBusy", so retry
 * for a few seconds until the player closes chat.
 */
export async function showForm(player, form, maxTries = 30) {
  for (let i = 0; i < maxTries; i++) {
    if (!player.isValid) return { canceled: true };
    const res = await form.show(player);
    if (res.canceled && res.cancelationReason === FormCancelationReason.UserBusy) {
      await system.waitTicks(10);
      continue;
    }
    return res;
  }
  return { canceled: true };
}
