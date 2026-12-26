import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { MoodArc } from "@/components/today/MoodArc";
import { num, pct } from "@/lib/format";
import { heroMoodWash, type HeroFact } from "@/lib/today";
import { Spacing, Type, moodFromLabel, useColors, useIsDark } from "@/lib/theme";

export interface IndexTile {
  name: string;
  ltp: number | null;
  changePct: number | null;
}

function deltaChrome(changePct: number | null, bull: string, bear: string, dim: string) {
  const flat = changePct == null || !Number.isFinite(changePct) || changePct === 0;
  if (flat) return { color: dim, mark: "–" };
  return (changePct as number) > 0 ? { color: bull, mark: "▲" } : { color: bear, mark: "▼" };
}

function IndexPrice({ tile, split }: { tile: IndexTile; split?: boolean }) {
  const c = useColors();
  const delta = deltaChrome(tile.changePct, c.bullBright, c.bearBright, c.dim);
  return (
    <View
      style={[styles.tile, split ? { borderLeftWidth: 1, borderLeftColor: c.border, paddingLeft: 14 } : null]}
      accessibilityLabel={`${tile.name} ${num(tile.ltp, 2)} ${pct(tile.changePct, 2)}`}
    >
      <Text style={[styles.tileName, { color: c.dim }]}>{tile.name}</Text>
      <Text style={[styles.tilePrice, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit>
        {num(tile.ltp, 2)}
      </Text>
      <View style={styles.deltaPill}>
        <Text style={[styles.tileChange, { color: delta.color }]}>
          {delta.mark} {pct(tile.changePct, 2)}
        </Text>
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
      style={[styles.shadow, { backgroundColor: ground, marginHorizontal: -Spacing.md }]}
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
            <RadialGradient id={glowId} cx="50%" cy="0%" rx="70%" ry="48%" fx="50%" fy="0%">
              <Stop offset="0" stopColor={wash.glow} stopOpacity={isDark ? "0.28" : "0.20"} />
              <Stop offset="0.55" stopColor={wash.glow} stopOpacity="0.06" />
              <Stop offset="0.82" stopColor={wash.glow} stopOpacity="0" />
              <Stop offset="1" stopColor={wash.glow} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width={box.w} height={box.h} fill={`url(#${glowId})`} />
        </Svg>
      ) : null}

      <View style={styles.body}>
        <View style={styles.eyebrowRow}>
          <View style={{ width: 6, height: 6, borderRadius: 1, backgroundColor: mood?.accent ?? c.accent }} />
          <Text style={[styles.eyebrow, { color: accentText }]}>{eyebrow}</Text>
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
        <View style={[styles.tiles, { borderTopColor: c.border }]}>
          {indicesPending ? (
            <>
              <View style={styles.tile}>
                <View style={[styles.skel, { backgroundColor: c.surface }]} />
              </View>
              <View style={[styles.tile, { borderLeftWidth: 1, borderLeftColor: c.border, paddingLeft: 14 }]}>
                <View style={[styles.skel, { backgroundColor: c.surface }]} />
              </View>
            </>
          ) : (
            indices.map((tile, i) => <IndexPrice key={tile.name} tile={tile} split={i > 0} />)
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
                <Text style={[styles.factValue, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72}>
                  {fact.value}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: { overflow: "visible" },
  body: {
    paddingTop: Spacing.md,
    paddingHorizontal: Spacing.md,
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
    letterSpacing: 1.1,
    textTransform: "uppercase",
  },
  summary: {
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: "500",
    marginTop: 4,
    minHeight: 36,
  },
  facts: {
    flexDirection: "row",
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  fact: { flex: 1, minWidth: 0, paddingHorizontal: 8 },
  factLabel: { fontSize: 9, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
  factValue: { fontSize: 13, fontWeight: "800", marginTop: 3, ...Type.numeric },
  tiles: {
    flexDirection: "row",
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  tile: { flex: 1, minWidth: 0, paddingRight: 12 },
  tileName: { fontSize: 9.5, fontWeight: "800", letterSpacing: 0.8, textTransform: "uppercase" },
  tilePrice: { fontSize: 20, fontWeight: "800", letterSpacing: -0.5, marginTop: 4, ...Type.numeric },
  deltaPill: { marginTop: 4 },
  tileChange: { fontSize: 12, fontWeight: "800", ...Type.numeric },
  skel: { height: 10, borderRadius: 2 },
});
