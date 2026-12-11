// Today screen shaping: cash-session clock, holiday override, and the lists
// the hero sections render. Run: node scripts/test-today.mjs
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

const today = await load("lib/today.ts");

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

const at = (iso) => Date.parse(iso);

// Friday 11 Dec 2026.
ok("09:14 IST is before the cash open", today.isWeekdayCashWindow(at("2026-12-11T09:14:00+05:30"), []) === false);
ok("09:15 IST opens the cash session", today.isWeekdayCashWindow(at("2026-12-11T09:15:00+05:30"), []) === true);
ok("15:29 IST is still open", today.isWeekdayCashWindow(at("2026-12-11T15:29:00+05:30"), []) === true);
ok("15:30 IST is after the close", today.isWeekdayCashWindow(at("2026-12-11T15:30:00+05:30"), []) === false);
ok("Saturday is closed", today.isWeekdayCashWindow(at("2026-12-12T11:00:00+05:30"), []) === false);
ok("Sunday is closed", today.isWeekdayCashWindow(at("2026-12-13T11:00:00+05:30"), []) === false);
ok("a listed holiday closes a weekday", today.isWeekdayCashWindow(at("2026-12-11T11:00:00+05:30"), ["2026-12-11"]) === false);

const holidayEvents = [
  { date: "2026-12-25", title: "Christmas" },
  { date: "2026-12-11T00:00:00+05:30", title: "Trading holiday" },
  { date: "2026-12-14", title: "Results week" },
];
const holidays = today.holidayDates(holidayEvents);
ok("holiday titles become dates", holidays.includes("2026-12-11") && !holidays.includes("2026-12-25") && !holidays.includes("2026-12-14"), holidays.join(","));
ok("explicit holiday flag counts", today.holidayDates([{ date: "2026-01-26", holiday: true }]).includes("2026-01-26"));

const friday = at("2026-12-11T10:30:00+05:30");
ok("no board follows the clock", today.isCashSessionOpen(friday, [], null) === true);
ok("a live closed feed is a holiday", today.isCashSessionOpen(friday, [], { market_state: "closed", mode: "live" }) === false);
ok("a live open feed stays open", today.isCashSessionOpen(friday, [], { market_state: "open", mode: "live" }) === true);
ok("replay does not close the window", today.isCashSessionOpen(friday, [], { market_state: "closed", mode: "replay" }) === true);
ok("the feed cannot open a Saturday", today.isCashSessionOpen(at("2026-12-12T10:30:00+05:30"), [], { market_state: "open", mode: "live" }) === false);
ok("the feed cannot open 09:10", today.isCashSessionOpen(at("2026-12-11T09:10:00+05:30"), [], { market_state: "open", mode: "live" }) === false);

const actions = [
  { symbol: "BBB", state: "WAIT", reason: "wait", side: "long" },
  { symbol: "AAA", state: "ENTER", reason: "enter", side: "long" },
  { symbol: "CCC", state: "AVOID", reason: "avoid", side: "short" },
  { symbol: "DDD", state: "WATCH", reason: "watch", side: "long" },
  { symbol: "EEE", state: "CONFIRMING", reason: "zone", side: "short" },
];
const top = today.topActions(actions, 3).map((row) => row.symbol);
ok("actions lead with enter, then confirming, then watch", top.join(",") === "AAA,EEE,DDD", top.join(","));
ok("avoid is the list only when nothing else exists", today.topActions([{ symbol: "ZZZ", state: "AVOID", reason: "", side: "short" }])[0].symbol === "ZZZ");

const setups = [
  { id: "1", symbol: "FAR", status: "watch", status_label: "Watch", zone_type: "OB", in_zone: false, approaching: true, dist_atr: 1.4, score: 10 },
  { id: "2", symbol: "IN", status: "ready", status_label: "Ready", zone_type: "FVG", in_zone: true, approaching: false, dist_atr: 0.2, score: 4 },
  { id: "3", symbol: "DONE", status: "stopped", status_label: "Stopped", zone_type: "OB", in_zone: true, approaching: false, dist_atr: 0, score: 99 },
  { id: "4", symbol: "NEAR", status: "watch", status_label: "Watch", zone_type: "OB", in_zone: false, approaching: true, dist_atr: 0.4, score: 8 },
];
ok("a closed setup is not near a zone", today.isNearZone(setups[2]) === false);
ok("ready and approaching count as near", today.isNearZone(setups[0]) && today.isNearZone(setups[1]));
const nearest = today.topNearZone(setups, 2).map((row) => row.symbol);
ok("in-zone names come before approaching ones", nearest.join(",") === "IN,NEAR", nearest.join(","));

ok("retest count ignores case and other stages", today.retestCount([{ stage: "Retest" }, { stage: "retest" }, { stage: "forming" }]) === 2);

ok("one live signal is singular", today.liveSignalPulse(1).label === "Live signal" && today.liveSignalPulse(1).value === "1");
ok("session net is wins minus losses", today.sessionNetPulse(3, 1).value === "+2" && today.sessionNetPulse(1, 3).net === -2);
ok("expiry today is its own label", today.expiryPulse(0).label === "Expiry today");
ok("a missing expiry stays a dash", today.expiryPulse(null).value === "—");
ok("expiry line names the date", today.expiryLine(6, "30 Dec").startsWith("Expiry in 6 days"));

const mood = today.moodSummary({
  regime_label: "Fear",
  historical_context: "Longs opened here lagged. The next sentence is extra.",
  pct_off_high: 8.2,
  window_sessions: 252,
  error: null,
});
ok("mood summary keeps the first sentence", mood === "Longs opened here lagged.", mood);
ok("unknown mood uses the error", today.moodSummary({ regime_label: "Unknown", error: "Upstox unreachable.", historical_context: null, pct_off_high: null, window_sessions: 252 }).includes("Upstox"));
ok("paper fill caps at one", today.paperFraction(120, 100) === 1 && today.paperFraction(0, 0) === 0);

const hero = readFileSync(join(root, "components/today/TodayHero.tsx"), "utf8");
const arc = readFileSync(join(root, "components/today/MoodArc.tsx"), "utf8");
ok("the arc uses the shared gauge scale", arc.includes("gaugePosition"));
ok("index tiles are price and percent, not a drawn series", hero.includes("changePct") && hero.includes("ltp") && !hero.includes("sparklinePath"));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
