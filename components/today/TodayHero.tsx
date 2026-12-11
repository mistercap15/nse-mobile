import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { MoodArc } from "@/components/today/MoodArc";
import { num, pct } from "@/lib/format";
import { DarkColors, Radius, Spacing, Type, deltaColor } from "@/lib/theme";

// The Today centerpiece. Always AMOLED black, with a #292177 bloom, so the
// dial reads the same in either theme.
//
// Nifty and Bank Nifty are a single live print from the board (ltp and
// change). No hook in the app returns intraday index candles, so these tiles
// stay price and percent — a two-point line would only look like a chart.

const GLOW = DarkColors.brand;

export interface IndexTile {
  name: string;
  ltp: number | null;
  changePct: number | null;
}

function TileSkeleton() {
  return (
    <View style={{ flex: 1, gap: 8 }}>
      <View style={styles.skel} />
      <View style={[styles.skel, { width: "70%", height: 16 }]} />
      <View style={[styles.skel, { width: "40%" }]} />
    </View>
  );
}

function IndexPrice({ tile }: { tile: IndexTile }) {
  return (
    <View style={styles.tile} accessibilityLabel={`${tile.name} ${num(tile.ltp, 2)} ${pct(tile.changePct, 2)}`}>
      <Text style={styles.tileName}>{tile.name}</Text>
      <Text style={styles.tilePrice} numberOfLines={1} adjustsFontSizeToFit>
        {num(tile.ltp, 2)}
      </Text>
      <Text style={[styles.tileChange, { color: deltaColor(DarkColors, tile.changePct) }]}>
        {pct(tile.changePct, 2)}
      </Text>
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
  minHeight,
}: {
  open: boolean;
  label: string;
  pctOffHigh: number | null;
  summary: string;
  moodPending: boolean;
  indices: IndexTile[];
  indicesPending: boolean;
  /** Keeps the dial and the index tiles as the first screen, with air between them. */
  minHeight?: number;
}) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const eyebrow = open ? "Market mood" : "Mood at close";

  return (
    <View style={styles.shadow}>
      <View
        style={styles.clip}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setBox((prev) => (prev.w === width && prev.h === height ? prev : { w: width, h: height }));
        }}
      >
        {box.w > 0 ? (
          <Svg width={box.w} height={box.h} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Defs>
              <RadialGradient
                id="todayGlow"
                cx={box.w * 0.5}
                cy={box.h * 0.18}
                rx={box.w * 0.78}
                ry={box.h * 0.48}
                fx={box.w * 0.5}
                fy={box.h * 0.08}
              >
                <Stop offset="0" stopColor={GLOW} stopOpacity="0.95" />
                <Stop offset="0.55" stopColor={GLOW} stopOpacity="0.38" />
                <Stop offset="1" stopColor={GLOW} stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width={box.w} height={box.h} fill="url(#todayGlow)" />
          </Svg>
        ) : null}
        <LinearGradient
          colors={["rgba(41,33,119,0.55)", "rgba(41,33,119,0)"]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 0.72 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />

        <View style={[styles.body, minHeight ? { minHeight } : null]}>
          <View>
            <Text style={styles.eyebrow}>{eyebrow}</Text>
            {moodPending ? (
              <View style={{ height: 148, justifyContent: "flex-end", gap: 10, paddingBottom: 12 }}>
                <View style={[styles.skel, { width: "46%", height: 22, alignSelf: "center" }]} />
                <View style={[styles.skel, { width: "28%", alignSelf: "center" }]} />
              </View>
            ) : (
              <MoodArc pctOffHigh={pctOffHigh} label={label} />
            )}
            <Text style={styles.summary} numberOfLines={2}>
              {summary}
            </Text>
          </View>

          <View style={styles.tiles}>
            {indicesPending
              ? (
                <>
                  <View style={styles.tile}><TileSkeleton /></View>
                  <View style={styles.tile}><TileSkeleton /></View>
                </>
              )
              : indices.map((tile) => <IndexPrice key={tile.name} tile={tile} />)}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: {
    borderRadius: 28,
    backgroundColor: "#000000",
    shadowColor: GLOW,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.55,
    shadowRadius: 24,
    elevation: 10,
  },
  clip: {
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: "#000000",
    borderWidth: 1,
    borderColor: "rgba(41,33,119,0.72)",
  },
  body: {
    paddingTop: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.lg,
    justifyContent: "space-between",
  },
  eyebrow: {
    color: DarkColors.dim,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.4,
    textTransform: "uppercase",
    textAlign: "center",
  },
  summary: {
    color: DarkColors.soft,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "500",
    textAlign: "center",
    marginTop: 4,
    minHeight: 36,
  },
  tiles: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginTop: Spacing.lg,
  },
  tile: {
    flex: 1,
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    borderRadius: Radius.lg,
    paddingVertical: 12,
    paddingHorizontal: 12,
    minHeight: 78,
  },
  tileName: {
    color: DarkColors.dim,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  tilePrice: {
    color: DarkColors.text,
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: -0.4,
    marginTop: 4,
    ...Type.numeric,
  },
  tileChange: {
    fontSize: 13,
    fontWeight: "700",
    marginTop: 2,
    ...Type.numeric,
  },
  skel: {
    height: 10,
    borderRadius: 5,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
});
