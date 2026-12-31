import React, { useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Card, Skeleton } from "@/components/ui";
import {
  emptyStatus,
  isMcxWorkerFresh,
  manualMcxCall,
  manualMcxQuoteLevels,
  mcxAlertLabel,
  symbolLabel,
  type McxAlert,
  type McxIdea,
  type McxManualStage,
  type McxManualCall,
  type McxStatusView,
} from "@/lib/mcxModel";
import { useMcxAlerts, useMcxPaperTrades, useMcxStatus } from "@/lib/mcxApi";
import { McxAutomationControls } from "./McxAutomationControls";
import { McxPaperPerformance } from "./McxPaperPerformance";
import { registerMcxPushNotifications, supportsMcxPush } from "@/lib/pushNotifications";
import { DASH } from "@/lib/format";
import { Spacing, Type, useColors, type AppColors } from "@/lib/theme";

function price(value: number | null): string {
  return value == null ? DASH : value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

function stamp(value: string | null): string {
  if (!value) return DASH;
  // A timezone-less server timestamp is shown as supplied, not interpreted
  // as the phone timezone or claimed to be IST.
  if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata", day: "2-digit", month: "short",
    hour: "2-digit", minute: "2-digit", hour12: true,
  }) + " IST";
}

function sessionLabel(value: string | null): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "Session not available";
  return new Date(value + "T12:00:00+05:30").toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", year: "numeric",
  });
}

function stageColor(c: AppColors, stage: McxManualStage): string {
  switch (stage) {
    case "CONFIRMED": return c.green;
    case "TRACKING":
    case "BREAKEVEN": return c.accent;
    case "WAITING":
    case "UPCOMING":
    case "STALE": return c.amber;
    default: return c.soft;
  }
}

function PriceCell({ label, value, color, large }: { label: string; value: number | null; color: string; large?: boolean }) {
  const c = useColors();
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
      <Text style={{ color: c.soft, fontSize: 11, fontWeight: "600" }}>{label}</Text>
      <Text adjustsFontSizeToFit numberOfLines={1} minimumFontScale={0.72} style={{ color, fontWeight: "800", fontSize: large ? 26 : 20, ...Type.numeric }}>
        {price(value)}
      </Text>
    </View>
  );
}

function EntryCalculator({ call, atr }: { call: McxManualCall; atr: number | null }) {
  const c = useColors();
  const [quote, setQuote] = useState("");
  const hasQuote = /^\d+(?:\.\d+)?$/.test(quote.trim());
  const levels = hasQuote ? manualMcxQuoteLevels(call, atr, Number(quote)) : null;
  if (atr == null || atr <= 0) return null;
  return (
    <View style={{ backgroundColor: c.surface, borderRadius: 10, padding: 12, gap: 10 }}>
      <Text style={{ color: c.text, fontSize: 13, fontWeight: "700" }}>Check entry price</Text>
      <TextInput
        accessibilityLabel="Current broker entry price"
        placeholder="Enter current broker quote"
        placeholderTextColor={c.dim}
        value={quote}
        onChangeText={setQuote}
        keyboardType="decimal-pad"
        maxLength={16}
        style={{ backgroundColor: c.card, color: c.text, borderWidth: 1, borderColor: c.borderStrong, borderRadius: 8, padding: 11, fontSize: 15, ...Type.numeric }}
      />
      {quote.trim() && !levels ? (
        <Text style={{ color: c.red, fontSize: 12, lineHeight: 18 }}>Price is outside the positive-risk / one-ATR limit. This quote does not meet the strategy risk rule.</Text>
      ) : levels ? (
        <>
          <View style={styles.row}>
            <PriceCell label="Calculated target" value={levels.target} color={c.green} />
            <PriceCell label="Move SL at" value={levels.breakeven} color={c.accent} />
          </View>
          <Text style={{ color: c.dim, fontSize: 11, lineHeight: 16 }}>Risk: {price(levels.risk)} points. Calculation only; verify timing, actual fill and allowed price ticks in your broker.</Text>
        </>
      ) : null}
    </View>
  );
}

