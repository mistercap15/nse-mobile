import React from "react";
import { ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StockSearch } from "@/components/StockSearch";
import { Spacing, useColors } from "@/lib/theme";

// Header search. Same symbol lookup the Research tab used to bury in its menu.
export default function SearchScreen() {
  const c = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ padding: Spacing.md, paddingBottom: insets.bottom + Spacing.xl }}
      keyboardShouldPersistTaps="handled"
    >
      <StockSearch onSelect={(symbol) => router.push(`/stock/${symbol}` as never)} />
    </ScrollView>
  );
}
