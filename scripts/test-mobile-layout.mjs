// Guards the native UI conventions without requiring a simulator or device.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8");
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const path = join(dir, entry.name);
  return entry.isDirectory() ? walk(path) : /\.[jt]sx?$/.test(entry.name) ? [path] : [];
});
const scrollTags = new Set(["ScrollView", "FlatList", "SectionList", "VirtualizedList", "FlashList", "KeyboardAwareScrollView"]);
let scrollCount = 0;
for (const directory of ["app", "components", "lib"]) {
  for (const path of walk(join(root, directory))) {
    const file = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = (node) => {
      if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && scrollTags.has(node.tagName.getText(file).split(".").at(-1))) {
        const where = `${relative(root, path)}:${file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1}`;
        for (const name of ["showsVerticalScrollIndicator", "showsHorizontalScrollIndicator"]) {
          const attr = node.attributes.properties.filter((a) => ts.isJsxAttribute(a) && a.name.getText(file) === name);
          assert.equal(attr.length, 1, `${where} must explicitly set ${name}`);
          const init = attr[0].initializer;
          assert.ok(init && ts.isJsxExpression(init) && init.expression?.kind === ts.SyntaxKind.FalseKeyword, `${where} must hide ${name}`);
        }
        scrollCount++;
      }
      ts.forEachChild(node, visit);
    };
    visit(file);
  }
}
assert.ok(scrollCount > 0, "scroll view inventory must not be empty");
console.log(`  ok   both indicators hidden on all ${scrollCount} scroll containers`);

const login = read("components/LoginScreen.tsx");
assert.doesNotMatch(login, /\b(?:ScrollView|FlatList|KeyboardAvoidingView)\b/, "PIN screen must not scroll or be resized by a second keyboard");
assert.match(login, /useSafeAreaInsets\(\)/);
assert.match(login, /content:\s*\{\s*flex: 1,/);
assert.match(login, /compact=\{compact\}/);
assert.match(login, /onComplete=\{submit\}/);
assert.match(login, /disabled=\{login\.isPending \|\| locked\}/);
console.log("  ok   fixed, safe-area-aware PIN gate with existing auth and lockout");

// Render the actual PIN component with mocked React hooks/host elements so
// keypad rows and entry behavior are checked rather than just source strings.
const fakeReact = {
  createElement(type, props, ...children) { return { type, props: props ?? {}, children }; },
  useState(initial) { if (value === undefined) value = initial; return [value, (next) => { value = next; }]; },
  useRef() { return { current: null }; },
  useEffect() {},
};
const RN = { Pressable: "Pressable", StyleSheet: { create: (styles) => styles }, Text: "Text", TextInput: "TextInput", View: "View" };
const theme = { Radius: { full: 999 }, Spacing: { xs: 4, sm: 8, md: 14 }, Type: { numeric: {} }, useColors: () => ({}) };
const mocks = { react: fakeReact, "react-native": RN, "@/lib/theme": theme };
let value;
const compiled = ts.transpileModule(read("components/PinInput.tsx"), { compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
const module = { exports: {} };
new Function("require", "module", "exports", compiled)((id) => {
  assert.ok(id in mocks, `Unexpected dependency ${id}`); return mocks[id];
}, module, module.exports);
const { PinInput } = module.exports;
function findAll(node, predicate, out = []) {
  if (Array.isArray(node)) node.forEach((child) => findAll(child, predicate, out));
  else if (node && typeof node === "object" && "type" in node) {
    if (predicate(node)) out.push(node);
    node.children.forEach((child) => findAll(child, predicate, out));
  }
  return out;
}
function flatten(style) {
  if (!Array.isArray(style)) return style || {};
  return Object.assign({}, ...style.map(flatten));
}
for (const compact of [false, true]) {
  value = undefined;
  const entered = [];
  const render = (disabled = false) => PinInput({ compact, disabled, onComplete: (pin) => entered.push(pin) });
  let tree = render();
  const rows = findAll(tree, (node) => node.type === "View" && node.props.style?.flexDirection === "row" && node.props.style?.justifyContent === "center" && node.props.style?.gap === 10);
  assert.equal(rows.length, 4, "the keypad always has four rows");
  for (const row of rows) {
    const keys = findAll(row, (node) => node.type === "Pressable");
    assert.equal(keys.length, 3, "each row has exactly three keys");
    for (const key of keys) {
      const style = flatten(key.props.style({ pressed: false }));
      assert.ok(style.height >= 44 && style.width >= 44, "even compact PIN keys have usable touch targets");
    }
  }
  const input = findAll(tree, (node) => node.type === "TextInput")[0];
  assert.equal(input.props.showSoftInputOnFocus, false, "use only the built-in keypad on touch devices");
  assert.equal(input.props.maxLength, 6);
  const press = (key, disabled = false) => {
    tree = render(disabled);
    const button = findAll(tree, (node) => node.type === "Pressable" && node.props.accessibilityLabel === key)[0];
    assert.ok(button, `missing ${key}`);
    button.props.onPress();
  };
  for (const key of ["1", "2", "3", "Delete", "3", "4", "5", "6"]) press(key);
  assert.deepEqual(entered, ["123456"], "submit only when PIN is complete, and delete still works");
  press("Delete", true);
  assert.equal(value, "123456", "pending/locked keypad cannot change the PIN");
}
console.log("  ok   regular and compact 4×3 keypads keep 44pt+ touch targets, six-digit submission and delete");

const mcx = read("components/mcx/AutoMcxScreen.tsx");
assert.doesNotMatch(mcx, /PushTestCard|testMcxPush|Test Push/);
assert.match(read("app/_layout.tsx"), /if \(ready && authed\) void registerMcxPushNotifications\(\)/);
console.log("  ok   MCX test control removed; automatic push registration remains");
