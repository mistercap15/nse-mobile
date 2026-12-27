import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
const require = createRequire(import.meta.url);
const ts = require("typescript");
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

let contextValue = null;
let state;
const react = {
  createElement(type, props, ...children) { return { type, props: props ?? {}, children }; },
  createContext() { return { Provider: "PagerProvider" }; },
  useContext() { return contextValue; },
  useMemo(fn) { return fn(); },
  forwardRef(fn) { return fn; },
  useRef(current) { return { current }; },
  useState(initial) { return [state ?? initial, next => { state = typeof next === "function" ? next(state ?? initial) : next; }]; },
  useEffect() {},
};
const gesture = {
  Native() {
    return {
      blocked: [], exclusive: false, cancelOutside: true,
      shouldCancelWhenOutside(value) { this.cancelOutside = value; return this; },
      disallowInterruption(value) { this.exclusive = value; return this; },
      blocksExternalGesture(other) { this.blocked.push(other); return this; },
    };
  },
};
const native = { ScrollView: "ScrollView", View: "View" };
const mocks = {
  react, "react-native": native,
  "react-native-gesture-handler": { Gesture: gesture, GestureDetector: "Detector" },
  "@/lib/theme": { useReducedMotion: () => false },
};
function load(path) {
  const source = ts.transpileModule(read(path), { compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", source)(id => {
    assert.ok(id in mocks, "Missing test mock " + id);
    return mocks[id];
  }, module, module.exports);
  return module.exports;
}
const horizontal = load("components/HorizontalScrollView.tsx");
mocks["@/components/HorizontalScrollView"] = horizontal;
const { SwipePager } = load("components/SwipePager.tsx");
const { HorizontalScrollView } = horizontal;

function find(tree, type) {
  if (Array.isArray(tree)) return tree.map(item => find(item, type)).find(Boolean);
  if (!tree || typeof tree !== "object") return undefined;
  if (tree.type === type) return tree;
  return find(tree.children, type);
}
const selections = [];
state = { width: 0, height: 0 };
let tree = SwipePager({ index: 1, count: 3, onIndex: n => selections.push(n), pages: ["one", "two", "three"] });
globalThis.requestAnimationFrame = fn => fn();
tree.props.onLayout({ nativeEvent: { layout: { width: 300, height: 600 } } });
tree = SwipePager({ index: 1, count: 3, onIndex: n => selections.push(n), pages: ["one", "two", "three"] });
const provider = find(tree, "PagerProvider");
const parentDetector = find(tree, "Detector");
const pagerScroll = find(tree, "ScrollView");
assert.ok(provider && parentDetector && pagerScroll);
assert.equal(provider.props.value, parentDetector.props.gesture, "Descendants receive the exact native parent gesture");
assert.equal(pagerScroll.props.pagingEnabled, true);
assert.equal(pagerScroll.props.nestedScrollEnabled, true);
assert.equal(pagerScroll.props.directionalLockEnabled, true);
assert.equal(pagerScroll.children[0].length, 3, "All real adjacent pages are preserved");

// A month/filter row nested anywhere in an embedded screen shares this
// parent's native gesture, and owns the horizontal drag before the pager.
contextValue = provider.props.value;
const ref = { current: null };
const onScroll = () => {};
const child = HorizontalScrollView({ onScroll, children: ["Jan", "Feb", "Mar"] }, ref);
assert.equal(child.type, "Detector");
assert.deepEqual(child.props.gesture.blocked, [parentDetector.props.gesture]);
assert.equal(child.props.gesture.exclusive, true, "Once the child starts dragging, the parent cannot interrupt");
assert.equal(child.props.gesture.cancelOutside, false, "Slight finger drift outside the strip cannot hand the active drag to the pager");
const scroll = find(child, "ScrollView");
assert.equal(scroll.props.horizontal, true);
assert.equal(scroll.props.nestedScrollEnabled, true);
assert.equal(scroll.props.directionalLockEnabled, true);
assert.equal(scroll.props.showsHorizontalScrollIndicator, false);
assert.equal(scroll.props.showsVerticalScrollIndicator, false);
assert.equal(scroll.props.ref, ref, "Imperative underline-tab scrolling remains intact");
assert.equal(scroll.props.onScroll, onScroll, "Scroll-edge fades still receive native events");
assert.deepEqual(scroll.props.children, ["Jan", "Feb", "Mar"]);

// Non-embedded rankings, stock detail, search and tabs outside a pager keep
// their original scroll view and do not acquire an unrelated gesture lock.
contextValue = null;
assert.equal(HorizontalScrollView({ children: ["Jan"] }, ref).type, "ScrollView");
console.log("  ok   native child precedence, scoped gesture ownership, unchanged pager and standalone scroll behavior");

// Audit actual sources: all five pagers use the shared component and every
// horizontal ScrollView is either the pager itself or the protected primitive.
const all = dir => readdirSync(new URL("../" + dir, import.meta.url), { withFileTypes: true }).flatMap(entry =>
  entry.isDirectory() ? all(join(dir, entry.name)) : /\.tsx$/.test(entry.name) ? [join(dir, entry.name)] : []);
const rawHorizontal = [];
const pagerSites = [];
for (const file of [...all("app"), ...all("components")]) {
  const ast = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const visit = node => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const name = node.tagName.getText(ast);
      if (name === "SwipePager") pagerSites.push(file);
      if (["ScrollView", "FlatList", "SectionList", "VirtualizedList"].includes(name)
          && node.attributes.properties.some(attr => ts.isJsxAttribute(attr) && attr.name.getText(ast) === "horizontal" && attr.initializer?.expression?.kind !== ts.SyntaxKind.FalseKeyword)) {
        rawHorizontal.push(file);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(ast);
}
assert.deepEqual(rawHorizontal.sort(), ["components/HorizontalScrollView.tsx", "components/SwipePager.tsx"]);
assert.deepEqual(pagerSites.sort(), ["app/(tabs)/season.tsx", "app/(tabs)/setups.tsx", "app/market-briefs/index.tsx", "components/liveboard/BiasScreen.tsx", "components/liveboard/LiveBoardScreen.tsx"].sort());
assert.match(read("components/ui.tsx"), /function FadingScrollRow[\s\S]*?<HorizontalScrollView/);
assert.match(read("components/MonthPicker.tsx"), /<FadingScrollRow/);
assert.match(read("app/rankings.tsx"), /<MonthPicker/);
assert.match(read("app/(tabs)/season.tsx"), /<RankingsScreen key="rankings" embedded/);
assert.match(read("components/SeasonalityHeatmap.tsx"), /<HorizontalScrollView>/);
for (const path of ["components/setups/Playbook.tsx", "app/research/screener.tsx"]) assert.match(read(path), /<MonthPicker/);
for (const path of ["app/research/backtest.tsx", "components/setups/Patterns.tsx", "components/setups/Smc.tsx", "components/setups/SwingLow.tsx"]) assert.match(read(path), /<FadingScrollRow/);
console.log("  ok   all five pagers, ranking months, research/setup filters and heatmap wired through shared protection");
