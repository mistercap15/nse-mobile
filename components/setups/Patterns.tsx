import React, { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Hero } from "@/components/Hero";
import { OpenTradingViewButton } from "@/components/OpenTradingViewButton";
import { PatternChartModal } from "@/components/setups/PatternChart";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  FadingScrollRow,
  SectionHeader,
  Segmented,
  SkeletonScreen,
} from "@/components/ui";
import { ApiError } from "@/lib/client";
import { DASH, MONTHS, rupees } from "@/lib/format";
import { usePatterns, type ScanTf } from "@/lib/queries";
import {
  Radius,
  Spacing,
  Type,
  hairline,
  tintGradient,
  useColors,
  useIsDark,
  type AppColors,
} from "@/lib/theme";
import { patternChartInterval } from "@/lib/tradingview";
import type { PatternDirection, PatternHit, PatternStage } from "@/lib/types";

// ─────────────────────────────────────────────────────────────────────────────
// Geometric chart patterns. Presentation only — every number comes from
// /api/patterns, the same way SMC reads /api/smc. Reward:risk is the one
// figure the app will derive, and only when the snapshot doesn't already
// carry it.
// ─────────────────────────────────────────────────────────────────────────────

export type PatternsRefresh = { refreshing: boolean; onRefresh: () => void };

type StageFilter = PatternStage | "all";
type SideFilter = PatternDirection | "all";

const STAGE_ORDER: StageFilter[] = ["retest", "breakout", "forming", "all"];
const SIDE_ORDER: SideFilter[] = ["all", "long", "short"];

function stageColor(c: AppColors, stage: string): string {
  switch (stage) {
    case "retest":
      return c.accent;
    case "breakout":
      return c.green;
    case "forming":
      return c.amber;
    default:
      return c.dim;
  }
}

function stageLabel(stage: string): string {
  switch (stage) {
    case "retest":
      return "Retest";
    case "breakout":
      return "Breakout";
    case "forming":
      return "Forming";
    case "all":
      return "All";
    default:
      return stage;
  }
}

function sideColor(c: AppColors, side: string): string {
  if (side === "long") return c.green;
  if (side === "short") return c.red;
  return c.dim;
}

function sideLabel(side: string): string {
  if (side === "long") return "Long";
  if (side === "short") return "Short";
  if (side === "all") return "All";
  return side;
}

function px(n: unknown): string {
  if (typeof n !== "number" || !Number.isFinite(n)) return DASH;
  return rupees(n, Math.abs(n) >= 1000 ? 1 : 2);
}

/**
 * Reward:risk from the live close.
 * Long risk is the distance down to invalidation; short risk is the distance
 * up to it. A non-positive risk means price is already through the level, so
 * there is no ratio to show.
 */
export function patternRewardRisk(hit: PatternHit): number | null {
  if (typeof hit.rr === "number" && Number.isFinite(hit.rr)) return hit.rr;
  const last = hit.last_close;
  const target = hit.target;
  const invalid = hit.invalidation;
  if (
    typeof last !== "number" ||
    typeof target !== "number" ||
    typeof invalid !== "number" ||
    !Number.isFinite(last) ||
    !Number.isFinite(target) ||
    !Number.isFinite(invalid)
  ) {
    return null;
  }
  const short = String(hit.direction).toLowerCase() === "short";
  const reward = short ? last - target : target - last;
  const risk = short ? invalid - last : last - invalid;
  if (!(risk > 0) || !Number.isFinite(reward)) return null;
  return reward / risk;
}

function formatRr(n: number | null): string {
  if (n == null || !Number.isFinite(n)) return DASH;
  const digits = Math.abs(n) >= 10 ? 1 : 2;
  return `${n.toFixed(digits)}×`;
}

function rrColor(c: AppColors, n: number | null): string {
  if (n == null || !Number.isFinite(n)) return c.dim;
  if (n >= 2) return c.green;
  if (n >= 1) return c.amber;
  return c.red;
}

/** Calendar date, not a zoned instant — "2026-12-01" is already the IST session day. */
function formatDay(iso: string | null | undefined): string {
  if (!iso) return DASH;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const month = MONTHS[Number(m[2]) - 1];
  if (!month) return iso;
  return `${Number(m[3])} ${month} ${m[1]}`;
}

