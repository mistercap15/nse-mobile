import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import {
  AppColors,
  Radius,
  Spacing,
  Type,
  elevation,
  hairline,
  useColors,
  useIsDark,
} from "@/lib/theme";
import { DASH } from "@/lib/format";

// Architectural primitives. Cards are reserved for tickets and heroes.
// Filters are underline tabs or a squared track — never bubbly pills.

export function Card({
  children,
  style,
  tint,
  level = 1,
  flat = false,
  stripe,
  radius = Radius.lg,
}: {
  children: React.ReactNode;
  style?: ViewStyle | ViewStyle[];
  tint?: string;
  level?: 1 | 2 | 3;
  flat?: boolean;
  stripe?: string;
  radius?: number;
}) {
  const c = useColors();
  const isDark = useIsDark();
  return (
    <View
      style={[
        {
          borderRadius: radius,
          backgroundColor: tint ? c.cardElevated : c.card,
          borderWidth: 1,
          borderColor: tint ? `${tint}40` : hairline(c, isDark),
          overflow: "hidden",
        },
        !flat && elevation(isDark, level, tint ?? stripe),
        style,
      ]}
    >
      {stripe ? (
        <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 3, backgroundColor: stripe }} />
      ) : null}
      {children}
    </View>
  );
}

export function Label({
  children,
  style,
  numberOfLines,
}: {
  children: React.ReactNode;
  style?: TextStyle;
  numberOfLines?: number;
}) {
  const c = useColors();
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[
        { color: c.dim, fontSize: 10, fontWeight: "700", letterSpacing: 1.4, textTransform: "uppercase" },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function ScreenTitle({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle?: string }) {
  const c = useColors();
  return (
    <View style={{ marginBottom: Spacing.lg }}>
      <Label>{eyebrow}</Label>
      <Text style={{ color: c.text, fontSize: 26, fontWeight: "800", marginTop: 4, letterSpacing: -0.4 }}>
        {title}
      </Text>
      {subtitle ? (
        <Text style={{ color: c.dim, fontSize: 12, marginTop: 6, lineHeight: 17 }}>{subtitle}</Text>
      ) : null}
    </View>
  );
}

export function SectionHeader({
  title,
  right,
  icon,
  tint,
}: {
  title: string;
  right?: React.ReactNode;
  icon?: React.ComponentProps<typeof Ionicons>["name"];
  tint?: string;
}) {
  const c = useColors();
  const color = tint ?? c.dim;
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1, minWidth: 0 }}>
        {icon ? <Ionicons name={icon} size={13} color={color} /> : null}
        <Label numberOfLines={1}>{title}</Label>
      </View>
      {right}
    </View>
  );
}

