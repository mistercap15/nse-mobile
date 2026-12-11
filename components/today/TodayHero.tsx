import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { MoodArc } from "@/components/today/MoodArc";
import { num, pct } from "@/lib/format";
import { heroMoodWash, type HeroFact } from "@/lib/today";
import { DarkColors, Radius, Spacing, Type, useIsDark } from "@/lib/theme";

// The Today centerpiece. Dark keeps the black ground and the regime veil.
// Light paints the same pigment as a pastel on white, with ink type, frosted
// insets, and a quiet shadow — a black slab on #F5F5F0 reads as a hole.
// Unknown and the loading state stay on the brand purple. Tab and pill fills
// elsewhere are untouched.
//
// Nifty and Bank Nifty are a single live print from the board (ltp and
// change). No hook in the app returns intraday index candles, so these tiles
// stay price and percent — a two-point line would only look like a chart.
//
// The percent sits on its own pill. A green figure on a Greed wash, or a red
// one on a Fear wash, needs a surface that is not the wash.

export interface IndexTile {
  name: string;
  ltp: number | null;
  changePct: number | null;
}

const LIGHT_INK = "#1A1A1A";
const LIGHT_MUTED = "#3A3A34";

function deltaChrome(changePct: number | null, isDark: boolean) {
  const flat = changePct == null || !Number.isFinite(changePct) || changePct === 0;
  if (flat) {
    return {
      color: isDark ? DarkColors.soft : LIGHT_MUTED,
      backgroundColor: isDark ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.72)",
      borderColor: isDark ? "rgba(255,255,255,0.10)" : "rgba(26,26,26,0.08)",
    };
  }
  const up = (changePct as number) > 0;
  if (isDark) {
    return {
      color: up ? "#4ADE80" : "#FCA5A5",
      backgroundColor: "rgba(0,0,0,0.48)",
      borderColor: up ? "rgba(74,222,128,0.38)" : "rgba(252,165,165,0.42)",
    };
  }
  return {
    color: up ? "#14532D" : "#7F1D1D",
    backgroundColor: "rgba(255,255,255,0.94)",
    borderColor: up ? "rgba(20,83,45,0.22)" : "rgba(127,29,29,0.24)",
  };
}

function TileSkeleton({ isDark }: { isDark: boolean }) {
  const bone = isDark ? "rgba(255,255,255,0.08)" : "rgba(26,26,26,0.08)";
  return (
    <View style={{ flex: 1, gap: 8 }}>
      <View style={[styles.skel, { backgroundColor: bone }]} />
      <View style={[styles.skel, { width: "70%", height: 16, backgroundColor: bone }]} />
      <View style={[styles.skel, { width: "40%", backgroundColor: bone }]} />
    </View>
  );
}

