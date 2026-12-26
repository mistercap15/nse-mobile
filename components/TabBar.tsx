import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import Ionicons from "@expo/vector-icons/Ionicons";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useColors, useIsDark, useReducedMotion } from "@/lib/theme";

// ─────────────────────────────────────────────────────────────────────────────
// Full-bleed frosted desk bar. A finger dragged across the strip still scrubs
// tabs. Selection is a sharp top accent rule, not a floating pill.
// ─────────────────────────────────────────────────────────────────────────────

export type TabIcon = React.ComponentProps<typeof Ionicons>["name"];

export interface TabMeta {
  active: TabIcon;
  inactive: TabIcon;
  label: string;
}

const BAR_HEIGHT = 56;
const ROW_PAD = 0;
const PILL_INSET = 0;
const SPRING = { damping: 18, stiffness: 230, mass: 0.62 };
// The drop swells under a finger, then settles. Fast in, soft out.
const SWELL = 1.09;
const SWELL_IN = { damping: 14, stiffness: 420, mass: 0.32 };
const SWELL_OUT = { damping: 10, stiffness: 180, mass: 0.55 };

function clamp(value: number, min: number, max: number) {
  "worklet";
  return Math.min(Math.max(value, min), max);
}

function metrics(width: number, count: number) {
  "worklet";
  const inner = Math.max(width - ROW_PAD * 2, 0);
  const slot = count > 0 ? inner / count : 0;
  const pillW = Math.max(slot - PILL_INSET, 0);
  return { slot, pillW };
}

/** Finger x inside the bar → continuous tab index, with a little give at the ends. */
function progressAt(x: number, width: number, count: number) {
  "worklet";
  const { slot } = metrics(width, count);
  if (slot <= 0) return 0;
  const max = Math.max(count - 1, 0);
  const raw = (x - ROW_PAD - slot / 2) / slot;
  if (raw < 0) return raw * 0.28;
  if (raw > max) return max + (raw - max) * 0.28;
  return raw;
}

function indexAt(x: number, width: number, count: number) {
  "worklet";
  const max = Math.max(count - 1, 0);
  return clamp(Math.round(progressAt(x, width, count)), 0, max);
}

