import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, Pressable, SectionList, Switch, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Ionicons from "@expo/vector-icons/Ionicons";
import { EmptyState, ErrorState, Label, Loading, UnderlineTabBar } from "@/components/ui";
import { SwipePager } from "@/components/SwipePager";
import { Spacing, Type, useColors } from "@/lib/theme";
import { fetchBriefs, type Brief } from "@/lib/marketBriefApi";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { enrollBriefDevice, getBriefEnrollment, supportsMcxPush } from "@/lib/pushNotifications";

type Filter = "all" | "nse" | "mcx" | "flows" | "outlook";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "nse", label: "NSE" },
  { value: "mcx", label: "MCX" },
  { value: "flows", label: "Flows" },
  { value: "outlook", label: "Outlook" },
];
const ENROLLMENT_KEY = ["market-brief-enrollment"] as const;
const CLEAR_KEY = ["market-briefs-cleared-ids"] as const;
const CLEAR_STORAGE = "market-briefs:cleared-ids";
const readCleared = async (): Promise<string[]> => {
  const raw = await AsyncStorage.getItem(CLEAR_STORAGE);
  if (raw === null) return [];
  const ids: unknown = JSON.parse(raw);
  if (!Array.isArray(ids) || !ids.every(id => typeof id === "string")) throw new Error("Could not read cleared briefings.");
  return ids;
};
const timeLabel = (date: string) => new Date(date).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });
const istDay = (offset: number) => new Date(Date.now() + offset * 86400000 + 19800000).toISOString().slice(0, 10);

function matches(kind: string, filter: Filter) {
  if (filter === "all") return true;
  if (filter === "nse") return ["pre-market", "focus-sector", "post-market"].includes(kind);
  if (filter === "mcx") return kind.startsWith("mcx-");
  if (filter === "flows") return kind === "smart-money";
  return ["weekly", "monthly-expiry"].includes(kind);
}

function AlertSwitch() {
  const c = useColors();
  const qc = useQueryClient();
  const enrollment = useQuery({
    queryKey: ENROLLMENT_KEY,
    queryFn: getBriefEnrollment,
    retry: false,
    staleTime: 0,
    gcTime: Infinity,
    refetchOnMount: false,
  });
  const { refetch } = enrollment;
  const [changing, setChanging] = useState(false);
  const changingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(useCallback(() => { void refetch(); }, [refetch]));
  useEffect(() => {
    const sub = AppState.addEventListener("change", state => {
      if (state === "active") void refetch();
    });
    return () => sub.remove();
  }, [refetch]);

  const known = enrollment.data != null;
  const busy = changing || (!known && enrollment.isFetching);
  const enabled = enrollment.data?.enrolled === true;
  const caption = busy ? "Checking alerts…" : !known ? "Could not verify status" :
    enabled && enrollment.data?.optedOut ? "Stopping alerts · retry if needed" :
    !enrollment.data?.permissionGranted && !enrollment.data?.optedOut ? "Notifications blocked in Android Settings" :
    enrollment.isError ? (enabled ? "On · could not refresh" : "Off · could not refresh") :
    enabled ? "On for this phone" : "Off for this phone";

  const change = async (value: boolean) => {
    if (changingRef.current || !known) return;
    changingRef.current = true;
    setChanging(true);
    setError(null);
    await qc.cancelQueries({ queryKey: ENROLLMENT_KEY });
    try {
      await enrollBriefDevice(value);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not change alerts.");
    } finally {
      // A delayed or ambiguous network result must not flip the switch optimistically.
      await refetch();
      changingRef.current = false;
      setChanging(false);
    }
  };

  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: c.border, paddingVertical: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.sm, minHeight: 44 }}>
        <Ionicons name="notifications-outline" size={19} color={c.soft} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: c.text, fontSize: 14, fontWeight: "700" }}>Briefing alerts</Text>
          <Text style={{ color: known && !enrollment.data?.permissionGranted && !enrollment.data?.optedOut ? c.amber : c.dim, fontSize: 11, marginTop: 3 }}>{caption}</Text>
        </View>
        {busy ? <ActivityIndicator size="small" color={c.accent} accessibilityLabel="Checking alert status" /> : null}
        {!busy && (!known || enrollment.isError) ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Retry alert status" onPress={() => void refetch()} hitSlop={10}>
            <Ionicons name="refresh" size={18} color={c.accent} />
          </Pressable>
        ) : null}
        <Switch
          accessibilityLabel="Briefing alerts"
          value={enabled}
          disabled={busy || !known}
          onValueChange={value => void change(value)}
          trackColor={{ false: c.muted, true: c.accent }}
          thumbColor={c.card}
        />
      </View>
      {error ? <Text accessibilityLiveRegion="polite" style={{ color: c.amber, fontSize: 11, lineHeight: 16, marginTop: 4 }}>{error}</Text> : null}
    </View>
  );
}

