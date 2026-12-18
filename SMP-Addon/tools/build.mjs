#!/usr/bin/env node
// Validate the add-on and package it as dist/SMP_Core.mcaddon (no dependencies, Node 18+).
//
//   node tools/build.mjs                 stable build (Script API 2.1.0, no Beta APIs)
//   node tools/build.mjs --beta          beta build  (adds chat commands + chat rank prefixes)
//   node tools/build.mjs --check         validate only, write nothing
//   node tools/build.mjs --beta --server=2.13.0-beta --ui=2.5.0-beta   override beta module versions

import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join, relative, dirname, resolve, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const flag = (n) => argv.includes(`--${n}`);
const opt = (n, d) => (argv.find((a) => a.startsWith(`--${n}=`)) ?? `=${d}`).split("=")[1];
const BETA = flag("beta");
const CHECK_ONLY = flag("check");
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const errors = [];
const fail = (m) => errors.push(m);

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

// 1. JSON validity ------------------------------------------------------------
const files = ["BP", "RP"].flatMap((d) => walk(join(ROOT, d)));
for (const f of files.filter((f) => extname(f) === ".json")) {
  try {
    JSON.parse(readFileSync(f, "utf8"));
  } catch (e) {
    fail(`Invalid JSON ${relative(ROOT, f)}: ${e.message}`);
  }
}

// 2. Manifests ----------------------------------------------------------------
const bp = JSON.parse(readFileSync(join(ROOT, "BP/manifest.json"), "utf8"));
const rp = JSON.parse(readFileSync(join(ROOT, "RP/manifest.json"), "utf8"));
const uuids = [bp.header.uuid, ...bp.modules.map((m) => m.uuid), rp.header.uuid, ...rp.modules.map((m) => m.uuid)];
for (const u of uuids) if (!UUID_V4.test(u)) fail(`Not a valid v4 UUID: ${u}`);
if (new Set(uuids).size !== uuids.length) fail("Duplicate UUID across manifests (every header/module needs its own).");
if (!bp.dependencies.some((d) => d.uuid === rp.header.uuid)) fail("BP does not depend on the RP uuid.");
if (!rp.dependencies.some((d) => d.uuid === bp.header.uuid)) fail("RP does not depend on the BP uuid.");
const script = bp.modules.find((m) => m.type === "script");
if (!script) fail("BP has no script module.");
else if (!existsSync(join(ROOT, "BP", script.entry))) fail(`Script entry missing: BP/${script.entry}`);
for (const need of ["@minecraft/server", "@minecraft/server-ui"]) {
  if (!bp.dependencies.some((d) => d.module_name === need)) fail(`BP missing dependency ${need}`);
}

// 3. JS syntax + relative imports ----------------------------------------------
const scriptsDir = join(ROOT, "BP/scripts");
const tmp = mkdtempSync(join(tmpdir(), "smp-check-"));
try {
  for (const f of walk(scriptsDir).filter((f) => extname(f) === ".js")) {
    const src = readFileSync(f, "utf8");
    const copy = join(tmp, "check.mjs");
    writeFileSync(copy, src);
    try {
      execFileSync(process.execPath, ["--check", copy], { stdio: "pipe" });
    } catch (e) {
      fail(`Syntax error in ${relative(ROOT, f)}:\n${String(e.stderr).split("\n").slice(0, 6).join("\n")}`);
    }
    for (const m of src.matchAll(/from\s+["'](\.[^"']+)["']/g)) {
      if (!existsSync(resolve(dirname(f), m[1]))) fail(`${relative(ROOT, f)} imports missing file ${m[1]}`);
    }
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (errors.length) {
  console.error("\nVALIDATION FAILED:\n - " + errors.join("\n - "));
  process.exit(1);
}
console.log(`OK: ${files.filter((f) => extname(f) === ".json").length} JSON files valid, manifests consistent, scripts parse.`);
if (CHECK_ONLY) process.exit(0);

// 4. Package ---------------------------------------------------------------------
const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

function zip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, "utf8");
    const comp = deflateRawSync(data);
    const crc = crc32(data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6); // utf-8 names
    lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    locals.push(lh, nameBuf, comp);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt32LE(offset, 42);
    centrals.push(ch, nameBuf);
    offset += lh.length + nameBuf.length + comp.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

function packEntries(folder, zipDir) {
  return walk(join(ROOT, folder)).map((f) => {
    let data = readFileSync(f);
    const rel = relative(join(ROOT, folder), f).split("\\").join("/");
    if (BETA && folder === "BP" && rel === "manifest.json") {
      const m = JSON.parse(data.toString("utf8"));
      for (const d of m.dependencies) {
        if (d.module_name === "@minecraft/server") d.version = opt("server", "2.13.0-beta");
        if (d.module_name === "@minecraft/server-ui") d.version = opt("ui", "2.5.0-beta");
      }
      data = Buffer.from(JSON.stringify(m, null, 2) + "\n");
    }
    return { name: `${zipDir}/${rel}`, data };
  });
}

const suffix = BETA ? "_Beta" : "";
const entries = [...packEntries("BP", "SMP_Core_BP"), ...packEntries("RP", "SMP_Core_RP")];
const out = join(ROOT, "dist");
mkdirSync(out, { recursive: true });
const target = join(out, `SMP_Core${suffix}.mcaddon`);
writeFileSync(target, zip(entries));
console.log(`Wrote ${relative(ROOT, target)} (${entries.length} files, ${BETA ? "BETA" : "stable"} build).`);
