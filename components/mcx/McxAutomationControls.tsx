import React, { useRef, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Button, Card } from "@/components/ui";
import { useMcxKill } from "@/lib/mcxApi";
import { canRequestMcxKill, type McxStatusView } from "@/lib/mcxModel";
import { useMcxUpstoxConnect } from "@/lib/useMcxUpstoxConnect";
import { useColors } from "@/lib/theme";

/** Dormant automation controls. Nothing here activates LIVE or arms a bot. */
export function McxAutomationControls({ status }: { status: McxStatusView }) {
  const c = useColors();
  const upstox = useMcxUpstoxConnect();
  const kill = useMcxKill();
  const [expanded, setExpanded] = useState(false);
  const [killMessage, setKillMessage] = useState<{ text: string; warning: boolean } | null>(null);
  const latest = useRef(status);
  latest.current = status;
  const killInFlight = useRef(false);
  const reportedLive = canRequestMcxKill(status);
  const open = expanded || reportedLive;
  const token = status.upstox_token;
  const expiry = token.expires_at ? Date.parse(token.expires_at) : NaN;
  const expired = Number.isFinite(expiry) && expiry <= Date.now();
  const active = token.connected && !expired;
  const canConnect = status.connected && Boolean(token.login_url);
  const canKill = reportedLive && !kill.isPending;

  const connectUpstox = () => {
    const current = latest.current;
    if (!current.connected || !current.upstox_token.login_url || upstox.connecting || killInFlight.current) return;
    if (current.mode === "LIVE") {
      Alert.alert(
        "Reconnect while server is LIVE?",
        "Renewing the token while the engine is live may allow an already armed server to resume execution. Verify the engine and open broker positions before proceeding.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Connect Upstox", onPress: () => {
            const next = latest.current;
            if (next.connected && next.upstox_token.login_url && !killInFlight.current) void upstox.connect(next.upstox_token.login_url);
          } },
        ],
      );
      return;
    }
    void upstox.connect(current.upstox_token.login_url);
  };

  const requestKill = () => {
    if (!canRequestMcxKill(latest.current) || killInFlight.current || kill.isPending) return;
    Alert.alert(
      "Request emergency stop?",
      "This asks the server to stop automation, cancel pending MCX orders and attempt to close MCX positions. It may affect other MCX trades. Verify all orders and positions in Upstox afterwards; a successful request does not guarantee that you are flat.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Request kill switch", style: "destructive",
          onPress: () => {
            // Recheck mode after the confirmation dialog, and never repeat a
            // possibly accepted request after an ambiguous network failure.
            if (!canRequestMcxKill(latest.current) || killInFlight.current) return;
            killInFlight.current = true;
            setExpanded(true);
            setKillMessage(null);
            void kill.mutateAsync().then(() => {
              setKillMessage({ text: "Server acknowledged the request. Open Upstox and verify orders, positions and engine state. Closure is not verified by this screen.", warning: false });
            }).catch(() => {
              setKillMessage({ text: "Kill-switch outcome is unverified. Check orders and positions directly in Upstox. Do not assume that automation stopped.", warning: true });
            }).finally(() => { killInFlight.current = false; });
          },
        },
      ],
      { cancelable: true },
    );
  };

  return (
    <Card flat style={{ padding: 14, gap: 12 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open, disabled: reportedLive }}
        disabled={reportedLive}
        onPress={() => setExpanded((value) => !value)}
        style={{ flexDirection: "row", alignItems: "center", gap: 9, minHeight: 36 }}
      >
        <Ionicons name="settings-outline" size={19} color={reportedLive ? c.red : c.accent} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: c.text, fontWeight: "800", fontSize: 14 }}>Automation controls</Text>
          <Text style={{ color: reportedLive ? c.red : c.dim, fontSize: 11, marginTop: 3 }}>
            {status.connected ? `Server: ${status.mode} · ${status.armed ? "armed" : "disarmed"}` : "Server status unavailable"}
          </Text>
        </View>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={17} color={c.dim} />
      </Pressable>

      {open ? (
        <View style={{ gap: 12, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 12 }}>
          <View style={{ gap: 4 }}>
            <Text style={{ color: c.text, fontSize: 14, fontWeight: "700" }}>Upstox trading login</Text>
            <Text style={{ color: active ? c.green : c.amber, fontSize: 12, fontWeight: "700" }}>
              {status.connected ? active ? "Server reports token active" : "Trading token expired or missing" : "Token status unavailable"}
            </Text>
            {token.expires_at ? <Text style={{ color: c.dim, fontSize: 11 }}>Expires: {token.expires_at}</Text> : null}
            <Text style={{ color: c.soft, fontSize: 12, lineHeight: 17 }}>
              {status.connected ? `MCX order permission: ${token.mcx_orders_enabled ? "reported enabled (not independently verified)" : "not verified"}` : "Reconnect to the signal server first."}
            </Text>
            <Text style={{ color: c.dim, fontSize: 11, lineHeight: 16 }}>Used for future automation; not required for manual signals.</Text>
          </View>
          <Button
            label={upstox.connecting ? "Connecting…" : "Connect Upstox"}
            onPress={connectUpstox}
            loading={upstox.connecting}
            disabled={!canConnect || kill.isPending}
          />
          {status.connected && !token.login_url ? <Text style={{ color: c.amber, fontSize: 12 }}>The server did not provide a dedicated MCX login URL.</Text> : null}
          {upstox.error ? <Text accessibilityLiveRegion="polite" style={{ color: c.red, fontSize: 12 }}>{upstox.error}</Text> : null}
          <View style={{ gap: 5, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 12 }}>
            <Text style={{ color: c.text, fontSize: 14, fontWeight: "800" }}>Emergency kill switch</Text>
            <Text style={{ color: c.soft, fontSize: 12, lineHeight: 18 }}>
              {reportedLive
                ? "Available because the server reports LIVE. It can affect other MCX orders and positions. Always verify the outcome in Upstox."
                : "Reserved for live automation. Disabled here in PAPER / OFF or when the server is unreachable, so your paper tracking is not interrupted. Manage your manual positions in Upstox."}
            </Text>
          </View>
          <Button
            label="Kill switch / flatten"
            variant="danger"
            onPress={requestKill}
            loading={kill.isPending}
            disabled={!canKill}
          />
          {killMessage ? (
            <Text accessibilityLiveRegion="polite" style={{ color: killMessage.warning ? c.red : c.amber, fontSize: 12, lineHeight: 18 }}>{killMessage.text}</Text>
          ) : null}
          <Text style={{ color: c.dim, fontSize: 11, lineHeight: 16 }}>LIVE activation and arming remain unavailable here until the backend safety checks are complete.</Text>
        </View>
      ) : null}
    </Card>
  );
}
