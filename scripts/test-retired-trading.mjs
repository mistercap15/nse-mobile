import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const read = (path) => readFile(join(root, path), "utf8");

const RETIRED = [
  "crypto-fib",
  "fib-5m",
  "fib-bot",
  "gap-paper",
  "gap-paper-history",
  "protection",
  "protection-detail",
  "protection-tracked",
];

for (const name of RETIRED) {
  await assert.rejects(access(join(root, "app/research", `${name}.tsx`)), name);
}
await assert.rejects(access(join(root, "app/research/index.tsx")), "research/index");

const layout = await read("app/_layout.tsx");
const season = await read("app/(tabs)/season.tsx");
for (const name of RETIRED) {
  assert.ok(!layout.includes(`research/${name}`), name);
  assert.ok(!season.includes(`/research/${name}`), name);
}
for (const name of ["screener", "sector-rotation", "calendar", "backtest"]) {
  assert.ok(season.includes(name), name);
  assert.ok(layout.includes(`research/${name}`), name);
}

const queries = await read("lib/queries.ts");
const types = await read("lib/types.ts");
for (const name of [
  "useFibSignal",
  "useFib5mSignal",
  "useCryptoFibSignal",
  "useBotStatus",
  "useBotTokenStatus",
  "useBotSync",
  "FibSignal",
  "FibContract",
  "CryptoFibResponse",
  "BotStatusResponse",
  "BotTokenStatus",
  "BotSyncResponse",
  "BotState",
  "InsideBarSignal",
]) {
  assert.ok(!queries.includes(name), `queries still mentions ${name}`);
  assert.ok(!types.includes(name), `types still mentions ${name}`);
}

async function walk(dir, out = []) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name === ".expo") continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) await walk(path, out);
    else if (/\.(tsx?|mjs|js)$/.test(entry.name)) out.push(path);
  }
  return out;
}

const sources = [
  ...(await walk(join(root, "app"))),
  ...(await walk(join(root, "components"))),
  ...(await walk(join(root, "lib"))),
];
for (const file of sources) {
  const text = await readFile(file, "utf8");
  for (const name of RETIRED) {
    assert.ok(!text.includes(`/research/${name}`), `${file} still links /research/${name}`);
  }
  assert.ok(!text.includes('"/research"') && !text.includes("'/research'"), `${file} still links /research`);
  assert.ok(!/color:\s*c\.brand/.test(text) && !/color=\{\s*c\.brand\s*\}/.test(text), `${file} uses brand as text`);
}

const theme = await read("lib/theme.ts");
assert.match(theme, /brand:\s*"#292177"/);
assert.match(theme, /onBrand:\s*"#FFFFFF"/);
const tab = await read("components/TabBar.tsx");
const ui = await read("components/ui.tsx");
assert.match(tab, /c\.brand/);
assert.match(tab, /c\.onBrand/);
assert.match(ui, /c\.brand/);
assert.match(ui, /c\.onBrand/);

console.log("Retired routes and bot hooks are gone; brand fill stays off body text.");
