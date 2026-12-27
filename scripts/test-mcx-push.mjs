// Exercise the notification integration without a real device, Firebase or the live API.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const transpile = (path) => ts.transpileModule(readFileSync(join(root, path), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText;
function load(path, mocks) {
  const module = { exports: {} };
  new Function("require", "module", "exports", transpile(path))((id) => {
    if (!(id in mocks)) throw new Error(`Unexpected module: ${id}`);
    return mocks[id];
  }, module, module.exports);
  return module.exports;
}
const tick = () => new Promise((resolve) => setImmediate(resolve));
const defaultAction = "expo.modules.notifications.actions.DEFAULT";
const response = (id, screen = "/mcx", actionIdentifier = defaultAction) => ({
  actionIdentifier, notification: { request: { identifier: id, content: { data: { screen } } } },
});
let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`  ok   ${name}`);
}
function harness({ os = "android", isDevice = true, storeClient = false } = {}) {
  const calls = [];
  let session = "session";
  let permission = { granted: false, canAskAgain: true };
  let permissionResult = { granted: true, canAskAgain: true };
  let last = null;
  let listener = null;
  let tokenPromise = Promise.resolve({ data: "ExponentPushToken[test]" });
  let lastPromise;
  let handler;
  const Notifications = {
    AndroidImportance: { MAX: 5 },
    DEFAULT_ACTION_IDENTIFIER: defaultAction,
    setNotificationHandler: (value) => { handler = value; },
    setNotificationChannelAsync: async (id, options) => { calls.push(["channel", id, options]); },
    getPermissionsAsync: async () => { calls.push(["getPermission"]); return permission; },
    requestPermissionsAsync: async () => { calls.push(["requestPermission"]); return permissionResult; },
    getExpoPushTokenAsync: async (opts) => { calls.push(["getToken", opts]); return tokenPromise; },
    addNotificationResponseReceivedListener: (fn) => {
      listener = fn;
      return { remove: () => { listener = null; } };
    },
    getLastNotificationResponseAsync: async () => lastPromise ?? last,
    clearLastNotificationResponseAsync: async () => { calls.push(["clear"]); last = null; },
  };
  const api = load("lib/pushNotifications.ts", {
    "expo-constants": { executionEnvironment: storeClient ? "storeClient" : "standalone", ExecutionEnvironment: { StoreClient: "storeClient" } },
    "expo-device": { isDevice, deviceName: "Test phone" },
    "react-native": { Platform: { OS: os } },
    "expo-notifications": Notifications,
    "./mcxApi": {
      registerMcxPushToken: async (body) => { calls.push(["register", body]); },
      sendMcxTestPush: async () => { calls.push(["test"]); },
    },
    "./session": { peekSession: () => session },
  });
  return {
    api, calls,
    handler: () => handler,
    setSession: (value) => { session = value; },
    setPermission: (value) => { permission = value; },
    setPermissionResult: (value) => { permissionResult = value; },
    setTokenPromise: (value) => { tokenPromise = value; },
    setLast: (value) => { last = value; },
    setLastPromise: (value) => { lastPromise = value; },
    emit: (value) => listener?.(value),
    listening: () => Boolean(listener),
  };
}

