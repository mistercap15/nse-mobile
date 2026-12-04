import React, { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, PixelRatio, StyleSheet, View } from "react-native";
import Svg, { Path, Rect, Text as SvgText } from "react-native-svg";
import Reanimated, { useAnimatedProps, useSharedValue, withTiming } from "react-native-reanimated";
import {
  FUNNEL_HEIGHT,
  buildFunnel,
  type FlowPath,
  type FunnelLine,
  type Pt,
} from "@/lib/boardGeometry";
import { useColors, useIsDark, useReducedMotion } from "@/lib/theme";

// Ordered fan on the left, named curves on the right. Strokes are static
// vectors. The only per-frame work is a handful of native-driver dots, plus
// a short UI-thread slide when a name changes rank.

const AnimatedPath = Reanimated.createAnimatedComponent(Path);

function beadColors(tone: "up" | "down", isDark: boolean): { fill: string; rim: string } {
  if (tone === "up") {
    return isDark ? { fill: "#15803D", rim: "#4ADE80" } : { fill: "#14532D", rim: "#15803D" };
  }
  return isDark ? { fill: "#B91C1C", rim: "#FCA5A5" } : { fill: "#991B1B", rim: "#B91C1C" };
}

function TravelDot({
  points,
  clock,
  phase,
  fill,
  rim,
  opacity,
}: {
  points: Pt[];
  clock: Animated.Value;
  phase: number;
  fill: string;
  rim: string;
  opacity: Animated.Value;
}) {
  const style = useMemo(() => {
    const local = Animated.modulo(Animated.add(clock, phase), 1);
    const last = Math.max(points.length - 1, 1);
    const inputRange = points.map((_, i) => i / last);
    return {
      opacity,
      transform: [
        {
          translateX: local.interpolate({
            inputRange,
            outputRange: points.map((p) => p.x),
            extrapolate: "clamp",
          }),
        },
        {
          translateY: local.interpolate({
            inputRange,
            outputRange: points.map((p) => p.y),
            extrapolate: "clamp",
          }),
        },
      ],
    };
  }, [clock, opacity, phase, points]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.dot, { backgroundColor: fill, borderColor: rim, marginLeft: -3, marginTop: -3 }, style]}
    />
  );
}

function FanStroke({ line, color, opacity }: { line: FunnelLine; color: string; opacity: number }) {
  const reduced = useReducedMotion();
  const start = line.points[0];
  const end = line.points[line.points.length - 1];
  const x0 = start?.x ?? 0;
  const x1 = end?.x ?? 0;
  const y1 = end?.y ?? 0;
  const y = useSharedValue(start?.y ?? 0);
  const prev = useRef(start?.y ?? 0);

  useEffect(() => {
    const next = start?.y ?? 0;
    if (prev.current === next) {
      y.value = next;
      return;
    }
    prev.current = next;
    y.value = reduced ? next : withTiming(next, { duration: 480 });
  }, [reduced, start?.y, y]);

  const animatedProps = useAnimatedProps(() => {
    const y0 = y.value;
    const c1x = x0 + (x1 - x0) * 0.58;
    const c2x = x0 + (x1 - x0) * 0.32;
    return {
      d: `M${x0} ${y0} C${c1x} ${y0}, ${c2x} ${y1}, ${x1} ${y1}`,
    };
  });

  return (
    <AnimatedPath
      animatedProps={animatedProps}
      stroke={color}
      strokeWidth={1.25}
      strokeOpacity={opacity}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
  );
}

function linePaint(line: FunnelLine, isDark: boolean, green: string, red: string, dim: string) {
  const color = line.tone === "up" ? green : line.tone === "down" ? red : dim;
  const opacity = line.tone === "flat" ? (isDark ? 0.4 : 0.48) : line.top ? 0.95 : isDark ? 0.66 : 0.74;
  return { color, opacity };
}

