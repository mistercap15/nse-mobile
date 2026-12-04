// Order-block chart filters. Pure: the screen only paints what this returns.

export interface PriceZone {
  id: string;
  kind: "order_block" | "fvg" | string;
  side: "bullish" | "bearish" | string;
  t: string;
  top: number;
  bottom: number;
  status?: string;
  mitigated?: boolean;
  invalidated?: boolean;
  filled?: boolean;
}

export interface LiquidityLevel {
  id: string;
  kind: string;
  price: number;
  t: string;
  swept: boolean;
}

export interface StructureMark {
  id: string;
  kind: string;
  side: string;
  t: string;
  price: number;
}

export interface ZoneEntry {
  flag: string;
  side: string;
  zone_kind: string;
  zone_id: string;
  entry: number;
  stop: number;
  target: number;
  target_kind?: string;
  rr: number;
  sweep_kind?: string;
  sweep_t?: string;
  structure_kind?: string;
  structure_t?: string;
}

export interface NearestZone {
  kind: string;
  side?: string;
  distance_pct: number;
  zone_id?: string;
}

const NEAREST = 2;

/** About 58% of the phone, inside the 55–60% band Khilan asked for. */
export function zoneChartHeight(screenHeight: number): number {
  const h = Number.isFinite(screenHeight) && screenHeight > 0 ? screenHeight : 800;
  return Math.round(h * 0.58);
}

export function zoneIsHidden(zone: PriceZone): boolean {
  if (zone.invalidated || zone.status === "invalidated") return true;
  if (zone.filled || zone.status === "filled") return true;
  return false;
}

export function zoneIsDim(zone: PriceZone): boolean {
  return zone.mitigated === true || zone.status === "mitigated";
}

function contains(zone: PriceZone, price: number): boolean {
  return zone.bottom <= price && price <= zone.top;
}

/** Nearest two zones above price and two below, plus any zone price is inside. Invalidated and filled stay hidden. */
export function selectZones(zones: PriceZone[], price: number, showAll: boolean): PriceZone[] {
  const visible = zones.filter((zone) => !zoneIsHidden(zone));
  if (showAll) return visible;
  const inside = visible.filter((zone) => contains(zone, price));
  const above = visible
    .filter((zone) => zone.bottom > price)
    .sort((a, b) => a.bottom - b.bottom)
    .slice(0, NEAREST);
  const below = visible
    .filter((zone) => zone.top < price)
    .sort((a, b) => b.top - a.top)
    .slice(0, NEAREST);
  const seen = new Set<string>();
  const out: PriceZone[] = [];
  for (const zone of [...inside, ...above, ...below]) {
    if (seen.has(zone.id)) continue;
    seen.add(zone.id);
    out.push(zone);
  }
  return out;
}

export function selectLiquidity(levels: LiquidityLevel[], price: number, showAll: boolean): LiquidityLevel[] {
  if (showAll) return dedupeLevels(levels);
  const above = levels.filter((level) => level.price > price).sort((a, b) => a.price - b.price).slice(0, NEAREST);
  const below = levels.filter((level) => level.price < price).sort((a, b) => b.price - a.price).slice(0, NEAREST);
  const on = levels.filter((level) => level.price === price);
  // Swept levels further than these two-a-side stay off the chart until All zones.
  return dedupeLevels([...on, ...above, ...below]);
}

