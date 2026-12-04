import React from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { LiveBoardScreen } from "@/components/liveboard/LiveBoardScreen";
import { useColors } from "@/lib/theme";

export default function LiveScreen() {
  const c = useColors();
  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <LiveBoardScreen />
    </SafeAreaView>
  );
}