/**
 * Scanner timestamps ship as IST wall time, sometimes without an offset.
 * A bare value is pinned to +05:30 before formatting, so a UTC device doesn't
 * shift the clock by five and a half hours.
 */
function formatGeneratedIst(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const trimmed = iso.trim();
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
  const t = Date.parse(hasZone ? trimmed : `${trimmed}+05:30`);
  if (!Number.isFinite(t)) return null;
  const s = new Date(t).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return `${s} IST`;
}

function qualityText(n: number | null | undefined): string {
  if (typeof n !== "number" || !Number.isFinite(n)) return DASH;
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function byQuality(a: PatternHit, b: PatternHit): number {
  const aq = typeof a.quality === "number" && Number.isFinite(a.quality) ? a.quality : -Infinity;
  const bq = typeof b.quality === "number" && Number.isFinite(b.quality) ? b.quality : -Infinity;
  if (bq !== aq) return bq - aq;
  const sym = a.symbol.localeCompare(b.symbol);
  if (sym !== 0) return sym;
  return a.pattern.localeCompare(b.pattern);
}

function normStage(stage: string): PatternStage | "other" {
  const s = stage.toLowerCase();
  if (s === "retest" || s === "breakout" || s === "forming") return s;
  return "other";
}

function normSide(side: string): PatternDirection | "other" {
  const s = side.toLowerCase();
  if (s === "long" || s === "short") return s;
  return "other";
}

function Level({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  const c = useColors();
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={{ color: c.dim, fontSize: 8.5, letterSpacing: 0.4 }} numberOfLines={1}>
        {label.toUpperCase()}
      </Text>
      <Text
        style={{ color, fontSize: 13.5, fontWeight: "800", marginTop: 3, ...Type.numeric }}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
    </View>
  );
}

function PatternCard({ hit, onOpenChart }: { hit: PatternHit; onOpenChart: (hit: PatternHit) => void }) {
  const c = useColors();
  const isDark = useIsDark();
  const stage = normStage(String(hit.stage));
  const side = normSide(String(hit.direction));
  const tint = side === "other" ? stageColor(c, stage) : sideColor(c, side);
  const rr = patternRewardRisk(hit);
  const window =
    hit.start || hit.end ? `${formatDay(hit.start)} – ${formatDay(hit.end)}` : null;

  return (
    <Card stripe={tint} level={2} style={{ paddingLeft: Spacing.md + 4 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`View ${hit.symbol} ${hit.pattern} chart`}
        onPress={() => onOpenChart(hit)}
        style={{ padding: Spacing.md, paddingBottom: Spacing.sm }}
      >
        <View style={styles.head}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <Text style={{ color: c.text, fontSize: 17, fontWeight: "800", letterSpacing: -0.3 }}>
                {hit.symbol}
              </Text>
              <Badge text={side === "other" ? String(hit.direction) : sideLabel(side).toUpperCase()} color={sideColor(c, side)} small />
              <Badge text={stage === "other" ? String(hit.stage) : stageLabel(stage).toUpperCase()} color={stageColor(c, stage)} small />
            </View>
            <Text style={{ color: c.soft, fontSize: 12, fontWeight: "600", marginTop: 4 }}>
              {hit.pattern}
            </Text>
            {window ? (
              <Text style={{ color: c.dim, fontSize: 10, marginTop: 2 }}>{window}</Text>
            ) : null}
          </View>

          <View style={{ alignItems: "flex-end" }}>
            <Text style={{ color: tint, fontSize: 22, fontWeight: "800", ...Type.numeric }}>
              {qualityText(hit.quality)}
            </Text>
            <Text style={{ color: c.dim, fontSize: 8.5, letterSpacing: 0.6 }}>QUALITY</Text>
          </View>
        </View>

        <View style={[styles.levels, { borderTopColor: hairline(c, isDark) }]}>
          <Level label="Last" value={px(hit.last_close)} color={c.text} />
          <Level label="Neckline" value={px(hit.neckline)} color={c.text} />
          <Level label="Target" value={px(hit.target)} color={c.green} />
        </View>
        <View style={[styles.levels, { borderTopColor: "transparent", marginTop: Spacing.sm, paddingTop: 0 }]}>
          <Level label="Invalidation" value={px(hit.invalidation)} color={c.red} />
          <Level label="R:R" value={formatRr(rr)} color={rrColor(c, rr)} />
          <Level label="Breakout" value={formatDay(hit.breakout_date)} color={c.text} />
        </View>

        {hit.notes ? (
          <View style={{ flexDirection: "row", gap: 6, marginTop: Spacing.sm, alignItems: "flex-start" }}>
            <Ionicons name="sparkles" size={11} color={tint} style={{ marginTop: 1.5 }} />
            <Text style={{ color: c.soft, fontSize: 11, flex: 1, lineHeight: 16 }} numberOfLines={3}>
              {hit.notes}
            </Text>
          </View>
        ) : null}

        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: Spacing.sm }}>
          <Text style={{ color: c.dim, fontSize: 10, fontWeight: "600" }}>View chart</Text>
          <Ionicons name="chevron-forward" size={11} color={c.dim} />
        </View>
      </Pressable>

      <View style={{ paddingHorizontal: Spacing.md, paddingBottom: Spacing.md }}>
        <OpenTradingViewButton
          symbol={hit.symbol}
          interval={patternChartInterval(hit.timeframe)}
          style={{ marginTop: Spacing.xs }}
        />
      </View>
    </Card>
  );
}