function IndexPrice({ tile, isDark }: { tile: IndexTile; isDark: boolean }) {
  const delta = deltaChrome(tile.changePct, isDark);
  return (
    <View
      style={[
        styles.tile,
        isDark
          ? { backgroundColor: "rgba(255,255,255,0.04)", borderColor: "rgba(255,255,255,0.08)" }
          : { backgroundColor: "rgba(255,255,255,0.66)", borderColor: "rgba(26,26,26,0.06)" },
      ]}
      accessibilityLabel={`${tile.name} ${num(tile.ltp, 2)} ${pct(tile.changePct, 2)}`}
    >
      <Text style={[styles.tileName, { color: isDark ? DarkColors.dim : LIGHT_MUTED }]}>{tile.name}</Text>
      <Text
        style={[styles.tilePrice, { color: isDark ? DarkColors.text : LIGHT_INK }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {num(tile.ltp, 2)}
      </Text>
      <View style={[styles.deltaPill, { backgroundColor: delta.backgroundColor, borderColor: delta.borderColor }]}>
        <Text style={[styles.tileChange, { color: delta.color }]}>{pct(tile.changePct, 2)}</Text>
      </View>
    </View>
  );
}

export function TodayHero({
  open,
  label,
  pctOffHigh,
  summary,
  moodPending,
  indices,
  indicesPending,
  facts,
}: {
  open: boolean;
  label: string;
  pctOffHigh: number | null;
  summary: string;
  moodPending: boolean;
  indices: IndexTile[];
  indicesPending: boolean;
  /** Real regime / board context. Empty while nothing has arrived. */
  facts: HeroFact[];
}) {
  const isDark = useIsDark();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const eyebrow = open ? "Market mood" : "Mood at close";
  const wash = heroMoodWash(moodPending ? "Unknown" : label, isDark);
  const glowId = `todayGlow-${label.replace(/\s+/g, "-")}`;
  const ground = isDark ? "#000000" : "#FFFFFF";
  const bone = isDark ? "rgba(255,255,255,0.08)" : "rgba(26,26,26,0.08)";
  const bloom = isDark ? ["0.50", "0.16", "0"] : ["0.10", "0.03", "0"];

  return (
    <View
      style={[
        styles.shadow,
        {
          backgroundColor: ground,
          shadowColor: isDark ? wash.glow : "#1C1917",
          shadowOpacity: isDark ? 0.5 : 0.10,
          shadowRadius: isDark ? 22 : 16,
          shadowOffset: { width: 0, height: isDark ? 12 : 8 },
          elevation: isDark ? 10 : 3,
        },
      ]}
    >
      <View
        style={[styles.clip, { borderColor: wash.border, backgroundColor: ground }]}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setBox((prev) => (prev.w === width && prev.h === height ? prev : { w: width, h: height }));
        }}
      >
        <LinearGradient
          colors={[wash.top, wash.mid, wash.base]}
          locations={isDark ? [0, 0.42, 1] : [0, 0.48, 1]}
          start={{ x: 0.05, y: 0 }}
          end={{ x: 0.95, y: 1 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        {box.w > 0 ? (
          <Svg key={glowId} width={box.w} height={box.h} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Defs>
              <RadialGradient
                id={glowId}
                cx={box.w * 0.5}
                cy={box.h * 0.04}
                rx={box.w * 0.9}
                ry={box.h * 0.62}
                fx={box.w * 0.5}
                fy={0}
              >
                <Stop offset="0" stopColor={wash.glow} stopOpacity={bloom[0]} />
                <Stop offset="0.48" stopColor={wash.glow} stopOpacity={bloom[1]} />
                <Stop offset="1" stopColor={wash.glow} stopOpacity={bloom[2]} />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width={box.w} height={box.h} fill={`url(#${glowId})`} />
          </Svg>
        ) : null}

        <View style={styles.body}>
          <Text style={[styles.eyebrow, { color: isDark ? DarkColors.dim : LIGHT_MUTED }]}>{eyebrow}</Text>
          {moodPending ? (
            <View style={{ height: 148, justifyContent: "flex-end", gap: 10, paddingBottom: 12 }}>
              <View style={[styles.skel, { width: "46%", height: 22, alignSelf: "center", backgroundColor: bone }]} />
              <View style={[styles.skel, { width: "28%", alignSelf: "center", backgroundColor: bone }]} />
            </View>
          ) : (
            <MoodArc pctOffHigh={pctOffHigh} label={label} />
          )}
          <Text style={[styles.summary, { color: isDark ? DarkColors.soft : LIGHT_MUTED }]} numberOfLines={2}>
            {summary}
          </Text>
          {facts.length ? (
            <View style={styles.facts}>
              {facts.map((fact) => (
                <View
                  key={fact.label}
                  style={[
                    styles.fact,
                    isDark
                      ? { backgroundColor: "rgba(0,0,0,0.28)", borderColor: "transparent" }
                      : { backgroundColor: "rgba(255,255,255,0.50)", borderColor: "rgba(26,26,26,0.05)" },
                  ]}
                  accessibilityLabel={`${fact.label} ${fact.value}`}
                >
                  <Text style={[styles.factLabel, { color: isDark ? DarkColors.dim : LIGHT_MUTED }]} numberOfLines={1}>
                    {fact.label}
                  </Text>
                  <Text
                    style={[styles.factValue, { color: isDark ? DarkColors.text : LIGHT_INK }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.72}
                  >
                    {fact.value}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          <View style={styles.tiles}>
            {indicesPending
              ? (
                <>
                  <View style={[styles.tile, isDark ? styles.tileDark : styles.tileLight]}><TileSkeleton isDark={isDark} /></View>
                  <View style={[styles.tile, isDark ? styles.tileDark : styles.tileLight]}><TileSkeleton isDark={isDark} /></View>
                </>
              )
              : indices.map((tile) => <IndexPrice key={tile.name} tile={tile} isDark={isDark} />)}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: {
    borderRadius: 28,
  },
  clip: {
    borderRadius: 28,
    overflow: "hidden",
    borderWidth: 1,
  },
  body: {
    paddingTop: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.lg,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.4,
    textTransform: "uppercase",
    textAlign: "center",
  },
  summary: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "500",
    textAlign: "center",
    marginTop: 4,
    minHeight: 36,
  },
  facts: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginTop: 12,
  },
  fact: {
    flex: 1,
    minWidth: 0,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 7,
    paddingHorizontal: 6,
    alignItems: "center",
  },
  factLabel: {
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 0.3,
    textTransform: "uppercase",
  },
  factValue: {
    fontSize: 12,
    fontWeight: "800",
    marginTop: 2,
    ...Type.numeric,
  },
  tiles: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginTop: 16,
  },
  tile: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radius.lg,
    paddingVertical: 12,
    paddingHorizontal: 12,
    minHeight: 86,
  },
  tileDark: {
    backgroundColor: "rgba(255,255,255,0.04)",
    borderColor: "rgba(255,255,255,0.08)",
  },
  tileLight: {
    backgroundColor: "rgba(255,255,255,0.66)",
    borderColor: "rgba(26,26,26,0.06)",
  },
  tileName: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  tilePrice: {
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: -0.4,
    marginTop: 4,
    ...Type.numeric,
  },
  deltaPill: {
    alignSelf: "flex-start",
    marginTop: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  tileChange: {
    fontSize: 12,
    fontWeight: "800",
    ...Type.numeric,
  },
  skel: {
    height: 10,
    borderRadius: 5,
  },
});