export function FlowFunnel({
  series,
  universe,
  shortlist,
  bullish,
  bearish,
  active,
}: {
  series: FlowPath[];
  universe: number;
  shortlist: number;
  bullish: string[];
  bearish: string[];
  active: boolean;
}) {
  const c = useColors();
  const isDark = useIsDark();
  const reduced = useReducedMotion();
  const [width, setWidth] = React.useState(0);
  const pixelRatio = PixelRatio.get();
  const bullishKey = bullish.join("|");
  const bearishKey = bearish.join("|");
  const model = useMemo(
    () =>
      buildFunnel({
        width,
        series,
        universe,
        shortlist,
        bullish,
        bearish,
        pixelRatio,
      }),
    // Joined keys ignore a fresh array when the ranking itself has not moved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [width, series, universe, shortlist, bullishKey, bearishKey, pixelRatio],
  );

  const clock = useRef(new Animated.Value(0)).current;
  const shown = useRef(new Animated.Value(reduced ? 1 : 0)).current;

  useEffect(() => {
    if (width <= 0) return;
    if (reduced) {
      shown.setValue(1);
      return;
    }
    shown.setValue(0);
    Animated.timing(shown, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [reduced, shown, width]);

  useEffect(() => {
    if (!active || reduced || width <= 0) {
      clock.stopAnimation();
      return;
    }
    clock.setValue(0);
    const loop = Animated.loop(
      Animated.timing(clock, {
        toValue: 1,
        duration: 3200,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [active, clock, reduced, width]);

  const grid = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)";
  const particles = reduced
    ? []
    : model.lines.filter((line) => line.top && line.tone !== "flat" && line.flow && line.flow.length > 2);

  return (
    <View
      onLayout={(e) => {
        const next = Math.round(e.nativeEvent.layout.width);
        setWidth((prev) => (prev === next ? prev : next));
      }}
      collapsable={false}
      style={[
        styles.frame,
        {
          height: FUNNEL_HEIGHT,
          backgroundColor: c.card,
          borderColor: isDark ? "rgba(255,255,255,0.08)" : c.border,
        },
      ]}
    >
      {width > 0 ? (
        <>
          <Svg width={model.width} height={model.height} viewBox={`0 0 ${model.width} ${model.height}`}>
            {model.lines.map((line) => {
              const paint = linePaint(line, isDark, c.green, c.red, c.dim);
              return <FanStroke key={line.key} line={line} color={paint.color} opacity={paint.opacity} />;
            })}
            <Path
              d={`M${model.pill.x + model.pill.w} ${model.pill.y} L${model.pill.x + model.pill.w} ${model.pill.y - 16} L${model.pill.x + model.pill.w - 8} ${model.pill.y - 16}`}
              stroke={c.soft}
              strokeWidth={1.25}
              strokeLinecap="round"
              fill="none"
            />
            <Path
              d={`M${model.pill.x + model.pill.w} ${model.pill.y + model.pill.h} L${model.pill.x + model.pill.w} ${model.pill.y + model.pill.h + 16} L${model.pill.x + model.pill.w - 8} ${model.pill.y + model.pill.h + 16}`}
              stroke={c.soft}
              strokeWidth={1.25}
              strokeLinecap="round"
              fill="none"
            />
            {model.curves.map((curve) => (
              <Path
                key={curve.key}
                d={curve.d}
                stroke={curve.side === "bullish" ? c.green : c.red}
                strokeWidth={1.35}
                strokeOpacity={0.85}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            ))}
            <Rect
              x={model.pill.x}
              y={model.pill.y}
              width={model.pill.w}
              height={model.pill.h}
              rx={8}
              fill={c.card}
              stroke={grid}
            />
            <SvgText
              x={model.pill.x + model.pill.w / 2}
              y={model.pill.y + 15}
              fontSize={10}
              fontWeight="700"
              fill={c.text}
              textAnchor="middle"
            >
              {model.label}
            </SvgText>
            {model.cards.map((card) => {
              const color = card.side === "bullish" ? c.green : c.red;
              return (
                <React.Fragment key={card.key}>
                  <Rect
                    x={card.x}
                    y={card.y}
                    width={card.w}
                    height={card.h}
                    rx={5}
                    fill={c.surface}
                    stroke={color}
                    strokeOpacity={card.more ? 0.35 : 0.7}
                    strokeWidth={1}
                  />
                  <SvgText
                    x={card.x + card.w / 2}
                    y={card.y + card.h / 2 + 3}
                    fontSize={8.5}
                    fontWeight="700"
                    fill={card.more ? c.dim : c.text}
                    textAnchor="middle"
                  >
                    {card.symbol}
                  </SvgText>
                </React.Fragment>
              );
            })}
          </Svg>
          {particles.map((line, i) => {
            const bead = beadColors(line.tone === "down" ? "down" : "up", isDark);
            return (
              <TravelDot
                key={line.symbol}
                points={line.flow as Pt[]}
                clock={clock}
                phase={i / particles.length}
                fill={bead.fill}
                rim={bead.rim}
                opacity={shown}
              />
            );
          })}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
  },
  dot: {
    position: "absolute",
    width: 6,
    height: 6,
    borderRadius: 3,
    borderWidth: 1,
  },
});