function Disclaimer() {
  const c = useColors();
  const isDark = useIsDark();
  return (
    <LinearGradient
      colors={tintGradient(c.dim, isDark)}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ borderRadius: Radius.md, padding: Spacing.md }}
    >
      <Text style={{ color: c.dim, fontSize: 10, lineHeight: 15 }}>
        Geometric pattern scanner, not backtested. Check the live chart.
      </Text>
    </LinearGradient>
  );
}

export function PatternsPanel({
  onRefreshChange,
  timeframe,
}: {
  onRefreshChange?: (next: PatternsRefresh | null) => void;
  timeframe?: ScanTf;
}) {
  const c = useColors();
  const [localTf, setLocalTf] = useState<ScanTf>("15m");
  const tf = timeframe ?? localTf;
  const { data, isLoading, isRefetching, error, refetch } = usePatterns(tf);
  const [stage, setStage] = useState<StageFilter>("retest");
  const [side, setSide] = useState<SideFilter>("all");
  const [chartHit, setChartHit] = useState<PatternHit | null>(null);

  useEffect(() => {
    onRefreshChange?.({ refreshing: isRefetching, onRefresh: () => void refetch() });
  }, [isRefetching, refetch, onRefreshChange]);

  useEffect(() => {
    return () => onRefreshChange?.(null);
  }, [onRefreshChange]);

  const hits = data?.hits;

  const scanStages = useMemo(() => {
    const all = hits ?? [];
    return {
      retest: all.filter((h) => normStage(String(h.stage)) === "retest").length,
      breakout: all.filter((h) => normStage(String(h.stage)) === "breakout").length,
      forming: all.filter((h) => normStage(String(h.stage)) === "forming").length,
    };
  }, [hits]);

  const visible = useMemo(() => {
    return (hits ?? [])
      .filter((h) => stage === "all" || normStage(String(h.stage)) === stage)
      .filter((h) => side === "all" || normSide(String(h.direction)) === side)
      .slice()
      .sort(byQuality);
  }, [hits, stage, side]);

  const stageCounts = useMemo(() => {
    const inSide = (hits ?? []).filter((h) => side === "all" || normSide(String(h.direction)) === side);
    return {
      retest: inSide.filter((h) => normStage(String(h.stage)) === "retest").length,
      breakout: inSide.filter((h) => normStage(String(h.stage)) === "breakout").length,
      forming: inSide.filter((h) => normStage(String(h.stage)) === "forming").length,
      all: inSide.length,
    };
  }, [hits, side]);

  const sideCounts = useMemo(() => {
    const inStage = (hits ?? []).filter((h) => stage === "all" || normStage(String(h.stage)) === stage);
    return {
      all: inStage.length,
      long: inStage.filter((h) => normSide(String(h.direction)) === "long").length,
      short: inStage.filter((h) => normSide(String(h.direction)) === "short").length,
    };
  }, [hits, stage]);

  const generated = formatGeneratedIst(data?.generated);
  const asof = data?.asof ? formatDay(data.asof) : null;
  const missing = error instanceof ApiError && error.status === 404;
  const hitCount = data ? (data.n_hits ?? hits?.length ?? 0) : null;

  return (
    <View style={{ gap: Spacing.md }}>
      <Hero
        eyebrow={asof ? `Patterns · ${asof}` : "Patterns"}
        title="Chart patterns"
        accentWord={hitCount != null ? `${hitCount} hits` : undefined}
        tone={c.accent}
        subtitle={
          data?.source === "dashboard"
            ? "Neckline, target and invalidation from the daily scan. The live board was unreachable."
            : `Neckline, target and invalidation from the ${tf === "15m" ? "15-minute" : tf === "1h" ? "1-hour" : "daily"} F&O scan, ranked by quality.`
        }
        stats={
          data
            ? [
                { label: "Retest", value: String(scanStages.retest), color: c.accent },
                { label: "Breakout", value: String(scanStages.breakout), color: c.green },
                { label: "Forming", value: String(scanStages.forming), color: c.amber },
              ]
            : undefined
        }
      />

      {data?.session_in_progress ? (
        <Card tint={c.amber} style={{ padding: Spacing.md }}>
          <Text style={{ color: c.amber, fontSize: 11, lineHeight: 16 }}>
            Session in progress — last close is the live session, not the settled day.
          </Text>
        </Card>
      ) : null}

      {data ? (
        <Text style={{ color: c.soft, fontSize: 11, lineHeight: 16 }}>
          {asof ? `As of ${asof}` : "As of —"}
          {generated ? ` · generated ${generated}` : ""}
          {data.universe != null ? ` · ${data.universe} names` : ""}
        </Text>
      ) : null}

      <FadingScrollRow background={c.bg}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.sm }}>
            {timeframe == null ? (
              <Segmented<ScanTf>
                value={tf}
                onChange={setLocalTf}
                options={[
                  { value: "15m", label: "15m" },
                  { value: "1h", label: "1h" },
                  { value: "1d", label: "1D" },
                ]}
              />
            ) : null}
            <Segmented<StageFilter>
              value={stage}
              onChange={setStage}
              options={STAGE_ORDER.map((value) => ({
                value,
                label: `${stageLabel(value)} ${stageCounts[value]}`,
              }))}
            />
            <Segmented<SideFilter>
              value={side}
              onChange={setSide}
              options={SIDE_ORDER.map((value) => ({
                value,
                label: `${sideLabel(value)} ${sideCounts[value]}`,
              }))}
            />
          </View>
      </FadingScrollRow>

      {isLoading && !data ? (
        <SkeletonScreen />
      ) : missing ? (
        <EmptyState
          emoji="📐"
          title="No pattern scan yet"
          hint="The daily scanner isn't available from this server. Pull to refresh once it is."
        />
      ) : error ? (
        <ErrorState message={(error as Error).message} onRetry={() => void refetch()} />
      ) : visible.length ? (
        <View style={{ gap: Spacing.sm }}>
          <SectionHeader
            icon="pulse"
            tint={c.accent}
            title={stage === "all" && side === "all" ? `${visible.length} patterns` : `${visible.length} shown`}
            right={<Text style={{ color: c.dim, fontSize: 10 }}>by quality</Text>}
          />
          {visible.map((hit, i) => (
            <PatternCard
              key={`${hit.symbol}-${hit.pattern}-${hit.stage}-${hit.start ?? ""}-${i}`}
              hit={hit}
              onOpenChart={setChartHit}
            />
          ))}
        </View>
      ) : (
        <EmptyState
          emoji="📐"
          title={(hits?.length ?? 0) > 0 ? "Nothing in this filter" : "No patterns in the latest scan"}
          hint={
            data?.reason
              ? data.reason
              : (hits?.length ?? 0) > 0
                ? "Try another stage or side."
                : "Pull to refresh after the next scan."
          }
        />
      )}

      {missing ? (
        <Button label="Try again" variant="ghost" onPress={() => void refetch()} />
      ) : null}

      <Disclaimer />

      <PatternChartModal
        hit={chartHit}
        asof={data?.asof ?? null}
        visible={chartHit != null}
        onClose={() => setChartHit(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.sm },
  levels: {
    flexDirection: "row",
    gap: Spacing.xs,
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
