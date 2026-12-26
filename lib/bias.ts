import type { BoardPayload, BoardRow } from "./board";

// The Actions KPI strip counts Bull and Bear from `/api/board`. The same
// payload already carries the ranked rows behind those counts.

export type BiasSide = "bull" | "bear";

export const BIAS_SIDES: BiasSide[] = ["bull", "bear"];

export function parseBiasSide(value: string | string[] | undefined): BiasSide {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === "bear" || raw === "bearish") return "bear";
  return "bull";
}

export function biasHref(side: BiasSide): string {
  return `/board/bias?side=${side}`;
}

export function biasRows(board: BoardPayload | null | undefined, side: BiasSide): BoardRow[] {
  if (!board) return [];
  const rows = side === "bear" ? board.bearish : board.bullish;
  return Array.isArray(rows) ? rows : [];
}

export function filterBiasRows(rows: BoardRow[], query: string): BoardRow[] {
  const q = query.trim().toUpperCase();
  if (!q) return rows;
  return rows.filter((row) => {
    const symbol = row.symbol?.toUpperCase() ?? "";
    const sector = row.sector?.toUpperCase() ?? "";
    const tag = row.oi_tag?.toUpperCase() ?? "";
    return symbol.includes(q) || sector.includes(q) || tag.includes(q);
  });
}

export function biasTabLabel(side: BiasSide, count: number): string {
  const name = side === "bear" ? "Bear" : "Bull";
  const n = Number.isFinite(count) ? Math.max(0, Math.round(count)) : 0;
  return `${name} (${n})`;
}

export function biasSideIndex(side: BiasSide): number {
  return side === "bear" ? 1 : 0;
}

export function biasSideFromIndex(index: number): BiasSide {
  return index === 1 ? "bear" : "bull";
}
