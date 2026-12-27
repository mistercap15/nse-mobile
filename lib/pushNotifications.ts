import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Device from "expo-device";
import { Platform } from "react-native";
import type { NotificationResponse } from "expo-notifications";
import { registerMcxPushToken, sendMcxTestPush } from "./mcxApi";
import { peekSession } from "./session";

const CHANNEL_ID = "mcx-alerts";
const PROJECT_ID = "93f24c0e-3146-408b-b8dc-f0eeb90b0a10";
const MCX_SCREEN = "/mcx";

// Remote push in Expo Go (Android SDK 53+) is unsupported. Keep the native
// notification module out of the web/Expo Go execution path entirely.
export const supportsMcxPush = Platform.OS === "android" &&
  Device.isDevice && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

let notificationsPromise: Promise<typeof import("expo-notifications")> | undefined;
function getNotifications() {
  if (!notificationsPromise) {
    notificationsPromise = import("expo-notifications").then((Notifications) => {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });
      return Notifications;
    }).catch((error) => {
      notificationsPromise = undefined;
      throw error;
    });
  }
  return notificationsPromise;
}

if (supportsMcxPush) void getNotifications().catch(() => {});

let registration: { session: string; promise: Promise<void> } | undefined;
type NotificationsModule = typeof import("expo-notifications");
let tokenCache: { session: string; value: string; at: number } | undefined;
let tokenRequest: { session: string; promise: Promise<string> } | undefined;

/** Share token acquisition across MCX and Briefs, without sharing registries. */
function currentExpoToken(N: NotificationsModule, session: string): Promise<string> {
  if (tokenCache?.session === session && Date.now() - tokenCache.at < 60_000) return Promise.resolve(tokenCache.value);
  if (tokenRequest?.session === session) return tokenRequest.promise;
  const promise = N.getExpoPushTokenAsync({ projectId: PROJECT_ID }).then(({ data }) => {
    if (peekSession() === session) tokenCache = { session, value: data, at: Date.now() };
    return data;
  });
  tokenRequest = { session, promise };
  void promise.finally(() => { if (tokenRequest?.promise === promise) tokenRequest = undefined; }).catch(() => {});
  return promise;
}

/** Called when the PIN gate opens (including a saved session on launch). */
export function registerMcxPushNotifications(): Promise<void> {
  if (!supportsMcxPush) return Promise.reject(new Error("Push alerts require the installed Android APK on a physical device."));
  const session = peekSession();
  if (!session) return Promise.reject(new Error("Unlock BullDesk before registering push alerts."));
  if (registration?.session === session) return registration.promise;

  const promise = (async () => {
    const Notifications = await getNotifications();
    // Android 13+ needs a channel before asking for notification permission.
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: "MCX alerts",
      importance: Notifications.AndroidImportance.MAX,
      sound: "default",
      enableVibrate: false,
    });
    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted && permission.canAskAgain) {
      permission = await Notifications.requestPermissionsAsync();
    }
    if (!permission.granted) {
      throw new Error("Enable BullDesk notifications in Android Settings, then retry.");
    }
    const token = await currentExpoToken(Notifications, session);
    // A permission prompt/network call can outlive the PIN session. Never send
    // a token anonymously or on behalf of a different session.
    if (peekSession() !== session) throw new Error("Session changed. Unlock BullDesk and retry.");
    await registerMcxPushToken({ token, platform: "android", device_name: Device.deviceName ?? Device.modelName ?? "Android" });
  })();
  registration = { session, promise };
  void promise.finally(() => {
    if (registration?.promise === promise) registration = undefined;
  }).catch(() => {});
  return promise;
}

/** Register/retry this device first, then ask the server for a test broadcast. */
export async function testMcxPush(): Promise<void> {
  const session = peekSession();
  await registerMcxPushNotifications();
  if (!session || peekSession() !== session) throw new Error("Session changed. Unlock BullDesk and retry.");
  await sendMcxTestPush();
}

function mcxTapId(response: NotificationResponse, defaultAction: string): string | null {
  if (response.actionIdentifier !== defaultAction) return null;
  const request = response.notification.request;
  return request.content.data?.screen === MCX_SCREEN ? request.identifier : null;
}

