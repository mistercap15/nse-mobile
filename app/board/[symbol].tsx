import React from "react";
import { ScrollView } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { SymbolDetail } from "@/components/liveboard/SymbolDetail";
import { Spacing, useColors } from "@/lib/theme";

export default function BoardSymbolScreen() {
  const c = useColors();
  const params = useLocalSearchParams<{ symbol: string }>();
  const raw = params.symbol;
  const sym = (Array.isArray(raw) ? raw[0] : raw ?? "").toUpperCase();

  return (
    <>
      <Stack.Screen options={{ title: sym || "Live Board" }} />
      <ScrollView
        style={{ backgroundColor: c.bg }}
        contentContainerStyle={{ padding: Spacing.md, paddingBottom: Spacing.xxl }}
      >
        {sym ? <SymbolDetail symbol={sym} /> : null}
      </ScrollView>
    </>
  );
}