await test("foreground notifications show a banner/list and play sound", async () => {
  const h = harness(); await tick();
  assert.deepEqual(await h.handler().handleNotification(), { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false });
});
await test("channel precedes permission and exact Expo project token is registered", async () => {
  const h = harness();
  await h.api.registerMcxPushNotifications();
  assert.deepEqual(h.calls, [
    ["channel", "mcx-alerts", { name: "MCX alerts", importance: 5, sound: "default", enableVibrate: false }],
    ["getPermission"], ["requestPermission"],
    ["getToken", { projectId: "93f24c0e-3146-408b-b8dc-f0eeb90b0a10" }],
    ["register", { token: "ExponentPushToken[test]", platform: "android", device_name: "Test phone" }],
  ]);
});
await test("test push awaits and coalesces in-flight registration", async () => {
  const h = harness();
  await Promise.all([h.api.registerMcxPushNotifications(), h.api.testMcxPush()]);
  assert.equal(h.calls.filter(([name]) => name === "register").length, 1);
  assert.deepEqual(h.calls.slice(-2).map(([name]) => name), ["register", "test"]);
});
await test("denied permission prevents token retrieval and test broadcast", async () => {
  const h = harness(); h.setPermissionResult({ granted: false, canAskAgain: false });
  await assert.rejects(h.api.testMcxPush(), /Android Settings/);
  assert.deepEqual(h.calls.map(([name]) => name), ["channel", "getPermission", "requestPermission"]);
  h.setPermission({ granted: true, canAskAgain: false });
  await h.api.testMcxPush();
  assert.equal(h.calls.at(-1)[0], "test");
});
await test("session loss before token resolves prevents registration", async () => {
  const h = harness(); let resolve;
  h.setTokenPromise(new Promise((r) => { resolve = r; }));
  const task = h.api.registerMcxPushNotifications();
  await tick(); h.setSession(null); resolve({ data: "ExponentPushToken[test]" });
  await assert.rejects(task, /Session changed/);
  assert.ok(!h.calls.some(([name]) => name === "register"));
  await assert.rejects(h.api.registerMcxPushNotifications(), /Unlock BullDesk/);
});
await test("web, iOS, emulator and Expo Go never register", async () => {
  for (const opts of [{ os: "web" }, { os: "ios" }, { isDevice: false }, { storeClient: true }]) {
    const h = harness(opts); assert.equal(h.api.supportsMcxPush, false);
    await assert.rejects(h.api.testMcxPush(), /installed Android APK/);
    h.api.subscribeToMcxNotificationTaps(() => assert.fail("unsupported tap"))();
    assert.deepEqual(h.calls, []);
  }
});
await test("cold tap and live duplicate route once; ignore other screens/actions", async () => {
  const h = harness(); h.setLast(response("cold")); const taps = [];
  const remove = h.api.subscribeToMcxNotificationTaps((id) => taps.push(id)); await tick();
  h.emit(response("cold")); h.emit(response("other", "/settings")); h.emit(response("custom", "/mcx", "custom")); h.emit(response("live"));
  assert.deepEqual(taps, ["cold", "live"]);
  await h.api.clearHandledMcxTap("live"); assert.ok(!h.calls.some(([name]) => name === "clear"));
  await h.api.clearHandledMcxTap("cold"); assert.deepEqual(h.calls.at(-1), ["clear"]);
  remove(); assert.equal(h.listening(), false);
});
await test("live tap wins over late cold-start lookup", async () => {
  const h = harness(); let resolve;
  h.setLastPromise(new Promise((r) => { resolve = r; })); const taps = [];
  const remove = h.api.subscribeToMcxNotificationTaps((id) => taps.push(id)); await tick();
  h.emit(response("new")); resolve(response("old")); await tick();
  assert.deepEqual(taps, ["new"]); remove();
});
await test("token and test calls use the existing authenticated proxy without override/retry", async () => {
  const calls = [];
  let result = { ok: true, token_count: 1 };
  const api = load("lib/mcxApi.ts", {
    "@tanstack/react-query": {},
    "./client": { request: async (...args) => { calls.push(args); return result; } },
    "./mcxModel": {},
  });
  const body = { token: "ExponentPushToken[test]", platform: "android", device_name: "Test" };
  await api.registerMcxPushToken(body); await api.sendMcxTestPush();
  assert.deepEqual(calls, [
    ["/api/mcx/push-token", { method: "POST", body, timeoutMs: 15000 }],
    ["/api/mcx/push-test", { method: "POST", timeoutMs: 15000 }],
  ]);
  result = { ok: false };
  await assert.rejects(api.registerMcxPushToken(body), /did not confirm/);
  await assert.rejects(api.sendMcxTestPush(), /rejected/);
});
await test("root waits for PIN gate and actual MCX stack; preview runtime is new", async () => {
  const layout = readFileSync(join(root, "app/_layout.tsx"), "utf8");
  assert.match(layout, /if \(!ready \|\| !authed \|\| !pendingMcxTap\) return/);
  assert.match(layout, /routeNames\?\.includes\("mcx"\)/);
  assert.match(layout, /router\.push\("\/mcx"\)/);
  assert.ok(layout.indexOf('router.push("/mcx")') < layout.indexOf("clearHandledMcxTap(pendingMcxTap)"));
  const { expo } = JSON.parse(readFileSync(join(root, "app.json"), "utf8"));
  assert.equal(expo.android.package, "com.khilanpatel.nseranking");
  assert.equal(expo.android.googleServicesFile, "./google-services.json");
  assert.ok(expo.plugins.includes("expo-notifications"));
  assert.equal(expo.version, "1.1.0");
  assert.equal(expo.runtimeVersion.policy, "appVersion");
});
await test("brief notification taps route only validated report IDs and deduplicate", async () => {
  const h = harness();
  const brief = (id, reportId, screen = "/market-briefs", action = defaultAction) => ({
    actionIdentifier: action, notification: { request: { identifier:id, content: { data:{screen,reportId} } } },
  });
  h.setLast(brief("cold-brief","2026-12-28:pre-market"));
  const taps=[];
  const remove=h.api.subscribeToBriefTaps(tap=>taps.push(tap)); await tick();
  h.emit(brief("cold-brief","2026-12-28:pre-market"));
  h.emit(brief("invalid","../../settings"));
  h.emit(brief("wrong-kind","2026-12-28:journal"));
  h.emit(brief("wrong-screen","2026-12-28:pre-market","/mcx"));
  h.emit(brief("custom","2026-12-28:pre-market","/market-briefs","custom"));
  h.emit(brief("live-brief","2026-12-28:mcx-morning"));
  assert.deepEqual(taps,[{id:"cold-brief",reportId:"2026-12-28:pre-market"},{id:"live-brief",reportId:"2026-12-28:mcx-morning"}]);
  await h.api.clearBriefTap("live-brief");
  assert.ok(!h.calls.some(([name])=>name==="clear"));
  await h.api.clearBriefTap("cold-brief");
  assert.deepEqual(h.calls.at(-1),["clear"]);
  remove();assert.equal(h.listening(),false);
});
await test("new brief tap wins over late cold-start lookup", async () => {
  const h=harness();let resolve;
  const brief=(id)=>({actionIdentifier:defaultAction,notification:{request:{identifier:id,content:{data:{screen:"/market-briefs",reportId:"2026-12-28:pre-market"}}}}});
  h.setLastPromise(new Promise(r=>{resolve=r}));
  const taps=[];
  const remove=h.api.subscribeToBriefTaps(t=>taps.push(t.id));
  await tick();h.emit(brief("new"));resolve(brief("old"));await tick();
  assert.deepEqual(taps,["new"]);remove();
});
await test("brief cold launch waits behind PIN and clears after navigating", async () => {
  const layout=readFileSync(join(root,"app/_layout.tsx"),"utf8");
  assert.match(layout,/if\(!ready\|\|!authed\|\|!pendingBriefTap\)return/);
  assert.match(layout,/!peekSession\(\)\|\|!navigationRef\.isReady\(\)/);
  assert.match(layout,/routeNames\?\.includes\("market-briefs\/\[id\]"\)/);
  assert.match(layout,/pathname:"\/market-briefs\/\[id\]",params:\{id:pendingBriefTap\.reportId\}/);
  assert.ok(layout.indexOf('pathname:"/market-briefs/[id]"')<layout.indexOf("clearBriefTap(pendingBriefTap.id)"));
});
console.log(`\n${passed} push tests passed`);
