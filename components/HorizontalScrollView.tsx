import React, { createContext, forwardRef, useContext, useMemo } from "react";
import { ScrollView, type ScrollViewProps } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";

type NativeGesture = ReturnType<typeof Gesture.Native>;

// A pager provides its native gesture to horizontally scrolling descendants.
// The relationship is resolved by the native gesture orchestrator, not by
// asynchronous React state or a touch-end event that can be cancelled on Android.
export const SwipePagerGestureContext = createContext<NativeGesture | null>(null);

export const HorizontalScrollView = forwardRef<ScrollView, ScrollViewProps>(
  function HorizontalScrollView(props, ref) {
    const pager = useContext(SwipePagerGestureContext);
    const gesture = useMemo(() => {
      if (!pager) return null;
      // The inner horizontal scroller gets first refusal. Once it starts
      // dragging, another native gesture must not steal that drag.
      return Gesture.Native()
        .shouldCancelWhenOutside(false)
        .disallowInterruption(true)
        .blocksExternalGesture(pager);
    }, [pager]);

    const scroll = (
      <ScrollView
        {...props}
        ref={ref}
        horizontal
        nestedScrollEnabled
        directionalLockEnabled
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
      />
    );

    // Standalone screens don't need extra gesture arbitration.
    return gesture ? <GestureDetector gesture={gesture}>{scroll}</GestureDetector> : scroll;
  }
);
