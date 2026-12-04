import React, { useEffect, useMemo, useRef } from "react";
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
  FUNNEL_HEIGHT,
  buildFunnel,
  type FlowPath,
  type FunnelLine,
  type FunnelPulse,
} from "@/lib/boardGeometry";
import { useColors, useIsDark, useReducedMotion } from "@/lib/theme";

// Ordered fan on the left, named curves on the right. A short dash rides each
// green and red thread. One shared clock drives every offset on the UI thread.

const AnimatedPath = Reanimated.createAnimatedComponent(Path);
const PULSE_PATH_CAP = 70;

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
  /** Extra offset so a longer dash sits behind the head. */
  trail: number;
  clock: SharedValue<number>;
}) {
  const { length, phase, speed, d } = pulse;
  const gap = Math.ceil(length);
  const animatedProps = useAnimatedProps(() => {
    const t = (clock.value * speed + phase) % 1;
    // Negative offset walks the dash from the left edge toward the cards.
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

  const clock = useSharedValue(0);

  useEffect(() => {
    if (!active || reduced || width <= 0) {
      cancelAnimation(clock);
      return;
    }
    clock.value = 0;
    clock.value = withRepeat(withTiming(1, { duration: 2600, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(clock);
  }, [active, clock, reduced, width]);

  const grid = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)";
  const pulses = useMemo(() => {
    if (reduced) return [] as { line: FunnelLine; tail: boolean }[];
    const colored = model.lines.filter((line) => line.pulse && line.tone !== "flat");
    const ordered = [...colored.filter((line) => line.top), ...colored.filter((line) => !line.top)];
    const slots: { line: FunnelLine; tail: boolean }[] = [];
    let used = 0;
    for (const line of ordered) {
      if (used >= PULSE_PATH_CAP) break;
      const tail = line.top && used + 2 <= PULSE_PATH_CAP;
      slots.push({ line, tail });
      used += tail ? 2 : 1;
    }
    return slots;
  }, [model.lines, reduced]);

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
            {pulses.map(({ line, tail }) => {
              const tone = line.tone === "down" ? "down" : "up";
              const color = pulseTint(tone, isDark);
              const pulse = line.pulse;
              if (!pulse) return null;
              const head = line.top ? 18 : 14;
              return (
                <React.Fragment key={`pulse-${line.symbol}`}>
                  {tail ? (
                    <PulseStroke
                      pulse={pulse}
                      head={36}
                      color={color}
                      width={1.75}
                      opacity={0.4}
                      trail={18}
                      clock={clock}
                    />
                  ) : null}
                  <PulseStroke
                    pulse={pulse}
                    head={head}
                    color={color}
                    width={line.top ? 1.55 : 1.25}
                    opacity={line.top ? 0.95 : 0.7}
                    trail={0}
                    clock={clock}
                  />
                </React.Fragment>
              );
            })}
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
