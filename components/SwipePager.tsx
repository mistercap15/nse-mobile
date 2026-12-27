import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ScrollView,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ViewStyle,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { SwipePagerGestureContext } from "@/components/HorizontalScrollView";
import { useReducedMotion } from "@/lib/theme";

// Native horizontal paging. Each page sits beside the next at the measured
// width, so a swipe drags the real screens instead of swapping one panel.

export function SwipePager({
  index,
  count,
  onIndex,
  pages,
  style,
}: {
  index: number;
  count: number;
  onIndex: (next: number) => void;
  pages: React.ReactNode[];
  style?: ViewStyle;
}) {
  const reduced = useReducedMotion();
  const scrollRef = useRef<ScrollView>(null);
  const pagerGesture = useMemo(() => Gesture.Native(), []);
  const widthRef = useRef(0);
  const indexRef = useRef(index);
  const prevIndex = useRef(index);
  const dragging = useRef(false);
  const [size, setSize] = useState({ width: 0, height: 0 });

  indexRef.current = index;

  const scrollToIndex = (next: number, animated: boolean) => {
    const width = widthRef.current;
    if (width <= 0) return;
    scrollRef.current?.scrollTo({ x: next * width, animated });
  };

  useEffect(() => {
    if (dragging.current || size.width <= 0) return;
    const animate = prevIndex.current !== index && !reduced;
    prevIndex.current = index;
    scrollToIndex(index, animate);
  }, [index, reduced, size.width]);

  const settle = (offsetX: number) => {
    const width = widthRef.current;
    if (width <= 0) return;
    const next = Math.max(0, Math.min(count - 1, Math.round(offsetX / width)));
    dragging.current = false;
    if (next !== indexRef.current) onIndex(next);
    else scrollToIndex(next, false);
  };

  const onScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    settle(event.nativeEvent.contentOffset.x);
  };

  return (
    <View
      style={[{ flex: 1 }, style]}
      onLayout={(event) => {
        const width = Math.round(event.nativeEvent.layout.width);
        const height = Math.round(event.nativeEvent.layout.height);
        if (width <= 0 || height <= 0) return;
        const widthChanged = width !== widthRef.current;
        widthRef.current = width;
        setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
        if (widthChanged) {
          requestAnimationFrame(() => scrollToIndex(indexRef.current, false));
        }
      }}
    >
      {size.width > 0 ? (
        <SwipePagerGestureContext.Provider value={pagerGesture}>
          <GestureDetector gesture={pagerGesture}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              ref={scrollRef}
              horizontal
              pagingEnabled
              nestedScrollEnabled
              directionalLockEnabled
              bounces={false}
              overScrollMode="never"
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              scrollEventThrottle={16}
              onScrollBeginDrag={() => {
                dragging.current = true;
              }}
              onMomentumScrollEnd={onScrollEnd}
              onScrollEndDrag={(event) => {
                const velocity = event.nativeEvent.velocity?.x ?? 0;
                if (Math.abs(velocity) < 0.05) onScrollEnd(event);
              }}
            >
              {pages.slice(0, count).map((page, pageIndex) => (
                <View
                  key={pageIndex}
                  collapsable={false}
                  style={{ width: size.width, height: size.height }}
                >
                  {page}
                </View>
              ))}
            </ScrollView>
          </GestureDetector>
        </SwipePagerGestureContext.Provider>
      ) : null}
    </View>
  );
}
