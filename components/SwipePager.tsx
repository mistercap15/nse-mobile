import React, { useMemo } from "react";
import { View, type ViewStyle } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { runOnJS } from "react-native-reanimated";
import * as Haptics from "expo-haptics";

// Horizontal swipe between sibling panels. Vertical motion fails the gesture
// so the parent ScrollView keeps the drag.

export function SwipePager({
  index,
  count,
  onIndex,
  children,
  style,
}: {
  index: number;
  count: number;
  onIndex: (next: number) => void;
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const gesture = useMemo(() => {
    const go = (next: number) => {
      if (next < 0 || next >= count || next === index) return;
      void Haptics.selectionAsync().catch(() => {});
      onIndex(next);
    };
    return Gesture.Pan()
      .activeOffsetX([-24, 24])
      .failOffsetY([-14, 14])
      .onEnd((e) => {
        if (Math.abs(e.translationX) < 48) return;
        if (Math.abs(e.translationX) < Math.abs(e.translationY) * 1.5) return;
        if (e.translationX < 0) runOnJS(go)(index + 1);
        else runOnJS(go)(index - 1);
      });
  }, [count, index, onIndex]);

  return (
    <GestureDetector gesture={gesture}>
      <View style={[{ flex: 1 }, style]}>{children}</View>
    </GestureDetector>
  );
}
