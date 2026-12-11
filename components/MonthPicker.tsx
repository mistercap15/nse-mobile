import React from "react";
import { Pressable, Text, View } from "react-native";
import { FadingScrollRow } from "@/components/ui";
import { Radius, Spacing, useColors } from "@/lib/theme";
import { MONTHS, currentMonthIST } from "@/lib/format";

// Horizontal month strip. The current IST month is marked so the user can tell
// "this month" from whichever one they're browsing.
export function MonthPicker({
  value,
  onChange,
}: {
  value: number;
  onChange: (m: number) => void;
}) {
  const c = useColors();
  const now = currentMonthIST();

  return (
    <FadingScrollRow background={c.bg}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 2, paddingRight: Spacing.md }}>
      {MONTHS.map((m, i) => {
        const month = i + 1;
        const active = month === value;
        return (
          <Pressable
            key={m}
            onPress={() => onChange(month)}
            style={{
              paddingVertical: 7,
              paddingHorizontal: 13,
              borderRadius: Radius.sm,
              borderWidth: 1,
              borderColor: active ? c.brand : c.border,
              backgroundColor: active ? c.brand : c.card,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Text style={{ color: active ? c.onBrand : c.soft, fontSize: 12, fontWeight: "700" }}>
                {m}
              </Text>
              {month === now ? (
                <View
                  style={{
                    width: 4,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: active ? c.onBrand : c.accent,
                  }}
                />
              ) : null}
            </View>
          </Pressable>
        );
      })}
      </View>
    </FadingScrollRow>
  );
}
