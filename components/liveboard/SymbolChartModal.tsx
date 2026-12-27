import React, { useEffect, useState } from "react";
import { ActivityIndicator, InteractionManager, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SymbolDetail } from "@/components/liveboard/SymbolDetail";
import { Spacing, hairline, useColors, useIsDark } from "@/lib/theme";

// Same shell as PatternChartModal: a full-screen slide, the name and a close
// button on the first frame, and the chart only after the transition.
export function SymbolChartModal({
  symbol,
  visible,
  onClose,
}: {
  symbol: string | null;
  visible: boolean;
  onClose: () => void;
}) {
  const c = useColors();
  const isDark = useIsDark();
  const open = visible && symbol != null;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!open) {
      setReady(false);
      return;
    }
    const task = InteractionManager.runAfterInteractions(() => setReady(true));
    return () => task.cancel();
  }, [open]);

  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
      <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: c.bg }}>
        {symbol ? (
          <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: Spacing.md, paddingBottom: Spacing.xxl }}>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: Spacing.sm }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: c.text, fontSize: 22, fontWeight: "800", letterSpacing: -0.3 }}>
                  {symbol}
                </Text>
                <Text style={{ color: c.soft, fontSize: 13, fontWeight: "700", marginTop: 2 }}>Live Board</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close chart"
                onPress={onClose}
                hitSlop={8}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: c.surface,
                  borderWidth: 1,
                  borderColor: hairline(c, isDark),
                }}
              >
                <Ionicons name="close" size={18} color={c.soft} />
              </Pressable>
            </View>

            <View style={{ marginTop: Spacing.md }}>
              {ready ? (
                <SymbolDetail symbol={symbol} />
              ) : (
                <View style={{ minHeight: 220, alignItems: "center", justifyContent: "center" }}>
                  <ActivityIndicator color={c.accent} />
                </View>
              )}
            </View>
          </ScrollView>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}