function BriefRow({ item, onOpen, onClear }: { item: Brief; onOpen: () => void; onClear: () => void }) {
  const c = useColors();
  const preview = item.body.replace(/\*\*/g, "").replace(/_Analysis, not advice\._/g, "").trim();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: c.border }}>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${item.title}`}
      onPress={onOpen}
      style={({ pressed }) => ({
        flex: 1, flexDirection: "row", alignItems: "center", gap: Spacing.sm,
        paddingVertical: 14,
        opacity: pressed ? 0.72 : 1,
      })}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Label style={{ color: c.accent, fontSize: 10, letterSpacing: 0.9 }}>{item.kind.replace(/-/g, " ")}</Label>
        <Text style={{ color: c.text, fontSize: 16, fontWeight: "800" }} numberOfLines={2}>{item.title}</Text>
        <Text style={{ color: c.dim, fontSize: 12, lineHeight: 18 }} numberOfLines={2}>{preview}</Text>
      </View>
      <Text style={{ color: c.dim, fontSize: 11, ...Type.numeric }}>{timeLabel(item.scheduledFor)}</Text>
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={`Clear ${item.title}`} onPress={onClear}
      style={({ pressed }) => ({ width: 44, minHeight: 44, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
      <Ionicons name="trash-outline" size={17} color={c.dim} />
    </Pressable>
    </View>
  );
}

function BriefList({
  filter, data, pending, error, refreshing, onRefresh, onOpen, onClear,
}: {
  filter: Filter;
  data: Brief[] | undefined;
  pending: boolean;
  error: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onOpen: (item: Brief) => void;
  onClear: (item: Brief) => void;
}) {
  const c = useColors();
  const sections = useMemo(() => {
    const dates = new Map<string, Brief[]>();
    for (const item of data ?? []) {
      if (!matches(item.kind, filter)) continue;
      const day = item.id.split(":")[0];
      const current = dates.get(day) ?? [];
      current.push(item);
      dates.set(day, current);
    }
    return Array.from(dates.entries()).map(([day, items]) => ({
      day,
      title: day === istDay(0) ? "Today" : day === istDay(-1) ? "Yesterday" :
        new Date(day + "T12:00:00+05:30").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }),
      data: items,
    }));
  }, [data, filter]);

  return (
    <SectionList
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingHorizontal: Spacing.md, paddingBottom: Spacing.xxl }}
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      nestedScrollEnabled
      directionalLockEnabled
      refreshing={refreshing}
      onRefresh={onRefresh}
      sections={sections}
      stickySectionHeadersEnabled={false}
      keyExtractor={item => item.id}
      renderSectionHeader={({ section }) => (
        <View style={{ paddingTop: Spacing.lg, paddingBottom: Spacing.xs, flexDirection: "row", justifyContent: "space-between" }}>
          <Label style={{ color: c.soft }}>{section.title}</Label>
          <Text style={{ color: c.dim, fontSize: 11 }}>{section.data.length} {section.data.length === 1 ? "brief" : "briefs"}</Text>
        </View>
      )}
      ListHeaderComponent={error && data ? <Text style={{ color: c.amber, fontSize: 12, paddingVertical: Spacing.sm }}>Could not refresh. Showing last loaded reports.</Text> : null}
      ListEmptyComponent={
        pending ? <Loading text="Loading briefings…" /> :
        error && !data ? <ErrorState message="Could not load briefings." onRetry={onRefresh} /> :
        <EmptyState title={filter === "all" ? "No briefings yet" : "No briefings"} hint={filter === "all" ? "Scheduled briefings will appear here." : "Nothing in this category yet."} />
      }
      renderItem={({ item }) => <BriefRow item={item} onOpen={() => onOpen(item)} onClear={() => onClear(item)} />}
    />
  );
}

export default function MarketBriefs() {
  const c = useColors();
  const router = useRouter();
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["market-briefs"], queryFn: fetchBriefs, staleTime: 15000, refetchOnMount: "always" });
  const [filter, setFilter] = useState<Filter>("all");
  const cleared = useQuery({ queryKey: CLEAR_KEY, queryFn: readCleared, staleTime: Infinity, gcTime: Infinity, retry: false });
  const visible = useMemo(() => {
    if (!cleared.data) return undefined;
    const hidden = new Set(cleared.data);
    return query.data?.filter(item => !hidden.has(item.id));
  }, [query.data, cleared.data]);
  const clearing = useRef(false);

  const clearBrief = (item: Brief) => {
    Alert.alert("Clear this briefing?", "Hide this report from the list on this phone. Other phones and server history are unchanged.", [
      { text: "Cancel", style: "cancel" },
      { text: "Clear", style: "destructive", onPress: async () => {
        if (clearing.current) return;
        clearing.current = true;
        try {
          const previous = qc.getQueryData<string[]>(CLEAR_KEY) ?? await readCleared();
          const next = Array.from(new Set([...previous, item.id]));
          await AsyncStorage.setItem(CLEAR_STORAGE, JSON.stringify(next));
          qc.setQueryData(CLEAR_KEY, next);
        } catch {
          Alert.alert("Could not clear briefing", "Please try again.");
        } finally {
          clearing.current = false;
        }
      } },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingHorizontal: Spacing.md, paddingTop: Spacing.sm }}>
        {supportsMcxPush ? <AlertSwitch /> : null}
        <UnderlineTabBar<Filter> options={FILTERS} value={filter} onChange={setFilter} scroll />
      </View>
      <SwipePager
        index={FILTERS.findIndex(option => option.value === filter)}
        count={FILTERS.length}
        onIndex={next => {
          const option = FILTERS[next];
          if (option) setFilter(option.value);
        }}
        pages={FILTERS.map(option => (
          <BriefList
            key={option.value}
            filter={option.value}
            data={visible}
            pending={query.isPending || cleared.isPending}
            error={query.isError || cleared.isError}
            refreshing={query.isRefetching}
            onRefresh={() => { void query.refetch(); if (cleared.isError) void cleared.refetch(); }}
            onClear={clearBrief}
            onOpen={item => router.push({ pathname: "/market-briefs/[id]", params: { id: item.id } } as never)}
          />
        ))}
      />
    </View>
  );
}
