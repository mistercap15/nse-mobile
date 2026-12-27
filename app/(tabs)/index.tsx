import React, { useEffect, useState } from "react";
import { RefreshControl, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { PulsePills } from "@/components/today/PulsePills";
import { TodayHero } from "@/components/today/TodayHero";
import {
  ActNowSection,
  PaperTestSection,
  PlaybookSection,
  SessionRecapSection,
  SetupsSection,
  AutoMcxSection,
  shortlistDetail,
  type PlaybookRow,
} from "@/components/today/TodaySections";
import { ideasAreForming, normalizeActions } from "@/lib/actions";
import { useActions, useLiveBoard, usePaperTest, useTradeIdeas } from "@/lib/board";
import { currentMonthIST } from "@/lib/format";
import { useMcxStatus } from "@/lib/mcxApi";
import { useMarketRegime, usePatterns, usePlaybook, useRankings, useSmcSetups } from "@/lib/queries";
import { activeSignalCount, filledTradeSummary, isSignalFinished, signalsSummaryLine } from "@/lib/signals";
import { useAppStore } from "@/lib/store";
import {
  expiryLine,
  expiryPulse,
  heroFacts,
  holidayDates,
  isCashSessionOpen,
  isNearZone,
  leadSector,
  liveSignalPulse,
  moodSummary,
  retestCount,
  sessionNetPulse,
  topActions,
  topNearZone,
  zonePulse,
  type PulseLabel,
} from "@/lib/today";
import { Spacing, TAB_BAR_CLEARANCE, useColors } from "@/lib/theme";

// Today. A calm market-mood hero, then the few things worth opening — live
// actions while the cash market is open, the month's playbook once it has closed.

const DASH_PULSE: PulseLabel = { value: "—", label: "" };

export default function HomeScreen() {
  const c = useColors();
  const router = useRouter();
  const month = currentMonthIST();
  const sizing = useAppStore((s) => s.sizing);
  const [now, setNow] = useState(() => Date.now());
  const [pulling, setPulling] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  const mood = useMarketRegime();
  const rankings = useRankings(month, "ALL", 50);
  const { board } = useLiveBoard(true);
  const actionsQuery = useActions(true);
  const { signals } = useTradeIdeas(true);
  const paper = usePaperTest(true);
  const smc = useSmcSetups("15m");
  const patterns = usePatterns("15m");
  const playbook = usePlaybook(month, sizing, 6, true);
  const mcx = useMcxStatus(true);

  const snapshot = board.data;
  const holidays = holidayDates(rankings.data?.calendar?.events);
  const open = isCashSessionOpen(
    now,
    holidays,
    snapshot ? { market_state: snapshot.market_state, mode: snapshot.mode } : null,
  );

  const moodReady = mood.data != null;
  const label = mood.data?.regime_label ?? "Unknown";
  const summary = moodReady
    ? moodSummary(mood.data)
    : mood.isError
      ? "Market mood is unavailable right now."
      : "Reading the Nifty's distance from its high.";

  const indices = [
    {
      name: "Nifty 50",
      ltp: snapshot?.indices.nifty?.ltp ?? null,
      changePct: snapshot?.indices.nifty?.change_pct ?? null,
    },
    {
      name: "Bank Nifty",
      ltp: snapshot?.indices.banknifty?.ltp ?? null,
      changePct: snapshot?.indices.banknifty?.change_pct ?? null,
    },
  ];

  const signalPayload = signals.data;
  const signalList = signalPayload?.signals ?? [];
  const activeIdeas = signalPayload ? signalList.filter((signal) => !isSignalFinished(signal.status)) : null;
  const facts = heroFacts({
    trailingHigh: mood.data?.trailing_high,
    windowSessions: mood.data?.window_sessions,
    niftyPrice: mood.data?.nifty_price,
    sma50: mood.data?.sma50,
    sma200: mood.data?.sma200,
    above50: mood.data?.above_50dma,
    above200: mood.data?.above_200dma,
    bullish: snapshot ? snapshot.counts.bullish : null,
    bearish: snapshot ? snapshot.counts.bearish : null,
    leadSector: leadSector(snapshot?.bullish, snapshot?.bearish),
    activeLongs: activeIdeas ? activeIdeas.filter((signal) => signal.side !== "bearish").length : null,
    activeShorts: activeIdeas ? activeIdeas.filter((signal) => signal.side === "bearish").length : null,
  });
  const filled = filledTradeSummary(signalList, signalPayload?.summary);
  const net = sessionNetPulse(filled.wins, filled.losses);
  const livePulse: PulseLabel = !signalPayload
    ? { value: "—", label: open ? "Live signals" : "Session net" }
    : open
      ? liveSignalPulse(activeSignalCount(signalList))
      : net;

  const near = (smc.data?.setups ?? []).filter(isNearZone);
  const setupsPulse: PulseLabel = smc.data ? zonePulse(near.length) : { ...DASH_PULSE, label: "Near a zone" };
  const expiry = rankings.data?.calendar?.expiry;
  const expiryReady = rankings.data != null;
  const expiryPill: PulseLabel = expiryReady ? expiryPulse(expiry?.daysAway) : { ...DASH_PULSE, label: "To expiry" };

  const playbookRows: PlaybookRow[] = [];
  let playbookEmpty: string | null = null;
  const picks = playbook.data?.picks ?? [];
  const shortlist = playbook.data?.shortlist ?? [];
  if (picks.length) {
    for (const pick of picks.slice(0, 3)) {
      playbookRows.push({
        symbol: pick.symbol,
        band: pick.band,
        conviction: pick.conviction,
        detail: pick.sector || "Playbook pick",
        winRate: pick.seasonality?.winRate ?? null,
        medianReturn: pick.seasonality?.medianReturn ?? null,
      });
    }
  } else if (shortlist.length) {
    for (const row of shortlist.slice(0, 3)) {
      playbookRows.push({
        symbol: row.symbol,
        band: "EDGE",
        conviction: row.edge,
        detail: shortlistDetail(row.winRate, row.medianReturn),
        winRate: row.winRate,
        medianReturn: row.medianReturn,
      });
    }
  } else if (playbook.isError) {
    playbookEmpty = "The playbook didn't load. Pull to refresh.";
  } else if (playbook.data) {
    playbookEmpty = "No playbook picks this month.";
  }

  const score = paper.data;
  const breadth = snapshot
    ? `${snapshot.counts.bullish} bullish · ${snapshot.counts.bearish} bearish`
    : null;

  const onRefresh = () => {
    setPulling(true);
    void Promise.all([
      mood.refetch(),
      rankings.refetch(),
      board.refetch(),
      actionsQuery.refetch(),
      signals.refetch(),
      paper.refetch(),
      smc.refetch(),
      patterns.refetch(),
      playbook.refetch(),
      mcx.refetch(),
    ]).finally(() => setPulling(false));
  };

  const go = (href: string) => {
    router.push(href as never);
  };

  const act = (
    <ActNowSection
      key="act"
      forming={ideasAreForming(actionsQuery.data?.updated_at, now)}
      pending={actionsQuery.isPending && actionsQuery.data == null}
      rows={topActions(normalizeActions(actionsQuery.data))}
      onPress={() => go("/live")}
    />
  );
  const setups = (
    <SetupsSection
      key="setups"
      pending={smc.isPending && smc.data == null}
      setups={topNearZone(smc.data?.setups ?? [])}
      totalNear={near.length}
      patternsPending={patterns.isPending && patterns.data == null}
      retests={patterns.isError && patterns.data == null ? null : patterns.data ? retestCount(patterns.data.hits) : null}
      onPress={() => go("/setups")}
    />
  );
  const book = (
    <PlaybookSection
      key="playbook"
      pending={playbook.isPending && playbook.data == null}
      monthLabel={["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"][month - 1]}
      regime={
        rankings.data?.regime?.label
        ?? (rankings.isPending ? "This month" : null)
      }
      expiry={
        rankings.isPending && rankings.data == null
          ? "Checking the expiry"
          : expiryLine(expiry?.daysAway, expiry?.date)
      }
      rows={playbookRows}
      empty={playbookEmpty}
      onPress={() => go("/season?panel=playbook")}
    />
  );
  const recap = (
    <SessionRecapSection
      key="recap"
      pending={signals.isPending && signalPayload == null}
      summary={signalPayload ? signalsSummaryLine(filled) : "No session record yet."}
      breadth={breadth}
      onPress={() => go("/live")}
    />
  );
  const paperBar = (
    <PaperTestSection
      key="paper"
      pending={paper.isPending && score === undefined}
      fills={score ? score.totals.fills : null}
      target={score ? score.target_trades : null}
      missing={!paper.isError && score == null}
      unavailable={paper.isError && score == null}
      wins={score ? score.totals.wins : null}
      losses={score ? score.totals.losses : null}
      winRate={score ? score.totals.win_rate : null}
      netR={score ? score.totals.net_r : null}
      onPress={() => go("/live?segment=paper")}
    />
  );
  const mcxBar = (
    <AutoMcxSection
      key="mcx"
      pending={mcx.isPending && mcx.data == null}
      mode={mcx.data?.mode ?? null}
      armed={mcx.data?.armed ?? null}
      connected={Boolean(mcx.data?.connected)}
      todayPnl={mcx.data?.summary.today_pnl ?? null}
      ideas={mcx.data?.ideas ?? null}
      onPress={() => go("/mcx")}
    />
  );

  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: Spacing.md, paddingTop: Spacing.sm, paddingBottom: TAB_BAR_CLEARANCE }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={onRefresh} tintColor={c.accent} />}
      >
        <TodayHero
          open={open}
          label={moodReady ? label : "Unknown"}
          pctOffHigh={mood.data?.pct_off_high ?? null}
          summary={summary}
          moodPending={mood.isPending && !moodReady}
          indices={indices}
          indicesPending={board.isPending && snapshot == null}
          facts={facts}
        />
        <PulsePills
          live={livePulse}
          liveTone={open || !signalPayload ? null : net.net}
          setups={setupsPulse}
          expiry={expiryPill}
          onLive={() => go("/live")}
          onSetups={() => go("/setups")}
          onSeason={() => go("/season")}
        />
        {open ? [mcxBar, act, setups, book, paperBar] : [mcxBar, book, setups, recap, paperBar]}
      </ScrollView>
    </SafeAreaView>
  );
}