function SignalCard({ idea, status, now }: { idea: McxIdea; status: McxStatusView; now: number }) {
  const c = useColors();
  const call = manualMcxCall(status, idea, now);
  const tint = stageColor(c, call.stage);
  const sideColor = call.side === "BUY" ? c.green : c.red;
  const tracking = call.stage === "TRACKING" || call.stage === "BREAKEVEN";
  const confirmed = call.stage === "CONFIRMED";
  const showRiskRule = call.showLevels && !tracking;
  return (
    <Card flat style={{ padding: 16, gap: 14 }}>
      <View style={styles.row}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: c.text, fontSize: 19, fontWeight: "800" }}>{symbolLabel(idea.symbol)}</Text>
          <Text style={{ color: c.soft, fontSize: 12, marginTop: 4 }}>
            {idea.symbol}{idea.contract ? ` · ${idea.contract}` : ""}
          </Text>
        </View>
        {call.side ? (
          <View style={{ paddingHorizontal: 11, paddingVertical: 6, borderRadius: 8, backgroundColor: call.side === "BUY" ? c.greenBg : c.redBg }}>
            <Text style={{ color: sideColor, fontSize: 14, fontWeight: "800" }}>{call.side}</Text>
          </View>
        ) : null}
      </View>

      <View style={[styles.stateBox, { backgroundColor: `${tint}14`, borderColor: `${tint}35` }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
          <Ionicons name={confirmed ? "checkmark-circle-outline" : tracking ? "pulse-outline" : "time-outline"} size={18} color={tint} />
          <Text style={{ flex: 1, color: tint, fontSize: 14, fontWeight: "800" }}>{call.label}</Text>
        </View>
        <Text style={{ color: c.soft, fontSize: 12, lineHeight: 18, marginTop: 6 }}>{call.detail}</Text>
      </View>

      {call.showLevels ? (
        <>
          <View style={[styles.priceRow, { borderBottomColor: c.border }]}>
            <PriceCell label={tracking ? "Strategy entry" : "Breakout level"} value={call.referenceEntry} color={c.text} large />
            <PriceCell label={tracking ? "Strategy stop" : "Stop loss"} value={call.stop} color={c.red} large />
          </View>
          <View style={styles.row}>
            <PriceCell label={tracking ? "Strategy target" : "Target · estimate"} value={call.target} color={c.green} />
            <PriceCell label={tracking ? "Breakeven trigger" : "Move SL at · estimate"} value={call.breakeven} color={c.accent} />
          </View>
          {showRiskRule ? (
            <Text style={{ color: c.dim, fontSize: 11, lineHeight: 16 }}>
              Target and breakeven are estimates from the breakout level. The strategy recalculates them from entry; entry-to-stop risk must be positive and no more than one daily ATR.
              {idea.atr14 != null && idea.atr14 > 0 ? ` (ATR: ${price(idea.atr14)})` : ""}
            </Text>
          ) : null}
          {confirmed ? <EntryCalculator key={`${status.session_date}-${idea.symbol}-${call.stop}`} call={call} atr={idea.atr14} /> : null}
          {idea.ltp != null && idea.ltp > 0 ? (
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, paddingTop: 10 }}>
              <Text style={{ color: c.dim, fontSize: 12, flex: 1 }}>Last server price (not live quote)</Text>
              <Text style={{ color: c.text, fontSize: 13, fontWeight: "700", ...Type.numeric }}>{price(idea.ltp)}</Text>
            </View>
          ) : null}
        </>
      ) : null}
    </Card>
  );
}

