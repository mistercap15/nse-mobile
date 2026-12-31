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
const automation = readFileSync(join(root, "components/mcx/McxAutomationControls.tsx"), "utf8");
const performance = readFileSync(join(root, "components/mcx/McxPaperPerformance.tsx"), "utf8");
ok("manual screen restores a separate automation section", screen.includes("<McxAutomationControls") && automation.includes("useMcxUpstoxConnect") && automation.includes("useMcxKill"));
ok("no LIVE activation and no arming mutations", !/useMcx(?:Arm|Mode)|setMcx(?:Mode|Armed)|confirmLive/.test(screen + automation));
ok("kill requires a live server, native confirmation and a dedicated handler", automation.includes('Alert.alert(') && automation.includes('canRequestMcxKill(latest.current)') && automation.includes('kill.mutateAsync()') && automation.includes('disabled={!canKill}'));
ok("live OAuth warns about resuming an armed engine", automation.includes("Reconnect while server is LIVE?") && automation.includes("may allow an already armed server to resume"));
ok("paper performance is separate from live status summaries", screen.includes("useMcxPaperTrades") && performance.includes("paperMcxPerformance") && performance.includes("SIMULATED") && !performance.includes("status.summary"));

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

// Dedicated PAPER ledger stays comparable even if the server is in LIVE mode.
const paperRows = [
  { id: 101, mode: "PAPER", symbol: "GOLDM", side: "LONG", session_date: "2026-12-31", entry_price: 1000, exit_price: 1100, net_pnl: 950.25, costs: 49.75 },
  { id: 102, mode: "PAPER", symbol: "SILVERM", side: "SHORT", session_date: "2026-12-31", entry_price: 1000, exit_price: 1100, net_pnl: -550.10 },
  { id: 103, mode: "PAPER", symbol: "GOLDM", side: "LONG", session_date: "2026-12-30", entry_price: 1000, exit_price: 1050, net_pnl: 450.50 },
  { id: 104, mode: "PAPER", symbol: "SILVERM", side: "LONG", session_date: "2026-12-30", entry_price: 1000, exit_price: 1000, net_pnl: 0 },
  { id: 105, mode: "PAPER", symbol: "GOLDM", side: "LONG", session_date: "2026-12-31", entry_price: 1000, exit_price: null, net_pnl: null },
  { id: 106, mode: "LIVE", symbol: "GOLDM", side: "LONG", session_date: "2026-12-31", entry_price: 1000, exit_price: 1100, net_pnl: 999999 },
];
const ledger = mcx.normalizePaperLedger({trades:[...paperRows, paperRows[0]]});
const pnl = mcx.paperMcxPerformance(ledger, now);
ok("paper ledger excludes LIVE and duplicate records and preserves numeric IDs", ledger.length === 5 && ledger[0].id === "101" && ledger.every(t => t.mode === "PAPER"));
ok("paper P&L excludes unclosed rows and uses actual net amounts", pnl.total === 4 && pnl.netPnl === 850.65 && pnl.todayPnl === 400.15);
ok("win rate counts net wins, losses, flat separately", pnl.wins === 2 && pnl.losses === 1 && pnl.flat === 1 && pnl.winRate === 50);
ok("metal filter applies across history and all-time figures", mcx.paperMcxPerformance(mcx.filterTrades(ledger, "gold"), now).netPnl === 1400.75);
ok("successful empty ledger is zero with undefined win rate", mcx.paperMcxPerformance([], now).netPnl === 0 && mcx.paperMcxPerformance([], now).winRate === null);
const incomplete = mcx.paperMcxPerformance(mcx.normalizePaperLedger([{...paperRows[0], net_pnl:null}]), now);
ok("missing closed P&L never masquerades as zero", incomplete.netPnl === null && incomplete.todayPnl === null && incomplete.missingPnl === 1 && incomplete.winRate === null);
const unknownDate = mcx.paperMcxPerformance(mcx.normalizePaperLedger([{...paperRows[0], session_date:null}]), now);
ok("unknown date prevents today's total only", unknownDate.todayPnl === null && unknownDate.netPnl === 950.25);
let malformed = 0;
for (const body of [{error:"down"}, [{...paperRows[0], mode:"unknown"}], [{...paperRows[0], symbol:"unknown"}]]) {
  try { mcx.normalizePaperLedger(body); } catch { malformed++; }
}
ok("malformed ledger can't become a zero or mislabeled simulation", malformed === 3);
for (const mode of ["PAPER","OFF","LIVE"]) {
  const s = mcx.normalizeStatus({...base, mode, ideas:[]});
  ok(`kill control only enabled for connected LIVE: ${mode}`, mcx.canRequestMcxKill(s) === (mode === "LIVE"));
}
ok("disconnected kill control disabled", !mcx.canRequestMcxKill(mcx.emptyStatus()));

