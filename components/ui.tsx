import React, { useRef, useState } from "react";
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
  surfaceGradient,
  tintGradient,
  useColors,
  useIsDark,
} from "@/lib/theme";
import { DASH } from "@/lib/format";

// ─────────────────────────────────────────────────────────────────────────────
// The shared primitives every screen is built from — the RN counterparts of the
// web's StatCard / badges / section headers. Anything used on more than one
// screen belongs here so the two clients stay visually in step.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Surface primitive. A flat fill reads as a rectangle; a two-stop gradient plus
 * a hairline gives the card an edge and a little light, which is most of what
 * separates "boxes of data" from something that looks designed.
 *
 * `tint` washes the surface with a status colour — used sparingly, for the one
 * card on a screen that deserves the eye.
 */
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
  /** Colour bar down the left edge, clipped to the card's corners. */
  stripe?: string;
  radius?: number;
}) {
  const c = useColors();
  const isDark = useIsDark();
  const colors = tint ? tintGradient(tint, isDark) : surfaceGradient(c, isDark);

  // iOS clips a shadow when the same view sets overflow:hidden, so the shadow
  // lives on the outer view and the clipping on the inner one.
  return (
    <View
      style={[
        { borderRadius: radius, backgroundColor: c.card },
        !flat && elevation(isDark, level, tint ?? stripe),
        style,
      ]}
    >
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: radius,
            borderWidth: 1,
            borderColor: tint ? `${tint}59` : hairline(c, isDark),
            overflow: "hidden",
          },
        ]}
      >
        <LinearGradient
          colors={colors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            left: 10,
            right: 10,
            height: 1,
            backgroundColor: c.specular,
          }}
        />
        {stripe ? (
          <LinearGradient
            colors={[stripe, `${stripe}99`]}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 3.5 }}
          />
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** Small uppercase label — the web's `text-dim uppercase tracking-widest`. */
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
        { color: c.dim, fontSize: 11, fontWeight: "600", letterSpacing: 1.2, textTransform: "uppercase" },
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
      <Text style={{ color: c.text, fontSize: 28, fontWeight: "800", marginTop: 6 }}>
        {title}
        <Text style={{ color: c.accent }}>.</Text>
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
  /** Ionicons name. Falls back to the accent rule when omitted. */
  icon?: React.ComponentProps<typeof Ionicons>["name"];
  tint?: string;
}) {
  const c = useColors();
  const isDark = useIsDark();
  const color = tint ?? c.accent;
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1, minWidth: 0 }}>
        {icon ? (
          // A small tinted chip. Gives each section a glanceable identity
          // instead of six identical grey captions down the screen.
          <View style={[styles.sectionIcon, { backgroundColor: tintGradient(color, isDark)[0] }]}>
            <Ionicons name={icon} size={12} color={color} />
          </View>
        ) : (
          <View style={{ width: 3, height: 13, borderRadius: 2, backgroundColor: color }} />
        )}
        <Label numberOfLines={1}>{title}</Label>
      </View>
      {right}
    </View>
  );
}

// ── StatCard — {label, value, sub, color} exactly as the web's ──────────────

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
  // No bar along the top edge. At an 18px corner radius a 2.5px line at y=0
  // falls almost entirely outside the card's silhouette at both ends, so it
  // reads as a detached floating line however it's clipped or inset. The tinted
  // surface carries the same meaning and follows the curve.
  return (
    <Card tint={color} style={{ flex, padding: Spacing.md, minWidth: 0 }}>
      <Label style={{ fontSize: 9.5, letterSpacing: 0.9 }} numberOfLines={1}>
        {label}
      </Label>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{
          color: color ?? c.text,
          fontSize: 21,
          fontWeight: "800",
          letterSpacing: -0.4,
          marginTop: 7,
          ...Type.numeric,
        }}
      >
        {value}
      </Text>
      {sub ? (
        <Text numberOfLines={2} style={{ color: c.dim, fontSize: 10, marginTop: 4, lineHeight: 14 }}>
          {sub}
        </Text>
      ) : null}
    </Card>
  );
}

export function StatRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.statRow}>{children}</View>;
}

