// Live Board geometry and the 2026-12-04 replay fixture.
// Run: node scripts/test-liveboard.mjs
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

async function load(rel) {
  const src = readFileSync(join(root, rel), "utf8");
  const js = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import("data:text/javascript," + encodeURIComponent(js));
}

const geo = await load("lib/boardGeometry.ts");
const board = JSON.parse(readFileSync(join(root, "fixtures/liveboard/board.json"), "utf8"));
const earlier = JSON.parse(readFileSync(join(root, "fixtures/liveboard/board-1130.json"), "utf8"));
const flow = JSON.parse(readFileSync(join(root, "fixtures/liveboard/flow.json"), "utf8"));
const kaynes = JSON.parse(readFileSync(join(root, "fixtures/liveboard/kaynes.json"), "utf8"));
const bank = JSON.parse(readFileSync(join(root, "fixtures/liveboard/bankbaroda.json"), "utf8"));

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

ok("close board matches the published tape", board.bullish[0].symbol === "BANKBARODA" && board.bullish[0].strength === 2.111);
ok("bearish leader is KAYNES", board.bearish[0].symbol === "KAYNES");
ok("choppy names are counted", board.choppy_count === 88 && board.counts.universe === 218);
ok("each side keeps 20", board.bullish.length === 20 && board.bearish.length === 20);
ok("picks are the first three", board.picks.bullish.length === 3 && board.picks.bullish[2].symbol === board.bullish[2].symbol);
ok("nifty chip", board.indices.nifty.ltp === 25698.9 && board.indices.banknifty.change_pct === 1.332);
ok("market closed on replay", board.market_state === "closed" && geo.pollIntervalMs(board.market_state) === 60_000);
ok("open market polls the board every 5s", geo.pollIntervalMs("open") === 5_000);
ok("open market polls paths slower", geo.flowPollIntervalMs("open") === 15_000);
ok("status line names the replay clock", geo.statusLine(board) === "Market closed · replay 15:29 IST");
ok("live status drops the replay word", geo.statusLine({ market_state: "open", mode: "live", asof: "2026-12-05T10:21:00+05:30" }) === "Live · 10:21 IST");
ok("footer pluralises", geo.choppyFooter(88) === "88 choppy names hidden" && geo.choppyFooter(1) === "1 choppy name hidden");
ok("long buildup is an up tag", geo.oiTagTone("long buildup") === "up" && geo.oiTagTone("short buildup") === "down");
ok("vwap badge", geo.vwapBadge("above") === "Above VWAP" && geo.vwapBadge("below") === "Below VWAP");

const selected = geo.selectFlowSeries(flow.series, 64);
ok("flow line cap", selected.length === 64, String(selected.length));
ok("cap keeps every top-20 name", selected.filter((s) => s.top20).length === 40);
ok("step-2 replay still has the afternoon", flow.minutes.includes("15:29") && flow.minutes.length < 375);