/** Covers both notification taps while running and launch from a killed app. */
export function subscribeToMcxNotificationTaps(onTap: (id: string) => void): () => void {
  if (!supportsMcxPush) return () => {};
  let active = true;
  let subscription: { remove: () => void } | undefined;
  const seen = new Set<string>();
  let sawLiveTap = false;
  const accept = (response: NotificationResponse | null, defaultAction: string) => {
    if (!active || !response) return false;
    const id = mcxTapId(response, defaultAction);
    if (!id || seen.has(id)) return false;
    seen.add(id);
    onTap(id);
    return true;
  };
  void getNotifications().then(async (Notifications) => {
    if (!active) return;
    subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      if (accept(response, Notifications.DEFAULT_ACTION_IDENTIFIER)) sawLiveTap = true;
    });
    const last = await Notifications.getLastNotificationResponseAsync();
    if (!sawLiveTap) accept(last, Notifications.DEFAULT_ACTION_IDENTIFIER);
  }).catch(() => {});
  return () => { active = false; subscription?.remove(); };
}

/** Clear only after authenticated navigation; preserve a cold-start tap at PIN gate. */
export async function clearHandledMcxTap(id: string): Promise<void> {
  if (!supportsMcxPush) return;
  const Notifications = await getNotifications();
  const last = await Notifications.getLastNotificationResponseAsync();
  if (last && mcxTapId(last, Notifications.DEFAULT_ACTION_IDENTIFIER) === id) await Notifications.clearLastNotificationResponseAsync();
}

const BRIEF_CHANNEL="market-briefs";
const BRIEF_SCREEN="/market-briefs";
export type BriefTap={id:string;reportId:string};
const BRIEF_ID=/^\d{4}-\d{2}-\d{2}:(pre-market|focus-sector|mcx-morning|post-market|mcx-evening|smart-money|weekly|monthly-expiry)$/;
function briefTap(response:NotificationResponse, defaultAction:string):BriefTap|null {
 if(response.actionIdentifier!==defaultAction)return null;
 const request=response.notification.request, data=request.content.data;
 if(data?.screen!==BRIEF_SCREEN||typeof data.reportId!=="string"||!BRIEF_ID.test(data.reportId))return null;
 return {id:request.identifier,reportId:data.reportId};
}
export function subscribeToBriefTaps(onTap:(tap:BriefTap)=>void):()=>void {
 if(!supportsMcxPush)return()=>{};
 let active=true,subscription:{remove:()=>void}|undefined,sawLive=false;
 const seen=new Set<string>();
 const accept=(r:NotificationResponse|null, action:string)=>{
  if(!active||!r)return false;
  const tap=briefTap(r,action);if(!tap||seen.has(tap.id))return false;
  seen.add(tap.id);onTap(tap);return true;
 };
 void getNotifications().then(async N=>{
  if(!active)return;
  subscription=N.addNotificationResponseReceivedListener(r=>{if(accept(r,N.DEFAULT_ACTION_IDENTIFIER))sawLive=true});
  const last=await N.getLastNotificationResponseAsync();
  if(!sawLive)accept(last,N.DEFAULT_ACTION_IDENTIFIER);
 }).catch(()=>{});
 return()=>{active=false;subscription?.remove()};
}
export async function clearBriefTap(id:string){
 if(!supportsMcxPush)return;
 const N=await getNotifications(),last=await N.getLastNotificationResponseAsync();
 if(last&&briefTap(last,N.DEFAULT_ACTION_IDENTIFIER)?.id===id)await N.clearLastNotificationResponseAsync();
}
const STORE_KEY = "market-briefs-device-token";
const OPT_OUT_KEY = "market-briefs-opt-out";
export type BriefEnrollment = { enrolled: boolean; permissionGranted: boolean; optedOut: boolean };
type SecureStoreModule = typeof import("expo-secure-store");
let briefQueue: Promise<unknown> = Promise.resolve();

function queuedBriefWork<T>(work: () => Promise<T>): Promise<T> {
  const result = briefQueue.then(work, work);
  briefQueue = result.catch(() => {});
  return result;
}
function assertBriefSession(session: string) {
  if (peekSession() !== session) throw Error("Session changed. Unlock BullDesk and retry.");
}

