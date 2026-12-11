import React from "react";
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Constants from "expo-constants";
import * as Updates from "expo-updates";
import Ionicons from "@expo/vector-icons/Ionicons";
import { CapitalPanel } from "@/components/setups/Capital";
import { Badge, Button, Card, Label, SectionHeader, Segmented } from "@/components/ui";
import { signOut } from "@/lib/client";
import { API_BASE, IS_LOCAL_API } from "@/lib/config";
import { APP_TITLE, DEVELOPER } from "@/lib/developer";
import { useSession, useUpstoxStatus } from "@/lib/queries";
import { useUpstoxConnect } from "@/lib/useUpstoxConnect";
import { useAppStore, type ThemeMode } from "@/lib/store";
import { untilExpiry } from "@/lib/format";
import { Radius, Spacing, useColors, useIsDark } from "@/lib/theme";

// ─────────────────────────────────────────────────────────────────────────────
// Settings, opened from the header gear. Replaces the About tab: connection,
// appearance, capital, the how-to-read note, and sign out. Still the only
// diagnostics surface for which backend is in use and whether Upstox is live.
// ─────────────────────────────────────────────────────────────────────────────

const openURL = (url: string) => {
  Linking.openURL(url).catch(() =>
    Alert.alert("Couldn't open link", "No app on this device can handle that link."),
  );
};

function Row({
  icon,
  label,
  value,
  onPress,
  valueColor,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  value?: string;
  onPress?: () => void;
  valueColor?: string;
}) {
  const c = useColors();
  const body = (
    <View style={styles.row}>
      <Ionicons name={icon} size={16} color={c.dim} style={{ width: 22 }} />
      <Text style={{ color: c.soft, fontSize: 12, flex: 1 }}>{label}</Text>
      {value ? (
        <Text
          numberOfLines={1}
          style={{ color: valueColor ?? c.text, fontSize: 12, fontWeight: "600", maxWidth: "55%" }}
        >
          {value}
        </Text>
      ) : null}
      {onPress ? <Ionicons name="chevron-forward" size={14} color={c.dim} /> : null}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      {body}
    </Pressable>
  );
}

