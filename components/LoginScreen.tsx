import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { BullMark } from "@/components/BullMark";
import { ApiError } from "@/lib/client";
import { IS_LOCAL_API, API_BASE } from "@/lib/config";
import { APP_TITLE, DEVELOPER } from "@/lib/developer";
import { useLogin } from "@/lib/queries";
import { Radius, Spacing, useColors } from "@/lib/theme";
import { PinInput } from "./PinInput";

// ─────────────────────────────────────────────────────────────────────────────
// PIN gate. Six digits, auto-submitting on the sixth.
//
// The backend locks out after 5 wrong attempts with an escalating cooldown and
// returns 429 + retryAfter; we count that down in place rather than letting the
// user keep tapping into a wall.
// ─────────────────────────────────────────────────────────────────────────────

export function LoginScreen({ onAuthenticated }: { onAuthenticated: () => void }) {
  const c = useColors();
  const login = useLogin();
  const [message, setMessage] = useState<string | null>(null);
  const [lockedFor, setLockedFor] = useState(0);
  const [failed, setFailed] = useState(false);

  // Tick the lockout down so the user can see when they may try again.
  useEffect(() => {
    if (lockedFor <= 0) return;
    const t = setTimeout(() => setLockedFor((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [lockedFor]);

  const submit = async (pin: string) => {
    setMessage(null);
    setFailed(false);
    try {
      await login.mutateAsync(pin);
      onAuthenticated();
    } catch (e) {
      setFailed(true);
      if (e instanceof ApiError) {
        setMessage(e.message);
        if (e.isLockedOut && e.retryAfter) setLockedFor(e.retryAfter);
      } else {
        setMessage("Login failed. Please try again.");
      }
    }
  };

  const locked = lockedFor > 0;

  const { height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const availableHeight = height - insets.top - insets.bottom;
  const compact = availableHeight < 700 || fontScale > 1.15;
  const tight = availableHeight < 590 || fontScale > 1.4;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.bg }]}>
      <View style={[styles.content, compact && styles.contentCompact, tight && styles.contentTight]}>
        <View style={[styles.mark, compact && styles.markCompact]}>
          <BullMark size={tight ? 36 : compact ? 44 : 56} />
        </View>
        <Text style={[styles.brand, compact && styles.brandCompact, { color: c.text }]}>
          {APP_TITLE}
        </Text>
        <Text style={styles.byline}>
          <Text style={{ color: c.dim }}>by </Text>
          <Text style={{ color: c.accent }}>{DEVELOPER.name}</Text>
        </Text>
        {!tight && (
          <Text style={[styles.tagline, { color: c.dim }]}>
            F&O seasonality &amp; trade setups
          </Text>
        )}

        <View style={[styles.pinArea, compact && styles.pinAreaCompact, tight && styles.pinAreaTight]}>
          {!tight && (
            <View
              style={[
                styles.lockBadge,
                compact && styles.lockBadgeCompact,
                {
                  backgroundColor: locked ? c.redBg : c.accentBg,
                  borderColor: locked ? c.red : c.accent,
                },
              ]}
            >
              <Ionicons name={locked ? "lock-closed" : "keypad-outline"} size={20} color={locked ? c.red : c.accent} />
            </View>
          )}

          <Text style={[styles.prompt, compact && styles.promptCompact, { color: locked ? c.red : c.soft }]}>
            {locked ? `Locked — try again in ${lockedFor}s` : "Unlock BullDesk"}
          </Text>

          <PinInput
            compact={compact}
            onComplete={submit}
            disabled={login.isPending || locked}
            error={failed}
          />

          {/* Reserve room so the keypad does not jump when feedback appears. */}
          <View style={[styles.messageSlot, compact && styles.messageSlotCompact]}>
            {login.isPending ? (
              <View style={styles.checkingRow}>
                <ActivityIndicator size="small" color={c.accent} />
                <Text style={{ color: c.dim, fontSize: 12 }}>Checking…</Text>
              </View>
            ) : message ? (
              <Text accessibilityLiveRegion="polite" style={{ color: c.red, fontSize: 12, textAlign: "center" }}>{message}</Text>
            ) : null}
          </View>
        </View>

        <View style={[styles.footer, compact && styles.footerCompact]}>
          <Text style={[styles.footnote, { color: c.dim }]}>
            After the PIN you&apos;ll connect Upstox — it expires at 03:30 IST daily.
          </Text>
          {IS_LOCAL_API ? (
            <Text style={[styles.footnote, { color: c.amber, marginTop: 6 }]}>
              Dev build → {API_BASE}
            </Text>
          ) : null}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  // A bounded, non-scrolling screen. The PIN pad is already part of the UI;
  // compact layouts reduce decorative spacing instead of adding a scroll view.
  content: {
    flex: 1,
    justifyContent: "flex-start",
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.md,
  },
  contentCompact: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.md, paddingBottom: Spacing.sm },
  contentTight: { paddingTop: Spacing.sm },
  mark: { alignItems: "center", marginBottom: Spacing.sm },
  markCompact: { marginBottom: Spacing.xs },
  brand: { fontSize: 34, fontWeight: "800", textAlign: "center", letterSpacing: -0.5 },
  brandCompact: { fontSize: 29 },
  byline: { fontSize: 14, fontWeight: "700", textAlign: "center", marginTop: 4 },
  tagline: { fontSize: 12, textAlign: "center", marginTop: 6, letterSpacing: 0.6 },
  pinArea: { marginTop: Spacing.lg, alignItems: "center" },
  pinAreaCompact: { marginTop: Spacing.md },
  pinAreaTight: { marginTop: Spacing.sm },
  lockBadge: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.sm,
  },
  lockBadgeCompact: { width: 36, height: 36, marginBottom: Spacing.xs },
  prompt: { fontSize: 13, textAlign: "center", marginBottom: Spacing.md, fontWeight: "600" },
  promptCompact: { marginBottom: Spacing.xs },
  messageSlot: { minHeight: 34, justifyContent: "center", marginTop: Spacing.sm },
  messageSlotCompact: { marginTop: Spacing.xs },
  checkingRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  footer: { marginTop: "auto", paddingTop: Spacing.md },
  footerCompact: { paddingTop: Spacing.xs },
  footnote: { fontSize: 11, textAlign: "center", lineHeight: 16 },
});