const funnel = geo.buildFunnel({
  width: 360,
  series: flow.series,
  universe: flow.funnel.universe,
  shortlist: flow.funnel.shortlist,
  bullish: board.bullish.map((r) => r.symbol),
  bearish: board.bearish.map((r) => r.symbol),
});
ok("bracket label is the funnel count", funnel.label === "218 → 40");
ok("fan stays in the sharp range", funnel.lines.length >= 40 && funnel.lines.length <= 80, String(funnel.lines.length));
ok("paths are finite", funnel.lines.every((line) => line.d && !line.d.includes("NaN")));
ok("fan starts run top to bottom without a crossing", funnel.lines.every((line, i) => i === 0 || line.points[0].y >= funnel.lines[i - 1].points[0].y - 0.01));
ok("every thread ends on the node", funnel.lines.every((line) => Math.abs(line.points.at(-1).y - funnel.height / 2) < 1.5));
ok("bulls sit above bears", (() => {
  const tones = funnel.lines.map((line) => line.tone);
  return tones.lastIndexOf("up") < tones.indexOf("down");
})());
ok("top names carry a particle through the node", funnel.lines.filter((line) => line.top && line.flow && line.flow.length > line.points.length).length >= 20);
ok("bull cards sit above the bracket", funnel.cards.filter((c) => c.side === "bullish" && !c.more).every((c) => c.y + c.h < funnel.height / 2));
ok("bear cards sit below the bracket", funnel.cards.filter((c) => c.side === "bearish" && !c.more).every((c) => c.y > funnel.height / 2));
const bullCurve = funnel.curves.find((c) => c.symbol === "BANKBARODA");
const bearCurve = funnel.curves.find((c) => c.symbol === "KAYNES");
ok("bull curve ends higher than it starts", bullCurve && bullCurve.points.at(-1).y < bullCurve.points[0].y);
ok("bear curve ends lower than it starts", bearCurve && bearCurve.points.at(-1).y > bearCurve.points[0].y);
ok("curves land on the card edge", bullCurve && Math.abs(bullCurve.points.at(-1).x - (funnel.cards.find((c) => c.symbol === "BANKBARODA").x - 1)) < 0.2);
ok("dots only on the leading curves", funnel.curves.filter((c) => c.dot).length === 8);
ok("flow lines are smooth curves", funnel.lines.every((line) => line.d.includes(" C") && !line.d.includes("NaN")));
ok("a background path converges", (() => {
  const nums = funnel.lines[0].d.match(/-?\d+(\.\d+)?/g).map(Number);
  const startY = nums[1];
  const endY = nums.at(-1);
  const center = funnel.height / 2;
  return Math.abs(endY - center) < Math.abs(startY - center) || Math.abs(endY - center) < 12;
})());

const shifts = geo.rankShifts(
  earlier.bullish.map((r) => r.symbol),
  board.bullish.map((r) => r.symbol),
  108,
);
ok("11:30 and the close disagree", earlier.bullish[0].symbol !== board.bullish[0].symbol);
const moved = board.bullish.find((row, i) => earlier.bullish.findIndex((r) => r.symbol === row.symbol) !== i && earlier.bullish.some((r) => r.symbol === row.symbol));
ok("a name that changed rank gets a slide offset", moved && shifts.get(moved.symbol) !== 0, moved && String(shifts.get(moved.symbol)));

const spark = geo.sparklinePath(flow.series.find((s) => s.s === "BANKBARODA").p, 56, 18);
ok("sparkline is a path", spark.startsWith("M") && !spark.includes("NaN"));

const laid = geo.layoutIntradayCandles(kaynes.candles_5m, 360, 220, {
  vwap: kaynes.vwap,
  high: kaynes.day_high,
  low: kaynes.day_low,
});
ok("kaynes has a full session of 5-minute candles", kaynes.candles_5m.length === 75);
ok("chart lays out every candle", laid && laid.candles.length === 75);
ok("higher prices sit higher on the chart", laid.highY < laid.lowY && laid.vwapY > laid.highY && laid.vwapY < laid.lowY);
ok("vwap matches the tape", bank.vwap === 283.41 && bank.board_rank === 1 && bank.board_side === "bullish");
ok("candle bodies are not inverted", laid.candles.every((cd) => cd.bodyBot >= cd.bodyTop - 0.01 && cd.wickBot >= cd.wickTop - 0.01));

