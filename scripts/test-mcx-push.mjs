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
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true },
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
  const secureValues=new Map();
  let briefEnrolledToken=null, briefStatusFailure=false;
  const Notifications = {
    AndroidImportance: { MAX: 5, DEFAULT: 3 },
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
    "expo-secure-store": {
      getItemAsync: async (key) => secureValues.get(key)??null,
      setItemAsync: async (key,value) => { secureValues.set(key,value); },
      deleteItemAsync: async key => { secureValues.delete(key); },
    },
    "./marketBriefApi": {
      getBriefDeviceStatus: async token => { calls.push(["brief-status",token]);if(briefStatusFailure)throw Error("Unavailable");return token===briefEnrolledToken; },
      setBriefDevice: async (token,action) => {calls.push(["brief-device",token,action]);if(action==="enable")briefEnrolledToken=token;else if(briefEnrolledToken===token)briefEnrolledToken=null;},
    },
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
    setBriefEnrollment: (token) => { briefEnrolledToken=token; },
    setStatusFailure: value => { briefStatusFailure=value; },
    storedBrief: () => secureValues.get("market-briefs-device-token")??null,
    briefPreference: () => secureValues.get("market-briefs-opt-out")??null,
    enrolledBrief: () => briefEnrolledToken,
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
await test("Briefs switch reads exact persisted device enrollment without mutating it", async () => {
  const h=harness();h.setPermission({granted:true,canAskAgain:true});
  assert.deepEqual(await h.api.getBriefEnrollment(),{enrolled:false,permissionGranted:true,optedOut:false});
  assert.ok(!h.calls.some(([name])=>name==="brief-device"));
  await h.api.enrollBriefDevice(true);
  assert.equal(h.storedBrief(),"ExponentPushToken[test]");
  assert.deepEqual(await h.api.getBriefEnrollment(),{enrolled:true,permissionGranted:true,optedOut:false});
  assert.equal(h.calls.filter(([name])=>name==="brief-device").length,1);
  h.setPermission({granted:false,canAskAgain:false});
  assert.deepEqual(await h.api.getBriefEnrollment(),{enrolled:true,permissionGranted:false,optedOut:false});
  h.setStatusFailure(true);
  await assert.rejects(h.api.getBriefEnrollment(),/Unavailable/); // unknown, never report false on network failure
});
await test("Briefs status and disable do not replace or remove the other target device", async () => {
  const h=harness();h.setPermission({granted:true,canAskAgain:true});
  await h.api.enrollBriefDevice(true);
  h.setBriefEnrollment("ExponentPushToken[other]");
  assert.equal((await h.api.getBriefEnrollment()).enrolled,false);
  await h.api.enrollBriefDevice(false);
  assert.equal(h.storedBrief(),null);
  assert.equal(h.enrolledBrief(),"ExponentPushToken[other]");
});
await test("Briefs status API uses PIN client and status action; rejects non-boolean results", async () => {
  const calls=[];let response={ok:true,enrolled:true};
  const api=load("lib/marketBriefApi.ts",{"./client":{request:async(...args)=>{calls.push(args);return response;}}});
  assert.equal(await api.getBriefDeviceStatus("token"),true);
  assert.deepEqual(calls[0],["/api/market-briefs/device",{method:"POST",body:{token:"token",action:"status"},timeoutMs:15000}]);
  response={ok:true};await assert.rejects(api.getBriefDeviceStatus("token"),/Could not verify/);
});
await test("Market Briefs uses native switch and consistent underline tabs", async () => {
  const screen=readFileSync(join(root,"app/market-briefs/index.tsx"),"utf8");
  assert.match(screen,/<Switch/);
  assert.match(screen,/<UnderlineTabBar<Filter>/);
  assert.match(screen,/queryFn: getBriefEnrollment/);
  assert.match(screen,/disabled=\{busy \|\| !known\}/);
  assert.match(screen,/await refetch\(\)/);
  assert.doesNotMatch(screen,/Enable alerts here|>Disable</);
});
await test("automatic Briefs enrollment uses already-granted permission and never prompts", async () => {
  const h=harness();
  h.setPermission({granted:false,canAskAgain:true});
  await h.api.autoRegisterBriefDevice();
  assert.ok(!h.calls.some(([name])=>name==="requestPermission"||name==="brief-device"||name==="getToken"));
  h.setPermission({granted:true,canAskAgain:true});
  await h.api.autoRegisterBriefDevice();
  assert.equal(h.storedBrief(),"ExponentPushToken[test]");
  assert.equal(h.enrolledBrief(),"ExponentPushToken[test]");
  assert.ok(!h.calls.some(([name])=>name==="requestPermission"));
  await h.api.autoRegisterBriefDevice();
  assert.equal(h.calls.filter(([name])=>name==="brief-device").length,1);
});
await test("explicit phone OFF survives auto-registration; ON restores that phone", async () => {
  const h=harness();h.setPermission({granted:true,canAskAgain:true});
  await h.api.autoRegisterBriefDevice();
  await h.api.enrollBriefDevice(false);
  assert.equal(h.briefPreference(),"off");
  assert.equal(h.storedBrief(),null);
  await h.api.autoRegisterBriefDevice();
  assert.equal(h.enrolledBrief(),null);
  assert.deepEqual(await h.api.getBriefEnrollment(),{enrolled:false,permissionGranted:true,optedOut:true});
  await h.api.enrollBriefDevice(true);
  assert.equal(h.briefPreference(),"on");
  assert.equal(h.enrolledBrief(),"ExponentPushToken[test]");
});
await test("MCX and Briefs share existing token but use separate registration calls", async () => {
  const h=harness();h.setPermission({granted:true,canAskAgain:true});
  await h.api.registerMcxPushNotifications();
  await h.api.autoRegisterBriefDevice();
  assert.equal(h.calls.filter(([name])=>name==="getToken").length,1);
  assert.equal(h.calls.filter(([name])=>name==="register").length,1);
  assert.equal(h.calls.filter(([name])=>name==="brief-device").length,1);
});
await test("root unlock and foreground automatically register Briefs with bounded retry", async () => {
  const layout=readFileSync(join(root,"app/_layout.tsx"),"utf8");
  assert.match(layout,/await autoRegisterBriefDevice\(\)/);
  assert.match(layout,/AppState\.addEventListener\("change"/);
  assert.match(layout,/run\(false, false\)/);
});
await test("Market Briefs uses actual adjacent pages with synchronized swipe and tap", async () => {
  let filter="all", refreshes=0; const navigation=[];
  const React={
    createElement:(type,props,...children)=>({type,props:props??{},children:children.flat(Infinity)}),
    useState:()=>[filter,value=>{filter=value;}],useMemo:work=>work(),
    useCallback:fn=>fn,useEffect:()=>{},useRef:value=>({current:value}),
  };
  const fixtures=["pre-market","focus-sector","mcx-morning","smart-money","weekly"].map(kind=>({
    id:"2026-12-28:"+kind,kind,title:kind,body:"Brief",scheduledFor:"2026-12-28T03:00:00Z",
  }));
  const mocks={
    react:React,
    "react-native":{ActivityIndicator:"ActivityIndicator",AppState:{},Pressable:"Pressable",SectionList:"SectionList",Switch:"Switch",Text:"Text",View:"View"},
    "expo-router":{useFocusEffect:()=>{},useRouter:()=>({push:route=>navigation.push(route)})},
    "@tanstack/react-query":{useQueryClient:()=>({}),useQuery:({queryKey})=>({data:queryKey[0]==="market-briefs-cleared-ids"?[]:fixtures,isPending:false,isError:false,isRefetching:false,refetch:()=>{refreshes++;return Promise.resolve();}})},
    "@react-native-async-storage/async-storage":{},
    "@expo/vector-icons/Ionicons":"Ionicons",
    "@/components/ui":{EmptyState:"EmptyState",ErrorState:"ErrorState",Label:"Label",Loading:"Loading",UnderlineTabBar:"UnderlineTabBar"},
    "@/components/SwipePager":{SwipePager:"SwipePager"},
    "@/lib/theme":{useColors:()=>({}),Spacing:{},Type:{numeric:{}}},
    "@/lib/marketBriefApi":{fetchBriefs:()=>{}},
    "@/lib/pushNotifications":{supportsMcxPush:false},
  };
  const {default:MarketBriefs}=load("app/market-briefs/index.tsx",mocks);
  function find(node,type){
    if(!node||typeof node!=="object")return;
    if(node.type===type)return node;
    for(const child of node.children??[]){const found=find(child,type);if(found)return found;}
  }
  const render=()=>{const tree=MarketBriefs();return {tabs:find(tree,"UnderlineTabBar"),pager:find(tree,"SwipePager")};};
  let {tabs,pager}=render();
  assert.equal(tabs.props.value,"all");assert.equal(pager.props.index,0);assert.equal(pager.props.count,5);
  assert.deepEqual(tabs.props.options.map(x=>x.value),["all","nse","mcx","flows","outlook"]);
  const pages=pager.props.pages.map(page=>page.type(page.props));
  assert.deepEqual(pages.map(page=>page.props.sections.flatMap(section=>section.data).map(item=>item.kind)),[
    ["pre-market","focus-sector","mcx-morning","smart-money","weekly"],
    ["pre-market","focus-sector"],["mcx-morning"],["smart-money"],["weekly"],
  ]);
  for(const page of pages){
    assert.equal(page.type,"SectionList");assert.equal(page.props.nestedScrollEnabled,true);
    assert.equal(page.props.showsVerticalScrollIndicator,false);assert.equal(page.props.showsHorizontalScrollIndicator,false);
  }
  pager.props.onIndex(2);
  ({tabs,pager}=render());assert.equal(tabs.props.value,"mcx");assert.equal(pager.props.index,2);
  tabs.props.onChange("outlook");
  ({tabs,pager}=render());assert.equal(pager.props.index,4);assert.equal(tabs.props.value,"outlook");
  pager.props.onIndex(5);pager.props.onIndex(-1);
  ({tabs,pager}=render());assert.equal(pager.props.index,4);
  pages[2].props.onRefresh();assert.equal(refreshes,1);
  const row=pages[2].props.renderItem({item:fixtures[2]});row.props.onOpen();
  assert.deepEqual(navigation,[{pathname:"/market-briefs/[id]",params:{id:"2026-12-28:mcx-morning"}}]);
  const nativePager=readFileSync(join(root,"components/SwipePager.tsx"),"utf8");
  assert.match(nativePager,/pagingEnabled/);assert.match(nativePager,/nestedScrollEnabled/);assert.match(nativePager,/directionalLockEnabled/);
  assert.match(nativePager,/Math\.max\(0, Math\.min\(count - 1,/);
});

await test("Briefs keeps cached alert state during focus refresh and clears individual reports only on this phone", async () => {
  const day = offset => new Date(Date.now()+offset*86400000+19800000).toISOString().slice(0,10);
  const fixtures = [-1,0,1].map(offset=>({id:day(offset)+":pre-market",kind:"pre-market",title:"Brief",body:"Brief",scheduledFor:day(offset)+"T03:00:00Z"}));
  let cleared=[], stored=null, alerts=[], writes=0, fetching=true, failure=false, enrollment={enrolled:true,permissionGranted:true,optedOut:false};
  let focusCallback;
  const React={
    createElement:(type,props,...children)=>({type,props:props??{},children:children.flat(Infinity)}),
    useState:initial=>[initial,()=>{}],useMemo:work=>work(),useCallback:fn=>fn,useEffect:()=>{},useRef:value=>({current:value}),
  };
  const mocks={
    react:React,
    "react-native":{ActivityIndicator:"ActivityIndicator",Alert:{alert:(...args)=>alerts.push(args)},AppState:{},Pressable:"Pressable",SectionList:"SectionList",Switch:"Switch",Text:"Text",View:"View"},
    "expo-router":{useFocusEffect:fn=>{focusCallback=fn;},useRouter:()=>({push:()=>{}})},
    "@tanstack/react-query":{
      useQueryClient:()=>({getQueryData:()=>cleared,setQueryData:(key,value)=>{assert.deepEqual(key,["market-briefs-cleared-ids"]);cleared=value;}}),
      useQuery:({queryKey,queryFn})=>({data:queryKey[0]==="market-briefs-cleared-ids"?cleared:queryKey[0]==="market-brief-enrollment"?enrollment:fixtures,isFetching:fetching,isPending:false,isError:queryKey[0]==="market-brief-enrollment"&&failure,isRefetching:false,refetch:()=>Promise.resolve(),queryFn}),
    },
    "@react-native-async-storage/async-storage":{getItem:async()=>stored,setItem:async(key,value)=>{assert.equal(key,"market-briefs:cleared-ids");stored=value;writes++;}},
    "@expo/vector-icons/Ionicons":"Ionicons",
    "@/components/ui":{EmptyState:"EmptyState",ErrorState:"ErrorState",Label:"Label",Loading:"Loading",UnderlineTabBar:"UnderlineTabBar"},
    "@/components/SwipePager":{SwipePager:"SwipePager"},
    "@/lib/theme":{useColors:()=>({}),Spacing:{},Type:{numeric:{}}},
    "@/lib/marketBriefApi":{fetchBriefs:()=>{}},
    "@/lib/pushNotifications":{supportsMcxPush:true,getBriefEnrollment:()=>{},enrollBriefDevice:()=>{}},
  };
  const {default:MarketBriefs}=load("app/market-briefs/index.tsx",mocks);
  function find(node,predicate) {
    if(!node||typeof node!=="object")return;
    if(predicate(node))return node;
    for(const child of node.children??[]){const found=find(child,predicate);if(found)return found;}
  }
  const switchTree=()=>{const node=find(MarketBriefs(),n=>typeof n.type==="function"&&n.type.name==="AlertSwitch");return node.type();};
  const switchNode=()=>find(switchTree(),n=>n.type==="Switch");
  assert.equal(switchNode().props.value,true);assert.equal(switchNode().props.disabled,false);
  assert.equal(find(switchTree(),n=>n.type==="ActivityIndicator"),undefined,"silent background refresh does not flash loading");
  await focusCallback();
  failure=true;
  assert.equal(switchNode().props.value,true,"failed background check keeps known value");
  assert.equal(switchNode().props.disabled,false);
  assert.ok(find(switchTree(),n=>n.props.accessibilityLabel==="Retry alert status"));
  failure=false;enrollment=undefined;
  assert.equal(switchNode().props.disabled,true);assert.ok(find(switchTree(),n=>n.type==="ActivityIndicator"),"first check still loads");
  const render=()=>MarketBriefs();
  const visible=()=>find(render(),n=>n.type==="SwipePager").props.pages[0].props.data.map(item=>item.id);
  assert.equal(visible().length,3);
  const list=find(render(),n=>n.type==="SwipePager").props.pages[0];
  const listTree=list.type(list.props);
  const row=listTree.props.renderItem({item:fixtures[1]});
  const rowTree=row.type(row.props);
  const clear=find(rowTree,n=>n.props.accessibilityLabel==="Clear Brief");
  assert.ok(clear,"each individual row has an accessible clear action");
  clear.props.onPress();assert.equal(writes,0);assert.equal(alerts[0][2][0].style,"cancel");
  await alerts[0][2][1].onPress();
  assert.equal(writes,1);assert.deepEqual(JSON.parse(stored),[fixtures[1].id]);assert.deepEqual(visible(),[fixtures[0].id,fixtures[2].id]);
  // A fresh list mount reads the persisted per-phone report IDs.
  cleared=JSON.parse(await mocks["@react-native-async-storage/async-storage"].getItem("market-briefs:cleared-ids"));
  assert.deepEqual(visible(),[fixtures[0].id,fixtures[2].id]);
});
console.log(`\n${passed} push tests passed`);
