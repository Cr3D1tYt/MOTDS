// Thin wrapper around dynamic properties (persisted in the world save).
// Targets are `world` or a Player. All keys are namespaced with "smp:".

const NS = "smp:";

/** @param {import("@minecraft/server").World | import("@minecraft/server").Player} target */
export function getProp(target, key, fallback = undefined) {
  const v = target.getDynamicProperty(NS + key);
  return v === undefined ? fallback : v;
}

export function setProp(target, key, value) {
  target.setDynamicProperty(NS + key, value);
}

export function clearProp(target, key) {
  target.setDynamicProperty(NS + key, undefined);
}

export function getJSON(target, key, fallback) {
  const raw = target.getDynamicProperty(NS + key);
  if (typeof raw !== "string") return fallback;
  try {
    return JSON.parse(raw);
  } catch (e) {
    console.warn(`[smp] corrupt JSON in "${key}", using fallback`);
    return fallback;
  }
}

export function setJSON(target, key, value) {
  const raw = JSON.stringify(value);
  // Dynamic string properties are limited to 32767 bytes.
  if (raw.length > 30000) throw new Error(`Value for "${key}" is too large to store`);
  target.setDynamicProperty(NS + key, raw);
}
