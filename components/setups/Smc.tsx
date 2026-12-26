import React, { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { OpenTradingViewButton } from "@/components/OpenTradingViewButton";
import { Badge, Card, EmptyState, ErrorState, FadingScrollRow, Label, Segmented, SkeletonScreen } from "@/components/ui";
import { RiskRewardBar } from "@/components/visuals";
import { useSmcSetups, type ScanTf } from "@/lib/queries";
import { DASH, num, pct, rupees, rupeesCompact } from "@/lib/format";
import { Spacing, Type, hairline, useColors, useIsDark, type AppColors } from "@/lib/theme";
import { tradingViewInterval } from "@/lib/tradingview";
import type { SmcSetup, SmcStatus } from "@/lib/types";

export type SmcRefresh = { refreshing: boolean; onRefresh: () => void };

// ─────────────────────────────────────────────────────────────────────────────
// SMC long setups. Presentation only — every number comes from /api/smc.
// ─────────────────────────────────────────────────────────────────────────────

type Filter = "ready" | "watch" | "active" | "closed" | "all";

const TIMEFRAMES: { value: ScanTf; label: string }[] = [
  { value: "15m", label: "15m" },
  { value: "1h", label: "1h" },
  { value: "1d", label: "1D" },
];

const CLOSED: SmcStatus[] = ["stopped", "target_hit", "invalidated"];

function statusColor(c: AppColors, status: SmcStatus): string {
  switch (status) {
    case "ready":
      return c.green;
    case "watch":
      return c.amber;
    case "triggered":
      return c.accent;
    case "target_hit":
      return c.green;
    case "stopped":
    case "invalidated":
      return c.red;
    default:
      return c.dim;
  }
}

function px(n: unknown): string {
  if (typeof n !== "number" || !Number.isFinite(n)) return DASH;
  return rupees(n, n >= 1000 ? 1 : 2);
}

function rr(n: unknown): string {
  if (typeof n !== "number" || !Number.isFinite(n)) return DASH;
  return `${n.toFixed(2)}R`;
}

function formatIst(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  const s = new Date(t).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return `${s} IST`;
}

function matches(filter: Filter, s: SmcSetup): boolean {
  if (filter === "all") return true;
  if (filter === "active") return s.status === "triggered";
  if (filter === "closed") return CLOSED.includes(s.status);
  return s.status === filter;
}

function Level({
  label,
  value,
  sub,
  color,
}: {
  label: string;
  value: string;
  sub?: string;
  color: string;
}) {
  const c = useColors();
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={{ color: c.dim, fontSize: 9, letterSpacing: 0.5, fontWeight: "600" }}>{label}</Text>
      <Text style={{ color, fontSize: 13, fontWeight: "700", marginTop: 2, ...Type.numeric }} numberOfLines={1}>
        {value}
      </Text>
      {sub ? (
        <Text style={{ color: c.dim, fontSize: 9.5, marginTop: 1 }} numberOfLines={1}>
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

function SetupCard({ setup }: { setup: SmcSetup }) {
  const c = useColors();
  const isDark = useIsDark();
  const [open, setOpen] = useState(false);
  const tint = setup.side === "short" ? c.bearBright : c.bullBright;
  const statusTint = statusColor(c, setup.status);
  const zone =
    setup.zone_low != null && setup.zone_high != null
      ? `${px(setup.zone_low)}–${px(setup.zone_high)}`
      : DASH;

  return (
    <Card stripe={tint} level={2} style={{ paddingLeft: Spacing.md + 4 }}>
      <Pressable onPress={() => setOpen((o) => !o)} style={{ padding: Spacing.md }}>
        <View style={styles.head}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <Text style={{ color: c.text, fontSize: 17, fontWeight: "800", letterSpacing: -0.3 }}>
                {setup.symbol}
              </Text>
              <Badge text={setup.status_label} color={statusTint} small />
              {setup.zone_type ? <Badge text={setup.zone_type} color={c.purple} small /> : null}
              {setup.counter_edge ? <Badge text="Counter-edge" color={c.amber} small /> : null}
            </View>
            <Text numberOfLines={1} style={{ color: c.dim, fontSize: 10, marginTop: 3 }}>
              {setup.side === "short" ? "Sell" : "Buy"} {zone}
              {setup.trigger != null ? `  ·  trigger ${px(setup.trigger)}` : ""}
            </Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={{ color: c.accent, fontSize: 18, fontWeight: "800", ...Type.numeric }}>
              {rr(setup.rr_t1)}
            </Text>
            <Text style={{ color: c.dim, fontSize: 8.5, letterSpacing: 0.6 }}>TO T1</Text>
          </View>
        </View>

        <View style={{ marginTop: Spacing.sm }}>
          <RiskRewardBar
            sl={setup.stop}
            entry={setup.trigger ?? setup.zone_high ?? setup.close}
            t1={setup.t1}
            t2={setup.t2}
            rr={rr(setup.rr_t1)}
            side={setup.side === "short" ? "SHORT" : "LONG"}
          />
        </View>
        <View style={[styles.levels, { borderTopColor: hairline(c, isDark) }]}>
          <Level
            label="Stop"
            value={px(setup.stop)}
            sub={setup.risk_pct != null ? pct(-Math.abs(setup.risk_pct), 1, false) : undefined}
            color={c.red}
          />
          <Level
            label="T1"
            value={px(setup.t1)}
            sub={setup.t1_basis ? String(setup.t1_basis) : undefined}
            color={c.green}
          />
          <Level label="T2" value={px(setup.t2)} sub={rr(setup.rr_t2)} color={c.green} />
          <Level
            label="Risk / lot"
            value={setup.risk_per_lot != null ? rupeesCompact(setup.risk_per_lot) : DASH}
            sub={setup.lot != null ? `lot ${num(setup.lot)}` : undefined}
            color={c.text}
          />
        </View>

        {setup.why?.[0] ? (
          <View style={{ flexDirection: "row", gap: 6, marginTop: Spacing.sm, alignItems: "flex-start" }}>
            <Ionicons name="sparkles" size={11} color={tint} style={{ marginTop: 1.5 }} />
            <Text style={{ color: c.soft, fontSize: 11, flex: 1, lineHeight: 16 }}>{setup.why[0]}</Text>
          </View>
        ) : null}

        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: Spacing.sm }}>
          <Text style={{ color: c.dim, fontSize: 10, fontWeight: "600" }}>
            {open ? "Hide details" : "Why, plan and chart"}
          </Text>
          <Ionicons name={open ? "chevron-up" : "chevron-down"} size={11} color={c.dim} />
        </View>
      </Pressable>

      {open ? (
        <View style={[styles.expanded, { borderTopColor: hairline(c, isDark) }]}>
          <Label style={{ fontSize: 9.5 }}>Why this trade</Label>
          <View style={{ gap: 6, marginTop: Spacing.sm }}>
            {(setup.why ?? []).map((line, i) => (
              <View key={i} style={{ flexDirection: "row", gap: 7 }}>
                <Text style={{ color: c.dim, fontSize: 11 }}>•</Text>
                <Text style={{ color: c.soft, fontSize: 12, flex: 1, lineHeight: 17 }}>{line}</Text>
              </View>
            ))}
          </View>

          <View style={[styles.meta, { borderTopColor: hairline(c, isDark) }]}>
            <Text style={{ color: c.soft, fontSize: 11, lineHeight: 16 }}>
              {setup.swing_trend ? `Swing ${setup.swing_trend}` : ""}
              {setup.internal_trend ? ` · Internal ${setup.internal_trend}` : ""}
              {setup.pd_zone ? ` · ${setup.pd_zone}` : ""}
            </Text>
            {setup.h1?.ok != null ? (
              <Text style={{ color: setup.h1.ok ? c.green : c.dim, fontSize: 11, marginTop: 4 }}>
                1h confirm {setup.h1.ok ? "yes" : "not yet"}
                {setup.h1.events?.length ? ` · ${setup.h1.events.join(", ")}` : ""}
              </Text>
            ) : null}
            {setup.lot != null && setup.risk_per_lot != null ? (
              <Text style={{ color: c.dim, fontSize: 11, marginTop: 4 }}>
                Lot {num(setup.lot)} · {rupees(setup.risk_per_lot)} risk per lot
              </Text>
            ) : null}
            {setup.close != null ? (
              <Text style={{ color: c.dim, fontSize: 11, marginTop: 4 }}>Last close {px(setup.close)}</Text>
            ) : null}
          </View>

          <OpenTradingViewButton
            symbol={setup.symbol}
            interval={tradingViewInterval(setup.timeframe)}
            webUrl={setup.chart_url}
          />
        </View>
      ) : null}
    </Card>
  );
}

export function SmcPanel({
  onRefreshChange,
  timeframe,
}: {
  onRefreshChange?: (next: SmcRefresh | null) => void;
  timeframe?: ScanTf;
}) {
  const c = useColors();
  const [localTf, setLocalTf] = useState<ScanTf>("15m");
  const tf = timeframe ?? localTf;
  const { data, isLoading, isRefetching, error, refetch } = useSmcSetups(tf);
  const [filter, setFilter] = useState<Filter>("ready");

  useEffect(() => {
    onRefreshChange?.({ refreshing: isRefetching, onRefresh: () => void refetch() });
  }, [isRefetching, refetch, onRefreshChange]);

  useEffect(() => {
    return () => onRefreshChange?.(null);
  }, [onRefreshChange]);

  const visible = useMemo(
    () => (data?.setups ?? []).filter((s) => matches(filter, s)),
    [data?.setups, filter],
  );
  const counts = data?.counts;
  const generated = formatIst(data?.generated);
  const asof = data?.asof
    ? data.asof.includes("T")
      ? formatIst(data.asof)
      : new Date(data.asof + "T00:00:00+05:30").toLocaleDateString("en-IN", {
          timeZone: "Asia/Kolkata",
          day: "numeric",
          month: "short",
        })
    : null;
  const stale = data?.stale ?? false;
  const fallback = data?.source === "dashboard";

  return (
    <View style={{ gap: Spacing.md }}>
      <View>
        <Text style={{ color: stale ? c.amber : c.soft, fontSize: 11, lineHeight: 16, fontWeight: stale ? "700" : "500" }}>
          {generated
            ? stale
              ? `Updated ${generated} · may be stale`
              : `Updated ${generated}`
            : "Waiting for the first scan"}
          {asof ? ` · as of ${asof}` : ""}
          {fallback ? " · daily scan, live board unreachable" : ` · ${tf}`}
        </Text>
        {counts ? (
          <Text style={{ color: c.dim, fontSize: 11, marginTop: 4 }}>
            {counts.ready} ready · {counts.watch} watch · {counts.active} active · {counts.closed} closed
          </Text>
        ) : null}
      </View>

      <FadingScrollRow background={c.bg}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.sm }}>
          {timeframe == null ? (
            <Segmented<ScanTf> value={tf} onChange={setLocalTf} options={TIMEFRAMES} />
          ) : null}
          <Segmented<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: "ready", label: "Ready" },
              { value: "watch", label: "Watch" },
              { value: "active", label: "Active" },
              { value: "closed", label: "Closed" },
              { value: "all", label: "All" },
            ]}
          />
        </View>
      </FadingScrollRow>

      {isLoading && !data ? (
        <SkeletonScreen />
      ) : error ? (
        <ErrorState message={(error as Error).message} onRetry={refetch} />
      ) : visible.length ? (
        visible.map((s) => <SetupCard key={s.id} setup={s} />)
      ) : (
        <EmptyState
          emoji="📉"
          title={
            filter === "ready"
              ? "No ready buys right now"
              : filter === "watch"
                ? "Nothing on the watch list"
                : filter === "active"
                  ? "No triggered trades"
                  : filter === "closed"
                    ? "No closed setups yet"
                    : "No SMC setups yet"
          }
          hint={
            data?.reason
              ? data.reason
              : filter === "ready" && (counts?.watch ?? 0) > 0
                ? "Switch to Watch to see names approaching their buy zone."
                : "Pull down to refresh after the next scan."
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  levels: {
    flexDirection: "row",
    gap: 8,
    marginTop: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  expanded: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  meta: {
    marginTop: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