// ── Badges ──────────────────────────────────────────────────────────────────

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
  const isDark = useIsDark();
  // Outlined badges get a faint wash of their own colour rather than sitting
  // hollow — legible at 9px without shouting.
  const wash = tintGradient(color, isDark)[0];
  return (
    <View
      style={{
        paddingHorizontal: small ? 8 : 9,
        paddingVertical: small ? 3 : 4,
        borderRadius: Radius.full,
        borderWidth: 1,
        borderColor: filled ? color : `${color}4D`,
        backgroundColor: filled ? color : wash,
      }}
    >
      <Text
        style={{
          color: filled ? (isDark ? "#0A0A0A" : "#FFFFFF") : color,
          fontSize: small ? 9 : 10,
          fontWeight: "800",
          letterSpacing: 0.6,
        }}
      >
        {text}
      </Text>
    </View>
  );
}

/** Statistical-significance mark from the rankings t-test: ✓ or ≈. */
export function SigMark({ significant }: { significant?: boolean }) {
  const c = useColors();
  if (significant === undefined) return null;
  return (
    <Text style={{ color: significant ? c.green : c.dim, fontSize: 12, fontWeight: "700" }}>
      {significant ? "✓" : "≈"}
    </Text>
  );
}

// ── Buttons ─────────────────────────────────────────────────────────────────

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
  const isDark = useIsDark();
  const tint = variant === "danger" ? c.red : c.accent;
  const solid = variant === "primary";

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        {
          borderRadius: Radius.full,
          borderWidth: 1,
          borderColor: solid ? "transparent" : `${tint}80`,
          overflow: "hidden",
          opacity: disabled ? 0.4 : 1,
          // Scale beats an opacity dip: it reads as a press rather than a
          // momentary render glitch.
          transform: [{ scale: pressed ? 0.975 : 1 }],
        },
        solid && !disabled && elevation(isDark, 2),
        style,
      ]}
    >
      {solid ? (
        // Primary is a flat brand fill with white type. The brand purple is too
        // dark to read as text on black, so it only ever appears as this fill.
        // Destructive actions stay outlined: a big filled red button invites
        // the tap it is trying to make you think about.
        <View style={[StyleSheet.absoluteFill, { backgroundColor: c.brand }]} />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: tintGradient(tint, isDark)[0] }]} />
      )}
      <View style={styles.buttonInner}>
        {loading ? <ActivityIndicator size="small" color={solid ? c.onBrand : tint} /> : null}
        <Text style={{ color: solid ? c.onBrand : tint, fontWeight: "800", fontSize: 13, letterSpacing: 0.2 }}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

