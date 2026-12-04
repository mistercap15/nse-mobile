import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, PixelRatio, StyleSheet, View } from "react-native";
import Svg, { Path, Rect, Text as SvgText } from "react-native-svg";
import {
  FUNNEL_HEIGHT,
  buildFunnel,
  type FlowPath,
  type FunnelCurve,
  type FunnelGeometry,
} from "@/lib/boardGeometry";
import { useColors, useIsDark, useReducedMotion } from "@/lib/theme";

// The hero. Paths are memoized strings; the only things that move every frame
// are a handful of dots on the native driver, plus one width clip when the
// picture first appears.

function TravelDot({
  curve,
  clock,
  phase,
  color,
  opacity,
}: {
  curve: FunnelCurve;
  clock: Animated.Value;
  phase: number;
  color: string;
  opacity: Animated.Value;
}) {
  const style = useMemo(() => {
    const local = Animated.modulo(Animated.add(clock, phase), 1);
    const last = Math.max(curve.points.length - 1, 1);
    const inputRange = curve.points.map((_, i) => i / last);
    return {
      opacity,
      transform: [
        {
          translateX: local.interpolate({
            inputRange,
            outputRange: curve.points.map((p) => p.x),
            extrapolate: "clamp",
          }),
        },
        {
          translateY: local.interpolate({
            inputRange,
            outputRange: curve.points.map((p) => p.y),
            extrapolate: "clamp",
          }),
        },
      ],
    };
  }, [clock, curve.points, opacity, phase]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.dot, { backgroundColor: color, marginLeft: -2.5, marginTop: -2.5 }, style]}
    />
  );
}

function FunnelSvg({ model }: { model: FunnelGeometry }) {
  const c = useColors();
  const isDark = useIsDark();
  const grid = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)";
  // One width for every stroke. Sub-pixel widths and stacked opacity are what
  // turned the left-hand bundle into a blur. Light colours are darker, so they
  // can sit a little stronger without muddying.
  const lead = isDark ? 0.42 : 0.5;
  const wash = isDark ? 0.14 : 0.18;
  return (
    <Svg
      width={model.width}
      height={model.height}
      viewBox={`0 0 ${model.width} ${model.height}`}
    >
      {model.lines.map((line) => (
        <Path
          key={line.key}
          d={line.d}
          stroke={line.up ? c.green : c.red}
          strokeWidth={1.25}
          strokeOpacity={line.top ? lead : wash}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      ))}
      <Path
        d={`M${model.pill.x + model.pill.w} ${model.pill.y} L${model.pill.x + model.pill.w} ${model.pill.y - 16} L${model.pill.x + model.pill.w - 8} ${model.pill.y - 16}`}
        stroke={c.soft}
        strokeWidth={1.25}
        fill="none"
      />
      <Path
        d={`M${model.pill.x + model.pill.w} ${model.pill.y + model.pill.h} L${model.pill.x + model.pill.w} ${model.pill.y + model.pill.h + 16} L${model.pill.x + model.pill.w - 8} ${model.pill.y + model.pill.h + 16}`}
        stroke={c.soft}
        strokeWidth={1.25}
        fill="none"
      />
      {model.curves.map((curve) => (
        <Path
          key={curve.key}
          d={curve.d}
          stroke={curve.side === "bullish" ? c.green : c.red}
          strokeWidth={1.35}
          strokeOpacity={0.8}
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
  );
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
  const [sharp, setSharp] = useState(reduced);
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
    // The joined keys keep the memo off a fresh array identity every poll
    // when the ranking itself has not moved. `series` still refreshes paths.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [width, series, universe, shortlist, bullishKey, bearishKey, pixelRatio],
  );

  const reveal = useRef(new Animated.Value(0)).current;
  const clock = useRef(new Animated.Value(0)).current;
  const shown = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  const drew = useRef(false);

  useEffect(() => {
    if (width <= 0) return;
    if (reduced || drew.current) {
      reveal.setValue(1);
      shown.setValue(1);
      drew.current = true;
      setSharp(true);
      return;
    }
    drew.current = true;
    reveal.setValue(0);
    Animated.timing(reveal, {
      toValue: 1,
      duration: 900,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished) {
        setSharp(true);
        Animated.timing(shown, { toValue: 1, duration: 220, useNativeDriver: true }).start();
      }
    });
  }, [reduced, reveal, shown, width]);

  useEffect(() => {
    if (!active || reduced || width <= 0) {
      clock.stopAnimation();
      return;
    }
    clock.setValue(0);
    const loop = Animated.loop(
      Animated.timing(clock, {
        toValue: 1,
        duration: 3400,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [active, clock, reduced, width]);

  const clipW = reveal.interpolate({
    inputRange: [0, 1],
    outputRange: [0, Math.max(width, 1)],
  });
  const dots = model.curves.filter((curve) => curve.dot);
  let phase = 0;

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
          {sharp ? (
            <FunnelSvg model={model} />
          ) : (
            <Animated.View style={{ width: clipW, height: FUNNEL_HEIGHT, overflow: "hidden" }}>
              <FunnelSvg model={model} />
            </Animated.View>
          )}
          {dots.map((curve) => {
            const dotPhase = phase;
            phase += 0.17;
            return (
              <TravelDot
                key={curve.key}
                curve={curve}
                clock={clock}
                phase={dotPhase}
                color={curve.side === "bullish" ? c.green : c.red}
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
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
});
