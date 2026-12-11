import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { gaugePosition, indicatorDot, moodTint } from "@/components/MoodGauge";
import { heroTitleInk } from "@/lib/today";
import { DarkColors, Type, useColors, useIsDark, useReducedMotion } from "@/lib/theme";

// Semicircular Market Mood arc for the Today hero. The position uses the same
// piecewise scale as MoodGauge, so the dot and the tested dial cannot disagree.
// The label sits in the well; the dot stays on the rim.
//
// The dot is placed with indicatorDot (the same point the stroke is drawn
// through). A rotated box the size of the full circle, spun the other way,
// travels the lower semicircle and lands in the gap under the subtitle.

const BANDS = [
  { label: "Extreme Fear", t0: 0, t1: 0.25 },
  { label: "Fear", t0: 0.25, t1: 0.5 },
  { label: "Greed", t0: 0.5, t1: 0.75 },
  { label: "Extreme Greed", t0: 0.75, t1: 1 },
] as const;

const DOT = 12;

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
  const titleColor = isDark ? tint : heroTitleInk(label);
  const captionColor = isDark ? DarkColors.soft : "#3A3A34";
  const track = isDark ? "rgba(255,255,255,0.08)" : "rgba(26,26,26,0.12)";
  const idle = isDark ? 0.22 : 0.30;
  const sw = 12;
  const r = Math.max(78, Math.min((w - sw) / 2 - 10, 116));
  const cx = w / 2;
  const cy = r + sw / 2 + 6;
  // The endpoints sit on the baseline. Half the dot hangs below cy; this is
  // the room that keeps that cap inside the gauge instead of the card below.
  const height = cy + DOT;
  const gap = sw / 2 / (Math.PI * r);

  const dotStyle = useAnimatedStyle(() => {
    // Same point as indicatorDot. Inlined so the sweep runs on the UI thread
    // without calling across files. Screen y grows downward: y <= cy.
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
            <Path d={arc(cx, cy, r, 0, 1)} stroke={track} strokeWidth={sw} fill="none" strokeLinecap="butt" />
            {BANDS.map((band) => {
              const t0 = band.t0 === 0 ? 0 : band.t0 + gap;
              const t1 = band.t1 === 1 ? 1 : band.t1 - gap;
              const active = known && label === band.label;
              return (
                <Path
                  key={band.label}
                  d={arc(cx, cy, r, t0, t1)}
                  stroke={moodTint(band.label, colors, isDark)}
                  strokeWidth={sw}
                  fill="none"
                  strokeLinecap="butt"
                  opacity={active ? 1 : idle}
                />
              );
            })}
          </Svg>
          {known ? (
            <Animated.View
              pointerEvents="none"
              style={[
                dotStyle,
                {
                  backgroundColor: tint,
                  borderWidth: 2,
                  borderColor: isDark ? "#000000" : "#FFFFFF",
                },
              ]}
            />
          ) : null}
          <View
            pointerEvents="none"
            style={{ position: "absolute", top: cy - r * 0.72, left: 28, right: 28, alignItems: "center" }}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{ color: titleColor, fontSize: 26, fontWeight: "800", letterSpacing: -0.4, ...Type.numeric }}
            >
              {label}
            </Text>
            <Text style={{ color: captionColor, fontSize: 12, fontWeight: "600", marginTop: 2, ...Type.numeric }}>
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
