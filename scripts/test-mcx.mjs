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
ok("manual screen has no trading mutations or broker OAuth", !/useMcx(?:Arm|Mode|Kill)|useMcxUpstoxConnect|mutateAsync|killMut|confirmLive/.test(screen));
ok("manual screen keeps alert history and device registration", screen.includes("useMcxAlerts") && screen.includes("registerMcxPushNotifications"));
ok("manual screen distinguishes plan and tracked levels", screen.includes("Breakout level") && screen.includes("Strategy entry") && screen.includes("Target · estimate"));
ok("manual entry calculator is conditional on confirmation", screen.includes("{confirmed ? <EntryCalculator"));
ok("simulated paper P&L is not shown as manual performance", !screen.includes("useMcxTrades") && !screen.includes("today_pnl"));

ok("the stack registers Auto MCX", layout.includes('name="mcx"'));
ok("today opens the Auto MCX screen", today.includes('go("/mcx")') && today.includes("AutoMcxSection"));

// Real worker vocabulary and open_position keys from mcx-live/worker.py.
const now = Date.parse("2026-12-31T10:15:10+05:30");
const base = {
  mode: "PAPER", armed: true, session_date: "2026-12-31", last_tick_at: "2026-12-31T10:15:08+05:30",
};
const plan = {
  symbol: "GOLDM", contract: "2027-02-05", bias: "Long", status: "watching",
  trigger_price: 1000, stop_price: 965, be_price: 1052.5, target_price: 1087.5,
  atr14: 100, ltp: 1015,
};
function call(idea = {}, patch = {}, time = now) {
  const model = mcx.normalizeStatus({ ...base, ...patch, ideas: [{ ...plan, ...idea }] });
  return mcx.manualMcxCall(model, model.ideas[0], time);
}
ok("an intrabar price above trigger is still waiting", call().stage === "WAITING" && call().indicative);
ok("worker triggered maps to confirmed, not a broker fill", call({status: "triggered"}).stage === "CONFIRMED" && call({status: "triggered"}).indicative);
ok("unknown status is not promoted to waiting or confirmed", call({status: "mystery"}).stage === "UNAVAILABLE");
ok("missing contract blocks even confirmed state", call({status: "triggered", contract: null}).stage === "UNAVAILABLE");
ok("bad direction or missing target blocks confirmation", call({status: "triggered", stop_price: 1100}).stage === "UNAVAILABLE" && call({status: "triggered", target_price: null}).stage === "UNAVAILABLE");
ok("short setup uses SELL correctly", call({bias: "Short", status: "triggered", stop_price: 1035, target_price: 912.5, be_price: 947.5}).side === "SELL");
ok("closed, too_late and killed cannot be fresh entries", ["closed", "too_late", "killed"].every(status => ["CLOSED", "TOO_LATE"].includes(call({status}).stage)));
ok("no trade, no data, not started are distinct", call({status: "no_trade"}).stage === "NO_TRADE" && call({status: "no_data"}).stage === "WAITING" && call({status: "not_started"}).stage === "WAITING");
ok("yesterday's confirmed plan is stale and has no order levels", call({status: "triggered"}, {session_date: "2026-12-30"}).stage === "STALE" && !call({status: "triggered"}, {session_date: "2026-12-30"}).showLevels);
ok("future session only shows upcoming plan", call({}, {session_date: "2027-01-01"}).stage === "UPCOMING");
ok("stale or timezone-less worker clock cannot confirm", call({status: "triggered"}, {last_tick_at: "2026-12-31T09:50:00+05:30"}).stage === "STALE" && call({status: "triggered"}, {last_tick_at: "2026-12-31T10:15:08"}).stage === "STALE");
ok("LIVE and OFF do not advertise manual readiness", ["LIVE", "OFF"].every(mode => call({status: "triggered"}, {mode}).stage === "UNAVAILABLE"));
ok("unknown mode fails closed", call({status: "triggered"}, {mode: "unknown"}).stage === "UNAVAILABLE");
ok("missing unknown symbols cannot become gold signals", mcx.normalizeStatus({...base, ideas: [{...plan, symbol: "UNKNOWN", status:"triggered"}]}).ideas[0].trigger_price === null);
const opened = {status: "open", stop_price: 965, be_price: 1062.5, target_price: 1107.5, open_position: {side:"LONG", entry:1004, stop:965, be_armed:false}};
ok("actual worker open-position key names are normalized", call(opened).stage === "TRACKING" && call(opened).referenceEntry === 1004);
ok("breakeven is a follow-up and does not suggest new entry", call({...opened, stop_price: 1004, open_position: {side:"LONG", entry:1004, stop:1004, be_armed:true}}).stage === "BREAKEVEN");
ok("open without a strategy reference is unavailable", call({status: "open"}).stage === "UNAVAILABLE");
ok("late confirmation doesn't advertise new entry", call({status:"triggered"}, {last_tick_at:"2026-12-31T21:15:08+05:30"}, Date.parse("2026-12-31T21:15:10+05:30")).stage === "TOO_LATE");
const triggered = call({status:"triggered"});
const quote = mcx.manualMcxQuoteLevels(triggered, 100, 1010);
ok("calculator uses user quote, fixed SL, 1.5R and 2.5R", quote?.risk === 45 && quote.breakeven === 1077.5 && quote.target === 1122.5);
ok("calculator rejects invalid, over-ATR, unconfirmed prices", [965, 1066, -1, NaN].every(n => mcx.manualMcxQuoteLevels(triggered, 100, n) === null) && mcx.manualMcxQuoteLevels(call(), 100, 1010) === null);
const shortCall = call({bias:"SHORT", status:"triggered", stop_price:1035, target_price:912.5, be_price:947.5});
ok("calculator mirrors risk and targets for short", mcx.manualMcxQuoteLevels(shortCall, 100, 990)?.target === 877.5);
const alerts = mcx.normalizeMcxAlerts({alerts: [
  {id: 1, event_type: "PLAN_ARMED", symbol:"GOLDM", created_at: base.last_tick_at, message:"Plan ready"},
  {id: 2, data: {event_type:"ENTRY_TRIGGERED", symbol:"SILVERM"}, body:"Entry alert"},
  {id: 2, event_type:"ENTRY_TRIGGERED", symbol:"SILVERM"},
  {id: 3, event_type:"UNKNOWN"},
  {id: 4, event_type:"EXIT_SIGNAL", symbol:"GOLDM"},
]});
ok("alert history recognizes known events and deduplicates IDs", alerts.length === 3 && alerts[1].event === "ENTRY_TRIGGERED" && alerts[1].symbol === "SILVERM");
ok("plan alert states not an entry and alert history never drives confirmation", mcx.mcxAlertLabel(alerts[0].event).includes("not an entry") && call().stage === "WAITING");
ok("read-only alert API preserves authenticated proxy and uses GET default", readFileSync(join(root,"lib/mcxApi.ts"),"utf8").includes('request<unknown>("/api/mcx/alerts", { params: { limit: 20 }, timeoutMs: 15_000 })'));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
