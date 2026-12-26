import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Badge, Card } from "@/components/ui";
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
import { Spacing, Type, useColors, type AppColors } from "@/lib/theme";

function stateColor(c: AppColors, state: ActionState): string {
  if (state === "ENTER" || state === "IN_TRADE") return c.green;
  if (state === "WATCH" || state === "CONFIRMING") return c.amber;
  if (state === "AVOID") return c.red;
  return c.dim;
}

function zoneLabel(row: ActionRow): string {
  if (row.pullback_zone) return `${num(row.pullback_zone.bottom, 2)}–${num(row.pullback_zone.top, 2)}`;
  if (row.plan) return num(row.plan.entry, 2);
  return "—";
}

function ActionCard({ row, onOpen }: { row: ActionRow; onOpen: (symbol: string) => void }) {
  const c = useColors();
  const long = row.side !== "short";
  const sideColor = long ? c.bullBright : c.bearBright;
  const chip = stateColor(c, row.state);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${row.symbol}`}
      onPress={() => onOpen(row.symbol)}
      style={{ paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: c.border }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: c.text, fontSize: 16, fontWeight: "800" }} numberOfLines={1}>
            {row.symbol}
          </Text>
          <Text style={{ color: sideColor, fontSize: 11, fontWeight: "800", marginTop: 3, letterSpacing: 0.4 }}>
            {long ? "LONG" : "SHORT"}
          </Text>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={{ color: c.text, fontSize: 15, fontWeight: "800", ...Type.numeric }}>
            {row.ltp == null ? "—" : num(row.ltp, 2)}
          </Text>
          <Text style={{ color: chip, fontSize: 11, fontWeight: "800", marginTop: 3, letterSpacing: 0.4 }}>
            {ACTION_STATE_LABEL[row.state].toUpperCase()}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", marginTop: 12 }}>
        <Level label="Zone" value={zoneLabel(row)} />
        <Level label="Stop" value={row.plan ? num(row.plan.stop, 2) : "—"} />
        <Level label="Target" value={row.plan ? num(row.plan.target, 2) : "—"} />
      </View>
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
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={{ color: c.dim, fontSize: 9, fontWeight: "700", letterSpacing: 0.4 }}>{label.toUpperCase()}</Text>
      <Text style={{ color: c.text, fontSize: 13, fontWeight: "800", marginTop: 3, ...Type.numeric }}>{value}</Text>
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
