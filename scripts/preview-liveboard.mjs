// Renders Research and the Live Board from the live API into phone-sized HTML
// and screenshots them. The funnel SVG is the same geometry the app draws.
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = process.env.LIVEBOARD_PREVIEW_DIR || "/tmp/liveboard-preview";
const shotDir = process.env.LIVEBOARD_SHOT_DIR || "/opt/cursor/artifacts";

async function load(rel) {
  const src = readFileSync(join(root, rel), "utf8");
  const js = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import("data:text/javascript," + encodeURIComponent(js));
}

const geo = await load("lib/boardGeometry.ts");
const BOARD_ORIGIN = "https://168-144-220-111.sslip.io";
async function liveJson(path) {
  const res = await fetch(BOARD_ORIGIN + path);
  if (!res.ok) throw new Error(`${path} returned ${res.status}`);
  return res.json();
}
const [board, flow] = await Promise.all([
  liveJson("/api/board"),
  liveJson("/api/board/flow?step=2"),
]);
console.log("live", board.market_state, board.mode, board.asof, board.bullish?.[0]?.symbol);

const THEMES = {
  dark: {
    bg: "#000000", card: "#10161F", surface: "#070B12", border: "#1F2A3D",
    text: "#E2E8F0", dim: "#708097", soft: "#94A3B8", accent: "#4D9FFF",
    green: "#22C55E", red: "#F87171", ink: "#08101F",
    hair: "rgba(255,255,255,0.08)", wash: "rgba(6,8,12,0.55)",
    lens: "rgba(77,159,255,0.22)", lensEdge: "rgba(77,159,255,0.32)",
  },
  light: {
    bg: "#F5F5F0", card: "#FFFFFF", surface: "#EEEEE8", border: "#D4D4C8",
    text: "#1A1A1A", dim: "#666660", soft: "#999990", accent: "#1D6FE8",
    green: "#15803D", red: "#DC2626", ink: "#FFFFFF",
    hair: "rgba(26,26,26,0.08)", wash: "rgba(255,255,255,0.72)",
    lens: "rgba(29,111,232,0.14)", lensEdge: "rgba(29,111,232,0.22)",
  },
};

const esc = (s) => String(s).replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[ch]));