/** Check the exact local token on the server; no registration or permission prompt. */
export async function getBriefEnrollment(): Promise<BriefEnrollment> {
  if (!supportsMcxPush) throw Error("Notifications require the installed Android APK.");
  const session = peekSession();
  if (!session) throw Error("Unlock BullDesk first.");
  const SecureStore = await import("expo-secure-store");
  const [stored, optedOutValue] = await Promise.all([SecureStore.getItemAsync(STORE_KEY), SecureStore.getItemAsync(OPT_OUT_KEY)]);
  const N = await getNotifications();
  const permission = await N.getPermissionsAsync();
  assertBriefSession(session);
  const optedOut = optedOutValue === "off";
  if (!stored) return { enrolled: false, permissionGranted: permission.granted, optedOut };
  const { getBriefDeviceStatus } = await import("./marketBriefApi");
  const enrolled = await getBriefDeviceStatus(stored);
  assertBriefSession(session);
  return { enrolled, permissionGranted: permission.granted, optedOut };
}

async function disableStoredBriefDevice(SecureStore: SecureStoreModule, session: string) {
  const stored = await SecureStore.getItemAsync(STORE_KEY);
  assertBriefSession(session);
  if (!stored) return;
  const { setBriefDevice } = await import("./marketBriefApi");
  await setBriefDevice(stored, "disable");
  assertBriefSession(session);
  await SecureStore.deleteItemAsync(STORE_KEY);
}

async function enableBriefDevice(SecureStore: SecureStoreModule, session: string, automatic: boolean) {
  const N = await getNotifications();
  // Only the existing MCX setup may prompt. Briefs never re-prompts.
  const permission = await N.getPermissionsAsync();
  assertBriefSession(session);
  if (!permission.granted) {
    if (automatic) return;
    throw Error("Allow BullDesk notifications in Android Settings.");
  }
  await N.setNotificationChannelAsync(BRIEF_CHANNEL, {
    name: "Market Briefs", importance: N.AndroidImportance.DEFAULT, sound: "default", enableVibrate: false,
  });
  const token = await currentExpoToken(N, session);
  assertBriefSession(session);
  const previous = await SecureStore.getItemAsync(STORE_KEY);
  const { setBriefDevice, getBriefDeviceStatus } = await import("./marketBriefApi");
  assertBriefSession(session);
  if (previous && previous !== token) {
    // Remove only this phone's previous token before replacing it. A failed
    // request leaves it available for retry instead of duplicating delivery.
    await setBriefDevice(previous, "disable");
    assertBriefSession(session);
    await SecureStore.deleteItemAsync(STORE_KEY);
  }
  if (previous === token && await getBriefDeviceStatus(token)) return;
  assertBriefSession(session);
  // Retain the new token even if the registration result is ambiguous.
  await SecureStore.setItemAsync(STORE_KEY, token);
  await setBriefDevice(token, "enable");
}

/** First unlock and foreground: default on only with existing permission.
 * Explicit local OFF persists and also retries an incomplete disable.
 */
export function autoRegisterBriefDevice(): Promise<void> {
  if (!supportsMcxPush) return Promise.resolve();
  const session = peekSession();
  if (!session) return Promise.resolve();
  return queuedBriefWork(async () => {
    assertBriefSession(session);
    const SecureStore = await import("expo-secure-store");
    const optedOut = await SecureStore.getItemAsync(OPT_OUT_KEY) === "off";
    assertBriefSession(session);
    if (optedOut) await disableStoredBriefDevice(SecureStore, session);
    else await enableBriefDevice(SecureStore, session, true);
  });
}

/** One switch controls only this phone, not other enrolled phones or MCX. */
export function enrollBriefDevice(enable: boolean): Promise<void> {
  if (!supportsMcxPush) return Promise.reject(Error("Notifications require the installed Android APK."));
  const session = peekSession();
  if (!session) return Promise.reject(Error("Unlock BullDesk first."));
  return queuedBriefWork(async () => {
    assertBriefSession(session);
    const SecureStore = await import("expo-secure-store");
    // Write the user's preference before the server call; OFF must survive
    // timeouts, relaunches, and subsequent automatic registration attempts.
    await SecureStore.setItemAsync(OPT_OUT_KEY, enable ? "on" : "off");
    assertBriefSession(session);
    if (enable) await enableBriefDevice(SecureStore, session, false);
    else await disableStoredBriefDevice(SecureStore, session);
  });
}
