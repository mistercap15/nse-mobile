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
ok("the fan is a still picture", funnel.lines.every((line) => !("pulse" in line) && !("flow" in line)) && funnel.curves.every((curve) => !("dot" in curve)));
ok("bull cards sit above the bracket", funnel.cards.filter((c) => c.side === "bullish" && !c.more).every((c) => c.y + c.h < funnel.height / 2));
ok("bear cards sit below the bracket", funnel.cards.filter((c) => c.side === "bearish" && !c.more).every((c) => c.y > funnel.height / 2));
const bullCurve = funnel.curves.find((c) => c.symbol === "BANKBARODA");
const bearCurve = funnel.curves.find((c) => c.symbol === "KAYNES");
ok("bull curve ends higher than it starts", bullCurve && bullCurve.points.at(-1).y < bullCurve.points[0].y);
ok("bear curve ends lower than it starts", bearCurve && bearCurve.points.at(-1).y > bearCurve.points[0].y);
ok("curves land on the card edge", bullCurve && Math.abs(bullCurve.points.at(-1).x - (funnel.cards.find((c) => c.symbol === "BANKBARODA").x - 1)) < 0.2);
ok("curves are plain paths", funnel.curves.length > 8 && funnel.curves.every((curve) => curve.d.startsWith("M")));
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
ok(
  "live is a bottom tab",
  tabs.includes('label: "Live"') &&
    tabs.includes('label: "Today"') &&
    tabs.includes('label: "Season"') &&
    !tabs.includes('label: "Research"') &&
    !tabs.includes('label: "About"'),
);
const liveTab = readFileSync(join(root, "app/(tabs)/live.tsx"), "utf8");
ok("the live tab hosts the board", liveTab.includes("LiveBoardScreen"));
const liveBoardRoute = readFileSync(join(root, "app/research/live-board.tsx"), "utf8");
ok(
  "the live board header is only the title",
  !liveBoardRoute.includes("/research/trade-ideas") && !liveBoardRoute.includes(">Ideas<"),
);
const boardScreen = readFileSync(join(root, "components/liveboard/LiveBoardScreen.tsx"), "utf8");
ok(
  "actions, ideas and paper test are segments with a one-line funnel",
  boardScreen.includes('label: "Actions"') &&
    boardScreen.includes('label: "Ideas"') &&
    boardScreen.includes('label: "Paper test"') &&
    boardScreen.includes("funnelSummaryLine") &&
    !boardScreen.includes("<TradeIdeasCard"),
);
ok(
  "funnel summary is one line",
  geo.funnelSummaryLine({ universe: 181, shortlist: 24, bullish: 12, bearish: 8 }) ===
    "181 scanned · 24 shortlist · 12 bull · 8 bear",
);
ok("picks and rows open the same detail route", geo.boardSymbolHref("BANKBARODA") === "/board/BANKBARODA" && geo.boardSymbolHref("m&m") === "/board/M%26M");
const bias = await load("lib/bias.ts");
ok("bull and bear lists are the ranked board rows", bias.biasRows(board, "bull")[0].symbol === "BANKBARODA" && bias.biasRows(board, "bear")[0].symbol === "KAYNES" && bias.biasRows(board, "bull").length === board.counts.bullish && bias.biasRows(board, "bear").length === board.counts.bearish);
ok("bias side parsing defaults to bull", bias.parseBiasSide(undefined) === "bull" && bias.parseBiasSide("bear") === "bear" && bias.parseBiasSide(["bearish"]) === "bear");
ok("bias href opens the dedicated screen", bias.biasHref("bull") === "/board/bias?side=bull" && bias.biasHref("bear") === "/board/bias?side=bear");
ok("bias tabs name the live counts", bias.biasTabLabel("bull", 17) === "Bull (17)" && bias.biasTabLabel("bear", 20) === "Bear (20)");
ok("bias filter matches symbol, sector, and oi tag", bias.filterBiasRows(board.bullish, "bank").map((r) => r.symbol).includes("BANKBARODA") && bias.filterBiasRows(board.bearish, "kaynes")[0].symbol === "KAYNES" && bias.filterBiasRows(board.bullish, "xyzzy").length === 0);
ok("shortlist names are the bull and bear rows", board.bullish.length + board.bearish.length === board.counts.bullish + board.counts.bearish);
const biasScreen = readFileSync(join(root, "components/liveboard/BiasScreen.tsx"), "utf8");
const biasRoute = readFileSync(join(root, "app/board/bias.tsx"), "utf8");
const layout = readFileSync(join(root, "app/_layout.tsx"), "utf8");
const funnelStrip = readFileSync(join(root, "components/liveboard/FlowFunnel.tsx"), "utf8");
ok(
  "bull and bear cells open the dedicated list",
  boardScreen.includes('biasHref("bull")') &&
    boardScreen.includes('biasHref("bear")') &&
    boardScreen.includes("onBull=") &&
    boardScreen.includes("onBear=") &&
    funnelStrip.includes("onBull") &&
    funnelStrip.includes("chevron-forward") &&
    funnelStrip.includes("Open bull stocks"),
);
ok(
  "the bias screen pages bull and bear from the board payload",
  biasScreen.includes("UnderlineTabBar") &&
    biasScreen.includes("SwipePager") &&
    biasScreen.includes("biasRows") &&
    biasScreen.includes("boardSymbolHref") &&
    biasRoute.includes("BiasScreen") &&
    layout.includes("board/bias") &&
    !biasScreen.includes("expo-haptics"),
);
ok("loader stays down once a board is cached", geo.shouldShowBoardLoader(true, true) === false && geo.shouldShowBoardLoader(true, false) === false && geo.shouldShowBoardLoader(false, true) === true);
const screen = readFileSync(join(root, "components/liveboard/LiveBoardScreen.tsx"), "utf8");
const chartModal = readFileSync(join(root, "components/liveboard/SymbolChartModal.tsx"), "utf8");
const patternModal = readFileSync(join(root, "components/setups/PatternChart.tsx"), "utf8");
ok(
  "action cards open a full-screen slide, the same way a pattern chart does",
  screen.includes("setChartSymbol") &&
    screen.includes("<ActionBoard") &&
    !screen.includes("<PickStrip") &&
    !screen.includes("pauseFunnelNow") &&
    !screen.includes("setScrolling") &&
    screen.includes("onOpen={openChart}") &&
    chartModal.includes('animationType="slide"') &&
    chartModal.includes('presentationStyle="fullScreen"') &&
    patternModal.includes('animationType="slide"') &&
    patternModal.includes('presentationStyle="fullScreen"') &&
    chartModal.includes("InteractionManager.runAfterInteractions") &&
    chartModal.includes("ready ? (") &&
    chartModal.includes("<SymbolDetail") &&
    chartModal.includes("<ActivityIndicator"),
);
ok("returning does not refetch the board just because it focused", client.includes("refetchOnMount: false") && client.includes("placeholderData"));
const funnelSrc = readFileSync(join(root, "components/liveboard/FlowFunnel.tsx"), "utf8");
ok(
  "the funnel has no moving streak",
  !funnelSrc.includes("withTiming") &&
    !funnelSrc.includes("strokeDasharray") &&
    !funnelSrc.includes("useReducedMotion") &&
    !funnelSrc.includes("react-native-reanimated"),
);
const tick = flow.series.map((s) => ({ ...s, p: s.p.map((v) => (typeof v === "number" ? v + 0.001 : v)) }));
ok("a price tick does not rebuild the fan", geo.fanRankKey(flow.series) === geo.fanRankKey(tick));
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
const signalsMod = await load("lib/signals.ts");
const ideas = JSON.parse(readFileSync(join(root, "fixtures/liveboard/signals-1515.json"), "utf8"));
ok("15:15 replay has seven signals", ideas.signals.length === 7 && ideas.summary.count === 7 && ideas.summary.wins === 3 && ideas.summary.losses === 1 && ideas.through === "15:15");
const mixed = signalsMod.sortSignals([
  { status: "expired", time: "10:30" },
  { status: "pending", time: "14:00" },
  { status: "target hit", time: "13:20" },
  { status: "triggered", time: "13:20" },
  { status: "stop hit", time: "13:30" },
]);
ok("active signals lead the list", mixed.map((s) => s.status).join(",") === "triggered,pending,expired,target hit,stop hit");
ok("a bearish idea reads Short", signalsMod.signalSideLabel("bearish") === "Short" && signalsMod.signalSideLabel("bullish") === "Long");
ok("finished ideas are the dimmed ones", signalsMod.isSignalFinished("target hit") && signalsMod.isSignalFinished("expired") && !signalsMod.isSignalFinished("triggered") && !signalsMod.isSignalFinished("pending"));
ok("the day line counts signals, wins and losses", signalsMod.signalsSummaryLine(ideas.summary) === "7 signals · 3 wins · 1 loss");
ok("an empty book says it is waiting", signalsMod.EMPTY_SIGNALS === "No setup yet, waiting for a pullback.");
const marks = await load("lib/chartMarks.ts");
const bankSignal = {
  symbol: "BANKINDIA", side: "bullish", status: "triggered", time: "13:20",
  stop: 167.58, target: 169.28, zone: { top: 168.01, bottom: 167.79 },
};
const finished = { ...bankSignal, symbol: "POLYCAB", status: "target hit" };
ok("a triggered idea is the chart's only setup", (() => {
  const plan = marks.chartPlan([], 168.77, marks.activeSignal([finished, bankSignal], "bankindia"));
  return plan.active && plan.bands.length === 1 && plan.bands[0].label === "Buy zone" && plan.stop === 167.58 && plan.target === 169.28;
})());
ok("a finished idea does not mark the chart", marks.activeSignal([finished], "POLYCAB") == null);
const contextZones = [
  { id: "old", side: "bullish", top: 100, bottom: 99, status: "mitigated" },
  { id: "dead", side: "bearish", top: 120, bottom: 119, status: "invalidated" },
  { id: "demand-far", side: "bullish", top: 90, bottom: 88, status: "active" },
  { id: "demand", side: "bullish", top: 98, bottom: 96, status: "active" },
  { id: "supply-far", side: "bearish", top: 130, bottom: 128, status: "active" },
  { id: "supply", side: "bearish", top: 112, bottom: 110, status: "active" },
  { id: "filled", side: "bullish", top: 97, bottom: 95, status: "filled" },
];
const context = marks.chartPlan(contextZones, 105, null);
ok("without a signal the chart keeps the nearest buy and sell zone", context.active === false && context.bands.map((b) => b.id).join(",") === "demand,supply" && context.stop == null && context.bands.every((b) => b.label === "Buy zone" || b.label === "Sell zone"));
const published = marks.chartPlan(contextZones, 105, null, {
  buy_zone: { kind: "order_block", t: "10:00", top: 80, bottom: 70, mid: 75, members: 3 },
  sell_zone: { kind: "fvg", t: "11:00", top: 140, bottom: 130, mid: 135, members: 1 },
});
ok("published zones replace the nearest ones", published.bands.map((b) => `${b.label}:${b.bottom}-${b.top}`).join(",") === "Buy zone:70-80,Sell zone:130-140");
ok("a null published zone is not filled in from the nearest", marks.chartPlan(contextZones, 105, null, { buy_zone: null, sell_zone: null }).bands.length === 0);
ok("an open signal keeps its lines and the published zone", (() => {
  const withEntry = { ...bankSignal, entry: 168.01 };
  const plan = marks.chartPlan([], 168.77, marks.activeSignal([withEntry], "BANKINDIA"), {
    buy_zone: { top: 167.9, bottom: 167.4, mid: 167.65, members: 1 },
    sell_zone: null,
  });
  return plan.active && plan.entry === 168.01 && plan.stop === 167.58 && plan.target === 169.28 && plan.bands[0].label === "Buy zone" && plan.bands[0].bottom === 167.4;
})());
const stretched = geo.layoutIntradayCandles(
  [
    { t: "10:00", o: 4100, h: 4120, l: 4090, c: 4110 },
    { t: "10:05", o: 4110, h: 4150, l: 4100, c: 4140 },
    { t: "10:10", o: 4140, h: 4160, l: 4130, c: 4155 },
  ],
  360,
  400,
  { extraPrices: [3964, 3980] },
);
ok(
  "a buy zone under the session stays on the chart",
  stretched && stretched.yAt(3964) >= stretched.plotTop && stretched.yAt(3964) <= stretched.plotBot && stretched.yAt(4155) < stretched.yAt(3964),
);
const screenIdeas = readFileSync(join(root, "components/liveboard/LiveBoardScreen.tsx"), "utf8");
const ideasScreen = readFileSync(join(root, "components/liveboard/TradeIdeasScreen.tsx"), "utf8");
ok(
  "trade ideas are a segment of the live board",
  screenIdeas.includes('label: "Ideas"') &&
    screenIdeas.includes("<TradeIdeas ") &&
    screenIdeas.includes("signals.refetch()") &&
    screenIdeas.includes("TAB_BAR_CLEARANCE") &&
    screenIdeas.includes("SymbolChartModal") &&
    !screenIdeas.includes("<TradeIdeasCard") &&
    ideasScreen.includes("TAB_BAR_CLEARANCE") &&
    ideasScreen.includes("SymbolChartModal"),
);
ok(
  "ideas stay cached and refresh while the screen is open",
  readFileSync(join(root, "lib/board.ts"), "utf8").includes('queryKey: ["live-board", "signals"]') &&
    readFileSync(join(root, "lib/board.ts"), "utf8").includes("placeholderData: () => memorySignals") &&
    readFileSync(join(root, "lib/board.ts"), "utf8").includes("export function useTradeIdeas"),
);
ok("the header count is the open ideas", signalsMod.activeSignalCount([
  { status: "triggered" },
  { status: "pending" },
  { status: "target hit" },
  { status: "expired" },
]) === 2);
ok("the card names the best open idea", signalsMod.tradeIdeasCardLine([
  { symbol: "POLYCAB", side: "bearish", grade: "A", status: "target hit", time: "14:45" },
  { symbol: "BANKINDIA", side: "bullish", grade: "B", status: "triggered", time: "13:20" },
]) === "1 active idea · BANKINDIA Long B");
ok("a closed book says ideas come after the open", signalsMod.tradeIdeasCardLine([
  { symbol: "HCLTECH", side: "bullish", grade: "B", status: "expired", time: "10:30" },
]) === signalsMod.NO_ACTIVE_IDEAS);
ok("active and finished filters keep the same order", (() => {
  const rows = [
    { status: "expired", time: "10:30" },
    { status: "pending", time: "14:00" },
    { status: "triggered", time: "13:20" },
    { status: "target hit", time: "13:40" },
  ];
  const active = signalsMod.filterSignals(rows, "active").map((s) => s.status).join(",");
  const finished = signalsMod.filterSignals(rows, "finished").map((s) => s.status).join(",");
  return active === "triggered,pending" && finished === "expired,target hit";
})());