export function StatCard({
  label,
  value,
  sub,
  color,
  flex = 1,
}: {
  label: string;
  value: string;
  sub?: string;
  color?: string;
  flex?: number;
}) {
  const c = useColors();
  return (
    <View style={{ flex, minWidth: 0, paddingVertical: 4, paddingHorizontal: 2 }}>
      <Label style={{ fontSize: 9, letterSpacing: 0.9 }} numberOfLines={1}>
        {label}
      </Label>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{
          color: color ?? c.text,
          fontSize: 20,
          fontWeight: "800",
          letterSpacing: -0.4,
          marginTop: 4,
          ...Type.numeric,
        }}
      >
        {value}
      </Text>
      {sub ? (
        <Text numberOfLines={2} style={{ color: c.dim, fontSize: 10, marginTop: 3, lineHeight: 14 }}>
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

export function StatRow({ children }: { children: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={[styles.statRow, { borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.border, paddingVertical: 10 }]}>
      {children}
    </View>
  );
}

export function Badge({
  text,
  color,
  filled = false,
  small = false,
}: {
  text: string;
  color: string;
  filled?: boolean;
  small?: boolean;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
      <View style={{ width: 6, height: 6, borderRadius: 1, backgroundColor: color }} />
      <Text
        style={{
          color,
          fontSize: small ? 9 : 10,
          fontWeight: filled ? "800" : "700",
          letterSpacing: 0.7,
          textTransform: "uppercase",
        }}
      >
        {text}
      </Text>
    </View>
  );
}

export function SigMark({ significant }: { significant?: boolean }) {
  const c = useColors();
  if (significant === undefined) return null;
  return (
    <Text style={{ color: significant ? c.green : c.dim, fontSize: 12, fontWeight: "700" }}>
      {significant ? "✓" : "≈"}
    </Text>
  );
}

export function Button({
  label,
  onPress,
  variant = "primary",
  disabled,
  loading,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "ghost" | "danger";
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
}) {
  const c = useColors();
  const tint = variant === "danger" ? c.red : c.accent;
  const solid = variant === "primary";

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        {
          borderRadius: Radius.md,
          borderWidth: 1,
          borderColor: solid ? c.brand : `${tint}66`,
          backgroundColor: solid ? c.brand : "transparent",
          opacity: disabled ? 0.4 : 1,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        },
        style,
      ]}
    >
      <View style={styles.buttonInner}>
        {loading ? <ActivityIndicator size="small" color={solid ? c.onBrand : tint} /> : null}
        <Text style={{ color: solid ? c.onBrand : tint, fontWeight: "800", fontSize: 13, letterSpacing: 0.2 }}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

export function UnderlineTabBar<T extends string>({
  options,
  value,
  onChange,
  scroll = false,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  scroll?: boolean;
}) {
  const c = useColors();
  const scroller = useRef<ScrollView>(null);
  const layouts = useRef<Record<string, { x: number; w: number }>>({});
  const viewport = useRef(0);

  useEffect(() => {
    if (!scroll) return;
    const box = layouts.current[value];
    if (!box || viewport.current <= 0) return;
    const target = Math.max(0, box.x - 16);
    scroller.current?.scrollTo({ x: target, animated: true });
  }, [scroll, value]);

  const row = (
    <View style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: c.border }}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            onLayout={(e) => {
              layouts.current[o.value] = { x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width };
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 8, minHeight: 44, justifyContent: "flex-end" }}
          >
            <Text style={{ color: active ? c.text : c.dim, fontSize: 13, fontWeight: active ? "800" : "600" }}>
              {o.label}
            </Text>
            <View
              style={{
                marginTop: 7,
                height: 2.5,
                width: active ? 26 : 0,
                backgroundColor: active ? c.accent : "transparent",
              }}
            />
          </Pressable>
        );
      })}
    </View>
  );
  if (!scroll) return row;
  return (
    <View onLayout={(e) => { viewport.current = e.nativeEvent.layout.width; }}>
      <FadingScrollRow background={c.bg} scrollRef={scroller}>{row}</FadingScrollRow>
    </View>
  );
}

export function TrackSelector<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const c = useColors();
  return (
    <View
      style={{
        flexDirection: "row",
        borderRadius: Radius.md,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: c.surface,
        padding: 2,
        alignSelf: "flex-start",
      }}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            style={{
              paddingVertical: 7,
              paddingHorizontal: 12,
              borderRadius: Radius.sm,
              backgroundColor: active ? c.card : "transparent",
              minHeight: 34,
              justifyContent: "center",
            }}
          >
            <Text style={{ color: active ? c.text : c.dim, fontSize: 12, fontWeight: active ? "800" : "600" }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Screen tabs use the underline strip; compact toggles use the squared track. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  scroll = false,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  scroll?: boolean;
}) {
  if (scroll || options.length >= 4) {
    return <UnderlineTabBar options={options} value={value} onChange={onChange} scroll={scroll || options.length >= 4} />;
  }
  return <TrackSelector options={options} value={value} onChange={onChange} />;
}

const EDGE_FADE_W = 28;
const EDGE_EPS = 4;

function scrollEdgeFades(x: number, viewport: number, content: number): { left: boolean; right: boolean } {
  if (viewport <= 0 || content <= viewport + EDGE_EPS) return { left: false, right: false };
  return {
    left: x > EDGE_EPS,
    right: x + viewport < content - EDGE_EPS,
  };
}

