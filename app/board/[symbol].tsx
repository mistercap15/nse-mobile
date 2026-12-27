import React, { useEffect, useState } from "react";
import { ActivityIndicator, InteractionManager, ScrollView, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { SymbolDetail } from "@/components/liveboard/SymbolDetail";
import { Spacing, useColors } from "@/lib/theme";

export default function BoardSymbolScreen() {
  const c = useColors();
  const params = useLocalSearchParams<{ symbol: string }>();
  const raw = params.symbol;
  const sym = (Array.isArray(raw) ? raw[0] : raw ?? "").toUpperCase();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => setReady(true));
    return () => task.cancel();
  }, []);

  return (
    <>
      <Stack.Screen options={{ title: sym || "Live Board" }} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        style={{ backgroundColor: c.bg }}
        contentContainerStyle={{ padding: Spacing.md, paddingBottom: Spacing.xxl }}
      >
        {ready && sym ? (
          <SymbolDetail symbol={sym} />
        ) : (
          <View style={{ minHeight: 220, alignItems: "center", justifyContent: "center" }}>
            <ActivityIndicator color={c.accent} />
          </View>
        )}
      </ScrollView>
    </>
  );
}