export default function SettingsScreen() {
  const c = useColors();
  const isDark = useIsDark();
  const themeMode = useAppStore((s) => s.themeMode);
  const setThemeMode = useAppStore((s) => s.setThemeMode);
  const session = useSession();
  const upstox = useUpstoxStatus();
  const { connect, connecting } = useUpstoxConnect();

  const version = Constants.expoConfig?.version ?? "1.0.0";
  const connected = Boolean(upstox.data?.connected && !upstox.data?.expired);
  // Market data now normally comes from a long-lived token on the backend, so
  // "CONNECTED" would imply a login that never happened — and the Connect button
  // below would be offering an action that changes nothing.
  const viaAnalytics = upstox.data?.source === "analytics";

  const confirmSignOut = () => {
    Alert.alert(
      "Sign out?",
      "You'll need your PIN and a fresh Upstox connection to get back in.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Sign out", style: "destructive", onPress: () => void signOut() },
      ],
    );
  };

  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: Spacing.md, paddingBottom: Spacing.xxl }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Identity. Only bottom padding — the ScrollView already supplies the
            top inset, and doubling them left a visible gap under the header. */}
        <View style={{ alignItems: "center", paddingBottom: Spacing.lg }}>
          <View
            style={{
              width: 62,
              height: 62,
              borderRadius: Radius.lg,
              backgroundColor: c.accentBg,
              borderWidth: 1,
              borderColor: c.accent,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="trending-up" size={28} color={c.accent} />
          </View>
          <Text style={{ color: c.text, fontSize: 24, fontWeight: "800", marginTop: Spacing.md }}>
            {APP_TITLE}
            <Text style={{ color: c.accent }}>.</Text>
          </Text>
          <Text style={{ fontSize: 13, fontWeight: "700", marginTop: 3 }}>
            <Text style={{ color: c.dim }}>by </Text>
            <Text style={{ color: c.accent }}>{DEVELOPER.name}</Text>
          </Text>
          <Text style={{ color: c.dim, fontSize: 12, marginTop: 6 }}>
            F&amp;O seasonality &amp; trade setups · v{version}
          </Text>
        </View>

        <Card style={{ padding: Spacing.md }}>
          <Text style={{ color: c.soft, fontSize: 12, lineHeight: 18 }}>
            Ranks the NSE F&amp;O universe by historical monthly seasonal edge, then layers on live
            price tooling — position sizing, a swing-low mean-reversion screener and early-entry
            scanning. A personal tool, not a product.
          </Text>
        </Card>

        {/* Developer */}
        <SectionHeader title="Developer" icon="person" tint={c.purple} />
        <Card style={{ padding: Spacing.md }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.md }}>
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: Radius.full,
                backgroundColor: c.purple,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ color: "#fff", fontSize: 17, fontWeight: "800" }}>
                {DEVELOPER.name
                  .split(" ")
                  .map((w) => w[0])
                  .join("")
                  .slice(0, 2)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontSize: 15, fontWeight: "700" }}>
                {DEVELOPER.name}
              </Text>
              <Text style={{ color: c.dim, fontSize: 11, marginTop: 2 }}>{DEVELOPER.tagline}</Text>
            </View>
          </View>

          <View style={{ marginTop: Spacing.md, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 4 }}>
            <Row
              icon="mail-outline"
              label="Email"
              value={DEVELOPER.email}
              onPress={() => openURL(`mailto:${DEVELOPER.email}`)}
            />
            <Row
              icon="logo-github"
              label="GitHub"
              value={`@${DEVELOPER.github.split("/").pop()}`}
              onPress={() => openURL(DEVELOPER.github)}
            />
            <Row
              icon="code-slash-outline"
              label="Source"
              value="NSE-Dashboard"
              onPress={() => openURL(DEVELOPER.repo)}
            />
          </View>
        </Card>

        {/* Connection */}
        <SectionHeader title="Connection" icon="link" />
        <Card style={{ padding: Spacing.md }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ color: c.soft, fontSize: 12 }}>Upstox</Text>
            <Badge
              text={
                viaAnalytics
                  ? "ANALYTICS TOKEN"
                  : connected
                    ? "CONNECTED"
                    : upstox.data?.expired
                      ? "EXPIRED"
                      : "NOT CONNECTED"
              }
              color={connected ? c.green : upstox.data?.expired ? c.amber : c.dim}
              small
            />
          </View>
          {viaAnalytics ? (
            <Text style={{ color: c.dim, fontSize: 11, marginTop: 6, lineHeight: 16 }}>
              Prices come from the backend&apos;s long-lived token — no daily login needed.
            </Text>
          ) : !connected ? (
            <Button
              label={connecting ? "Connecting…" : "Connect Upstox"}
              onPress={connect}
              loading={connecting}
              style={{ marginTop: Spacing.md }}
            />
          ) : null}

          <View style={{ marginTop: Spacing.sm, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 4 }}>
            <Row
              icon="time-outline"
              label="Session ends in"
              value={untilExpiry(session.data?.expiresAt ?? null)}
            />
            <Row
              icon="cloud-outline"
              label="Backend"
              value={API_BASE.replace(/^https?:\/\//, "")}
              valueColor={IS_LOCAL_API ? c.amber : undefined}
            />
            {/* Which JS bundle is actually running. Without this there's no way
                to tell an OTA update that landed from one that hasn't yet —
                updates download in the background and apply on the NEXT launch. */}
            <Row
              icon="cube-outline"
              label="JS bundle"
              value={
                Updates.isEmbeddedLaunch
                  ? "embedded (as shipped)"
                  : Updates.updateId
                    ? `OTA ${Updates.updateId.slice(0, 8)}`
                    : "development"
              }
              valueColor={Updates.isEmbeddedLaunch ? c.dim : c.green}
            />
            {Updates.createdAt ? (
              <Row
                icon="calendar-outline"
                label="Bundle date"
                value={new Date(Updates.createdAt).toLocaleString("en-IN")}
              />
            ) : null}
          </View>

          <Text style={{ color: c.dim, fontSize: 10, marginTop: Spacing.sm, lineHeight: 15 }}>
            Upstox tokens expire at 03:30 IST daily and there is no refresh token — reconnecting
            once a day is expected, not a fault. Everything except Swing Low and Early Entry works
            without it.
          </Text>
        </Card>

        <SectionHeader title="Appearance" icon="options" />
        <Card style={{ padding: Spacing.md }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Ionicons
              name={isDark ? "moon-outline" : "sunny-outline"}
              size={16}
              color={c.dim}
              style={{ width: 22 }}
            />
            <Text style={{ color: c.soft, fontSize: 12, flex: 1 }}>Appearance</Text>
          </View>
          <View style={{ marginTop: Spacing.sm }}>
            <Segmented<ThemeMode>
              value={themeMode}
              onChange={setThemeMode}
              options={[
                { value: "system", label: "System" },
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
              ]}
            />
          </View>
          <Text style={{ color: c.dim, fontSize: 10, marginTop: Spacing.sm, lineHeight: 15 }}>
            {themeMode === "system"
              ? `Following your device, currently ${isDark ? "dark" : "light"}.`
              : "Fixed regardless of your device setting."}
          </Text>
        </Card>

        <View style={{ marginTop: Spacing.lg }}>
          <CapitalPanel />
        </View>

        {/* Method + disclaimer */}
        <SectionHeader title="How to read the numbers" icon="school" tint={c.amber} />
        <Card style={{ padding: Spacing.md }}>
          <Label style={{ fontSize: 10 }}>Data</Label>
          <Text style={{ color: c.soft, fontSize: 11, marginTop: 5, lineHeight: 17 }}>
            Seasonality comes from a monthly-return snapshot going back to 2009, refreshed when a
            month closes. Real price levels come from Upstox daily candles. The app computes almost
            nothing itself — it renders what the same backend serves the web dashboard, so the two
            never disagree.
          </Text>

          <Label style={{ fontSize: 10, marginTop: Spacing.md }}>Caveat</Label>
          <Text style={{ color: c.soft, fontSize: 11, marginTop: 5, lineHeight: 17 }}>
            Win rates are historical frequencies over completed months, not forecasts. A 90% win
            rate on six years is a far smaller claim than the same figure on eighteen, which is why
            sample sizes sit next to every statistic and the significance mark (✓ / ≈) is shown at
            all. Backtests are in-sample by construction. Nothing here is investment advice.
          </Text>
        </Card>

        <View style={{ marginTop: Spacing.lg }}>
          <Button label="Sign out" variant="danger" onPress={confirmSignOut} />
        </View>

        <Text style={{ color: c.dim, fontSize: 11, textAlign: "center", marginTop: Spacing.xl }}>
          ⚛️ Built with React Native · Expo
        </Text>
        <Text style={{ color: c.dim, fontSize: 10, textAlign: "center", marginTop: 4 }}>
          © {new Date().getFullYear()} {DEVELOPER.name}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10 },
});
