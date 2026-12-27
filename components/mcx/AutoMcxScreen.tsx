import React, { useMemo, useState } from "react";
import {
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Label,
  SectionHeader,
  TrackSelector,
  UnderlineTabBar,
  SkeletonScreen,
  StatCard,
  StatRow,
} from "@/components/ui";
import {
  STRATEGY_RULES,
  biasLabel,
  exitReasonLabel,
  filterTrades,
  liveBlockers,
  statusLabel,
  symbolLabel,
  type McxIdea,
  type McxLedgerFilter,
  type McxMode,
  type McxStatusView,
  type McxTrade,
} from "@/lib/mcxModel";
import { useMcxArm, useMcxKill, useMcxMode, useMcxStatus, useMcxTrades } from "@/lib/mcxApi";
import { supportsMcxPush, testMcxPush } from "@/lib/pushNotifications";
import { useMcxUpstoxConnect } from "@/lib/useMcxUpstoxConnect";
import { DASH, num, rupees } from "@/lib/format";
import { TriggerBar } from "@/components/visuals";
import {
  Radius,
  Spacing,
  Type,
  deltaColor,
  hairline,
  useColors,
  useIsDark,
  type AppColors,
} from "@/lib/theme";

const MODE_OPTIONS: { value: McxMode; label: string }[] = [
  { value: "OFF", label: "OFF" },
  { value: "PAPER", label: "PAPER" },
  { value: "LIVE", label: "LIVE" },
];

const LEDGER_FILTERS: { value: McxLedgerFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "gold", label: "Gold Mini" },
  { value: "silver", label: "Silver Mini" },
  { value: "paper", label: "Paper" },
  { value: "live", label: "Live" },
];

function biasColor(c: AppColors, bias: McxIdea["bias"]): string {
  if (bias === "LONG") return c.green;
  if (bias === "SHORT") return c.red;
  return c.dim;
}

function ideaStatusColor(c: AppColors, status: McxIdea["status"]): string {
  if (status === "OPEN") return c.green;
  if (status === "BE_LOCKED") return c.accent;
  if (status === "CLOSED") return c.soft;
  if (status === "NO_TRADE") return c.dim;
  return c.amber;
}

function modeColor(c: AppColors, mode: McxMode): string {
  if (mode === "LIVE") return c.red;
  if (mode === "PAPER") return c.amber;
  return c.dim;
}

function price(n: number | null | undefined): string {
  return n == null ? DASH : num(n, n >= 1000 ? 0 : 1);
}

function stamp(value: string | null | undefined): string {
  if (!value) return DASH;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-IN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "short" });
}

function Level({ label, value, color }: { label: string; value: string; color: string }) {
  const c = useColors();
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={{ color: c.dim, fontSize: 8.5, letterSpacing: 0.5 }}>{label.toUpperCase()}</Text>
      <Text numberOfLines={1} style={{ color, fontSize: 13.5, fontWeight: "800", marginTop: 3, ...Type.numeric }}>
        {value}
      </Text>
    </View>
  );
}

function ConfirmModal({
  visible,
  title,
  body,
  confirmLabel,
  confirmDisabled,
  loading,
  danger,
  onCancel,
  onConfirm,
  children,
}: {
  visible: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  confirmDisabled?: boolean;
  loading?: boolean;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  children?: React.ReactNode;
}) {
  const c = useColors();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.modalScrim}>
        <Card style={{ padding: Spacing.lg, width: "100%", maxWidth: 420 }}>
          <Text style={{ color: c.text, fontSize: 18, fontWeight: "800" }}>{title}</Text>
          <Text style={{ color: c.soft, fontSize: 13, lineHeight: 19, marginTop: Spacing.sm }}>{body}</Text>
          {children}
          <View style={{ flexDirection: "row", gap: Spacing.sm, marginTop: Spacing.lg }}>
            <Button label="Cancel" variant="ghost" onPress={onCancel} style={{ flex: 1 }} />
            <Button
              label={confirmLabel}
              variant={danger ? "danger" : "primary"}
              onPress={onConfirm}
              disabled={confirmDisabled}
              loading={loading}
              style={{ flex: 1 }}
            />
          </View>
        </Card>
      </View>
    </Modal>
  );
}