const actionsMod = await load("lib/actions.ts");
const scheduleMod = await load("lib/schedule.ts");
ok("actions group enter, in trade, confirming, then watch, with waiting and avoid folded", (() => {
  const groups = actionsMod.groupActions(actionsMod.normalizeActions({
    actions: [
      { symbol: "zzz", side: "bearish", state: "AVOID", reason: "No new entries after 11:30" },
      { symbol: "aaa", side: "long", state: "WAIT", reason: "not yet" },
      { symbol: "bbb", side: "bullish", state: "WATCH", reason: "Wait for a 5-min candle to close back out of the zone" },
      { symbol: "eee", side: "long", state: "CONFIRMING", reason: "In the zone - wait for the close" },
      { symbol: "ccc", side: "short", state: "ENTER", reason: "in the zone", plan: { entry: 10, stop: 9, target: 12, rr: 2 } },
      { symbol: "ddd", side: "long", state: "IN_TRADE", reason: "filled" },
    ],
  }));
  return groups.map((group) => `${group.state}:${group.folded}:${group.title}`).join("|") ===
    "ENTER:false:Enter now|IN_TRADE:false:In trade|CONFIRMING:false:In zone|WATCH:false:Watch|WAIT:true:Waiting|AVOID:true:Avoid";
})());
ok("before 09:45 the board says zones are forming", actionsMod.ideasAreForming("09:44") === true && actionsMod.ideasAreForming("09:45") === false && actionsMod.ideasAreForming("14:50") === false);
ok("after 11:30 new entries are closed", actionsMod.entriesAreClosed("11:29") === false && actionsMod.entriesAreClosed("11:30") === true && actionsMod.entriesAreClosed("14:50") === true);
ok("the paper flag is only on when the server says so", actionsMod.isPaperTest({ paper_test: true }) === true && actionsMod.isPaperTest({}) === false && actionsMod.isPaperTest(null) === false);
ok("the minute clock lands just after the minute", scheduleMod.msUntilMinuteMark(1_700_000_003_100) > 0 && scheduleMod.msUntilMinuteMark(1_700_000_003_100) < 60_000);
ok("a missed idea is too fast to enter", signalsMod.signalStatusLabel("missed") === "Too fast to enter");
ok("an idea in the zone stays open and reads In zone", signalsMod.signalStatusLabel("confirming") === "In zone" && signalsMod.isSignalFinished("confirming") === false);
ok("the summary counts only filled trades", (() => {
  const summary = signalsMod.filledTradeSummary([
    { status: "waiting_fill" },
    { status: "filled" },
    { status: "win" },
    { status: "loss" },
    { status: "missed" },
  ], { count: 9, wins: 9, losses: 9 });
  return summary.count === 3 && summary.wins === 1 && summary.losses === 1;
})());
ok("an older feed still uses its own summary", signalsMod.filledTradeSummary(
  [{ status: "pending" }, { status: "expired" }],
  { count: 7, wins: 3, losses: 1 },
).count === 7);
const paperMod = await load("lib/papertest.ts");
ok("a paper scorecard keeps the record and drops a missing feed", (() => {
  const card = paperMod.normalizePaperTest({
    rule_version: "confirm-v1",
    paper_test: true,
    target_trades: 100,
    totals: { fills: 12, wins: 7, losses: 4, net_r: 3.5, net_r_after_costs: 2.1, win_rate: 0.5 },
    days: [
      { date: "2026-12-04", backfilled: true, fills: 3, wins: 2, losses: 1, net_r: 1.2 },
      { date: "2026-12-08", backfilled: false, fills: 2, wins: 1, losses: 1, net_r: 0.4 },
    ],
  });
  return card &&
    card.totals.fills === 12 &&
    card.days[0].date === "2026-12-08" &&
    card.days[1].backfilled === true &&
    paperMod.paperProgress(12, 100) === "12 of 100 trades" &&
    paperMod.paperWinRatePct(0.5) === 50 &&
    paperMod.paperWinRatePct(62) === 62 &&
    paperMod.normalizePaperTest({ ok: true }) == null;
})());
ok("an idea waiting for the close still marks the chart", (() => {
  const plan = marks.chartPlan([], 168, { symbol: "BANKINDIA", side: "bullish", status: "confirming", time: "10:20", entry: 168.01, stop: 167.58, target: 169.28 });
  return plan.active === true && plan.entry === 168.01 && plan.stop === 167.58 && plan.target === 169.28;
})());
const ideasSrc = readFileSync(join(root, "components/liveboard/TradeIdeas.tsx"), "utf8");
const actionsSrc = readFileSync(join(root, "components/liveboard/ActionBoard.tsx"), "utf8");
ok(
  "the paper test shows its badge, the close banner, and the reason text",
  actionsSrc.includes("On test") &&
    actionsSrc.includes("NO_NEW_ENTRIES") &&
    !actionsSrc.includes("place a limit") &&
    ideasSrc.includes("signal.reason") &&
    ideasScreen.includes("PaperScorecard") &&
    ideasScreen.includes("PAPER_NOTE"),
);
const boardSrc = readFileSync(join(root, "lib/board.ts"), "utf8");
const pkg = readFileSync(join(root, "package.json"), "utf8");
ok(
  "actions, signals and zones share the minute clock, and push is not in this build",
  boardSrc.includes('queryKey: ["live-board", "actions"]') &&
    boardSrc.includes("msUntilMinuteMark") &&
    boardSrc.includes('"/api/papertest"') &&
    !boardSrc.includes("registerPush") &&
    !pkg.includes("expo-notifications") &&
    !pkg.includes("expo-device"),
);
ok("green, red, and grey threads are all still lines", (() => {
  const up = funnel.lines.find((line) => line.tone === "up");
  const down = funnel.lines.find((line) => line.tone === "down");
  const flat = funnel.lines.find((line) => line.tone === "flat");
  return up?.d.startsWith("M") && down?.d.startsWith("M") && flat?.d.startsWith("M");
})());

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
