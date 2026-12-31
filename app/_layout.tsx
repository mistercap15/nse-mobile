import React, { useCallback, useEffect, useState } from "react";
import { AppState, View } from "react-native";
import { Stack, useNavigationContainerRef, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { onSessionExpired } from "@/lib/client";
import { loadSession, peekSession } from "@/lib/session";
import { useColors, useIsDark } from "@/lib/theme";
import { LoginScreen } from "@/components/LoginScreen";
import { clearHandledMcxTap, registerMcxPushNotifications, subscribeToMcxNotificationTaps, subscribeToBriefTaps, clearBriefTap, autoRegisterBriefDevice, type BriefTap } from "@/lib/pushNotifications";

SplashScreen.preventAutoHideAsync().catch(() => {});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // A 401 clears the session and shows the PIN gate; a 429 is a deliberate
      // lockout. Retrying either is noise.
      retry: (count, error) => {
        const status = (error as { status?: number })?.status;
        if (status === 401 || status === 429) return false;
        return count < 2;
      },
      refetchOnWindowFocus: false,
    },
  },
});

// ─────────────────────────────────────────────────────────────────────────────
// Root gate. Everything past this point assumes a valid session token, so the
// PIN screen renders in place of the navigator rather than as a route — there is
// no authenticated screen to briefly flash before a redirect.
// ─────────────────────────────────────────────────────────────────────────────
function Gate() {
  const colors = useColors();
  const isDark = useIsDark();
  const [ready, setReady] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [pendingMcxTap, setPendingMcxTap] = useState<string | null>(null);
  const [pendingBriefTap,setPendingBriefTap]=useState<BriefTap|null>(null);
  const router = useRouter();
  const navigationRef = useNavigationContainerRef();

  useEffect(() => {
    loadSession().then((token) => {
      setAuthed(Boolean(token));
      setReady(true);
      SplashScreen.hideAsync().catch(() => {});
    });
  }, []);

  // The client clears the stored token on any 401 (i.e. past 03:30 IST) and
  // notifies here, which drops straight back to the PIN screen.
  useEffect(() => onSessionExpired(() => setAuthed(false)), []);

  const handleAuthed = useCallback(() => {
    setAuthed(Boolean(peekSession()));
  }, []);

  // Listen even while locked, but keep the app's existing PIN gate intact.
  useEffect(() => subscribeToMcxNotificationTaps(setPendingMcxTap), []);
  useEffect(() => {
    if (ready && authed) void registerMcxPushNotifications().catch(() => {});
  }, [ready, authed]);
  useEffect(() => {
    if (!ready || !authed) return;
    let active = true, running = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const run = async (waitForMcx: boolean, allowRetry: boolean) => {
      if (!active || running || !peekSession()) return;
      running = true;
      try {
        // Use the existing MCX permission flow on first unlock. Briefs itself
        // checks only already-granted permission and shares token acquisition.
        if (waitForMcx) await registerMcxPushNotifications().catch(() => {});
        if (active && peekSession()) await autoRegisterBriefDevice();
      } catch {
        if (active && allowRetry && peekSession()) {
          retry = setTimeout(() => { void run(false, false); }, 4000);
        }
      } finally {
        running = false;
        if (active) void queryClient.invalidateQueries({ queryKey: ["market-brief-enrollment"] });
      }
    };
    void run(true, true);
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") {
        if (retry) clearTimeout(retry);
        void run(false, true);
      }
    });
    return () => { active = false; if (retry) clearTimeout(retry); subscription.remove(); };
  }, [ready, authed]);
  useEffect(() => {
    if (!ready || !authed || !pendingMcxTap) return;
    let handled = false;
    const openWhenMounted = () => {
      if (handled || !peekSession() || !navigationRef.isReady()) return;
      const state = navigationRef.getRootState();
      // The external navigation container can be ready even before our
      // auth-gated Stack mounts. Wait for its MCX route to be registered.
      const stack = state?.routes[state.index]?.state;
      if (!stack?.routeNames?.includes("mcx")) return;
      handled = true;
      if (stack.routes[stack.index ?? 0]?.name !== "mcx") router.push("/mcx");
      void clearHandledMcxTap(pendingMcxTap).catch(() => {});
      setPendingMcxTap((current) => current === pendingMcxTap ? null : current);
    };
    const unsubscribeState = navigationRef.addListener("state", openWhenMounted);
    const unsubscribeReady = navigationRef.addListener("ready", openWhenMounted);
    const frame = requestAnimationFrame(openWhenMounted);
    return () => {
      unsubscribeState();
      unsubscribeReady();
      cancelAnimationFrame(frame);
    };
  }, [ready, authed, navigationRef, pendingMcxTap, router]);

  useEffect(()=>subscribeToBriefTaps(setPendingBriefTap),[]);
  useEffect(()=>{
    if(!ready||!authed||!pendingBriefTap)return;
    let handled=false;
    const open=()=>{
      if(handled||!peekSession()||!navigationRef.isReady())return;
      const state=navigationRef.getRootState(),stack=state?.routes[state.index]?.state;
      if(!stack?.routeNames?.includes("market-briefs/[id]"))return;
      handled=true;
      router.push({pathname:"/market-briefs/[id]",params:{id:pendingBriefTap.reportId}} as never);
      void clearBriefTap(pendingBriefTap.id).catch(()=>{});
      setPendingBriefTap(current=>current?.id===pendingBriefTap.id?null:current);
    };
    const unstate=navigationRef.addListener("state",open),unready=navigationRef.addListener("ready",open),frame=requestAnimationFrame(open);
    return()=>{unstate();unready();cancelAnimationFrame(frame)};
  },[ready,authed,navigationRef,pendingBriefTap,router]);

  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;

  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      {authed ? (
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.bg },
            headerTintColor: colors.accent,
            headerTitleStyle: { fontWeight: "800", fontSize: 17, color: colors.text },
            contentStyle: { backgroundColor: colors.bg },
            headerShadowVisible: false,
            headerBackButtonDisplayMode: "minimal",
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          {/* OAuth hand-back; renders headerless and replaces itself with Home. */}
          <Stack.Screen name="upstox/connected" options={{ headerShown: false }} />
          <Stack.Screen name="search" options={{ title: "Search", presentation: "modal" }} />
          <Stack.Screen name="settings" options={{ title: "Settings" }} />
          <Stack.Screen name="rankings" options={{ title: "Rankings" }} />
          <Stack.Screen name="stock/[symbol]" options={{ title: "Stock" }} />
          <Stack.Screen name="board/bias" options={{ title: "Bull & Bear" }} />
          <Stack.Screen name="board/[symbol]" options={{ title: "Live Board" }} />
          <Stack.Screen name="research/live-board" options={{ title: "Live Board" }} />
          <Stack.Screen name="research/trade-ideas" options={{ title: "Trade ideas" }} />
          <Stack.Screen name="research/screener" options={{ title: "Screener" }} />
          <Stack.Screen name="research/sector-rotation" options={{ title: "Sector Rotation" }} />
          <Stack.Screen name="research/calendar" options={{ title: "Calendar" }} />
          <Stack.Screen name="research/backtest" options={{ title: "Backtest" }} />
          <Stack.Screen name="market-briefs/index" options={{ title: "Market Briefs" }} />
          <Stack.Screen name="market-briefs/[id]" options={{ title: "Briefing" }} />
          <Stack.Screen name="mcx" options={{ title: "MCX Trade Calls" }} />
        </Stack>
      ) : (
        <LoginScreen onAuthenticated={handleAuthed} />
      )}
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <Gate />
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
