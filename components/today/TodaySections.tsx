import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import Animated, { FadeInDown, LinearTransition } from "react-native-reanimated";
import { Badge, Card, Skeleton } from "@/components/ui";
import { ACTION_STATE_LABEL, ZONES_FORMING } from "@/lib/actions";
import { pct } from "@/lib/format";
import { paperProgress } from "@/lib/papertest";
import { paperFraction, type TodayAction, type TodaySetup } from "@/lib/today";
import { Radius, Spacing, Type, hairline, useColors, useIsDark, useReducedMotion, type AppColors } from "@/lib/theme";

// Curated blocks under the hero. The whole card is the tap target, and the
// order follows the cash session: act-now first while the market is open,
// the monthly playbook first once it has closed.

type IconName = React.ComponentProps<typeof Ionicons>["name"];

export interface PlaybookRow {
  symbol: string;
  band: string;
  conviction: number | null;
  detail: string;
}

function stateColor(c: AppColors, state: string): string {
  if (state === "ENTER" || state === "IN_TRADE") return c.green;
  if (state === "WATCH" || state === "CONFIRMING") return c.amber;
  if (state === "AVOID") return c.red;
  return c.dim;
}

function bandColor(c: AppColors, band: string): string {
  if (band === "HIGH") return c.green;
  if (band === "GOOD") return c.accent;
  if (band === "FAIR") return c.amber;
  return c.dim;
}

function Section({
  title,
  icon,
  onPress,
  children,
}: {
  title: string;
  icon: IconName;
  onPress: () => void;
  children: React.ReactNode;
}) {
  const c = useColors();
  const reduced = useReducedMotion();
  return (
    <Animated.View
      layout={reduced ? undefined : LinearTransition.duration(320)}
      entering={reduced ? undefined : FadeInDown.duration(320)}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        onPress={onPress}
        style={({ pressed }) => ({ opacity: pressed ? 0.82 : 1, marginTop: Spacing.lg })}
      >
        <Card style={{ padding: Spacing.md }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View
              style={{
                width: 26,
                height: 26,
                borderRadius: Radius.sm,
                backgroundColor: c.accentBg,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name={icon} size={14} color={c.accent} />
            </View>
            <Text style={{ color: c.text, fontSize: 15, fontWeight: "800", flex: 1 }} numberOfLines={1}>
              {title}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={c.dim} />
          </View>
          {children}
        </Card>
      </Pressable>
    </Animated.View>
  );
}

function Quiet({ text }: { text: string }) {
  const c = useColors();
  return <Text style={{ color: c.soft, fontSize: 13, lineHeight: 18, marginTop: Spacing.md }}>{text}</Text>;
}

function Line({
  primary,
  secondary,
  trailing,
}: {
  primary: string;
  secondary: string;
  trailing?: React.ReactNode;
}) {
  const c = useColors();
  const isDark = useIsDark();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginTop: 8,
        paddingTop: 8,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: hairline(c, isDark),
      }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: c.text, fontSize: 13, fontWeight: "800" }} numberOfLines={1}>
          {primary}
        </Text>
        <Text style={{ color: c.soft, fontSize: 12, marginTop: 2 }} numberOfLines={1}>
          {secondary}
        </Text>
      </View>
      {trailing}
    </View>
  );
}

function actionLabel(state: string): string {
  return state in ACTION_STATE_LABEL ? ACTION_STATE_LABEL[state as keyof typeof ACTION_STATE_LABEL] : state;
}

export function ActNowSection({
  forming,
  pending,
  rows,
  onPress,
}: {
  forming: boolean;
  pending: boolean;
  rows: TodayAction[];
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Section title="Act now" icon="flash" onPress={onPress}>
      {pending ? (
        <View style={{ marginTop: Spacing.md, gap: 10 }}>
          <Skeleton height={36} />
          <Skeleton height={36} />
          <Skeleton height={36} />
        </View>
      ) : forming ? (
        <Quiet text={ZONES_FORMING} />
      ) : rows.length === 0 ? (
        <Quiet text="Nothing to act on right now." />
      ) : (
        rows.map((row) => (
          <Line
            key={row.symbol}
            primary={row.symbol}
            secondary={row.reason || actionLabel(row.state)}
            trailing={<Badge text={actionLabel(row.state)} color={stateColor(c, row.state)} small />}
          />
        ))
      )}
    </Section>
  );
}

export function SetupsSection({
  pending,
  setups,
  totalNear,
  patternsPending,
  retests,
  onPress,
}: {
  pending: boolean;
  setups: TodaySetup[];
  totalNear: number;
  patternsPending: boolean;
  retests: number | null;
  onPress: () => void;
}) {
  const c = useColors();
  const patternLine = patternsPending
    ? "Checking chart patterns…"
    : retests == null
      ? "Chart patterns are unavailable."
      : retests === 0
        ? "No chart patterns at retest."
        : retests === 1
          ? "1 chart pattern at retest"
          : `${retests} chart patterns at retest`;
  return (
    <Section title="Setups near a zone" icon="locate" onPress={onPress}>
      {pending ? (
        <View style={{ marginTop: Spacing.md, gap: 10 }}>
          <Skeleton height={36} />
          <Skeleton height={36} />
        </View>
      ) : setups.length === 0 ? (
        <Quiet text="No setups sitting on a zone." />
      ) : (
        <>
          {totalNear > setups.length ? (
            <Text style={{ color: c.dim, fontSize: 11, fontWeight: "700", marginTop: Spacing.sm }}>
              {setups.length} of {totalNear}
            </Text>
          ) : null}
          {setups.map((setup) => {
            const where = setup.in_zone ? "In zone" : setup.approaching ? "Approaching" : setup.status_label;
            const zone = setup.zone_type ? `${setup.zone_type} · ${where}` : where;
            return <Line key={setup.id || setup.symbol} primary={setup.symbol} secondary={zone} />;
          })}
        </>
      )}
      <Text style={{ color: c.dim, fontSize: 12, fontWeight: "600", marginTop: Spacing.md }}>{patternLine}</Text>
    </Section>
  );
}