const client = readFileSync(join(root, "lib/board.ts"), "utf8");
ok("board url stays configurable", client.includes("EXPO_PUBLIC_BOARD_URL") && client.includes("https://168-144-220-111.sslip.io"));
ok("the board client sends no key", !client.includes("X-Board-Key") && !client.includes("EXPO_PUBLIC_BOARD_KEY") && !client.includes("SecureStore"));
const example = readFileSync(join(root, ".env.example"), "utf8");
ok("env example keeps the url and drops the key", example.includes("EXPO_PUBLIC_BOARD_URL") && !example.includes("BOARD_KEY"));
const tabs = readFileSync(join(root, "app/(tabs)/_layout.tsx"), "utf8");
ok("live is not a bottom tab", !tabs.includes('label: "Live"') && tabs.includes('label: "Research"'));
const research = readFileSync(join(root, "app/(tabs)/research.tsx"), "utf8");
ok("research opens the live board", research.includes("Live Board") && research.includes("/research/live-board") && research.includes("Live F&O strength funnel"));
ok("picks and rows open the same detail route", geo.boardSymbolHref("BANKBARODA") === "/board/BANKBARODA" && geo.boardSymbolHref("m&m") === "/board/M%26M");
ok("loader stays down once a board is cached", geo.shouldShowBoardLoader(true, true) === false && geo.shouldShowBoardLoader(true, false) === false && geo.shouldShowBoardLoader(false, true) === true);
const screen = readFileSync(join(root, "components/liveboard/LiveBoardScreen.tsx"), "utf8");
const chartModal = readFileSync(join(root, "components/liveboard/SymbolChartModal.tsx"), "utf8");
const patternModal = readFileSync(join(root, "components/setups/PatternChart.tsx"), "utf8");
const openChart = screen.slice(screen.indexOf("const openChart"), screen.indexOf("const [side"));
ok(
  "pick cards and rows open a full-screen slide, the same way a pattern chart does",
  openChart.indexOf("pauseFunnelNow()") >= 0 &&
    openChart.indexOf("pauseFunnelNow()") < openChart.indexOf("setChartSymbol") &&
    screen.split("onOpen={openChart}").length - 1 >= 2 &&
    chartModal.includes('animationType="slide"') &&
    chartModal.includes('presentationStyle="fullScreen"') &&
    patternModal.includes('animationType="slide"') &&
    patternModal.includes('presentationStyle="fullScreen"') &&
    chartModal.includes("InteractionManager.runAfterInteractions") &&
    chartModal.includes("ready ? (") &&
    chartModal.includes("<SymbolDetail") &&
    chartModal.includes("<ActivityIndicator"),
);
const passMs = geo.planPulses(funnel.lines).map((line) => geo.FUNNEL_CLOCK_MS / line.pulse.speed);
ok("a funnel streak takes 10 to 14 seconds", passMs.length > 0 && passMs.every((ms) => ms >= 10_000 && ms <= 14_000), passMs.length ? `${Math.round(Math.min(...passMs))}-${Math.round(Math.max(...passMs))}ms` : "none");
ok("returning does not refetch the board just because it focused", client.includes("refetchOnMount: false") && client.includes("placeholderData"));
const funnelSrc = readFileSync(join(root, "components/liveboard/FlowFunnel.tsx"), "utf8");
ok("current is a dash along the line, not a bead", funnelSrc.includes("strokeDasharray") && !funnelSrc.includes("beadColors") && !funnelSrc.includes("#F8FAFC"));
ok("the funnel clock eases", funnelSrc.includes("Easing.inOut(Easing.cubic)") && funnelSrc.includes("FUNNEL_CLOCK_MS"));
const streaks = geo.planPulses(funnel.lines);
ok("only a short list of top names animates", streaks.length > 0 && streaks.length <= 30 && streaks.every((line) => line.top && line.tone !== "flat"));
const tick = flow.series.map((s) => ({ ...s, p: s.p.map((v) => (typeof v === "number" ? v + 0.001 : v)) }));
ok("a price tick does not rebuild the fan", geo.fanRankKey(flow.series) === geo.fanRankKey(tick));
const beforeAnimated = funnel.lines.length + funnel.lines.filter((line) => line.pulse).length;
ok("idle overlay is smaller than animating every line", streaks.length * 2 < beforeAnimated);
console.log(`  perf animated svg nodes: before ~${beforeAnimated}/frame in one picture  after idle ${streaks.length * 2}  after scroll 0`);
const zonesMod = await load("lib/zones.ts");
const polycab = JSON.parse(readFileSync(join(root, "fixtures/liveboard/polycab-1505.json"), "utf8"));
const boardZones = JSON.parse(readFileSync(join(root, "fixtures/liveboard/zones-board-1505.json"), "utf8"));
ok("POLYCAB at 15:05 is a bearish order-block setup", polycab.entry_flag === true && polycab.entry.zone_kind === "order_block" && polycab.entry.side === "bearish");
const allZones = [...polycab.order_blocks, ...polycab.fvgs];
const nearest = zonesMod.selectZones(allZones, polycab.ltp, false);
ok("nearest zones stay within two above and two below, plus the one price is in", nearest.length <= 5 && nearest.some((z) => z.id === "ob2"));
ok("invalidated and filled zones stay hidden", zonesMod.selectZones([
  { id: "gone", kind: "order_block", side: "bearish", t: "10:00", top: 10, bottom: 9, status: "invalidated" },
  { id: "filled", kind: "fvg", side: "bullish", t: "10:05", top: 8, bottom: 7, status: "filled" },
  { id: "live", kind: "order_block", side: "bullish", t: "10:10", top: 12, bottom: 11, status: "active" },
], 11.5, true).map((z) => z.id).join() === "live");
ok("chip says In OB when price is inside", zonesMod.zoneChipText({ kind: "order_block", distance_pct: 0 }) === "In OB");
ok("chip says Near FVG with the gap", zonesMod.zoneChipText({ kind: "fvg", distance_pct: 0.3 }) === "Near FVG 0.3%");
ok("liquidity labels stay short", zonesMod.liquidityLabel("equal_highs") === "EQH" && zonesMod.liquidityLabel("swing_low") === "SwL" && zonesMod.liquidityLabel("swing_high") === "SwH" && zonesMod.liquidityLabel("orh") === "ORH");
ok("a swept level wears a check", zonesMod.liquidityTag("swing_high", true) === "SwH ✓" && zonesMod.liquidityTag("equal_lows", false) === "EQL");
ok("order blocks name the side and gaps stay FVG", zonesMod.zoneEdgeLabel({ kind: "order_block", side: "bearish" }) === "Bear OB" && zonesMod.zoneEdgeLabel({ kind: "fvg", side: "bullish" }) === "FVG");
const piled = zonesMod.spreadLabels([{ id: "a", y: 100 }, { id: "b", y: 102 }, { id: "c", y: 104 }], 12, 0, 200);
ok("stacked labels keep a gap", piled[1].y - piled[0].y >= 12 && piled[2].y - piled[1].y >= 12);
const liqPick = zonesMod.selectLiquidity([
  { id: "far", kind: "swing_high", price: 120, t: "09:20", swept: true },
  { id: "mid", kind: "swing_high", price: 105, t: "10:00", swept: true },
  { id: "near", kind: "equal_highs", price: 102, t: "11:00", swept: false },
  { id: "under", kind: "swing_low", price: 98, t: "12:00", swept: true },
  { id: "deeper", kind: "swing_low", price: 90, t: "13:00", swept: true },
  { id: "deepest", kind: "pdl", price: 70, t: "09:15", swept: true },
], 100, false).map((level) => level.id).sort().join(",");
ok("swept levels past the nearest two stay hidden", liqPick === "deeper,mid,near,under");
const polyLaid = geo.layoutIntradayCandles(polycab.candles_5m, 360, zonesMod.zoneChartHeight(844), {});
const polySpan = polyLaid.plotBot - polyLaid.plotTop;
const polyPos = (polyLaid.plotBot - polyLaid.yAt(polycab.ltp)) / polySpan;
ok("the chart is about 58% of the screen", zonesMod.zoneChartHeight(844) / 844 > 0.55 && zonesMod.zoneChartHeight(844) / 844 < 0.6);
ok("the opening wick is clipped and the session fills the chart", polyLaid.candles[0].wickTop === polyLaid.plotTop && polyPos > 0.12 && polyPos < 0.55);
ok("the price axis has five labels", polyLaid.axis.length === 5);
ok("setup words name the sweep and the break", zonesMod.entryBlurb(polycab.entry).includes("13:40") && zonesMod.entryBlurb(polycab.entry).includes("14:45") && zonesMod.entryTitle(polycab.entry) === "Pullback into OB");
ok("board summary flags POLYCAB", boardZones.symbols.find((s) => s.symbol === "POLYCAB").entry_flag === true);

ok("green and red lines carry a pulse, grey lines do not", (() => {
  const up = funnel.lines.find((line) => line.tone === "up");
  const down = funnel.lines.find((line) => line.tone === "down");
  const flat = funnel.lines.find((line) => line.tone === "flat");
  return up?.pulse && down?.pulse && up.pulse.phase !== down.pulse.phase && up.pulse.length > 20 && !flat?.pulse && up.top && up.pulse.speed > (funnel.lines.find((line) => line.tone === "up" && !line.top)?.pulse.speed ?? 99);
})());

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