function fadeStops(hex: string): { solid: string; clear: string } {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((ch) => ch + ch).join("") : h, 16);
  const rgb = `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
  return { solid: `rgba(${rgb},1)`, clear: `rgba(${rgb},0)` };
}

export function FadingScrollRow({
  children,
  background,
  scrollRef,
}: {
  children: React.ReactNode;
  background: string;
  scrollRef?: React.RefObject<ScrollView | null>;
}) {
  const metrics = useRef({ x: 0, viewport: 0, content: 0 });
  const [edges, setEdges] = useState({ left: false, right: false });
  const [height, setHeight] = useState(0);
  const { solid, clear } = fadeStops(background);

  const sync = () => {
    const next = scrollEdgeFades(metrics.current.x, metrics.current.viewport, metrics.current.content);
    setEdges((prev) => (prev.left === next.left && prev.right === next.right ? prev : next));
  };

  return (
    <View>
      <ScrollView
        showsVerticalScrollIndicator={false}
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={(e) => {
          metrics.current.x = e.nativeEvent.contentOffset.x;
          sync();
        }}
        onContentSizeChange={(w) => {
          metrics.current.content = w;
          sync();
        }}
        onLayout={(e) => {
          metrics.current.viewport = e.nativeEvent.layout.width;
          const h = e.nativeEvent.layout.height;
          setHeight((prev) => (prev === h ? prev : h));
          sync();
        }}
      >
        {children}
      </ScrollView>
      {edges.left && height > 0 ? (
        <View pointerEvents="none" style={[styles.edgeFade, { left: 0, height }]}>
          <LinearGradient colors={[solid, clear]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
        </View>
      ) : null}
      {edges.right && height > 0 ? (
        <View pointerEvents="none" style={[styles.edgeFade, { right: 0, height }]}>
          <LinearGradient colors={[clear, solid]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
        </View>
      ) : null}
    </View>
  );
}

export function Loading({ text = "Loading…", sub }: { text?: string; sub?: string }) {
  const c = useColors();
  return (
    <View style={styles.centered}>
      <ActivityIndicator color={c.accent} />
      <Text style={{ color: c.soft, fontSize: 13, marginTop: 12, fontWeight: "600" }}>{text}</Text>
      {sub ? (
        <Text style={{ color: c.dim, fontSize: 11, marginTop: 5, textAlign: "center", lineHeight: 16 }}>{sub}</Text>
      ) : null}
    </View>
  );
}

export function EmptyState({
  title,
  hint,
  emoji = "🔍",
}: {
  title: string;
  hint?: string;
  emoji?: string;
}) {
  const c = useColors();
  return (
    <View style={styles.centered}>
      <Text style={{ fontSize: 18, marginBottom: 8, color: c.dim }}>{emoji}</Text>
      <Text style={{ color: c.soft, fontSize: 14, fontWeight: "700", textAlign: "center" }}>{title}</Text>
      {hint ? (
        <Text style={{ color: c.dim, fontSize: 12, marginTop: 6, textAlign: "center", lineHeight: 17 }}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const c = useColors();
  return (
    <View style={styles.centered}>
      <Text style={{ color: c.red, fontSize: 13, fontWeight: "800", letterSpacing: 0.4 }}>SOMETHING WENT WRONG</Text>
      <Text style={{ color: c.dim, fontSize: 12, marginTop: 6, textAlign: "center", lineHeight: 17 }}>{message}</Text>
      {onRetry ? <Button label="Try again" variant="ghost" onPress={onRetry} style={{ marginTop: Spacing.md }} /> : null}
    </View>
  );
}

export {
  Skeleton,
  SkeletonRow,
  SkeletonList,
  SkeletonStatRow,
  SkeletonCard,
  SkeletonScreen,
  SkeletonChart,
  SkeletonHero,
  SkeletonPills,
  useFillCount,
} from "./Skeleton";

export function KV({
  k,
  v,
  color,
  mono = true,
}: {
  k: string;
  v: string | null | undefined;
  color?: string;
  mono?: boolean;
}) {
  const c = useColors();
  return (
    <View style={styles.kv}>
      <Text style={{ color: c.dim, fontSize: 11, flexShrink: 1 }}>{k}</Text>
      <Text
        style={{
          color: color ?? c.text,
          fontSize: 12,
          fontWeight: mono ? "700" : "500",
          flex: 1,
          textAlign: "right",
          ...(mono ? Type.numeric : null),
        }}
      >
        {v || DASH}
      </Text>
    </View>
  );
}

export function makeStyles<T extends Record<string, ViewStyle | TextStyle>>(fn: (c: AppColors) => T) {
  return fn;
}

const styles = StyleSheet.create({
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.sm,
    marginTop: Spacing.lg,
  },
  statRow: { flexDirection: "row", gap: Spacing.md },
  edgeFade: {
    position: "absolute",
    top: 0,
    width: EDGE_FADE_W,
  },
  buttonInner: {
    paddingVertical: 11,
    paddingHorizontal: Spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  centered: { alignItems: "center", justifyContent: "center", paddingVertical: 40, paddingHorizontal: Spacing.lg },
  kv: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingVertical: 8,
    gap: 12,
  },
});