function AlertRow({ alert }: { alert: McxAlert }) {
  const c = useColors();
  const tint = alert.event === "ENTRY_TRIGGERED" ? c.green : alert.event === "EXIT_SIGNAL" ? c.red : c.accent;
  return (
    <View style={{ flexDirection: "row", gap: 10, paddingVertical: 12 }}>
      <View style={{ width: 32, height: 32, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: c.surface }}>
        <Ionicons name={alert.event === "EXIT_SIGNAL" ? "exit-outline" : "notifications-outline"} size={16} color={tint} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: c.text, fontSize: 13, fontWeight: "700" }}>
          {alert.symbol ? `${symbolLabel(alert.symbol)} · ` : ""}{mcxAlertLabel(alert.event)}
        </Text>
        <Text style={{ color: c.dim, fontSize: 11, marginTop: 3 }}>{alert.timestamp ? stamp(alert.timestamp) : "Time not supplied"}</Text>
        {alert.message ? <Text style={{ color: c.soft, fontSize: 12, lineHeight: 17, marginTop: 4 }}>{alert.message}</Text> : null}
      </View>
    </View>
  );
}

export function AutoMcxScreen() {
  const c = useColors();
  const statusQuery = useMcxStatus();
  const alertsQuery = useMcxAlerts();
  const paperTradesQuery = useMcxPaperTrades();
  const [now, setNow] = useState(Date.now);
  const [pulling, setPulling] = useState(false);
  const [showAllAlerts, setShowAllAlerts] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [pushMessage, setPushMessage] = useState<string | null>(null);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, []);

  const status = statusQuery.data ?? emptyStatus();
  const fresh = isMcxWorkerFresh(status, now);
  const alerts = alertsQuery.data ?? [];
  const pending = statusQuery.isPending && !statusQuery.data;
  const refresh = () => {
    setPulling(true);
    setNow(Date.now());
    void Promise.all([statusQuery.refetch(), alertsQuery.refetch(), paperTradesQuery.refetch()]).finally(() => {
      setNow(Date.now());
      setPulling(false);
    });
  };
  const enableAlerts = async () => {
    if (registering) return;
    setRegistering(true);
    setPushMessage(null);
    try {
      await registerMcxPushNotifications();
      setPushMessage("Device registered. Delivery still depends on Android settings and the server.");
    } catch (error) {
      setPushMessage(error instanceof Error ? error.message : "Device registration could not be verified.");
    } finally {
      setRegistering(false);
    }
  };

  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ padding: 16, paddingBottom: Spacing.xxl, gap: 16 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={refresh} tintColor={c.accent} />}
      >
        <View style={{ gap: 5 }}>
          <View style={styles.row}>
            <Text style={{ color: c.text, fontSize: 24, fontWeight: "800", flex: 1 }}>Daily trade calls</Text>
            <View style={{ borderRadius: 7, paddingVertical: 5, paddingHorizontal: 9, backgroundColor: c.accentBg }}>
              <Text style={{ color: c.accent, fontWeight: "800", fontSize: 11 }}>MANUAL</Text>
            </View>
          </View>
          <Text style={{ color: c.soft, fontSize: 13 }}>{sessionLabel(status.session_date)}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: fresh ? c.green : c.amber }} />
            <Text style={{ color: c.dim, fontSize: 11, flex: 1 }}>
              {pending ? "Fetching strategy feed…" : status.connected ? `Server check: ${stamp(status.last_tick_at)}${fresh ? "" : " · stale"}` : "Signal feed unavailable"}
            </Text>
          </View>
        </View>

        {status.connected && status.mode !== "PAPER" ? (
          <Card flat tint={status.mode === "LIVE" ? c.red : c.amber} style={{ padding: 13 }}>
            <Text style={{ color: status.mode === "LIVE" ? c.red : c.amber, fontWeight: "800", fontSize: 13 }}>
              {status.mode === "LIVE" ? "Warning: server reports LIVE mode" : "Signal engine reports OFF"}
            </Text>
            <Text style={{ color: c.soft, fontSize: 12, lineHeight: 18, marginTop: 5 }}>
              {status.mode === "LIVE" ? "The backend reports live automation. Do not assume manual-only execution; verify any existing orders and positions in Upstox." : "A manual call is not verified while the strategy engine is OFF. Check the server before relying on alerts."}
            </Text>
          </Card>
        ) : status.connected && !status.armed ? (
          <Card flat tint={c.amber} style={{ padding: 12 }}>
            <Text style={{ color: c.amber, fontSize: 12, fontWeight: "700" }}>Server disarmed · notification delivery not verified</Text>
          </Card>
        ) : null}

        <McxAutomationControls status={status} />

        {pending ? (
          <View style={{ gap: 14 }}><Skeleton height={220} /><Skeleton height={220} /></View>
        ) : (
          status.ideas.map((idea) => <SignalCard key={idea.symbol} idea={idea} status={status} now={now} />)
        )}

        <McxPaperPerformance
          trades={paperTradesQuery.data}
          pending={paperTradesQuery.isPending}
          failed={paperTradesQuery.isError}
          updatedAt={paperTradesQuery.dataUpdatedAt}
          now={now}
        />

        <Card flat style={{ padding: 15, gap: 9 }}>
          <View style={styles.row}>
            <Ionicons name="notifications-outline" color={c.accent} size={20} />
            <Text style={{ color: c.text, fontSize: 15, fontWeight: "800", flex: 1 }}>Trade alerts</Text>
            {supportsMcxPush ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Register trade alerts" onPress={() => void enableAlerts()} disabled={registering} style={{ paddingVertical: 9, paddingHorizontal: 7 }}>
                <Text style={{ color: c.accent, fontWeight: "700", fontSize: 12 }}>{registering ? "Registering…" : "Enable / retry"}</Text>
              </Pressable>
            ) : null}
          </View>
          <Text style={{ color: c.soft, fontSize: 12, lineHeight: 18 }}>
            Plan ready means wait. An entry alert prompts you to check the confirmed setup; stop-to-breakeven and exit alerts refer to the strategy, not your actual broker orders.
          </Text>
          {pushMessage ? <Text accessibilityLiveRegion="polite" style={{ color: c.soft, fontSize: 12, lineHeight: 18 }}>{pushMessage}</Text> : null}
          <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, marginTop: 2 }}>
            {alertsQuery.isPending ? <Skeleton height={42} style={{ marginTop: 12 }} /> : alertsQuery.isError ? (
              <Text style={{ color: c.dim, fontSize: 12, paddingTop: 12 }}>Alert history could not be loaded. Pull to refresh.</Text>
            ) : alerts.length === 0 ? (
              <Text style={{ color: c.dim, fontSize: 12, paddingTop: 12 }}>No recent MCX alerts returned.</Text>
            ) : (
              alerts.slice(0, showAllAlerts ? 20 : 4).map((alert, index) => (
                <View key={alert.id} style={{ borderTopWidth: index ? StyleSheet.hairlineWidth : 0, borderTopColor: c.border }}>
                  <AlertRow alert={alert} />
                </View>
              ))
            )}
          </View>
          {!alertsQuery.isError && alerts.length > 4 ? (
            <Pressable accessibilityRole="button" onPress={() => setShowAllAlerts(!showAllAlerts)} style={{ paddingVertical: 10, alignItems: "center" }}>
              <Text style={{ color: c.accent, fontSize: 13, fontWeight: "700" }}>{showAllAlerts ? "Show fewer alerts" : "Show all recent alerts"}</Text>
            </Pressable>
          ) : null}
        </Card>
        <Text style={{ color: c.dim, fontSize: 11, lineHeight: 17, paddingHorizontal: 2 }}>
          T2-B1 · 15-minute close confirmation · next-candle entry · intraday only. Orders, stop changes and exits are managed by you in your broker. Prices are strategy references, not guaranteed fills.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  stateBox: { borderWidth: 1, borderRadius: 10, padding: 12 },
  priceRow: { flexDirection: "row", gap: 12, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
});
