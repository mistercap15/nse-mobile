import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { MoodArc } from "@/components/today/MoodArc";
import { num, pct } from "@/lib/format";
import { heroMoodWash, type HeroFact } from "@/lib/today";
import { DarkColors, Radius, Spacing, Type, deltaColor } from "@/lib/theme";

// The Today centerpiece. The ground stays black so the tiles and the readout
// keep their contrast; the wash and the bloom take their colour from the
// regime the server named. Unknown and the loading state stay on the brand
// purple. Tab and pill fills elsewhere are untouched.
//
// Nifty and Bank Nifty are a single live print from the board (ltp and
// change). No hook in the app returns intraday index candles, so these tiles
// stay price and percent — a two-point line would only look like a chart.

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
  const [box, setBox] = useState({ w: 0, h: 0 });
  const eyebrow = open ? "Market mood" : "Mood at close";
  const wash = heroMoodWash(moodPending ? "Unknown" : label);
  const glowId = `todayGlow-${label.replace(/\s+/g, "-")}`;

  return (
    <View style={[styles.shadow, { shadowColor: wash.glow }]}>
      <View
        style={[styles.clip, { borderColor: wash.border }]}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setBox((prev) => (prev.w === width && prev.h === height ? prev : { w: width, h: height }));
        }}
      >
        <LinearGradient
          colors={[wash.top, wash.mid, "rgba(0,0,0,0)"]}
          locations={[0, 0.42, 1]}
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
                <Stop offset="0" stopColor={wash.glow} stopOpacity="0.5" />
                <Stop offset="0.48" stopColor={wash.glow} stopOpacity="0.16" />
                <Stop offset="1" stopColor={wash.glow} stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width={box.w} height={box.h} fill={`url(#${glowId})`} />
          </Svg>
        ) : null}

        <View style={styles.body}>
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
          {facts.length ? (
            <View style={styles.facts}>
              {facts.map((fact) => (
                <View
                  key={fact.label}
                  style={styles.fact}
                  accessibilityLabel={`${fact.label} ${fact.value}`}
                >
                  <Text style={styles.factLabel} numberOfLines={1}>
                    {fact.label}
                  </Text>
                  <Text style={styles.factValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72}>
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
  },
  body: {
    paddingTop: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.lg,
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
  facts: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginTop: 12,
  },
  fact: {
    flex: 1,
    minWidth: 0,
    backgroundColor: "rgba(0,0,0,0.28)",
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 6,
    alignItems: "center",
  },
  factLabel: {
    color: DarkColors.dim,
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 0.3,
    textTransform: "uppercase",
  },
  factValue: {
    color: DarkColors.text,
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