/** Horizontal segmented control — used for sub-screens and long/short toggles. */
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
  const c = useColors();
  const isDark = useIsDark();
  const content = (
    <View style={[styles.segmented, { backgroundColor: "transparent" }]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            style={{
              paddingVertical: 6,
              paddingHorizontal: 12,
              borderRadius: Radius.full,
              backgroundColor: active ? c.accent : c.surface,
              borderWidth: 1,
              borderColor: active ? c.accent : c.border,
              ...(active ? elevation(isDark, 1, c.accent) : null),
            }}
          >
            <Text
              style={{
                color: active ? c.onBrand : c.soft,
                fontSize: 11,
                fontWeight: active ? "700" : "600",
              }}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
  if (!scroll) return content;
  return <FadingScrollRow background={c.bg}>{content}</FadingScrollRow>;
}

// How far past an edge the row must sit before that edge's fade appears.
// A couple of pixels keeps a bounce or a rounding error from flashing a fade
// when the row is already resting on that end.
const EDGE_FADE_W = 28;
const EDGE_EPS = 4;

function scrollEdgeFades(x: number, viewport: number, content: number): { left: boolean; right: boolean } {
  if (viewport <= 0 || content <= viewport + EDGE_EPS) return { left: false, right: false };
  return {
    left: x > EDGE_EPS,
    right: x + viewport < content - EDGE_EPS,
  };
}

/** Same RGB as the page, so the ramp doesn't pass through black on the way to transparent. */
function fadeStops(hex: string): { solid: string; clear: string } {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((ch) => ch + ch).join("") : h, 16);
  const rgb = `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
  return { solid: `rgba(${rgb},1)`, clear: `rgba(${rgb},0)` };
}

/**
 * Horizontal chip row with a soft edge fade wherever more chips sit off-screen.
 * The fades are siblings of the scroller, so they stay on the viewport edges
 * while the chips move underneath.
 */
export function FadingScrollRow({ children, background }: { children: React.ReactNode; background: string }) {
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
          <LinearGradient
            colors={[solid, clear]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </View>
      ) : null}
      {edges.right && height > 0 ? (
        <View pointerEvents="none" style={[styles.edgeFade, { right: 0, height }]}>
          <LinearGradient
            colors={[clear, solid]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </View>
      ) : null}
    </View>
  );
}

// ── States ──────────────────────────────────────────────────────────────────

export function Loading({ text = "Loading…", sub }: { text?: string; sub?: string }) {
  const c = useColors();
  return (
    <View style={styles.centered}>
      <View
        style={{
          width: 46,
          height: 46,
          borderRadius: Radius.full,
          backgroundColor: c.accentBg,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator color={c.accent} />
      </View>
      <Text style={{ color: c.soft, fontSize: 13, marginTop: 12, fontWeight: "600" }}>{text}</Text>
      {sub ? (
        <Text style={{ color: c.dim, fontSize: 11, marginTop: 5, textAlign: "center", lineHeight: 16 }}>
          {sub}
        </Text>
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
      <View
        style={{
          width: 52,
          height: 52,
          borderRadius: 26,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.border,
          alignItems: "center",
          justifyContent: "center",
          marginBottom: 12,
        }}
      >
        <Text style={{ fontSize: 22 }}>{emoji}</Text>
      </View>
      <Text style={{ color: c.soft, fontSize: 14, fontWeight: "600", textAlign: "center" }}>
        {title}
      </Text>
      {hint ? (
        <Text style={{ color: c.dim, fontSize: 12, marginTop: 6, textAlign: "center", lineHeight: 17 }}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const c = useColors();
  return (
    <View style={styles.centered}>
      <Text style={{ fontSize: 30, marginBottom: 10 }}>⚠️</Text>
      <Text style={{ color: c.red, fontSize: 13, fontWeight: "700" }}>Something went wrong</Text>
      <Text style={{ color: c.dim, fontSize: 12, marginTop: 6, textAlign: "center", lineHeight: 17 }}>
        {message}
      </Text>
      {onRetry ? <Button label="Try again" variant="ghost" onPress={onRetry} style={{ marginTop: Spacing.md }} /> : null}
    </View>
  );
}

// Loading placeholders live in ./Skeleton; re-exported so screens keep a single
// import from "@/components/ui".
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

// ── Key/value line, used inside expanded rows ───────────────────────────────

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
  // FLEX ON BOTH SIDES, OR IT OVERFLOWS. The row is space-between, so without
  // it a long value ("entry 23884.9 · stop 23857.5 · target 23923.5") simply
  // runs off the edge of the card instead of wrapping — there is nothing in a
  // plain row telling a Text it may not exceed its parent. The key shrinks
  // only after the value has, and the value right-aligns and wraps.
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
  statRow: { flexDirection: "row", gap: Spacing.sm },
  sectionIcon: {
    width: 20,
    height: 20,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  segmented: {
    flexDirection: "row",
    gap: 6,
    alignSelf: "flex-start",
    paddingRight: 8,
  },
  edgeFade: {
    position: "absolute",
    top: 0,
    width: EDGE_FADE_W,
  },
  buttonInner: {
    paddingVertical: 12,
    paddingHorizontal: Spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  centered: { alignItems: "center", justifyContent: "center", paddingVertical: 48, paddingHorizontal: Spacing.lg },
  // alignItems flex-start, not center: once a value wraps to two lines, centre
  // alignment floats the key against the middle of the block and reads as a
  // mistake. gap keeps the two columns apart when both are near full width.
  kv: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start",
        paddingVertical: 4, gap: 12 },
});
