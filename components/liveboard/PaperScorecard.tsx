import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Badge, Card } from "@/components/ui";
import { WinRateRing } from "@/components/visuals";
import { paperProgress, paperR, paperWinRatePct, type PaperTestPayload } from "@/lib/papertest";
import { pct } from "@/lib/format";
import { Spacing, Type, useColors } from "@/lib/theme";

function Stat({ label, value }: { label: string; value: string }) {
  const c = useColors();
  return (
    <View style={{ minWidth: 72 }}>
      <Text style={{ color: c.dim, fontSize: 9, fontWeight: "700", letterSpacing: 0.3 }}>{label.toUpperCase()}</Text>
      <Text style={{ color: c.text, fontSize: 13, fontWeight: "800", marginTop: 2, ...Type.numeric }}>{value}</Text>
    </View>
  );
}

/** Compact paper-test record. Hidden when the server has not published one. */
export function PaperScorecard({
  payload,
  startOpen = false,
}: {
  payload: PaperTestPayload | null | undefined;
  startOpen?: boolean;
}) {
  const c = useColors();
  const [open, setOpen] = useState(startOpen);
  if (!payload) return null;
  const totals = payload.totals;
  const rate = paperWinRatePct(totals.win_rate);
  const days = payload.days;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={open ? "Hide paper test days" : "Show paper test days"}
      onPress={() => setOpen((prev) => !prev)}
      style={{ marginTop: Spacing.md }}
    >
      <Card style={{ padding: Spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={{ color: c.text, fontSize: 14, fontWeight: "800", flex: 1 }}>Paper test</Text>
          <Text style={{ color: c.dim, fontSize: 11, fontWeight: "700" }}>{open ? "Hide days" : "Days"}</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14, marginTop: 10 }}>
          <WinRateRing pct={rate} color={c.bullBright} size={52} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: c.text, fontSize: 16, fontWeight: "800", ...Type.numeric }}>
              {paperProgress(totals.fills, payload.target_trades)}
            </Text>
            {payload.rule_version ? (
              <Text style={{ color: c.dim, fontSize: 11, fontWeight: "700", marginTop: 2 }}>{payload.rule_version}</Text>
            ) : null}
            <Text style={{ color: c.soft, fontSize: 12, marginTop: 4, ...Type.numeric }}>
              {totals.wins} wins · {totals.losses} losses · {paperR(totals.net_r)}
            </Text>
          </View>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 10 }}>
          <Stat label="Wins" value={String(totals.wins)} />
          <Stat label="Losses" value={String(totals.losses)} />
          <Stat label="Net R" value={paperR(totals.net_r)} />
          <Stat label="After costs" value={paperR(totals.net_r_after_costs)} />
          <Stat label="Win rate" value={rate == null ? "—" : pct(rate, 0)} />
        </View>
        {open ? (
          <View style={{ marginTop: Spacing.sm }}>
            {days.length === 0 ? (
              <Text style={{ color: c.soft, fontSize: 12, marginTop: 6 }}>No sessions yet.</Text>
            ) : (
              days.map((day) => (
                <View
                  key={day.date}
                  style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 36, marginTop: 4 }}
                >
                  <Text style={{ color: c.text, fontSize: 12, fontWeight: "700", width: 88 }}>{day.date}</Text>
                  <Text style={{ color: c.soft, fontSize: 12, flex: 1, ...Type.numeric }}>
                    {`${day.fills} fills · ${day.wins}W ${day.losses}L · ${paperR(day.net_r)}`}
                  </Text>
                  {day.backfilled ? <Badge text="Backfilled" color={c.dim} small /> : null}
                </View>
              ))
            )}
          </View>
        ) : null}
      </Card>
    </Pressable>
  );
}
