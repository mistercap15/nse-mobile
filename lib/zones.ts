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
  if (showAll) return levels;
  const above = levels.filter((level) => level.price > price).sort((a, b) => a.price - b.price).slice(0, NEAREST);
  const below = levels.filter((level) => level.price < price).sort((a, b) => b.price - a.price).slice(0, NEAREST);
  const on = levels.filter((level) => level.price === price);
  return [...on, ...above, ...below];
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
      return "H";
    case "swing_low":
      return "L";
    default:
      return kind.slice(0, 3).toUpperCase();
  }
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
