import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Badge, Card } from "@/components/ui";
import { ObZoneStrip } from "@/components/visuals";
import {
  ACTION_STATE_LABEL,
  NO_NEW_ENTRIES,
  PAPER_NOTE,
  ZONES_FORMING,
  entriesAreClosed,
  groupActions,
  ideasAreForming,
  isPaperTest,
  normalizeActions,
  type ActionRow,
  type ActionState,
  type ActionsPayload,
} from "@/lib/actions";
import { num } from "@/lib/format";
import { signalSideLabel } from "@/lib/signals";
import { Spacing, Type, useColors, type AppColors } from "@/lib/theme";

function stateColor(c: AppColors, state: ActionState): string {
  if (state === "ENTER" || state === "IN_TRADE") return c.green;
  if (state === "WATCH" || state === "CONFIRMING") return c.amber;
  if (state === "AVOID") return c.red;
  return c.dim;
}

function rangeLabel(top: number, bottom: number): string {
  return `${num(bottom, 2)}–${num(top, 2)}`;
}

function ActionCard({ row, onOpen }: { row: ActionRow; onOpen: (symbol: string) => void }) {
  const c = useColors();
  const long = row.side !== "short";
  const sideColor = long ? c.green : c.red;
  const chip = stateColor(c, row.state);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${row.symbol}`}
      onPress={() => onOpen(row.symbol)}
      style={{ marginTop: Spacing.sm }}
    >
      <Card stripe={sideColor} radius={10} style={{ padding: Spacing.md, paddingLeft: Spacing.md + 6 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: c.text, fontSize: 16, fontWeight: "800" }} numberOfLines={1}>
              {row.symbol}
            </Text>
            <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
              <Badge text={signalSideLabel(long ? "bullish" : "bearish")} color={sideColor} small />
              <Badge text={ACTION_STATE_LABEL[row.state]} color={chip} small />
            </View>
          </View>
          {row.ltp != null ? (
            <Text style={{ color: c.text, fontSize: 15, fontWeight: "800", ...Type.numeric }}>{num(row.ltp, 2)}</Text>
          ) : null}
        </View>
        {row.reason ? (
          <Text style={{ color: c.soft, fontSize: 13, lineHeight: 18, marginTop: 8 }} numberOfLines={3}>
            {row.reason}
          </Text>
        ) : null}
        {row.plan ? (
          <View style={{ flexDirection: "row", marginTop: 12, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 10 }}>
            <Level label="Entry" value={num(row.plan.entry, 2)} />
            <View style={{ width: 1, backgroundColor: c.border, marginHorizontal: 8 }} />
            <Level label="Stop" value={num(row.plan.stop, 2)} />
            <View style={{ width: 1, backgroundColor: c.border, marginHorizontal: 8 }} />
            <Level label="Target" value={num(row.plan.target, 2)} />
            <View style={{ width: 1, backgroundColor: c.border, marginHorizontal: 8 }} />
            <Level label="R:R" value={row.plan.rr.toFixed(2)} />
          </View>
        ) : null}
        {row.plan?.valid_until || row.distance_to_entry_pct != null ? (
          <Text style={{ color: c.dim, fontSize: 11, marginTop: 8 }}>
            {[
              row.plan?.valid_until ? `Until ${row.plan.valid_until}` : null,
              row.distance_to_entry_pct != null ? `${Math.abs(row.distance_to_entry_pct).toFixed(1)}% to entry` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        ) : null}
        {row.pullback_zone ? (
          <View style={{ marginTop: 10 }}>
            <ObZoneStrip
              low={row.pullback_zone.bottom}
              high={row.pullback_zone.top}
              ltp={row.ltp}
              side={long ? "BUY" : "SELL"}
            />
          </View>
        ) : null}
        {row.deep_zone ? (
          <Text style={{ color: c.dim, fontSize: 11, lineHeight: 16, marginTop: 6, ...Type.numeric }}>
            Deep zone {rangeLabel(row.deep_zone.top, row.deep_zone.bottom)}
            {row.ltp != null ? ` · LTP ${num(row.ltp, 2)}` : ""}
          </Text>
        ) : null}
      </Card>
    </Pressable>
  );
}

function PaperMark({ on }: { on: boolean }) {
  const c = useColors();
  if (!on) return null;
  return (
    <View style={{ marginTop: Spacing.md }}>
      <Badge text="On test" color={c.amber} small />
      <Text style={{ color: c.soft, fontSize: 12, lineHeight: 16, marginTop: 6 }}>{PAPER_NOTE}</Text>
    </View>
  );
}

function Level({ label, value }: { label: string; value: string }) {
  const c = useColors();
  return (
    <View style={{ minWidth: 72 }}>
      <Text style={{ color: c.dim, fontSize: 9, fontWeight: "700", letterSpacing: 0.3 }}>{label.toUpperCase()}</Text>
      <Text style={{ color: c.text, fontSize: 13, fontWeight: "800", marginTop: 2, ...Type.numeric }}>{value}</Text>
    </View>
  );
}

export function ActionBoard({
  payload,
  onOpen,
}: {
  payload: ActionsPayload | undefined;
  onOpen: (symbol: string) => void;
}) {
  const c = useColors();
  const [openFold, setOpenFold] = useState<Partial<Record<ActionState, boolean>>>({});
  const clock = payload?.updated_at ?? null;
  const onTest = isPaperTest(payload);
  if (ideasAreForming(clock)) {
    return (
      <View>
        <PaperMark on={onTest} />
        <Card style={{ marginTop: Spacing.md, padding: Spacing.md }}>
          <Text style={{ color: c.text, fontSize: 15, fontWeight: "800" }}>{ZONES_FORMING}</Text>
        </Card>
      </View>
    );
  }
  const closed = entriesAreClosed(clock);
  if (!payload) {
    if (!closed) return null;
    return (
      <View>
        <PaperMark on={onTest} />
        <Card style={{ marginTop: Spacing.md, padding: Spacing.md }}>
          <Text style={{ color: c.text, fontSize: 15, fontWeight: "800" }}>{NO_NEW_ENTRIES}</Text>
        </Card>
      </View>
    );
  }
  const groups = groupActions(normalizeActions(payload));
  return (
    <View>
      <PaperMark on={onTest} />
      {closed ? (
        <Card style={{ marginTop: Spacing.md, padding: Spacing.md }}>
          <Text style={{ color: c.text, fontSize: 15, fontWeight: "800" }}>{NO_NEW_ENTRIES}</Text>
        </Card>
      ) : null}
      {!groups.length && !closed ? (
        <Text style={{ color: c.soft, fontSize: 13, lineHeight: 18, marginTop: Spacing.md }}>
          Nothing to do right now.
        </Text>
      ) : null}
      <View style={{ marginTop: closed ? 0 : Spacing.sm }}>
      {groups.map((group) => {
        const folded = group.folded && !openFold[group.state];
        return (
          <View key={group.state} style={{ marginTop: Spacing.sm }}>
            {group.folded ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${group.title}, ${group.rows.length}`}
                onPress={() => setOpenFold((prev) => ({ ...prev, [group.state]: !prev[group.state] }))}
                style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6 }}
              >
                <Ionicons name={folded ? "chevron-forward" : "chevron-down"} size={14} color={c.dim} />
                <Text style={{ color: c.text, fontSize: 14, fontWeight: "800" }}>{group.title}</Text>
                <Text style={{ color: c.dim, fontSize: 12, fontWeight: "700" }}>{group.rows.length}</Text>
              </Pressable>
            ) : (
              <Text style={{ color: c.dim, fontSize: 12, fontWeight: "800", letterSpacing: 0.4, marginTop: Spacing.sm }}>
                {group.title.toUpperCase()}
              </Text>
            )}
            {folded ? null : group.rows.map((row) => <ActionCard key={`${row.symbol}-${row.side}`} row={row} onOpen={onOpen} />)}
          </View>
        );
      })}
      </View>
    </View>
  );
}