function money(n) {
  if (n == null || !Number.isFinite(n)) return "—";
  return n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function signedPct(n) {
  if (n == null || !Number.isFinite(n)) return "—";
  return `${n > 0 ? "+" : ""}${n.toFixed(2)}%`;
}
function tone(tag) {
  if (tag === "long buildup" || tag === "short covering") return "green";
  if (tag === "short buildup" || tag === "long unwinding") return "red";
  return "dim";
}

function funnelSvg(theme, width, travel = 0.42) {
  const model = geo.buildFunnel({
    width,
    series: flow.series,
    universe: flow.funnel.universe,
    shortlist: flow.funnel.shortlist,
    bullish: board.bullish.map((r) => r.symbol),
    bearish: board.bearish.map((r) => r.symbol),
    pixelRatio: 2,
  });
  const dark = theme.bg === "#000000";
  const lines = model.lines.map((line) => {
    const color = line.tone === "up" ? theme.green : line.tone === "down" ? theme.red : theme.dim;
    const opacity = line.tone === "flat" ? (dark ? 0.4 : 0.48) : line.top ? 0.95 : (dark ? 0.66 : 0.74);
    return `<path d="${line.d}" stroke="${color}" stroke-opacity="${opacity}" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
  }).join("");
  const curves = model.curves.map((curve) => {
    const color = curve.side === "bullish" ? theme.green : theme.red;
    return `<path d="${curve.d}" stroke="${color}" stroke-opacity="0.85" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
  }).join("");
  const pulses = model.lines.filter((line) => line.pulse && line.tone !== "flat").map((line) => {
    const pulse = line.pulse;
    const head = line.top ? 18 : 14;
    const t = (travel * pulse.speed + pulse.phase) % 1;
    const offset = -t * (pulse.length + head);
    const color = line.tone === "down" ? (dark ? "#FCA5A5" : "#EF4444") : (dark ? "#86EFAC" : "#22C55E");
    const gap = Math.ceil(pulse.length);
    const tail = line.top
      ? `<path d="${pulse.d}" stroke="${color}" stroke-opacity="0.4" stroke-width="1.75" stroke-linecap="round" fill="none" stroke-dasharray="36 ${gap}" stroke-dashoffset="${offset + 18}"/>`
      : "";
    const streak = `<path d="${pulse.d}" stroke="${color}" stroke-opacity="${line.top ? 1 : 0.8}" stroke-width="${line.top ? 1.55 : 1.25}" stroke-linecap="round" fill="none" stroke-dasharray="${head} ${gap}" stroke-dashoffset="${offset}"/>`;
    return tail + streak;
  }).join("");
  const x = model.pill.x + model.pill.w;
  const bracket =
    `<path d="M${x} ${model.pill.y} L${x} ${model.pill.y - 16} L${x - 8} ${model.pill.y - 16}" stroke="${theme.soft}" stroke-width="1.25" fill="none"/>` +
    `<path d="M${x} ${model.pill.y + model.pill.h} L${x} ${model.pill.y + model.pill.h + 16} L${x - 8} ${model.pill.y + model.pill.h + 16}" stroke="${theme.soft}" stroke-width="1.25" fill="none"/>`;
  const cards = model.cards.map((card) => {
    const color = card.side === "bullish" ? theme.green : theme.red;
    return `<rect x="${card.x}" y="${card.y}" width="${card.w}" height="${card.h}" rx="5" fill="${theme.surface}" stroke="${color}" stroke-opacity="${card.more ? 0.35 : 0.7}"/>` +
      `<text x="${card.x + card.w / 2}" y="${card.y + card.h / 2 + 3}" font-size="8.5" font-weight="700" fill="${card.more ? theme.dim : theme.text}" text-anchor="middle">${esc(card.symbol)}</text>`;
  }).join("");
  const pill =
    `<rect x="${model.pill.x}" y="${model.pill.y}" width="${model.pill.w}" height="${model.pill.h}" rx="8" fill="${theme.card}" stroke="${theme.hair}"/>` +
    `<text x="${model.pill.x + model.pill.w / 2}" y="${model.pill.y + 15}" font-size="10" font-weight="700" fill="${theme.text}" text-anchor="middle">${esc(model.label)}</text>`;
  return `<svg width="${width}" height="${model.height}" viewBox="0 0 ${width} ${model.height}">${lines}${curves}${pulses}${bracket}${cards}${pill}</svg>`;
}

function spark(symbol, up, theme) {
  const series = flow.series.find((s) => s.s === symbol);
  const d = geo.sparklinePath(series?.p, 56, 18);
  if (!d) return "";
  return `<svg width="56" height="18" viewBox="0 0 56 18"><path d="${d}" stroke="${up ? theme.green : theme.red}" stroke-width="1.3" fill="none"/></svg>`;
}

function bar(strength, color, theme) {
  const pct = geo.strengthBarPct(strength);
  return `<div class="bar"><div class="track" style="background:${theme.surface}"><div style="width:${pct}%;background:${color}"></div></div><span>${strength == null ? "—" : strength.toFixed(2)}</span></div>`;
}

function badge(text, color) {
  return `<span class="badge" style="color:${color};border-color:${color}66;background:${color}1f">${esc(text)}</span>`;
}

function pick(row, side, theme) {
  const color = side === "bullish" ? theme.green : theme.red;
  return `<article class="pick" style="border-color:${theme.hair};background:linear-gradient(135deg,${theme.card},${theme.surface})">
    <i style="background:${color}"></i>
    <div class="pick-top"><b>${esc(row.symbol)}</b><em style="color:${color}">${signedPct(row.change_pct)}</em></div>
    <small>${esc(row.sector ?? "—")}</small>
    ${bar(row.strength, color, theme)}
    ${row.oi_tag ? badge(row.oi_tag, tone(row.oi_tag) === "green" ? theme.green : theme.red) : ""}
  </article>`;
}

function rowCard(row, side, theme) {
  const color = side === "bullish" ? theme.green : theme.red;
  const up = (row.change_pct ?? 0) >= 0;
  const vwap = geo.vwapBadge(row.vwap_pos);
  const vwapColor = row.vwap_pos === "below" ? theme.red : theme.green;
  return `<article class="row" style="border-color:${theme.hair};background:linear-gradient(135deg,${theme.card},${theme.surface})">
    <i style="background:${color}"></i>
    <div class="row-1"><b class="rk" style="color:${color}">${row.rank}</b><b class="sym">${esc(row.symbol)}</b>${spark(row.symbol, up, theme)}<b class="ltp">${money(row.ltp)}</b></div>
    <div class="row-2"><span>${esc(row.sector ?? "—")}</span><b style="color:${up ? theme.green : theme.red}">${signedPct(row.change_pct)}</b></div>
    ${bar(row.strength, color, theme)}
    <div class="tags">${row.oi_tag ? badge(row.oi_tag, tone(row.oi_tag) === "green" ? theme.green : theme.red) : ""}${vwap ? badge(vwap, vwapColor) : ""}</div>
  </article>`;
}

function tabs(theme, active) {
  const items = ["Home", "Rankings", "Setups", "Research", "About"];
  return `<nav class="tabs" style="background:${theme.wash};border-color:${theme.hair}">
    ${items.map((name) => `<div class="${name === active ? "on" : ""}" style="${name === active ? `background:${theme.lens};border:1px solid ${theme.lensEdge};color:${theme.accent}` : `color:${theme.dim}`}">${name}</div>`).join("")}
  </nav>`;
}

function header(theme, title, sub, back = false) {
  const live = board.market_state === "open";
  const dot = live ? theme.green : theme.dim;
  return `<header>
    ${back ? `<div class="back">‹</div>` : ""}
    <div class="title"><span class="dot${live ? " pulse" : ""}" style="background:${dot}"></span><span>${esc(title)}</span></div>
    ${sub ? `<div class="sub">${esc(sub)}</div>` : ""}
    <div class="moon">☾</div>
  </header>`;
}

const css = (theme) => `
  * { box-sizing: border-box; }
  html, body { margin: 0; background: ${theme.bg}; color: ${theme.text}; font-family: -apple-system, "Segoe UI", Roboto, sans-serif; }
  body { width: 390px; }
  header { height: 56px; display: flex; flex-direction: column; align-items: center; justify-content: center; position: relative; }
  .title { display: flex; gap: 6px; align-items: center; font-weight: 800; font-size: 16px; }
  .dot { width: 8px; height: 8px; border-radius: 4px; display: inline-block; }
  .sub { color: ${theme.dim}; font-size: 10px; font-weight: 700; margin-top: 2px; }
  .moon { position: absolute; right: 16px; top: 16px; color: ${theme.soft}; font-size: 16px; }
  main { padding: 8px 14px 120px; }
  .chips, .counts { display: flex; gap: 8px; }
  .counts { margin-top: 8px; }
  .chip, .count { flex: 1; background: ${theme.card}; border: 1px solid ${theme.hair}; border-radius: 12px; padding: 8px 10px; }
  .chip small, .count span { color: ${theme.dim}; font-size: 9px; font-weight: 800; letter-spacing: 0.6px; }
  .chip b { display: block; margin-top: 2px; font-size: 13px; }
  .chip em, .count b { font-style: normal; font-size: 11px; font-weight: 700; }
  .count { display: flex; align-items: baseline; gap: 6px; }
  .count b { font-size: 14px; }
  .funnel { margin-top: 14px; border: 1px solid ${theme.hair}; border-radius: 16px; overflow: hidden; background: ${theme.card}; }
  h3 { margin: 16px 0 8px; color: ${theme.dim}; font-size: 11px; letter-spacing: 1.2px; text-transform: uppercase; }
  .scroller { display: flex; gap: 10px; overflow: hidden; position: relative; }
  .scroller:after { content: ""; position: absolute; right: 0; top: 0; bottom: 0; width: 28px; background: linear-gradient(90deg, transparent, ${theme.bg}); }
  .pick { position: relative; width: 210px; flex: none; border: 1px solid; border-radius: 18px; padding: 10px 10px 10px 14px; overflow: hidden; }
  .pick i, .row i { position: absolute; left: 0; top: 0; bottom: 0; width: 3.5px; }
  .pick-top, .row-1, .row-2 { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
  .pick b, .sym { font-size: 15px; }
  .pick small { color: ${theme.dim}; font-size: 10px; }
  .bar { display: flex; align-items: center; gap: 8px; margin-top: 8px; }
  .track { flex: 1; height: 6px; border-radius: 3px; overflow: hidden; }
  .track div { height: 100%; border-radius: 3px; }
  .bar span { width: 42px; text-align: right; color: ${theme.soft}; font-size: 10px; font-weight: 700; }
  .badge { display: inline-block; margin-top: 8px; padding: 2px 7px; border-radius: 99px; border: 1px solid; font-size: 10px; font-weight: 700; }
  .filters { display: flex; gap: 8px; align-items: center; margin-top: 18px; overflow: hidden; position: relative; white-space: nowrap; }
  .filters:after { content: ""; position: absolute; right: 0; top: 0; bottom: 0; width: 28px; background: linear-gradient(90deg, transparent, ${theme.bg}); }
  .seg { display: inline-flex; gap: 3px; padding: 3px; border-radius: 99px; border: 1px solid ${theme.border}; background: ${theme.surface}; }
  .seg span, .sector { padding: 8px 12px; border-radius: 99px; font-size: 12px; font-weight: 600; color: ${theme.soft}; }
  .seg .on { background: ${theme.accent}; color: ${theme.bg}; font-weight: 800; }
  .sector { border: 1px solid ${theme.border}; background: ${theme.surface}; }
  .sector.on { background: ${theme.accent}; color: ${theme.bg}; border-color: ${theme.accent}; font-weight: 800; }
  .row { position: relative; border: 1px solid; border-radius: 18px; padding: 8px 10px 8px 14px; margin-bottom: 8px; overflow: hidden; }
  .rk { width: 18px; font-size: 12px; }
  .sym { flex: 1; font-size: 14px; }
  .ltp { font-size: 13px; }
  .row-2 { margin-top: 4px; color: ${theme.dim}; font-size: 10px; }
  .row-2 b { font-size: 12px; }
  .tags { display: flex; gap: 6px; }
  .tags .badge { margin-top: 6px; }
  .foot { text-align: center; color: ${theme.dim}; font-size: 12px; font-weight: 600; margin: 8px 0 4px; }
  .tabs { position: fixed; left: 16px; right: 16px; bottom: 18px; height: 64px; border-radius: 32px; border: 1px solid; display: flex; align-items: center; padding: 6px; backdrop-filter: blur(16px); }
  .tabs div { flex: 1; text-align: center; font-size: 9px; font-weight: 700; border-radius: 22px; height: 52px; display: flex; align-items: center; justify-content: center; }
  .back { position: absolute; left: 12px; top: 18px; color: ${theme.accent}; font-size: 14px; font-weight: 700; }
  .hero-px { font-size: 28px; font-weight: 800; }
  .kv { display: flex; justify-content: space-between; gap: 12px; padding: 4px 0; color: ${theme.dim}; font-size: 11px; }
  .kv b { color: ${theme.text}; font-size: 12px; }
  .stats { display: flex; gap: 8px; margin-top: 14px; }
  .stat { flex: 1; border: 1px solid ${theme.hair}; border-radius: 18px; padding: 12px; background: ${theme.card}; }
  .stat small { color: ${theme.dim}; font-size: 9px; letter-spacing: 0.8px; font-weight: 800; }
  .stat b { display: block; margin-top: 6px; font-size: 18px; }
  .chart { margin-top: 14px; border: 1px solid ${theme.hair}; border-radius: 12px; background: ${theme.surface}; overflow: hidden; }
  .legend { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 8px; color: ${theme.soft}; font-size: 10px; font-weight: 600; }
  .tv { margin-top: 14px; display: inline-flex; gap: 8px; align-items: center; border: 1px solid ${theme.border}; background: ${theme.surface}; color: ${theme.accent}; border-radius: 12px; padding: 8px 12px; font-size: 12px; font-weight: 700; }
  .pulse { animation: pulse 1.4s ease-in-out infinite; }
  @keyframes pulse { 50% { opacity: 0.35; } }
`;

function shell(theme, body, active = "Research") {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${css(theme)}</style></head><body>${body}${tabs(theme, active)}</body></html>`;
}

function boardPage(theme, view, travel = 0.42) {
  const t = THEMES[theme];
  const sub = geo.statusLine(board);
  const sectors = ["All", ...Array.from(new Set([...board.bullish, ...board.bearish].map((r) => r.sector))).sort()];
  const rows = board.bullish;
  const head = header(t, "Live Board", sub, true);
  const chips = `<div class="chips">
      <div class="chip"><small>NIFTY</small><b>${money(board.indices.nifty.ltp)}</b><em style="color:${t.green}">${signedPct(board.indices.nifty.change_pct)}</em></div>
      <div class="chip"><small>BANKNIFTY</small><b>${money(board.indices.banknifty.ltp)}</b><em style="color:${t.green}">${signedPct(board.indices.banknifty.change_pct)}</em></div>
    </div>
    <div class="counts">
      <div class="count"><b style="color:${t.green}">${board.counts.bullish}</b><span>BULLISH</span></div>
      <div class="count"><b style="color:${t.red}">${board.counts.bearish}</b><span>BEARISH</span></div>
    </div>`;
  const funnel = `<div class="funnel">${funnelSvg(t, 362, travel)}</div>`;
  const picks = `<h3>Bullish picks</h3><div class="scroller">${board.picks.bullish.map((r) => pick(r, "bullish", t)).join("")}</div>
    <h3>Bearish picks</h3><div class="scroller">${board.picks.bearish.map((r) => pick(r, "bearish", t)).join("")}</div>`;
  const filters = `<div class="filters"><div class="seg"><span class="on">Bullish</span><span>Bearish</span><span>All</span></div>${sectors.map((name, i) => `<span class="sector${i === 0 ? " on" : ""}">${esc(name)}</span>`).join("")}</div>`;
  const list = rows.slice(0, 5).map((r) => rowCard(r, "bullish", t)).join("") + `<p class="foot">${esc(geo.choppyFooter(board.choppy_count))}</p>`;
  const main = view === "rows"
    ? `<main class="stack">${filters}${list}</main>`
    : `<main class="stack">${chips}${funnel}${picks}</main>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>${css(t)} main.stack{padding-bottom:32px}</style></head><body>${head}${main}</body></html>`;
}

function researchPage(theme) {
  const t = THEMES[theme];
  const live = board.market_state === "open";
  const dot = live ? t.green : t.dim;
  const tools = [
    ["Screener", "Filter the universe by win rate, median return, sector and sample size"],
    ["Sector Rotation", "Month-by-month strategy calendar, filtered for 10+ years of data"],
    ["Seasonal Calendar", "Best and worst names across all twelve months at a glance"],
    ["Backtest", "Run the seasonal system over the snapshot and compare it to the benchmark"],
  ];
  const row = (title, desc, mark) => `<article class="tool" style="border-color:${t.hair};background:${t.card}">
    <div class="mark" style="background:${t.surface}">${mark}</div>
    <div style="flex:1"><b>${esc(title)}</b><small>${esc(desc)}</small></div>
    <span style="color:${t.dim}">›</span>
  </article>`;
  const body = `<header><div class="title"><span>Research</span></div><div class="moon">☾</div></header>
    <main>
      ${row("Live Board", "Live F&O strength funnel", `<span class="dot${live ? " pulse" : ""}" style="background:${dot}"></span>`)}
      <h3>Stock analysis</h3>
      <div class="search" style="border-color:${t.border};color:${t.dim};background:${t.card}">Search a symbol</div>
      <h3>Tools</h3>
      ${tools.map(([title, desc]) => row(title, desc, "◇")).join("")}
    </main>`;
  return shell(t, body, "Research").replace(
    "</style>",
    `.tool{display:flex;align-items:center;gap:14px;border:1px solid;border-radius:18px;padding:14px;margin-bottom:8px}
     .tool b{display:block;font-size:14px}.tool small{display:block;color:${t.dim};font-size:11px;margin-top:3px;line-height:15px}
     .mark{width:38px;height:38px;border-radius:12px;display:flex;align-items:center;justify-content:center}
     .search{border:1px solid;border-radius:12px;padding:12px 14px;font-size:13px}</style>`,
  );
}

mkdirSync(outDir, { recursive: true });
mkdirSync(shotDir, { recursive: true });
const pages = {
  "research-dark": researchPage("dark"),
  "research-light": researchPage("light"),
  "pulse-mid-dark": boardPage("dark", "hero", 0.48),
  "pulse-mid-light": boardPage("light", "hero", 0.48),
  "flow-frame-1": boardPage("dark", "hero", 0.08),
  "flow-frame-2": boardPage("dark", "hero", 0.33),
  "flow-frame-3": boardPage("dark", "hero", 0.58),
  "flow-frame-4": boardPage("dark", "hero", 0.84),
};
for (const [name, html] of Object.entries(pages)) {
  writeFileSync(join(outDir, `${name}.html`), html);
}

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-gpu", "--hide-scrollbars"],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  for (const name of Object.keys(pages)) {
    await page.goto("file://" + join(outDir, `${name}.html`), { waitUntil: "load" });
    const file = join(shotDir, `${name}.png`);
    await page.screenshot({ path: file });
    console.log(file);
  }
} finally {
  await browser.close();
}