// Use a mocked request client, never connect to a real broker or production endpoint.
const apiSource = readFileSync(join(root,"lib/mcxApi.ts"),"utf8");
const compiledApi = ts.transpileModule(apiSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const requests = [];
let result = {trades:paperRows};
let failRequest = false;
const module = {exports:{}};
const previousBase=process.env.EXPO_PUBLIC_MCX_URL;
process.env.EXPO_PUBLIC_MCX_URL="https://test-droplet.invalid";
new Function("require","module","exports",compiledApi)((id) => {
  if(id === "@tanstack/react-query") return {};
  if(id === "./client") return {request: async (path, opts) => {
    requests.push({path,opts});
    if(failRequest) throw new Error("Mock network timeout");
    return result;
  }};
  if(id === "./mcxModel") return mcx;
  throw new Error("Unexpected dependency: "+id);
},module,module.exports);
if(previousBase === undefined) delete process.env.EXPO_PUBLIC_MCX_URL;
else process.env.EXPO_PUBLIC_MCX_URL=previousBase;
const paperApiRows=await module.exports.fetchMcxPaperTrades();
ok("read-only paper query requests the explicit mode", requests.length === 1 && requests[0].path === "/api/mcx/trades" && requests[0].opts.params.mode === "PAPER" && paperApiRows.every(t => t.mode === "PAPER"));
requests.length=0; failRequest=true;
let threw=false;
try { await module.exports.killMcx(); } catch { threw=true; }
ok("kill on ambiguous failure sends exactly one explicit confirmed request, without fallback", threw && requests.length === 1 && requests[0].path === "/api/mcx/kill" && requests[0].opts.method === "POST" && requests[0].opts.body.confirm === true);
failRequest=false;result={ok:false};
threw=false;
try { await module.exports.killMcx(); } catch { threw=true; }
ok("kill does not imply receipt if broker response fails to acknowledge", threw);

// Render the actual automation panel with inert host mocks. Simulated UI
// interactions only: no OAuth session and no production order API.
const compiledControls = ts.transpileModule(automation, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
let hookCursor=0, slots=[];
const make = (type, props, ...children) => ({type, props: props ?? {}, children});
const mockReact = {
  createElement: make,
  useState(initial) {
    const i=hookCursor++;
    if (!(i in slots)) slots[i]=typeof initial === "function" ? initial() : initial;
    return [slots[i], next => { slots[i]=typeof next === "function" ? next(slots[i]) : next; }];
  },
  useRef(initial) {
    const i=hookCursor++;
    if (!(i in slots)) slots[i]={current:initial};
    return slots[i];
  },
};
const dialogs=[];
let killCalls=0, connectCalls=0;
const controlsModule={exports:{}};
const fakeControlsImports={
  react:mockReact,
  "react-native":{Alert:{alert:(...args)=>dialogs.push(args)},Pressable:"Pressable",Text:"Text",View:"View"},
  "@expo/vector-icons/Ionicons":"Icon",
  "@/components/ui":{Button:"Button",Card:"Card"},
  "@/lib/mcxApi":{useMcxKill:()=>({isPending:false,mutateAsync:async()=>{killCalls++;}})},
  "@/lib/mcxModel":mcx,
  "@/lib/useMcxUpstoxConnect":{useMcxUpstoxConnect:()=>({connecting:false,error:null,connect:async()=>{connectCalls++;}})},
  "@/lib/theme":{useColors:()=>({})},
};
new Function("require","module","exports",compiledControls)(id=>fakeControlsImports[id],controlsModule,controlsModule.exports);
function renderControls(mode, connected=true) {
  hookCursor=0;
  const s = connected ? mcx.normalizeStatus({...base,mode,ideas:[],upstox_token:{connected:true,login_url:"https://broker.invalid/login"}}) : mcx.emptyStatus();
  return controlsModule.exports.McxAutomationControls({status:s});
}
function findNode(tree,predicate) {
  if(Array.isArray(tree)) return tree.map(n=>findNode(n,predicate)).find(Boolean);
  if(!tree || typeof tree !== "object") return undefined;
  if(predicate(tree)) return tree;
  return findNode(tree.children,predicate);
}
const button=(tree,label)=>findNode(tree,n=>n.type==="Button"&&n.props.label===label);
let controls=renderControls("PAPER");
ok("paper automation panel starts collapsed and does not call any broker action", !button(controls,"Connect Upstox") && killCalls===0 && connectCalls===0);
findNode(controls,n=>n.type==="Pressable").props.onPress();
controls=renderControls("PAPER");
const paperKill=button(controls,"Kill switch / flatten");
paperKill.props.onPress();
ok("expanded paper panel exposes login but cannot request a kill", paperKill.props.disabled === true && dialogs.length === 0 && !!button(controls,"Connect Upstox"));
controls=renderControls("LIVE");
const liveKill=button(controls,"Kill switch / flatten");
liveKill.props.onPress();
ok("live kill click only opens the native confirmation", dialogs.length===1 && killCalls===0);
dialogs.at(-1)[2][1].onPress();
dialogs.at(-1)[2][1].onPress();
await Promise.resolve();
await Promise.resolve();
ok("only explicit confirmation dispatches exactly one simulated kill", killCalls===1);
await Promise.resolve();
controls=renderControls("LIVE");
button(controls,"Connect Upstox").props.onPress();
ok("LIVE login prompts before any simulated OAuth", dialogs.at(-1)[0]==="Reconnect while server is LIVE?" && connectCalls===0);
dialogs.at(-1)[2][1].onPress();
await Promise.resolve();
ok("confirmed LIVE reconnect invokes the existing login hook", connectCalls===1);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