export function TabBar({
  state,
  navigation,
  tabs,
}: BottomTabBarProps & { tabs: Record<string, TabMeta> }) {
  const c = useColors();
  const isDark = useIsDark();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();

  const count = state.routes.length;
  const progress = useSharedValue(state.index);
  const stretch = useSharedValue(1);
  const pressed = useSharedValue(1);
  const rowWidth = useSharedValue(0);
  const countSV = useSharedValue(count);
  const reducedSV = useSharedValue(reduced);
  const dragging = useSharedValue(false);
  const panActive = useSharedValue(false);
  const rejected = useSharedValue(false);
  const originX = useSharedValue(0);
  const originY = useSharedValue(0);
  const lastSlot = useSharedValue(state.index);

  const [hover, setHover] = useState(state.index);

  // Router updates that we caused ourselves must not restart the lens spring
  // while a finger is driving it. A short quiet window covers the intermediate
  // index React Navigation reports on the way to the tab we asked for.
  const ignoreRouterUntil = useRef(0);
  const indexRef = useRef(state.index);
  countSV.value = count;
  reducedSV.value = reduced;

  const navRef = useRef({ navigation, routes: state.routes });
  navRef.current = { navigation, routes: state.routes };

  const selectTab = useCallback((target: number) => {
    if (target === indexRef.current) return;
    void Haptics.selectionAsync().catch(() => {});
    const { navigation: nav, routes } = navRef.current;
    const route = routes[target];
    if (!route) return;
    const event = nav.emit({
      type: "tabPress",
      target: route.key,
      canPreventDefault: true,
    });
    if (event.defaultPrevented) return;
    ignoreRouterUntil.current = Date.now() + 700;
    indexRef.current = target;
    nav.navigate(route.name);
  }, []);

  // Drag crosses call this as the lens enters each tab. A tap settles through
  // `resolve` once the finger lifts.
  const onCross = useCallback((slot: number) => {
    setHover(slot);
    selectTab(slot);
  }, [selectTab]);

  const resolve = useCallback((target: number) => {
    setHover(target);
    selectTab(target);
  }, [selectTab]);

  const activate = useCallback((target: number) => {
    lastSlot.value = target;
    if (reduced) {
      progress.value = target;
      stretch.value = 1;
    } else {
      stretch.value = withSequence(
        withTiming(1.14, { duration: 90 }),
        withSpring(1, { damping: 14, stiffness: 190, mass: 0.5 }),
      );
      progress.value = withSpring(target, SPRING);
    }
    onCross(target);
  }, [lastSlot, onCross, progress, reduced, stretch]);

  useEffect(() => {
    // While a scrub is in flight, `selectTab` owns the index. Writing the
    // router's lagging index back here would swallow the return trip.
    if (Date.now() < ignoreRouterUntil.current || dragging.value) return;
    indexRef.current = state.index;
    setHover(state.index);
    // Already sitting on this tab — don't restart the spring the gesture just started.
    if (Math.round(progress.value) === state.index) return;
    if (reduced) {
      progress.value = state.index;
      stretch.value = 1;
      return;
    }
    progress.value = withSpring(state.index, SPRING);
    stretch.value = withTiming(1, { duration: 160 });
  }, [state.index, reduced, dragging, progress, stretch]);

  const gesture = useMemo(() => {
    // One pan, activated by hand. A short press selects the tab under the
    // finger; a horizontal move scrubs. Splitting this into Pan + Tap lets the
    // pan claim the touch and then drop the press.
    return Gesture.Pan()
      .manualActivation(true)
      .maxPointers(1)
      .onTouchesDown((e) => {
        const t = e.allTouches[0];
        if (!t) return;
        rejected.value = false;
        panActive.value = false;
        originX.value = t.x;
        originY.value = t.y;
        if (!reducedSV.value) pressed.value = withSpring(SWELL, SWELL_IN);
      })
      .onTouchesMove((e, manager) => {
        const t = e.allTouches[0];
        if (!t || panActive.value) return;
        const dx = t.x - originX.value;
        const dy = t.y - originY.value;
        if (Math.abs(dy) > 28 && Math.abs(dy) > Math.abs(dx)) {
          rejected.value = true;
          pressed.value = reducedSV.value ? 1 : withSpring(1, SWELL_OUT);
          manager.fail();
          return;
        }
        if (Math.abs(dx) > 6) {
          panActive.value = true;
          manager.activate();
        }
      })
      .onTouchesUp((e, manager) => {
        if (rejected.value) return;
        if (panActive.value) {
          manager.end();
          return;
        }
        const t = e.changedTouches[0] ?? e.allTouches[0];
        manager.fail();
        if (!t) return;
        const target = indexAt(t.x, rowWidth.value, countSV.value);
        lastSlot.value = target;
        pressed.value = reducedSV.value ? 1 : withSpring(1, SWELL_OUT);
        if (reducedSV.value) {
          progress.value = target;
          stretch.value = 1;
        } else {
          progress.value = withSpring(target, SPRING);
        }
        runOnJS(resolve)(target);
      })
      .onStart(() => {
        dragging.value = true;
        const max = Math.max(countSV.value - 1, 0);
        lastSlot.value = clamp(Math.round(progress.value), 0, max);
      })
      .onUpdate((e) => {
        const next = progressAt(e.x, rowWidth.value, countSV.value);
        progress.value = next;
        if (!reducedSV.value) {
          const speed = Math.min(Math.abs(e.velocityX) / 2000, 1);
          stretch.value = 1.05 + speed * 0.17;
        }
        const max = Math.max(countSV.value - 1, 0);
        const slotNow = clamp(Math.round(next), 0, max);
        if (slotNow !== lastSlot.value) {
          lastSlot.value = slotNow;
          runOnJS(onCross)(slotNow);
        }
      })
      .onFinalize(() => {
        const wasActive = panActive.value;
        panActive.value = false;
        dragging.value = false;
        if (!wasActive) return;
        const max = Math.max(countSV.value - 1, 0);
        const target = clamp(Math.round(progress.value), 0, max);
        lastSlot.value = target;
        if (reducedSV.value) {
          progress.value = target;
          stretch.value = 1;
          pressed.value = 1;
        } else {
          progress.value = withSpring(target, SPRING);
          stretch.value = withSpring(1, { damping: 14, stiffness: 190, mass: 0.5 });
          pressed.value = withSpring(1, SWELL_OUT);
        }
        runOnJS(resolve)(target);
      });
  }, [
    countSV, dragging, lastSlot, onCross, originX, originY, panActive, pressed, progress,
    reducedSV, rejected, resolve, rowWidth, stretch,
  ]);

  const pillStyle = useAnimatedStyle(() => {
    const { slot } = metrics(rowWidth.value, countSV.value);
    const mark = 26;
    const x = ROW_PAD + progress.value * slot + (slot - mark) / 2;
    return {
      width: mark,
      opacity: slot > 0 ? 1 : 0,
      transform: [{ translateX: x }],
    };
  });

  const onLayout = useCallback((width: number) => {
    rowWidth.value = width;
  }, [rowWidth]);

  // Android's tint overlay scales with intensity, and Dimezis clamps the
  // blur radius at 25, so intensity sits on that cap with no reduction.
  // iOS takes the system ultra-thin material at full strength.
  const android = Platform.OS === "android";
  const blurIntensity = android ? 24 : 100;
  const blurTint = isDark
    ? "systemUltraThinMaterialDark"
    : android
      ? "default"
      : "systemUltraThinMaterialLight";
  const wash = c.dockBg;

  return (
    <View
      style={[
        styles.shadow,
        {
          paddingBottom: insets.bottom,
          backgroundColor: c.bg,
          shadowOpacity: isDark ? 0.45 : 0.12,
          elevation: 16,
        },
      ]}
    >
      <GestureDetector gesture={gesture}>
        <Animated.View
          onLayout={(e) => onLayout(e.nativeEvent.layout.width)}
          style={[styles.clip, { height: BAR_HEIGHT }]}
          accessibilityRole="tablist"
        >
          <BlurView
            intensity={blurIntensity}
            tint={blurTint}
            experimentalBlurMethod="dimezisBlurView"
            blurReductionFactor={1}
            style={StyleSheet.absoluteFill}
          />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: wash }]} />
          <LinearGradient
            pointerEvents="none"
            colors={[c.specular, "transparent"]}
            style={{ position: "absolute", top: 0, left: 0, right: 0, height: 10 }}
          />

          <Animated.View
            pointerEvents="none"
            style={[styles.indicator, { backgroundColor: c.accent }, pillStyle]}
          />

          <View pointerEvents="none" style={styles.row}>
            {state.routes.map((route, index) => {
              const meta = tabs[route.name];
              if (!meta) return null;
              const selected = hover === index;
              return (
                <TabSlot
                  key={route.key}
                  index={index}
                  route={route.name}
                  label={meta.label}
                  selected={selected}
                  color={selected ? c.accent : c.dim}
                  labelColor={selected ? c.text : c.dim}
                  backdrop={selected ? c.brandSoft : "transparent"}
                  progress={progress}
                  onActivate={activate}
                />
              );
            })}
          </View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

