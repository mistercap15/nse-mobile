import React, { useEffect, useMemo, useRef } from "react";
import { type ViewStyle } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useReducedMotion } from "@/lib/theme";

// Horizontal swipe between sibling panels. The incoming panel slides in from
// the swipe direction. Vertical motion fails the gesture so scrolling stays free.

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
  const reduced = useReducedMotion();
  const tx = useSharedValue(0);
  const opacity = useSharedValue(1);
  const prev = useRef(index);

  useEffect(() => {
    if (prev.current === index) return;
    const goingNext = index > prev.current;
    prev.current = index;
    if (reduced) {
      tx.value = 0;
      opacity.value = 1;
      return;
    }
    tx.value = goingNext ? 42 : -42;
    opacity.value = 0.55;
    tx.value = withTiming(0, { duration: 240 });
    opacity.value = withTiming(1, { duration: 220 });
  }, [index, opacity, reduced, tx]);

  const gesture = useMemo(() => {
    const go = (next: number) => {
      if (next < 0 || next >= count || next === index) return;
      onIndex(next);
    };
    return Gesture.Pan()
      .activeOffsetX([-24, 24])
      .failOffsetY([-14, 14])
      .onUpdate((e) => {
        tx.value = e.translationX * 0.28;
      })
      .onEnd((e) => {
        const horizontal = Math.abs(e.translationX) >= 48 && Math.abs(e.translationX) >= Math.abs(e.translationY) * 1.5;
        if (!horizontal) {
          tx.value = withSpring(0, { damping: 18, stiffness: 220 });
          return;
        }
        const next = e.translationX < 0 ? index + 1 : index - 1;
        if (next < 0 || next >= count) {
          tx.value = withSpring(0, { damping: 18, stiffness: 220 });
          return;
        }
        runOnJS(go)(next);
      });
  }, [count, index, onIndex, tx]);

  const anim = useAnimatedStyle(() => ({
    flex: 1,
    opacity: opacity.value,
    transform: [{ translateX: tx.value }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[{ flex: 1 }, style, anim]}>{children}</Animated.View>
    </GestureDetector>
  );
}