function dedupeLevels(levels: LiquidityLevel[]): LiquidityLevel[] {
  const seen = new Set<string>();
  const out: LiquidityLevel[] = [];
  for (const level of levels) {
    const key = `${level.kind}:${level.price.toFixed(2)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(level);
  }
  return out;
}

export function selectStructure(marks: StructureMark[], showAll: boolean): StructureMark[] {
  if (showAll) return marks;
  return marks.slice(-2);
}

export function liquidityLabel(kind: string): string {
  switch (kind) {
    case "pdh":
    case "prev_day_high":
    case "previous_day_high":
      return "PDH";
    case "pdl":
    case "prev_day_low":
    case "previous_day_low":
      return "PDL";
    case "orh":
    case "opening_range_high":
      return "ORH";
    case "orl":
    case "opening_range_low":
      return "ORL";
    case "eqh":
    case "equal_high":
    case "equal_highs":
      return "EQH";
    case "eql":
    case "equal_low":
    case "equal_lows":
      return "EQL";
    case "swing_high":
      return "SwH";
    case "swing_low":
      return "SwL";
    default:
      return kind.slice(0, 3).toUpperCase();
  }
}

/** Short label, with a check when the level has been swept. */
export function liquidityTag(kind: string, swept: boolean): string {
  const label = liquidityLabel(kind);
  return swept ? `${label} ✓` : label;
}

export function zoneEdgeLabel(zone: { kind: string; side: string }): string {
  if (zone.kind === "fvg") return "FVG";
  return zone.side === "bearish" ? "Bear OB" : "Bull OB";
}

export interface PlacedLabel {
  id: string;
  y: number;
  text?: string;
}

/** Push labels apart so a cluster (several swept levels) does not pile up. */
export function spreadLabels<T extends PlacedLabel>(items: T[], minGap: number, top: number, bottom: number): T[] {
  const sorted = [...items].sort((a, b) => a.y - b.y);
  const ys = sorted.map((item) => item.y);
  for (let i = 1; i < ys.length; i += 1) {
    if (ys[i] - ys[i - 1] < minGap) ys[i] = ys[i - 1] + minGap;
  }
  if (ys.length && ys[ys.length - 1] > bottom) {
    const shift = ys[ys.length - 1] - bottom;
    for (let i = 0; i < ys.length; i += 1) ys[i] -= shift;
  }
  if (ys.length && ys[0] < top) {
    const shift = top - ys[0];
    for (let i = 0; i < ys.length; i += 1) ys[i] += shift;
  }
  return sorted.map((item, i) => ({ ...item, y: ys[i] }));
}

function formatZonePrice(n: number): string {
  const digits = Math.abs(n) >= 1000 ? 1 : 2;
  return n.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function distanceText(price: number, gap: number): string {
  if (!Number.isFinite(price) || price === 0) return "—";
  if (gap <= 0) return "in";
  const pct = (gap / Math.abs(price)) * 100;
  return `${pct < 0.1 ? pct.toFixed(2) : pct.toFixed(1)}%`;
}

export interface ChartLevelRow {
  id: string;
  label: string;
  detail: string;
  distance: string;
}

/** Nearest zones and liquidity, for the list under the chart. */
export function chartLevelRows(zones: PriceZone[], levels: LiquidityLevel[], price: number): ChartLevelRow[] {
  const rows: ChartLevelRow[] = [];
  for (const zone of zones) {
    const inside = zone.bottom <= price && price <= zone.top;
    const gap = inside ? 0 : price > zone.top ? price - zone.top : zone.bottom - price;
    rows.push({
      id: zone.id,
      label: zoneEdgeLabel(zone),
      detail: `${formatZonePrice(zone.bottom)} – ${formatZonePrice(zone.top)}`,
      distance: distanceText(price, gap),
    });
  }
  for (const level of levels) {
    rows.push({
      id: level.id,
      label: liquidityTag(level.kind, level.swept),
      detail: formatZonePrice(level.price),
      distance: distanceText(price, Math.abs(level.price - price)),
    });
  }
  return rows;
}

export function zoneShortName(kind: string): string {
  if (kind === "order_block") return "OB";
  if (kind === "fvg") return "FVG";
  return kind.toUpperCase();
}

/** "In OB" when price is inside, otherwise "Near FVG 0.3%". */
export function zoneChipText(zone: NearestZone | null | undefined): string | null {
  if (!zone || !Number.isFinite(zone.distance_pct)) return null;
  const name = zoneShortName(zone.kind);
  const dist = Math.abs(zone.distance_pct);
  if (dist === 0) return `In ${name}`;
  const digits = dist < 0.1 ? 2 : 1;
  const shown = `${dist.toFixed(digits)}%`;
  return dist < 1 ? `Near ${name} ${shown}` : `${name} ${shown}`;
}

export function entryTitle(entry: { zone_kind?: string; flag?: string }): string {
  const kind = entry.zone_kind === "fvg" ? "FVG" : "OB";
  return `Pullback into ${kind}`;
}

export function entryBlurb(entry: ZoneEntry): string {
  const sweep = (entry.sweep_kind ?? "level").replace(/_/g, " ");
  const structure = entry.structure_kind ?? "break";
  const side = entry.side ? `${entry.side} ` : "";
  return `Swept ${sweep} at ${entry.sweep_t ?? "—"}, then ${side}${structure} at ${entry.structure_t ?? "—"}.`;
}
