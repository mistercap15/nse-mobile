import React from "react";
import { Alert, Linking, Platform, Pressable, StyleSheet, Text, ViewStyle } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { tradingViewAppUrl, tradingViewWebUrl } from "@/lib/tradingview";
import { Radius, Spacing, useColors } from "@/lib/theme";

// Same control the SMC card uses: accent text, hairline border, open icon.
// The app scheme is attempted first. Devices without TradingView (and the
// web build) land on the https chart, which is the URL SMC already shipped.

export async function openTradingView(
  symbol: string,
  opts?: { interval?: string | null; webUrl?: string | null },
): Promise<void> {
  const interval = opts?.interval ?? null;
  const webUrl = opts?.webUrl?.trim() || tradingViewWebUrl(symbol, interval);
  const appUrl = tradingViewAppUrl(symbol, interval);

  if (Platform.OS !== "web") {
    try {
      await Linking.openURL(appUrl);
      return;
    } catch {
      // The scheme isn't registered here. The website is the chart.
    }
  }

  try {
    await Linking.openURL(webUrl);
  } catch {
    Alert.alert("Couldn't open chart", "No app on this device can handle that link.");
  }
}

export function OpenTradingViewButton({
  symbol,
  interval,
  webUrl,
  style,
}: {
  symbol: string;
  interval?: string | null;
  /** SMC passes the scanner's chart_url so the website fallback stays that URL. */
  webUrl?: string | null;
  style?: ViewStyle;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${symbol} on TradingView`}
      onPress={() => {
        void openTradingView(symbol, { interval, webUrl });
      }}
      style={[styles.chartBtn, { borderColor: c.border, backgroundColor: c.surface }, style]}
    >
      <Ionicons name="open-outline" size={14} color={c.accent} />
      <Text style={{ color: c.accent, fontSize: 12, fontWeight: "700" }}>
        Open {symbol} on TradingView
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chartBtn: {
    marginTop: Spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
});