function PushTestCard() {
  const c = useColors();
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const test = async () => {
    setSending(true);
    setResult(null);
    try {
      await testMcxPush();
      setResult({ ok: true, message: "Test requested. Check your notification tray or lock screen." });
    } catch (error) {
      setResult({ ok: false, message: error instanceof Error ? error.message : "Could not request a test push." });
    } finally {
      setSending(false);
    }
  };
  return (
    <Card style={{ padding: Spacing.md, marginTop: Spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.sm }}>
        <Ionicons name="notifications-outline" size={18} color={c.accent} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.text, fontSize: 14, fontWeight: "800" }}>MCX alerts</Text>
          <Text style={{ color: c.soft, fontSize: 11, marginTop: 3 }}>
            Register this device and send a test to all registered devices.
          </Text>
        </View>
        <Button label="Test Push" variant="ghost" loading={sending} onPress={() => void test()} />
      </View>
      {result ? (
        <Text accessibilityLiveRegion="polite" style={{ color: result.ok ? c.green : c.red, fontSize: 12, marginTop: 8 }}>
          {result.message}
        </Text>
      ) : null}
    </Card>
  );
}

function WaitingBanner({ reason }: { reason: string }) {
  const c = useColors();
  return (
    <Card tint={c.amber} style={{ padding: Spacing.md, marginBottom: Spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Ionicons name="cloud-offline-outline" size={16} color={c.amber} />
        <Text style={{ color: c.amber, fontSize: 13, fontWeight: "800" }}>Waiting for Droplet connection</Text>
      </View>
      <Text style={{ color: c.soft, fontSize: 12, lineHeight: 17, marginTop: 6 }}>
        {reason === "Waiting for Droplet connection"
          ? "The Auto MCX host is not answering yet. Strategy rules and an empty ledger stay on screen until it comes up."
          : reason}
      </Text>
    </Card>
  );
}

function IdeaCard({ idea }: { idea: McxIdea }) {
  const c = useColors();
  const isDark = useIsDark();
  const tint = biasColor(c, idea.bias);
  const pos = idea.open_position;

  return (
    <Card stripe={tint} style={{ padding: 18, paddingLeft: 20, paddingBottom: 18 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: Spacing.sm }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: c.text, fontSize: 16, fontWeight: "800" }}>{symbolLabel(idea.symbol)}</Text>
          <Text numberOfLines={1} style={{ color: c.dim, fontSize: 11, marginTop: 3 }}>
            {idea.contract ?? `${idea.symbol} contract pending`}
          </Text>
        </View>
        <Badge text={biasLabel(idea.bias)} color={tint} small />
        <Badge text={statusLabel(idea.status)} color={ideaStatusColor(c, idea.status)} small />
      </View>

      <View style={[styles.levels, { borderTopColor: hairline(c, isDark) }]}>
        <Level label="Trigger" value={price(idea.trigger_price)} color={c.text} />
        <Level label="Stop" value={price(idea.stop_price)} color={c.red} />
        <Level label="1.5R BE" value={price(idea.be_price)} color={c.accent} />
      </View>
      <View style={[styles.levels, { borderTopColor: hairline(c, isDark), marginTop: Spacing.sm, paddingTop: Spacing.sm }]}>
        <Level label="2.5R Target" value={price(idea.target_price)} color={c.green} />
        <Level label="LTP" value={price(idea.ltp)} color={c.text} />
        <Level label="ATR 14" value={price(idea.atr14)} color={c.soft} />
      </View>
      {idea.ltp != null && idea.trigger_price != null && idea.trigger_price !== 0 ? (
        <View style={{ marginTop: Spacing.sm }}>
          <TriggerBar
            pct={Math.max(0, Math.min(100, (1 - Math.abs(idea.ltp - idea.trigger_price) / Math.max(Math.abs(idea.trigger_price), 1)) * 100))}
            from={`LTP ${price(idea.ltp)}`}
            to={`Trigger ${price(idea.trigger_price)}`}
          />
        </View>
      ) : null}

      {pos ? (
        <View style={[styles.position, { borderTopColor: hairline(c, isDark), backgroundColor: c.surface }]}>
          <Text style={{ color: c.dim, fontSize: 9.5, fontWeight: "700", letterSpacing: 0.6 }}>OPEN POSITION</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 8 }}>
            <Level label="Entry" value={price(pos.entry_price)} color={c.text} />
            <Level label="Stop now" value={price(pos.stop_price)} color={c.red} />
            <Level
              label="Unrealized"
              value={pos.unrealized_pnl == null ? DASH : rupees(pos.unrealized_pnl)}
              color={deltaColor(c, pos.unrealized_pnl)}
            />
          </View>
          <Text style={{ color: pos.be_locked ? c.accent : c.dim, fontSize: 11, marginTop: 8, fontWeight: "700" }}>
            {pos.be_locked ? "Breakeven locked" : "Breakeven not locked yet"}
            {pos.lots != null ? ` · ${pos.lots} lot${pos.lots === 1 ? "" : "s"}` : ""}
            {pos.side ? ` · ${pos.side}` : ""}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

function TradeCard({ trade }: { trade: McxTrade }) {
  const c = useColors();
  const sideTint = String(trade.side).toUpperCase() === "SHORT" ? c.red : c.green;
  return (
    <Card style={{ padding: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text style={{ color: c.text, fontSize: 14, fontWeight: "800", flex: 1 }} numberOfLines={1}>
          {trade.contract ?? symbolLabel(String(trade.symbol))}
        </Text>
        <Badge text={String(trade.side).toUpperCase()} color={sideTint} small />
        <Badge text={trade.mode} color={trade.mode === "LIVE" ? c.red : c.amber} small />
      </View>
      <Text style={{ color: c.dim, fontSize: 11, marginTop: 4 }}>
        {trade.session_date ?? stamp(trade.entered_at)} · {exitReasonLabel(trade.exit_reason)}
      </Text>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: Spacing.sm, gap: 8 }}>
        <Text style={{ color: c.soft, fontSize: 12, ...Type.numeric }}>
          {price(trade.entry_price)} → {price(trade.exit_price)}
        </Text>
        <Text style={{ color: deltaColor(c, trade.net_pnl), fontSize: 13, fontWeight: "800", ...Type.numeric }}>
          {trade.net_pnl == null ? DASH : rupees(trade.net_pnl)}
        </Text>
      </View>
    </Card>
  );
}

function StatusCard({
  status,
  lastUpdated,
  busy,
  onMode,
  onArm,
  onConnect,
  connecting,
  connectError,
}: {
  status: McxStatusView;
  lastUpdated: string;
  busy: boolean;
  onMode: (mode: McxMode) => void;
  onArm: (armed: boolean) => void;
  onConnect: () => void;
  connecting: boolean;
  connectError: string | null;
}) {
  const c = useColors();
  const token = status.upstox_token;
  const tokenOk = token.connected;
  const tokenTint = tokenOk ? c.green : c.amber;

  return (
    <Card tint={modeColor(c, status.mode)} style={{ padding: 18 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <View>
          <Label>Execution</Label>
          <Text style={{ color: c.text, fontSize: 18, fontWeight: "800", marginTop: 4 }}>
            {status.mode}
            <Text style={{ color: c.dim, fontSize: 12, fontWeight: "700" }}>
              {status.armed ? " · armed" : " · disarmed"}
            </Text>
          </Text>
        </View>
        <Badge text={status.live_ready ? "LIVE READY" : "PAPER WEEK"} color={status.live_ready ? c.green : c.amber} small />
      </View>

      <View style={{ marginTop: Spacing.md }}>
        <TrackSelector<McxMode> value={status.mode} onChange={onMode} options={MODE_OPTIONS} />
      </View>

      <View style={styles.armRow}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.text, fontSize: 13, fontWeight: "700" }}>Armed</Text>
          <Text style={{ color: c.dim, fontSize: 11, marginTop: 2 }}>
            {status.armed ? "The engine may take the next trigger." : "Signals stay visible; no new entries."}
          </Text>
        </View>
        <Switch
          value={status.armed}
          onValueChange={onArm}
          disabled={busy || !status.connected}
          trackColor={{ false: c.muted, true: c.accent }}
          thumbColor={c.card}
        />
      </View>

      <Text style={{ color: c.dim, fontSize: 11, marginTop: Spacing.sm }}>Last updated {lastUpdated}</Text>

      <View style={[styles.tokenRow, { borderTopColor: c.border }]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: c.soft, fontSize: 12, fontWeight: "700" }}>Daily Upstox token</Text>
          <Text style={{ color: tokenTint, fontSize: 11, marginTop: 3, fontWeight: "700" }}>
            {tokenOk ? "Active" : "Expired or missing"}
            {token.expires_at ? ` · ${stamp(token.expires_at)}` : ""}
          </Text>
          <Text style={{ color: c.dim, fontSize: 10.5, marginTop: 3 }}>
            MCX orders {token.mcx_orders_enabled ? "enabled" : "not enabled"}
          </Text>
          {connectError ? (
            <Text style={{ color: c.red, fontSize: 11, marginTop: 4 }}>{connectError}</Text>
          ) : null}
        </View>
        <Button
          label={connecting ? "Connecting…" : "Connect Upstox"}
          onPress={onConnect}
          loading={connecting}
        />
      </View>
    </Card>
  );
}

export function AutoMcxScreen() {
  const c = useColors();
  const statusQuery = useMcxStatus(true);
  const tradesQuery = useMcxTrades(true);
  const modeMut = useMcxMode();
  const armMut = useMcxArm();
  const killMut = useMcxKill();
  const upstox = useMcxUpstoxConnect();

  const [filter, setFilter] = useState<McxLedgerFilter>("all");
  const [pulling, setPulling] = useState(false);
  const [liveOpen, setLiveOpen] = useState(false);
  const [killOpen, setKillOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const status = statusQuery.data;
  const trades = tradesQuery.data;
  const visibleTrades = useMemo(() => filterTrades(trades ?? [], filter), [trades, filter]);
  const blockers = status ? liveBlockers(status) : ["The Droplet is not connected yet."];
  const busy = modeMut.isPending || armMut.isPending || killMut.isPending;
  const lastUpdated = statusQuery.dataUpdatedAt
    ? stamp(new Date(statusQuery.dataUpdatedAt).toISOString())
    : DASH;

  const refresh = () => {
    setPulling(true);
    void Promise.all([statusQuery.refetch(), tradesQuery.refetch()]).finally(() => setPulling(false));
  };

  const run = async (fn: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await fn();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "The MCX host rejected that action.");
    }
  };

  const onMode = (mode: McxMode) => {
    if (!status || !status.connected || mode === status.mode) return;
    if (mode === "LIVE") {
      setLiveOpen(true);
      return;
    }
    void run(() => modeMut.mutateAsync({ mode }));
  };

  if (!status && statusQuery.isPending) {
    return (
      <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.bg }}>
        <View style={{ padding: Spacing.md }}>
          <SkeletonScreen stats={3} />
        </View>
      </SafeAreaView>
    );
  }

  if (!status) {
    return (
      <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.bg }}>
        <View style={{ padding: Spacing.md }}>
          <SkeletonScreen stats={3} />
        </View>
      </SafeAreaView>
    );
  }

  const view = status;

  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 18, paddingBottom: Spacing.xxl }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={refresh} tintColor={c.accent} />}
      >
        {!view.connected ? <WaitingBanner reason={view.waitingReason ?? "Waiting for Droplet connection"} /> : null}

        <View style={{ marginBottom: Spacing.lg, paddingBottom: 18, borderBottomWidth: 1, borderBottomColor: c.border }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Label>T2-B1 paper P&L</Label>
            <Text style={{ color: view.mode === "LIVE" ? c.red : c.amber, fontSize: 10, fontWeight: "800", letterSpacing: 0.8 }}>
              {view.mode}{view.armed ? " · ARMED" : " · DISARMED"}
            </Text>
          </View>
          <Text style={{ color: deltaColor(c, view.summary.today_pnl), fontSize: 32, fontWeight: "800", letterSpacing: -1, marginTop: 6, ...Type.numeric }}>
            {view.summary.today_pnl == null ? DASH : rupees(view.summary.today_pnl)}
          </Text>
          <Text style={{ color: c.soft, fontSize: 12, marginTop: 4, ...Type.numeric }}>
            {view.summary.wins}W · {view.summary.losses}L
            {view.summary.win_rate == null ? "" : ` · ${view.summary.win_rate.toFixed(0)}%`}
          </Text>
          <Text style={{ color: c.dim, fontSize: 10.5, marginTop: 8 }}>
            Intraday only · BE @ 1.5R · Full exit 2.5R · Auto-flat 23:45 IST
          </Text>
        </View>

        <StatusCard
          status={view}
          lastUpdated={lastUpdated}
          busy={busy}
          onMode={onMode}
          onArm={(armed) => void run(() => armMut.mutateAsync(armed))}
          onConnect={() => void upstox.connect(view.upstox_token.login_url)}
          connecting={upstox.connecting}
          connectError={upstox.error}
        />

        {supportsMcxPush ? <PushTestCard /> : null}

        {actionError ? (
          <Card tint={c.red} style={{ padding: Spacing.md, marginTop: Spacing.md }}>
            <Text style={{ color: c.red, fontSize: 12, lineHeight: 17 }}>{actionError}</Text>
          </Card>
        ) : null}

        <SectionHeader icon="flash" title="Today's ideas" tint={c.amber} />
        <View style={{ gap: 14 }}>
          {view.ideas.map((idea) => (
            <IdeaCard key={idea.symbol} idea={idea} />
          ))}
        </View>

        <SectionHeader icon="warning" title="Emergency" tint={c.red} />
        <Card tint={c.red} style={{ padding: Spacing.md }}>
          <Text style={{ color: c.text, fontSize: 14, fontWeight: "800" }}>Kill switch / flatten all</Text>
          <Text style={{ color: c.soft, fontSize: 12, lineHeight: 17, marginTop: 6 }}>
            Disarms the engine and asks the host to flatten every open Gold Mini and Silver Mini position.
          </Text>
          <Button
            label="Kill switch / flatten all"
            variant="danger"
            onPress={() => setKillOpen(true)}
            disabled={!view.connected}
            style={{ marginTop: Spacing.md }}
          />
        </Card>

        <SectionHeader icon="stats-chart" title="Performance" tint={c.accent} />
        <StatRow>
          <StatCard
            label="Net P&L"
            value={view.summary.net_pnl == null ? DASH : rupees(view.summary.net_pnl)}
            sub="after costs"
            color={deltaColor(c, view.summary.net_pnl)}
          />
          <StatCard
            label="Today"
            value={view.summary.today_pnl == null ? DASH : rupees(view.summary.today_pnl)}
            color={deltaColor(c, view.summary.today_pnl)}
          />
        </StatRow>
        <View style={{ height: Spacing.sm }} />
        <StatRow>
          <StatCard
            label="Win rate"
            value={view.summary.win_rate == null ? DASH : `${view.summary.win_rate.toFixed(0)}%`}
            sub={`${view.summary.wins}W · ${view.summary.losses}L`}
          />
          <StatCard label="Trades" value={String(view.summary.total_trades)} />
        </StatRow>

        <SectionHeader icon="albums" title="Trade ledger" />
        <UnderlineTabBar<McxLedgerFilter> scroll value={filter} onChange={setFilter} options={LEDGER_FILTERS} />
        <View style={{ gap: Spacing.sm, marginTop: Spacing.md }}>
          {visibleTrades.length ? (
            visibleTrades.map((trade) => <TradeCard key={trade.id} trade={trade} />)
          ) : (
            <EmptyState
              emoji="📒"
              title="No trades in this filter"
              hint={
                view.connected
                  ? "Closed paper and live fills will land here after costs."
                  : "The ledger stays empty until the Droplet publishes fills."
              }
            />
          )}
        </View>

        <SectionHeader icon="book" title="Strategy rules" tint={c.purple} />
        <Card style={{ padding: Spacing.md }}>
          {STRATEGY_RULES.map((rule) => (
            <View key={rule} style={{ flexDirection: "row", gap: 8, marginBottom: 8 }}>
              <Text style={{ color: c.accent, fontSize: 12, lineHeight: 17 }}>•</Text>
              <Text style={{ color: c.soft, fontSize: 12, lineHeight: 17, flex: 1 }}>{rule}</Text>
            </View>
          ))}
        </Card>
      </ScrollView>

      <ConfirmModal
        visible={liveOpen}
        title="Switch to live trading?"
        body="Live mode can send real MCX orders. Confirm only after a paper week and a fresh Upstox token."
        confirmLabel="Go live"
        confirmDisabled={blockers.length > 0}
        loading={modeMut.isPending}
        danger
        onCancel={() => setLiveOpen(false)}
        onConfirm={() => {
          void (async () => {
            setActionError(null);
            try {
              await modeMut.mutateAsync({ mode: "LIVE", confirmLive: true });
              setLiveOpen(false);
            } catch (error) {
              setActionError(error instanceof Error ? error.message : "The MCX host rejected that action.");
            }
          })();
        }}
      >
        <View style={{ marginTop: Spacing.md, gap: 6 }}>
          <Text style={{ color: view.upstox_token.connected ? c.green : c.amber, fontSize: 12 }}>
            Upstox token: {view.upstox_token.connected ? "connected" : "not connected"}
          </Text>
          <Text style={{ color: view.upstox_token.mcx_orders_enabled ? c.green : c.amber, fontSize: 12 }}>
            MCX orders: {view.upstox_token.mcx_orders_enabled ? "enabled" : "not enabled"}
          </Text>
          <Text style={{ color: view.live_ready ? c.green : c.amber, fontSize: 12 }}>
            Server live-ready: {view.live_ready ? "yes" : "no"}
          </Text>
          {blockers.map((line) => (
            <Text key={line} style={{ color: c.red, fontSize: 12, lineHeight: 16 }}>
              {line}
            </Text>
          ))}
        </View>
      </ConfirmModal>

      <ConfirmModal
        visible={killOpen}
        title="Flatten everything?"
        body="This sends a confirmed kill to the host. Open positions are flattened and the engine is taken out of the market."
        confirmLabel="Flatten all"
        loading={killMut.isPending}
        danger
        onCancel={() => setKillOpen(false)}
        onConfirm={() => {
          void (async () => {
            setActionError(null);
            try {
              await killMut.mutateAsync();
              setKillOpen(false);
            } catch (error) {
              setActionError(error instanceof Error ? error.message : "The MCX host rejected that action.");
            }
          })();
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  modalScrim: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.lg,
  },
  levels: {
    flexDirection: "row",
    gap: 12,
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
  },
  position: {
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderRadius: Radius.sm,
  },
  armRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    marginTop: Spacing.md,
  },
  tokenRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
  },
});
