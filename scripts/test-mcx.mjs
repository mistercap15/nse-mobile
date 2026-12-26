// Auto MCX payload shaping: waiting state, idea defaults, ledger filters.
// Run: node scripts/test-mcx.mjs
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function load(rel) {
  const src = readFileSync(join(root, rel), "utf8");
  const js = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import("data:text/javascript," + encodeURIComponent(js));
}

const mcx = await load("lib/mcxModel.ts");

let pass = 0;
let fail = 0;
const ok = (name, cond, detail = "") => {
  if (cond) {
    pass += 1;
    console.log("  ok   " + name);
  } else {
    fail += 1;
    console.log("  FAIL " + name + (detail ? " — " + detail : ""));
  }
};

const waiting = mcx.normalizeStatus(null, "Waiting for Droplet connection");
ok("a missing body stays disconnected", waiting.connected === false);
ok("waiting still defaults to paper", waiting.mode === "PAPER" && waiting.armed === false);
ok("waiting still shows both metals", waiting.ideas.map((idea) => idea.symbol).join(",") === "GOLDM,SILVERM");
ok("placeholder ideas have no invented prices", waiting.ideas.every((idea) => idea.trigger_price == null && idea.ltp == null));

const live = mcx.normalizeStatus({
  mode: "paper",
  armed: true,
  live_ready: false,
  upstox_token: { connected: true, expires_at: "2026-12-21T03:30:00+05:30", mcx_orders_enabled: false, login_url: "/api/upstox/mobile-login" },
  session_date: "2026-12-20",
  last_tick_at: "2026-12-20T10:15:00+05:30",
  ideas: [
    {
      symbol: "SILVERM",
      contract: "SILVERM JAN 2027",
      bias: "SHORT",
      status: "BE_LOCKED",
      trigger_price: 91200,
      stop_price: 91840,
      be_price: 91010,
      target_price: 90100,
      atr14: 420,
      ltp: 90980,
      open_position: { side: "SHORT", lots: 1, entry_price: 91180, stop_price: 91180, unrealized_pnl: 1200, be_locked: true },
    },
  ],
  summary: { total_trades: 4, wins: 3, losses: 1, win_rate: 0.75, net_pnl: 8400, today_pnl: 1200 },
});
ok("mode is uppercased", live.mode === "PAPER" && live.armed === true);
ok("missing gold idea is filled in", live.ideas[0].symbol === "GOLDM" && live.ideas[1].symbol === "SILVERM");
ok("silver keeps the open position", live.ideas[1].open_position?.be_locked === true && live.ideas[1].status === "BE_LOCKED");
ok("win rate stored as a fraction becomes a percent", live.summary.win_rate === 75);
ok("token login url is kept", live.upstox_token.login_url === "/api/upstox/mobile-login");

const trades = mcx.normalizeTrades({
  trades: [
    { id: "1", symbol: "GOLDM", mode: "PAPER", side: "LONG", net_pnl: 500, exit_reason: "TP" },
    { id: "2", symbol: "SILVERM", mode: "LIVE", side: "SHORT", net_pnl: -200, exit_reason: "stop" },
    { id: "3", symbol: "GOLDM", mode: "PAPER", side: "SHORT", net_pnl: 0, exit_reason: "EOD" },
  ],
});
ok("ledger keeps every fill", trades.length === 3);
ok("gold filter drops silver", mcx.filterTrades(trades, "gold").every((row) => row.symbol === "GOLDM") && mcx.filterTrades(trades, "gold").length === 2);
ok("live filter keeps only live", mcx.filterTrades(trades, "live").length === 1 && mcx.filterTrades(trades, "live")[0].id === "2");
ok("paper filter keeps paper", mcx.filterTrades(trades, "paper").length === 2);
ok("exit reasons collapse to the short labels", mcx.exitReasonLabel("TP") === "TP 2.5R" && mcx.exitReasonLabel("stop") === "SL" && mcx.exitReasonLabel("EOD") === "EOD");
ok("status labels stay phone-short", mcx.statusLabel("BE_LOCKED") === "BE LOCKED" && mcx.biasLabel("NO_TRADE") === "NO TRADE");
ok("404 is treated as unconfigured", mcx.isUnconfiguredStatus(404) && mcx.isUnconfiguredStatus(0, "Can't reach the server"));
ok("live blockers name the missing token and orders flag", mcx.liveBlockers(live).some((line) => /order/i.test(line)));

const screen = readFileSync(join(root, "components/mcx/AutoMcxScreen.tsx"), "utf8");
const layout = readFileSync(join(root, "app/_layout.tsx"), "utf8");
const today = readFileSync(join(root, "app/(tabs)/index.tsx"), "utf8");
ok("the screen scrolls as one page", screen.includes("ScrollView") && screen.includes("RefreshControl"));
ok("ledger filters use the fading underline tab row", screen.includes("UnderlineTabBar<McxLedgerFilter> scroll"));
ok("live mode asks for confirmation", screen.includes("confirmLive: true") && screen.includes("Switch to live trading?"));
ok("kill switch posts a confirmed flatten", screen.includes("Flatten all") && screen.includes("killMut"));
ok("the stack registers Auto MCX", layout.includes('name="mcx"'));
ok("today opens the Auto MCX screen", today.includes('go("/mcx")') && today.includes("AutoMcxSection"));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
