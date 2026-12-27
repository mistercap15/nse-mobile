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
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: PROJECT_ID });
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
const STORE_KEY="market-briefs-device-token";
export type BriefEnrollment = { enrolled: boolean; permissionGranted: boolean };

/** Check the exact locally enrolled token on the server, without requesting permission or replacing another device. */
export async function getBriefEnrollment(): Promise<BriefEnrollment> {
 if(!supportsMcxPush)throw Error("Notifications require the installed Android APK.");
 const session=peekSession();if(!session)throw Error("Unlock BullDesk first.");
 const SecureStore=await import("expo-secure-store");
 const stored=await SecureStore.getItemAsync(STORE_KEY);
 const N=await getNotifications();
 const permission=await N.getPermissionsAsync();
 if(peekSession()!==session)throw Error("Session changed.");
 if(!stored)return {enrolled:false,permissionGranted:permission.granted};
 const {getBriefDeviceStatus}=await import("./marketBriefApi");
 const enrolled=await getBriefDeviceStatus(stored);
 if(peekSession()!==session)throw Error("Session changed.");
 return {enrolled,permissionGranted:permission.granted};
}
export async function enrollBriefDevice(enable:boolean) {
 if(!supportsMcxPush)throw Error("Notifications require the installed Android APK.");
 const session=peekSession();if(!session)throw Error("Unlock BullDesk first.");
 const SecureStore=await import("expo-secure-store");
 const {setBriefDevice}=await import("./marketBriefApi");
 if(!enable){
  const stored=await SecureStore.getItemAsync(STORE_KEY);
  if(!stored)throw Error("This device has no saved Market Briefs enrollment.");
  if(peekSession()!==session)throw Error("Session changed.");
  await setBriefDevice(stored,"disable");
  await SecureStore.deleteItemAsync(STORE_KEY);return;
 }
 const N=await getNotifications();
 await N.setNotificationChannelAsync(BRIEF_CHANNEL,{name:"Market Briefs",importance:N.AndroidImportance.DEFAULT,sound:"default",enableVibrate:false});
 let permission=await N.getPermissionsAsync();
 if(!permission.granted&&permission.canAskAgain)permission=await N.requestPermissionsAsync();
 if(!permission.granted)throw Error("Allow BullDesk notifications in Android Settings.");
 const {data:token}=await N.getExpoPushTokenAsync({projectId:PROJECT_ID});
 if(peekSession()!==session)throw Error("Session changed.");
 // Save locally first so cancellation or a network timeout still permits disabling.
 await SecureStore.setItemAsync(STORE_KEY,token);
 await setBriefDevice(token,"enable");
}