export function PlaybookSection({
  pending,
  regime,
  expiry,
  rows,
  empty,
  onPress,
}: {
  pending: boolean;
  regime: string | null;
  expiry: string;
  rows: PlaybookRow[];
  empty: string | null;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Section title="Monthly playbook" icon="book" onPress={onPress}>
      <Text style={{ color: c.soft, fontSize: 12, lineHeight: 17, marginTop: Spacing.sm }}>
        {regime ? regime : "Regime unavailable"}
        {"  ·  "}
        {expiry}
      </Text>
      {pending ? (
        <View style={{ marginTop: Spacing.md, gap: 10 }}>
          <Skeleton height={32} />
          <Skeleton height={32} />
          <Skeleton height={32} />
        </View>
      ) : rows.length === 0 ? (
        <Quiet text={empty ?? "No playbook picks this month."} />
      ) : (
        rows.map((row) => (
          <Line
            key={row.symbol}
            primary={row.symbol}
            secondary={row.detail}
            trailing={
              <View style={{ alignItems: "flex-end" }}>
                <Text style={{ color: bandColor(c, row.band), fontSize: 13, fontWeight: "800", ...Type.numeric }}>
                  {row.conviction == null ? "—" : Math.round(row.conviction)}
                </Text>
                <Text style={{ color: c.dim, fontSize: 9, fontWeight: "700", marginTop: 1 }}>{row.band || "PICK"}</Text>
              </View>
            }
          />
        ))
      )}
    </Section>
  );
}

export function SessionRecapSection({
  pending,
  summary,
  breadth,
  onPress,
}: {
  pending: boolean;
  summary: string;
  breadth: string | null;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Section title="Session recap" icon="time" onPress={onPress}>
      {pending ? (
        <View style={{ marginTop: Spacing.md }}>
          <Skeleton height={16} />
        </View>
      ) : (
        <>
          <Quiet text={summary} />
          {breadth ? (
            <Text style={{ color: c.dim, fontSize: 12, fontWeight: "600", marginTop: 6 }}>{breadth}</Text>
          ) : null}
        </>
      )}
    </Section>
  );
}

export function PaperTestSection({
  pending,
  fills,
  target,
  missing,
  unavailable = false,
  onPress,
}: {
  pending: boolean;
  fills: number | null;
  target: number | null;
  missing: boolean;
  unavailable?: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  const fraction = fills != null && target != null ? paperFraction(fills, target) : 0;
  const line = unavailable
    ? "Paper test is unavailable. Pull to refresh."
    : fills != null && target != null
      ? paperProgress(fills, target)
      : "Paper test has no record yet.";
  return (
    <Section title="Paper test" icon="flask" onPress={onPress}>
      {pending ? (
        <View style={{ marginTop: Spacing.md, gap: 8 }}>
          <Skeleton height={14} width="55%" />
          <Skeleton height={4} radius={2} />
        </View>
      ) : (
        <>
            <Text style={{ color: missing || unavailable ? c.soft : c.text, fontSize: 14, fontWeight: "700", marginTop: Spacing.md, ...Type.numeric }}>
            {line}
          </Text>
          <View
            style={{
              height: 4,
              borderRadius: 2,
              backgroundColor: c.surface,
              overflow: "hidden",
              marginTop: 8,
            }}
          >
            <View
              style={{
                width: `${Math.round(fraction * 100)}%`,
                height: "100%",
                borderRadius: 2,
                backgroundColor: missing || unavailable ? c.muted : c.accent,
              }}
            />
          </View>
        </>
      )}
    </Section>
  );
}

export function AutoMcxSection({
  pending,
  mode,
  armed,
  connected,
  todayPnl,
  onPress,
}: {
  pending: boolean;
  mode: string | null;
  armed: boolean | null;
  connected: boolean;
  todayPnl: number | null;
  onPress: () => void;
}) {
  const c = useColors();
  const line = !connected
    ? "Waiting for Droplet connection"
    : `${mode ?? "PAPER"}${armed ? " · armed" : " · disarmed"}`;
  return (
    <Section title="Auto MCX" icon="diamond" onPress={onPress}>
      {pending ? (
        <View style={{ marginTop: Spacing.md }}>
          <Skeleton height={16} />
        </View>
      ) : (
        <>
          <Text style={{ color: connected ? c.text : c.amber, fontSize: 14, fontWeight: "700", marginTop: Spacing.md }}>
            {line}
          </Text>
          <Text style={{ color: c.dim, fontSize: 12, fontWeight: "600", marginTop: 6 }}>
            Gold Mini · Silver Mini · T2-B1 prior-day breakout
            {todayPnl != null ? ` · today ${todayPnl >= 0 ? "+" : ""}${Math.round(todayPnl)}` : ""}
          </Text>
        </>
      )}
    </Section>
  );
}

export function shortlistDetail(winRate: number | null | undefined, median: number | null | undefined): string {
  const wr = typeof winRate === "number" && Number.isFinite(winRate) ? `${Math.round(winRate)}% win` : null;
  const med = typeof median === "number" && Number.isFinite(median) ? pct(median) : null;
  return [wr, med].filter(Boolean).join(" · ") || "Seasonal shortlist";
}
