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
const screen = readFileSync(join(root, "app/(tabs)/index.tsx"), "utf8");
ok("the arc uses the shared gauge scale", arc.includes("gaugePosition"));
ok("index tiles are price and percent, not a drawn series", hero.includes("changePct") && hero.includes("ltp") && !hero.includes("sparklinePath"));

ok("unknown mood keeps the brand purple", today.heroMoodWash("Unknown").glow === "#292177" && today.heroMoodWash(null).glow === "#292177");
ok("a label the server did not send stays on the brand purple", today.heroMoodWash("greed").glow === "#292177");
const washes = ["Extreme Greed", "Greed", "Fear", "Extreme Fear"].map((label) => today.heroMoodWash(label));
ok("extreme greed is deep teal", washes[0].glow === "#0F766E" && washes[0].top === "rgba(15,118,110,0.62)");
ok("greed is forest green", washes[1].glow === "#166534" && washes[1].top === "rgba(22,101,52,0.62)");
ok("fear is burnt orange", washes[2].glow === "#9A3412" && washes[2].top === "rgba(154,52,18,0.62)");
ok("extreme fear is crimson", washes[3].glow === "#991B1B" && washes[3].top === "rgba(153,27,27,0.66)");
ok("the four regimes wash with different colours", new Set(washes.map((wash) => wash.top)).size === 4);
ok("no regime reuses the brand purple as its wash", washes.every((wash) => wash.glow !== "#292177" && !wash.top.includes("41,33,119")));
ok("each wash is a dark veil, so the readout stays on black", washes.every((wash) => /rgba\(\d+,\d+,\d+,0\.[0-6]/.test(wash.top)));
ok("the dark card still falls back to black", washes.every((wash) => wash.base === "rgba(0,0,0,0)"));

const light = ["Extreme Greed", "Greed", "Fear", "Extreme Fear"].map((label) => today.heroMoodWash(label, false));
ok("light extreme greed keeps deep teal as a pale veil", light[0].glow === "#0F766E" && light[0].top === "rgba(15,118,110,0.30)" && light[0].base === "rgba(15,118,110,0.10)");
ok("light greed is a pale forest", light[1].glow === "#166534" && light[1].top === "rgba(22,101,52,0.28)");
ok("light fear is a pale burnt orange", light[2].glow === "#9A3412" && light[2].top === "rgba(154,52,18,0.26)");
ok("light extreme fear is a pale crimson", light[3].glow === "#991B1B" && light[3].top === "rgba(153,27,27,0.24)");
ok("light washes stay pastel, not the dark veil", light.every((wash) => /rgba\(\d+,\d+,\d+,0\.[0-3]/.test(wash.top) && wash.base !== "rgba(0,0,0,0)"));
ok("light regimes do not share a wash", new Set(light.map((wash) => wash.top)).size === 4);
ok("light unknown stays on a pale brand purple", today.heroMoodWash("Unknown", false).glow === "#292177" && today.heroMoodWash(null, false).top === "rgba(41,33,119,0.20)");
ok("light title ink is darker than the pastel", today.heroTitleInk("Extreme Greed") === "#115E59" && today.heroTitleInk("Greed") === "#14532D" && today.heroTitleInk("Fear") === "#9A3412" && today.heroTitleInk("Extreme Fear") === "#7F1D1D");
ok("an unknown label titles in the brand purple", today.heroTitleInk("Unknown") === "#292177" && today.heroTitleInk(null) === "#292177");

const rich = today.heroFacts({
  trailingHigh: 26500,
  windowSessions: 252,
  niftyPrice: 25921.8,
  sma50: 25700,
  sma200: 24800,
  above50: true,
  above200: true,
  bullish: 18,
  bearish: 7,
  leadSector: "Financial Services",
  activeLongs: 2,
  activeShorts: 1,
});
ok("facts lead with the trailing high", rich[0].label === "252d high" && rich[0].value === "26,500", JSON.stringify(rich[0]));
ok("facts show both DMA distances", rich[1].label === "50 · 200 DMA" && rich[1].value === "+0.9% · +4.5%", rich[1] && rich[1].value);
ok("facts include live breadth and stop at three", rich.length === 3 && rich[2].value === "18 · 7", JSON.stringify(rich));
ok("a missing high is not invented", today.heroFacts({ bullish: 4, bearish: 9 }).every((fact) => fact.label !== "Trail high"));
ok("one side of the board is not a breadth", today.heroFacts({ bullish: 3 }).length === 0);
ok("no numbers yields no facts", today.heroFacts({}) .length === 0 && today.heroFacts(null).length === 0);
ok("DMA words stand in when the levels are absent", today.heroFacts({ above50: false, above200: true })[0].value === "Below · Above");
ok("a zero MA does not divide", today.heroFacts({ niftyPrice: 100, sma50: 0, above50: true })[0].value === "Above");
ok("sector fills a hole when breadth is absent", today.heroFacts({ leadSector: "Banks" })[0].value === "Banks");
ok("open ideas fill a hole when nothing else arrived", (() => {
  const row = today.heroFacts({ activeLongs: 2, activeShorts: 0 })[0];
  return row.value === "2 · 0" && row.label === "Long · short";
})());
ok("a session with no open ideas adds no bias row", today.heroFacts({ activeLongs: 0, activeShorts: 0 }).length === 0);
ok("price below an MA is a negative distance", today.heroFacts({ niftyPrice: 100, sma50: 110, above50: false })[0].value === "-9.1%");
ok("lead sector follows the heavier side", today.leadSector([{ sector: "Banks" }, { sector: "Banks" }], [{ sector: "IT" }]) === "Banks");
ok("lead sector follows bears when they outnumber", today.leadSector([{ sector: "Banks" }], [{ sector: "IT" }, { sector: "IT" }]) === "IT");
ok("a blank sector is ignored", today.leadSector([{ sector: "  " }, { sector: null }], []) === null);

ok("the hero asks the mood for its wash", hero.includes("heroMoodWash("));
ok("the hero paints a different ground per theme", hero.includes("useIsDark") && hero.includes('"#FFFFFF"') && hero.includes('"#000000"'));
ok("the percent change sits on its own pill", hero.includes("deltaPill"));
ok("brand purple is not hard-coded as the hero fill", !hero.includes("rgba(41,33,119"));
ok("the hero stacks from the top with a tight step above the tiles", /marginTop: 16/.test(hero) && !/justifyContent: "space-between"/.test(hero));
ok("the arc follows the theme for its track and title", arc.includes("useIsDark") && arc.includes("heroTitleInk"));
ok("the screen does not stretch the hero to the window", !screen.includes("heroMin") && !screen.includes("minHeight={"));

const developer = readFileSync(join(root, "lib/developer.ts"), "utf8");
const header = readFileSync(join(root, "components/HeaderTitle.tsx"), "utf8");
const settings = readFileSync(join(root, "app/settings.tsx"), "utf8");
const login = readFileSync(join(root, "components/LoginScreen.tsx"), "utf8");
const mark = readFileSync(join(root, "components/BullMark.tsx"), "utf8");
const appJson = readFileSync(join(root, "app.json"), "utf8");
const bullScript = readFileSync(join(root, "scripts/make_bull_assets.py"), "utf8");
ok("the in-app name is BullDesk", developer.includes('APP_TITLE = "BullDesk"'));
ok("the header lockup is the mark beside the wordmark", header.includes("BullMark") && header.includes("APP_TITLE"));
ok("settings and the pin gate show the same mark", settings.includes("BullMark") && login.includes("BullMark"));
ok("visible app-name copy no longer says NSE Ranking", ![developer, header, settings, login].some((src) => /NSE Ranking|NSERank|NSE Rank/.test(src)));
ok("the bull mark is the icon's geometry on the brand purple", mark.includes("311.85") && mark.includes("369.79") && mark.includes("#292177") === false && mark.includes("DarkColors.brand") && bullScript.includes("311.85") && bullScript.includes("(0x29, 0x21, 0x77)"));
ok("native name, scheme, and package stay put", appJson.includes('"name": "NSE Ranking"') && appJson.includes('"scheme": "nserank"') && appJson.includes("com.khilanpatel.nseranking"));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
