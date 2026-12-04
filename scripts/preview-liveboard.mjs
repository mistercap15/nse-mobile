// Renders the Live Board from the replay fixture into phone-sized HTML and
// screenshots it with the system Chrome. The funnel SVG is the same geometry
// the app draws (lib/boardGeometry.ts).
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
const board = JSON.parse(readFileSync(join(root, "fixtures/liveboard/board.json"), "utf8"));
const flow = JSON.parse(readFileSync(join(root, "fixtures/liveboard/flow.json"), "utf8"));
const bank = JSON.parse(readFileSync(join(root, "fixtures/liveboard/bankbaroda.json"), "utf8"));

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

function funnelSvg(theme, width) {
  const model = geo.buildFunnel({
    width,
    series: flow.series,
    universe: flow.funnel.universe,
    shortlist: flow.funnel.shortlist,
    bullish: board.bullish.map((r) => r.symbol),
    bearish: board.bearish.map((r) => r.symbol),
  });
  const lines = model.lines.map((line) => {
    const color = line.up ? theme.green : theme.red;
    const opacity = line.top ? 0.55 : 0.2;
    const widthPx = line.top ? 1.15 : 0.8;
    return `<path d="${line.d}" stroke="${color}" stroke-opacity="${opacity}" stroke-width="${widthPx}" fill="none"/>`;
  }).join("");
  const curves = model.curves.map((curve) => {
    const color = curve.side === "bullish" ? theme.green : theme.red;
    return `<path d="${curve.d}" stroke="${color}" stroke-opacity="0.8" stroke-width="1.35" fill="none"/>`;
  }).join("");
  const dots = model.curves.filter((c) => c.dot).map((curve, i) => {
    const pt = curve.points[Math.min(curve.points.length - 1, 4 + (i % 5) * 2)];
    const color = curve.side === "bullish" ? theme.green : theme.red;
    return `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="2.6" fill="${color}"/>`;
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
  return `<svg width="${width}" height="${model.height}" viewBox="0 0 ${width} ${model.height}">${lines}${curves}${dots}${bracket}${cards}${pill}</svg>`;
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
  const items = ["Home", "Live", "Rankings", "Setups", "Research", "About"];
  return `<nav class="tabs" style="background:${theme.wash};border-color:${theme.hair}">
    ${items.map((name) => `<div class="${name === active ? "on" : ""}" style="${name === active ? `background:${theme.lens};border:1px solid ${theme.lensEdge};color:${theme.accent}` : `color:${theme.dim}`}">${name}</div>`).join("")}
  </nav>`;
}

function header(theme, title, sub) {
  return `<header>
    <div class="title"><span class="dot" style="background:${theme.dim}"></span><span>${esc(title)}</span></div>
    <div class="sub">${esc(sub)}</div>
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
`;

function shell(theme, body, active = "Live") {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${css(theme)}</style></head><body>${body}${tabs(theme, active)}</body></html>`;
}

function boardPage(theme, view) {
  const t = THEMES[theme];
  const sub = geo.statusLine(board);
  const sectors = ["All", ...Array.from(new Set([...board.bullish, ...board.bearish].map((r) => r.sector))).sort()];
  const rows = board.bullish;
  const head = header(t, "Live Board", sub);
  const chips = `<div class="chips">
      <div class="chip"><small>NIFTY</small><b>${money(board.indices.nifty.ltp)}</b><em style="color:${t.green}">${signedPct(board.indices.nifty.change_pct)}</em></div>
      <div class="chip"><small>BANKNIFTY</small><b>${money(board.indices.banknifty.ltp)}</b><em style="color:${t.green}">${signedPct(board.indices.banknifty.change_pct)}</em></div>
    </div>
    <div class="counts">
      <div class="count"><b style="color:${t.green}">${board.counts.bullish}</b><span>BULLISH</span></div>
      <div class="count"><b style="color:${t.red}">${board.counts.bearish}</b><span>BEARISH</span></div>
    </div>`;
  const funnel = `<div class="funnel">${funnelSvg(t, 362)}</div>`;
  const picks = `<h3>Bullish picks</h3><div class="scroller">${board.picks.bullish.map((r) => pick(r, "bullish", t)).join("")}</div>
    <h3>Bearish picks</h3><div class="scroller">${board.picks.bearish.map((r) => pick(r, "bearish", t)).join("")}</div>`;
  const filters = `<div class="filters"><div class="seg"><span class="on">Bullish</span><span>Bearish</span><span>All</span></div>${sectors.map((name, i) => `<span class="sector${i === 0 ? " on" : ""}">${esc(name)}</span>`).join("")}</div>`;
  const list = rows.slice(0, 5).map((r) => rowCard(r, "bullish", t)).join("") + `<p class="foot">${esc(geo.choppyFooter(board.choppy_count))}</p>`;
  const main = view === "rows"
    ? `<main>${filters}${list}</main>`
    : `<main>${chips}${funnel}${picks}</main>`;
  return shell(t, head + main);
}

function detailPage(theme) {
  const t = THEMES[theme];
  const laid = geo.layoutIntradayCandles(bank.candles_5m, 362, 220, {
    vwap: bank.vwap, high: bank.day_high, low: bank.day_low,
  });
  const grid = theme === "dark" ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.08)";
  const candles = laid.candles.map((cd) => {
    const color = cd.up ? t.green : t.red;
    return `<line x1="${cd.x}" x2="${cd.x}" y1="${cd.wickTop}" y2="${cd.wickBot}" stroke="${color}" stroke-width="1"/>` +
      `<rect x="${cd.x - laid.bodyWidth / 2}" y="${cd.bodyTop}" width="${laid.bodyWidth}" height="${Math.max(1, cd.bodyBot - cd.bodyTop)}" fill="${color}"/>`;
  }).join("");
  const levels =
    (laid.highY != null ? `<line x1="${laid.plotLeft}" x2="${laid.plotRight}" y1="${laid.highY}" y2="${laid.highY}" stroke="${t.green}" stroke-dasharray="4 4" stroke-opacity="0.7"/>` : "") +
    (laid.lowY != null ? `<line x1="${laid.plotLeft}" x2="${laid.plotRight}" y1="${laid.lowY}" y2="${laid.lowY}" stroke="${t.red}" stroke-dasharray="4 4" stroke-opacity="0.7"/>` : "") +
    (laid.vwapY != null ? `<line x1="${laid.plotLeft}" x2="${laid.plotRight}" y1="${laid.vwapY}" y2="${laid.vwapY}" stroke="${t.accent}" stroke-width="1.4"/>` : "");
  const axis = laid.axis.map((a) => `<text x="${laid.plotRight + 6}" y="${a.y + 3}" font-size="10" fill="${t.dim}">${esc(a.text)}</text>`).join("");
  const dates = laid.dates.map((d) => `<text x="${d.x}" y="${laid.height - 6}" font-size="10" fill="${t.dim}" text-anchor="${d.anchor}">${esc(d.label)}</text>`).join("");
  const grids = laid.axis.map((a) => `<line x1="${laid.plotLeft}" x2="${laid.plotRight}" y1="${a.y}" y2="${a.y}" stroke="${grid}"/>`).join("");
  const oi = bank.oi_chg;
  const oiPct = bank.prev_oi ? signedPct((oi / bank.prev_oi) * 100) : "";
  const body = `<header><div class="back">‹</div><div class="title"><span>BANKBARODA</span></div></header>
    <main>
      <div class="sub" style="text-align:left">${esc(geo.statusLine(bank))}</div>
      <div class="tags" style="margin-top:8px">
        ${badge("Banking", t.accent)}
        ${badge("Bullish #1", t.green)}
        ${badge(bank.quote.oi_tag, t.green)}
        ${badge("Above VWAP", t.green)}
      </div>
      <div style="margin-top:14px"><span class="hero-px">${money(bank.quote.ltp)}</span> <b style="color:${t.green}">${signedPct(bank.quote.change_pct)}</b></div>
      <div style="color:${t.dim};font-size:11px">From the open</div>
      <div class="chart"><svg width="362" height="220" viewBox="0 0 362 220">${grids}${levels}${candles}${axis}${dates}</svg></div>
      <div class="legend"><span style="color:${t.green}">VWAP ${money(bank.vwap)}</span><span>High ${money(bank.day_high)}</span><span>Low ${money(bank.day_low)}</span></div>
      <div class="stats">
        <div class="stat"><small>OI CHANGE</small><b style="color:${t.green}">${oi > 0 ? "+" : ""}${Math.round(oi).toLocaleString("en-IN")}</b><span style="color:${t.dim};font-size:10px">${oiPct}</span></div>
        <div class="stat"><small>FUTURES PREMIUM</small><b style="color:${t.green}">+${money(bank.fut_premium)}</b><span style="color:${t.dim};font-size:10px">Fut ${money(bank.fut_ltp)}</span></div>
      </div>
      <div class="stat" style="margin-top:12px">
        <div class="kv"><span>Day high</span><b>${money(bank.day_high)}</b></div>
        <div class="kv"><span>Day low</span><b>${money(bank.day_low)}</b></div>
        <div class="kv"><span>VWAP</span><b style="color:${t.accent}">${money(bank.vwap)}</b></div>
        <div class="kv"><span>Strength</span><b>${bank.quote.strength.toFixed(2)}</b></div>
      </div>
      <div class="tv">↗ Open BANKBARODA on TradingView</div>
    </main>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>${css(t)}</style></head><body>${body}</body></html>`;
}

function keyPage(theme) {
  const t = THEMES[theme];
  const body = `${header(t, "Live Board", "")}
    <main>
      <h3>Board key</h3>
      <p style="color:${t.soft};font-size:13px;line-height:1.4">Enter the board key once. It stays on this device and is sent only as the X-Board-Key header.</p>
      <div style="margin-top:14px;border:1px solid ${t.hair};background:${t.card};border-radius:12px;padding:12px 14px;color:${t.dim}">Enter board key</div>
      <div style="margin-top:14px;display:inline-block;background:linear-gradient(90deg,${t.accent},#8B5CF6);color:${t.ink};font-weight:800;border-radius:99px;padding:12px 22px;font-size:13px">Save key</div>
    </main>`;
  return shell(t, body);
}

mkdirSync(outDir, { recursive: true });
mkdirSync(shotDir, { recursive: true });
const pages = {
  "live-board-dark": boardPage("dark", "hero"),
  "live-board-light": boardPage("light", "hero"),
  "live-board-rows-dark": boardPage("dark", "rows"),
  "live-board-rows-light": boardPage("light", "rows"),
  "live-board-detail-dark": detailPage("dark"),
  "live-board-detail-light": detailPage("light"),
  "live-board-key-dark": keyPage("dark"),
  "live-board-key-light": keyPage("light"),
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
