import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import Svg, { Defs, Line, LinearGradient, Path, Stop } from "react-native-svg";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { gaugePosition, indicatorDot, moodTint } from "@/components/MoodGauge";
import { heroTitleInk } from "@/lib/today";
import { Type, useColors, useIsDark, useReducedMotion } from "@/lib/theme";

// Precision graduated-tick Market Mood arc. Position still uses the shared
// piecewise gauge scale so the orb and the tested dial cannot disagree.

const DOT = 14;

function arc(cx: number, cy: number, r: number, t0: number, t1: number): string {
  const [x0, y0] = indicatorDot(cx, cy, r, t0);
  const [x1, y1] = indicatorDot(cx, cy, r, t1);
  return `M${x0.toFixed(2)},${y0.toFixed(2)} A${r.toFixed(2)},${r.toFixed(2)} 0 0 1 ${x1.toFixed(2)},${y1.toFixed(2)}`;
}

export function MoodArc({
  pctOffHigh,
  label,
}: {
  pctOffHigh: number | null;
  label: string;
}) {
  const reduced = useReducedMotion();
  const isDark = useIsDark();
  const colors = useColors();
  const [w, setW] = useState(0);
  const known = label !== "Unknown" && Number.isFinite(pctOffHigh as number);
  const target = known ? gaugePosition(pctOffHigh) : 0.5;
  const sweep = useSharedValue(0.5);

  useEffect(() => {
    sweep.value = reduced ? target : withTiming(target, { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [target, reduced, sweep]);

  const tint = moodTint(label, colors, isDark);
  const titleColor = isDark ? colors.text : heroTitleInk(label);
  const captionColor = colors.soft;
  const sw = 9;
  const r = Math.max(74, Math.min((w - sw) / 2 - 18, 108));
  const cx = w / 2;
  const cy = r + sw / 2 + 10;
  const height = cy + DOT + 4;
  const gid = `moodArc-${label.replace(/\s+/g, "")}`;

  const ticks = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const major = i % 6 === 0;
    const [x1, y1] = indicatorDot(cx, cy, major ? r - 18 : r - 15, t);
    const [x2, y2] = indicatorDot(cx, cy, r - 11, t);
    ticks.push({ x1, y1, x2, y2, major });
  }

  const dotStyle = useAnimatedStyle(() => {
    const theta = Math.PI * (1 - sweep.value);
    const x = cx + r * Math.cos(theta);
    const y = cy - r * Math.sin(theta);
    return {
      position: "absolute",
      left: x - DOT / 2,
      top: y - DOT / 2,
      width: DOT,
      height: DOT,
      borderRadius: DOT / 2,
    };
  });

  const caption = known ? `${(pctOffHigh as number).toFixed(1)}% off the high` : "No reading yet";

  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ width: "100%" }}>
      {w > 0 ? (
        <View style={{ height, width: w }} accessibilityRole="image" accessibilityLabel={`${label}. ${caption}`}>
          <Svg width={w} height={height}>
            <Defs>
              <LinearGradient id={gid} x1="0%" y1="0%" x2="100%" y2="0%">
                <Stop offset="0%" stopColor="#F43F5E" />
                <Stop offset="28%" stopColor="#F59E0B" />
                <Stop offset="52%" stopColor="#6366F1" />
                <Stop offset="76%" stopColor="#14B8A6" />
                <Stop offset="100%" stopColor="#10B981" />
              </LinearGradient>
            </Defs>
            {ticks.map((tick, idx) => (
              <Line
                key={idx}
                x1={tick.x1}
                y1={tick.y1}
                x2={tick.x2}
                y2={tick.y2}
                stroke={tick.major ? colors.dim : colors.borderStrong}
                strokeWidth={tick.major ? 1.6 : 1}
                strokeLinecap="round"
              />
            ))}
            <Path d={arc(cx, cy, r, 0, 1)} stroke={colors.borderStrong} strokeWidth={sw} fill="none" strokeLinecap="round" />
            <Path d={arc(cx, cy, r, 0, 1)} stroke={`url(#${gid})`} strokeWidth={sw} fill="none" strokeLinecap="round" opacity={0.95} />
          </Svg>
          {known ? (
            <>
              <Animated.View
                pointerEvents="none"
                style={[
                  dotStyle,
                  {
                    width: DOT + 12,
                    height: DOT + 12,
                    borderRadius: (DOT + 12) / 2,
                    marginLeft: -6,
                    marginTop: -6,
                    backgroundColor: tint,
                    opacity: 0.22,
                  },
                ]}
              />
              <Animated.View
                pointerEvents="none"
                style={[
                  dotStyle,
                  {
                    backgroundColor: "#FFFFFF",
                    borderWidth: 3.5,
                    borderColor: tint,
                  },
                ]}
              />
            </>
          ) : null}
          <View
            pointerEvents="none"
            style={{ position: "absolute", top: cy - r * 0.62, left: 28, right: 28, alignItems: "center" }}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{ color: titleColor, fontSize: 26, fontWeight: "800", letterSpacing: -0.4, ...Type.numeric }}
            >
              {label}
            </Text>
            <Text style={{ color: captionColor, fontSize: 11, fontWeight: "700", marginTop: 2, letterSpacing: 0.4, ...Type.numeric }}>
              {caption}
            </Text>
          </View>
        </View>
      ) : (
        <View style={{ height: 132 }} />
      )}
    </View>
  );
}
