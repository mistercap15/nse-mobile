import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { MoodArc } from "@/components/today/MoodArc";
import { num, pct } from "@/lib/format";
import { heroMoodWash, type HeroFact } from "@/lib/today";
import { Spacing, Type, moodFromLabel, useColors, useIsDark } from "@/lib/theme";

// The Today centerpiece. Adaptive mood aura, precision arc, frosted index
// tiles with live prints, and a hairline-separated 3-fact pulse strip.
// Index tiles stay price and percent — no hook returns intraday candles.

export interface IndexTile {
  name: string;
  ltp: number | null;
  changePct: number | null;
}

function deltaChrome(changePct: number | null, bull: string, bear: string, bullBg: string, bearBg: string, bullBorder: string, bearBorder: string, dim: string, surface: string, border: string) {
  const flat = changePct == null || !Number.isFinite(changePct) || changePct === 0;
  if (flat) {
    return { color: dim, backgroundColor: surface, borderColor: border };
  }
  const up = (changePct as number) > 0;
  return {
    color: up ? bull : bear,
    backgroundColor: up ? bullBg : bearBg,
    borderColor: up ? bullBorder : bearBorder,
  };
}

function TileSkeleton() {
  const c = useColors();
  return (
    <View style={{ flex: 1, gap: 8 }}>
      <View style={[styles.skel, { backgroundColor: c.surface }]} />
      <View style={[styles.skel, { width: "70%", height: 16, backgroundColor: c.surface }]} />
      <View style={[styles.skel, { width: "40%", backgroundColor: c.surface }]} />
    </View>
  );
}

function IndexPrice({ tile }: { tile: IndexTile }) {
  const c = useColors();
  const isDark = useIsDark();
  const delta = deltaChrome(tile.changePct, c.bullBright, c.bearBright, c.bullBg, c.bearBg, c.bullBorder, c.bearBorder, c.dim, c.surface, c.border);
  return (
    <View
      style={[
        styles.tile,
        {
          backgroundColor: isDark ? "rgba(7,9,15,0.56)" : "rgba(255,255,255,0.84)",
          borderColor: c.border,
        },
      ]}
      accessibilityLabel={`${tile.name} ${num(tile.ltp, 2)} ${pct(tile.changePct, 2)}`}
    >
      <Text style={[styles.tileName, { color: c.dim }]}>{tile.name}</Text>
      <Text style={[styles.tilePrice, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit>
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
  facts: HeroFact[];
}) {
  const c = useColors();
  const isDark = useIsDark();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const eyebrow = open ? "Market mood" : "Mood at close";
  const wash = heroMoodWash(moodPending ? "Unknown" : label, isDark);
  const mood = moodFromLabel(moodPending ? null : label);
  const accentText = mood ? (isDark ? mood.darkText : mood.lightText) : c.brandInk;
  const glowId = `todayGlow-${label.replace(/\s+/g, "-")}`;
  const ground = wash.base;

  return (
    <View
      style={[
        styles.shadow,
        {
          backgroundColor: ground,
          shadowColor: isDark ? wash.glow : "#0F172A",
          shadowOpacity: isDark ? 0.42 : 0.08,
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
          locations={[0, 0.46, 1]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        {box.w > 0 ? (
          <Svg key={glowId} width={box.w} height={box.h} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Defs>
              <RadialGradient id={glowId} cx={box.w * 0.5} cy={box.h * 0.02} rx={box.w * 0.9} ry={box.h * 0.62} fx={box.w * 0.5} fy={0}>
                <Stop offset="0" stopColor={wash.glow} stopOpacity={isDark ? "0.34" : "0.28"} />
                <Stop offset="0.48" stopColor={wash.glow} stopOpacity={isDark ? "0.08" : "0.08"} />
                <Stop offset="1" stopColor={wash.glow} stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width={box.w} height={box.h} fill={`url(#${glowId})`} />
          </Svg>
        ) : null}

        <View style={styles.body}>
          <View style={styles.eyebrowRow}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <View style={{ width: 7, height: 7, borderRadius: 999, backgroundColor: mood?.accent ?? c.accent }} />
              <Text style={[styles.eyebrow, { color: accentText }]}>{eyebrow}</Text>
            </View>
            <View style={{ flex: 1 }} />
            <Text style={{ color: c.soft, fontSize: 10, ...Type.numeric }}>NSE F&O</Text>
          </View>
          {moodPending ? (
            <View style={{ height: 148, justifyContent: "flex-end", gap: 10, paddingBottom: 12 }}>
              <View style={[styles.skel, { width: "46%", height: 22, alignSelf: "center", backgroundColor: c.surface }]} />
              <View style={[styles.skel, { width: "28%", alignSelf: "center", backgroundColor: c.surface }]} />
            </View>
          ) : (
            <MoodArc pctOffHigh={pctOffHigh} label={label} />
          )}
          <Text style={[styles.summary, { color: c.soft }]} numberOfLines={2}>
            {summary}
          </Text>
          <View style={styles.tiles}>
            {indicesPending ? (
              <>
                <View style={[styles.tile, { backgroundColor: isDark ? "rgba(7,9,15,0.56)" : "rgba(255,255,255,0.84)", borderColor: c.border }]}>
                  <TileSkeleton />
                </View>
                <View style={[styles.tile, { backgroundColor: isDark ? "rgba(7,9,15,0.56)" : "rgba(255,255,255,0.84)", borderColor: c.border }]}>
                  <TileSkeleton />
                </View>
              </>
            ) : (
              indices.map((tile) => <IndexPrice key={tile.name} tile={tile} />)
            )}
          </View>
          {facts.length ? (
            <View style={[styles.facts, { borderTopColor: c.border }]}>
              {facts.map((fact, i) => (
                <View
                  key={fact.label}
                  style={[styles.fact, i > 0 ? { borderLeftWidth: 1, borderLeftColor: c.border } : null]}
                  accessibilityLabel={`${fact.label} ${fact.value}`}
                >
                  <Text style={[styles.factLabel, { color: c.dim }]} numberOfLines={1}>
                    {fact.label}
                  </Text>
                  <Text
                    style={[styles.factValue, { color: c.text }]}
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
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: { borderRadius: 24 },
  clip: { borderRadius: 24, overflow: "hidden", borderWidth: 1 },
  body: {
    paddingTop: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  eyebrowRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: "800",
    letterSpacing: 0.9,
    textTransform: "uppercase",
  },
  summary: {
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: "500",
    textAlign: "center",
    marginTop: 4,
    minHeight: 36,
  },
  facts: {
    flexDirection: "row",
    marginTop: 12,
    paddingTop: 9,
    borderTopWidth: 1,
  },
  fact: {
    flex: 1,
    minWidth: 0,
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
    fontSize: 11.5,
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
    borderRadius: 15,
    paddingVertical: 11,
    paddingHorizontal: 12,
    minHeight: 86,
  },
  tileName: {
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  tilePrice: {
    fontSize: 15.5,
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
    fontSize: 11,
    fontWeight: "800",
    ...Type.numeric,
  },
  skel: {
    height: 10,
    borderRadius: 5,
  },
});