function TabGlyph({ route, color }: { route: string; color: string }) {
  if (route === "live") {
    return (
      <Svg width={20} height={20} viewBox="0 0 24 24">
        <Path d="M3 12h3l2.2-6 3.6 12L15 12h6" stroke={color} strokeWidth={1.8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    );
  }
  if (route === "setups") {
    return (
      <Svg width={20} height={20} viewBox="0 0 24 24">
        <Path d="M12 3.5 4 8l8 4.5L20 8 12 3.5Z" stroke={color} strokeWidth={1.7} fill="none" strokeLinejoin="round" />
        <Path d="M4 12.2 12 16.7 20 12.2" stroke={color} strokeWidth={1.7} fill="none" strokeLinecap="round" />
        <Path d="M4 16.2 12 20.7 20 16.2" stroke={color} strokeWidth={1.7} fill="none" strokeLinecap="round" />
      </Svg>
    );
  }
  if (route === "season") {
    return (
      <Svg width={20} height={20} viewBox="0 0 24 24">
        <Rect x="4" y="5.5" width="16" height="14" rx="2.5" stroke={color} strokeWidth={1.7} fill="none" />
        <Path d="M8 3.8v3.2M16 3.8v3.2M4 10h16" stroke={color} strokeWidth={1.7} strokeLinecap="round" />
      </Svg>
    );
  }
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Circle cx="12" cy="12" r="3.4" stroke={color} strokeWidth={1.7} fill="none" />
      <Path d="M12 3.2v2.2M12 18.6v2.2M3.2 12h2.2M18.6 12h2.2M5.8 5.8l1.6 1.6M16.6 16.6l1.6 1.6M18.2 5.8l-1.6 1.6M7.4 16.6l-1.6 1.6" stroke={color} strokeWidth={1.7} strokeLinecap="round" />
    </Svg>
  );
}

function TabSlot({
  index,
  route,
  label,
  selected,
  color,
  labelColor,
  backdrop,
  progress,
  onActivate,
}: {
  index: number;
  route: string;
  label: string;
  selected: boolean;
  color: string;
  labelColor: string;
  backdrop: string;
  progress: SharedValue<number>;
  onActivate: (index: number) => void;
}) {
  const anim = useAnimatedStyle(() => {
    const dist = Math.abs(progress.value - index);
    return {
      transform: [{ scale: interpolate(dist, [0, 1], [1.06, 1], Extrapolation.CLAMP) }],
    };
  });

  return (
    <View
      style={styles.item}
      accessible
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onAccessibilityTap={() => onActivate(index)}
    >
      <Animated.View style={[styles.itemInner, anim]}>
        <View style={[styles.iconWell, { backgroundColor: backdrop }]}>
          <TabGlyph route={route} color={color} />
        </View>
        <Text
          numberOfLines={1}
          style={[styles.label, { color: labelColor, fontWeight: selected ? "800" : "600" }]}
        >
          {label}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -6 },
    shadowRadius: 16,
  },
  clip: {
    overflow: "hidden",
  },
  iconWell: {
    width: 34,
    height: 28,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  indicator: {
    position: "absolute",
    top: 0,
    height: 2.5,
    width: 26,
    left: 0,
  },
  row: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: ROW_PAD,
  },
  item: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    height: "100%",
  },
  itemInner: {
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  label: { fontSize: 10, letterSpacing: 0.3 },
});
