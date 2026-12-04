import React, { useEffect, useMemo } from "react";
import { PixelRatio, StyleSheet, View } from "react-native";
import Svg, { Path, Rect, Text as SvgText } from "react-native-svg";
import Reanimated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import {
  FUNNEL_CLOCK_MS,
  FUNNEL_HEIGHT,
  buildFunnel,
  fanRankKey,
  planPulses,
  type FlowPath,
  type FunnelGeometry,
  type FunnelLine,
  type FunnelPulse,
} from "@/lib/boardGeometry";
import { useColors, useIsDark, useReducedMotion, type AppColors } from "@/lib/theme";

// The static fan is a plain SVG, rasterized once. Only the top-name streaks
// sit in a second SVG, and they all read one shared clock. While the list is
// scrolling that clock is stopped, so a frame of scrolling does not touch SVG.

const AnimatedPath = Reanimated.createAnimatedComponent(Path);

/** The screen calls this in the tap handler, before React commits the modal. */
let holdClock: (() => void) | null = null;
export function pauseFunnelNow(): void {
  holdClock?.();
}

function pulseTint(tone: "up" | "down", isDark: boolean): string {
  if (tone === "up") return isDark ? "#86EFAC" : "#22C55E";
  return isDark ? "#FCA5A5" : "#EF4444";
}

function PulseStroke({
  pulse,
  head,
  color,
  width,
  opacity,
  trail,
  clock,
}: {
  pulse: FunnelPulse;
  head: number;
  color: string;
  width: number;
  opacity: number;
  /** Longer dash shifted back so it reads as a tail, not a second head. */
  trail: number;
  clock: SharedValue<number>;
}) {
  const { length, phase, speed, d } = pulse;
  const gap = Math.ceil(length);
  const animatedProps = useAnimatedProps(() => {
    const t = (clock.value * speed + phase) % 1;
    const offset = -t * (length + head) + trail;
    return { strokeDashoffset: offset };
  });
  return (
    <AnimatedPath
      d={d}
      stroke={color}
      strokeWidth={width}
      strokeOpacity={opacity}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray={`${head} ${gap}`}
      fill="none"
      animatedProps={animatedProps}
    />
  );
}

function linePaint(line: FunnelLine, isDark: boolean, c: AppColors) {
  const color = line.tone === "up" ? c.green : line.tone === "down" ? c.red : c.dim;
  const opacity = line.tone === "flat" ? (isDark ? 0.4 : 0.48) : line.top ? 0.95 : isDark ? 0.66 : 0.74;
  return { color, opacity };
}

const StaticFan = React.memo(function StaticFan({
  model,
  isDark,
  c,
}: {
  model: FunnelGeometry;
  isDark: boolean;
  c: AppColors;
}) {
  const grid = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)";
  return (
    <Svg width={model.width} height={model.height} viewBox={`0 0 ${model.width} ${model.height}`}>
      {model.lines.map((line) => {
        const paint = linePaint(line, isDark, c);
        return (
          <Path
            key={line.key}
            d={line.d}
            stroke={paint.color}
            strokeWidth={1.25}
            strokeOpacity={paint.opacity}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        );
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
      <Rect x={model.pill.x} y={model.pill.y} width={model.pill.w} height={model.pill.h} rx={8} fill={c.card} stroke={grid} />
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
});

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
  /** False while scrolling, off screen, blurred, or in the background. */
  active: boolean;
}) {
  const c = useColors();
  const isDark = useIsDark();
  const reduced = useReducedMotion();
  const [width, setWidth] = React.useState(0);
  const pixelRatio = PixelRatio.get();
  const rankKey = useMemo(() => fanRankKey(series), [series]);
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
    // rankKey stands in for `series`: a poll that does not move a line must
    // not rebuild the picture. bullish/bearish are already inside that key
    // via top20, but the named cards still follow the board order.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [width, rankKey, universe, shortlist, bullish.join("|"), bearish.join("|"), pixelRatio],
  );
  const streaks = useMemo(() => (reduced ? [] : planPulses(model.lines)), [model.lines, reduced]);

  const clock = useSharedValue(0);
  useEffect(() => {
    holdClock = () => cancelAnimation(clock);
    return () => {
      holdClock = null;
    };
  }, [clock]);
  useEffect(() => {
    if (!active || reduced || width <= 0 || streaks.length === 0) {
      cancelAnimation(clock);
      return;
    }
    clock.value = 0;
    clock.value = withRepeat(
      withTiming(1, { duration: FUNNEL_CLOCK_MS, easing: Easing.inOut(Easing.cubic) }),
      -1,
      false,
    );
    return () => cancelAnimation(clock);
  }, [active, clock, reduced, streaks.length, width]);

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
          <View
            pointerEvents="none"
            renderToHardwareTextureAndroid
            shouldRasterizeIOS
            style={StyleSheet.absoluteFill}
          >
            <StaticFan model={model} isDark={isDark} c={c} />
          </View>
          {streaks.length > 0 ? (
            <Svg
              width={model.width}
              height={model.height}
              viewBox={`0 0 ${model.width} ${model.height}`}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            >
              {streaks.map((line) => {
                const pulse = line.pulse;
                if (!pulse) return null;
                const tone = line.tone === "down" ? "down" : "up";
                const color = pulseTint(tone, isDark);
                return (
                  <React.Fragment key={line.symbol}>
                    <PulseStroke pulse={pulse} head={36} color={color} width={1.75} opacity={0.38} trail={18} clock={clock} />
                    <PulseStroke pulse={pulse} head={18} color={color} width={1.5} opacity={0.95} trail={0} clock={clock} />
                  </React.Fragment>
                );
              })}
            </Svg>
          ) : null}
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
});
