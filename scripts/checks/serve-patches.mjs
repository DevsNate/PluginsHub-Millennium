// Applies backend/main.lua's patches to the installed Steam client's UI code (one
// sp.js until December 2026, hashed chunk~*.js files since) the way Millennium's
// loopback engine does, then checks them: each find matches once in one file, that
// file still parses, the view expands for the hub's tab, game pages fall back to
// the saved tab, and the hub's tab is inside the array Steam builds and shows the
// frontend's HubPanel, waiting for it if it hasn't loaded yet.
// Set STEAM_PATH if Steam isn't in the default folder.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBackend } from './lib/patches.mjs';

const steam = process.env.STEAM_PATH ?? 'C:/Program Files (x86)/Steam';
const uiPath = join(steam, 'steamui');
const patches = runBackend(readFileSync(fileURLToPath(new URL('../../backend/main.lua', import.meta.url)), 'utf8')).patches;
const uiFiles = existsSync(uiPath) ? readdirSync(uiPath).filter((name) => patches.some((patch) => new RegExp(patch.file).test(name))) : [];
if (!uiFiles.length) {
  console.log(`Serve patch check skipped: no Steam UI chunks in ${uiPath}.`);
  process.exit(0);
}
for (const patch of patches) {
  assert.ok(new RegExp(patch.file).test('chunk~5ad53110ba.js'), 'the hashed chunk names');
  assert.ok(!new RegExp(patch.file).test('chunk~5ad53110ba.css'), 'scripts only');
}

// Millennium's re2_to_rust_rep; JS replacement strings share Rust's `$N` and `$$`.
const replacement = (text) => text.replace(/\$|\\(\d)/g, (match, digit) => (digit ? `$${digit}` : '$$'));

// Each patch finds its code in exactly one of Steam's files.
const files = new Map();
const read = (name) => files.get(name) ?? files.set(name, readFileSync(join(uiPath, name), 'utf8')).get(name);
const originals = new Map();
const regions = patches.map((patch) => {
  const hits = uiFiles.filter((name) => new RegExp(patch.file).test(name))
    .flatMap((name) => [...read(name).matchAll(new RegExp(patch.find, 'g'))].map((found) => ({ name, found })));
  assert.equal(hits.length, 1, `find must match exactly once: ${patch.find}`);
  const [{ name, found }] = hits;
  if (!originals.has(name)) originals.set(name, files.get(name));
  assert.ok(found[0].length < 8192, 'find must stay inside its code');
  let region = found[0];
  for (const { match, replace } of patch.transforms) {
    // Rust reads a whole name after the $, where JS stops at the digit: "\2var" is
    // a group called 2var, which is empty, and the broken result makes Millennium
    // revert every plugin's patches to this file.
    assert.ok(!/\\\d\w/.test(replace), `a group followed by a letter, digit or _ is lost in Rust: ${replace}`);
    assert.ok(new RegExp(match).test(region), `transform must match: ${match}`);
    region = region.replace(new RegExp(match, 'g'), replacement(replace));
  }
  assert.notEqual(region, found[0]);
  const text = files.get(name);
  files.set(name, text.slice(0, found.index) + region + text.slice(found.index + found[0].length));
  return region;
});

// Millennium parses each patched file and reverts every plugin's patches to it on a
// syntax error. Chunk files are ES modules.
const tmp = mkdtempSync(join(tmpdir(), 'plugins-hub-serve-'));
process.on('exit', () => rmSync(tmp, { recursive: true, force: true }));
for (const name of originals.keys()) {
  const file = join(tmp, `${name.replace(/[^\w.-]/g, '_')}.mjs`);
  writeFileSync(file, files.get(name));
  assert.doesNotThrow(() => execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' }), `the patched ${name} must parse`);
}

// Steam expands the view while the Friends flag is set and Friends is the open tab,
// in both forms of the menu. The hub's tab adds itself to that; Steam's condition
// stays as it is, and every hook still runs on every render.
const steamCode = [...originals.values()].join('\n');
const escape = (name) => name.replace(/\$/g, '\\$');
regions.slice(1, 3).forEach((expand) => {
  const call = /=\(\(t,f\)=>t==998\|\|f\)\(([\w$]+)\(\),[\w$]+\(\(\)=>[\w$.]+\.qamFriendsExpanded\)&&[\w$]+\)$/.exec(expand);
  assert.ok(call, `the hub's tab must expand the view: ${expand.slice(-200)}`);
  // The hook is the open tab's: Steam compares its result with Friends right there,
  // and with its other tabs elsewhere in Quick Access.
  assert.ok(new RegExp(`${escape(call[1])}\\(\\)(?:,[\\w$]+=[\\w$]+)?==[\\w$]+\\.Friends`).test(expand));
  assert.ok(new RegExp(`${escape(call[1])}\\(\\)==[\\w$]+\\.Settings`).test(steamCode), 'the hook is the open tab');
});
const decide = (t, f) => ((t, f) => t == 998 || f)(t, f);
assert.equal(decide(998, false), true, "the hub's tab");
assert.equal(decide(7, true), true, "Steam's condition");
assert.equal(decide(7, false), false, 'neither');
const [region] = regions;

// A game page opens on the saved tab only when its route names no tab, and the key
// is the one the frontend writes.
const gameTab = /,activeTab:(([\w$]+)\?\?.*localStorage\.getItem\("([^"]+)"\).*)$/.exec(regions[3]);
assert.ok(gameTab, `the active tab must fall back to the saved one: ${regions[3]}`);
assert.ok(regions[3].startsWith('GamepadUI.App.Tab('), 'only the game page');
assert.ok(readFileSync(fileURLToPath(new URL('../../frontend/game-tab.ts', import.meta.url)), 'utf8').includes(`'${gameTab[3]}'`));
const activeTab = new Function(gameTab[2], 'localStorage', `return ${gameTab[1]};`);
assert.equal(activeTab(undefined, { getItem() { throw Error('denied'); } }), null);
const saved = (value) => ({ getItem: () => value });
assert.equal(activeTab(undefined, saved('YourStuff')), 'YourStuff');
assert.equal(activeTab('Community', saved('YourStuff')), 'Community', 'the tab in the route wins');
assert.equal(activeTab(undefined, saved(null)), null, "nothing saved leaves Steam's default");

// Millennium sends every plugin's patches to Steam's web helper; up to v3.6.2 a list
// over about 4 KB stopped Steam from starting. Kept small all the same.
const bytes = patches.reduce((sum, { file, find, transforms }) => sum + file.length + find.length + transforms.reduce((n, { match, replace }) => n + match.length + replace.length, 0), 0);
assert.ok(bytes < 1500, `the patches must stay small: ${bytes} bytes`);

// The tab and its wrapper, without Steam: a fake React and JSX runtime.
const names = /^return ([\w$]+)\.useMemo\(\(\)=>\{ var __pH=/.exec(region);
assert.ok(names, 'the wrapper must be defined inside the useMemo');
const jsxName = /tab:\(0,([\w$]+)\.jsx\)\(__pH,/.exec(region)[1];
const wrapperSource = region.slice(region.indexOf('var __pH='), region.indexOf(';let ') + 1);
const wrapperArgs = `(${names[1]},${jsxName}));`;
assert.ok(wrapperSource.endsWith(wrapperArgs), "the wrapper gets Steam's React and JSX runtime as arguments");
const tabStart = region.lastIndexOf('{key:998');
assert.ok(tabStart > 0, 'the tab must be in the array');
const tabSource = region.slice(tabStart, region.lastIndexOf('].filter(Boolean)'));

const effects = [];
const state = { renders: 0 };
const React = {
  useState: () => [0, () => { state.renders += 1; }],
  useEffect: (effect) => effects.push(effect),
};
const jsx = { jsx: (type, props) => ({ type, props }) };
const listeners = new Map();
const fakeWindow = {
  addEventListener: (name, listener) => listeners.set(name, listener),
  removeEventListener: (name) => listeners.delete(name),
};
const tab = new Function(names[1], jsxName, 'window', `${wrapperSource} return ${tabSource};`)(React, jsx, fakeWindow);

assert.equal(tab.key, 998);
assert.equal(tab.strTitle, 'Plugins');
assert.notEqual(tab.vrLocation, 'quick-access-menu', 'the tab stays out of the VR dashboard');

// Opened before the frontend has loaded: nothing yet, and it waits for the event.
const Wrapper = tab.panel.type;
assert.equal(Wrapper, fakeWindow.__pluginsHubW, 'one component, kept on window');
assert.equal(tab.tab.type, Wrapper);
assert.equal(Wrapper(tab.panel.props), null);
const cleanup = effects.pop()();
assert.ok(listeners.has('plugins-hub-ready'));
listeners.get('plugins-hub-ready')();
assert.equal(state.renders, 1, 'the event re-renders the wrapper');
cleanup();
assert.equal(listeners.size, 0);

// Loaded: shows the frontend's exports and doesn't listen.
const HubPanel = () => null;
const HubIcon = () => null;
fakeWindow.PLUGIN_LIST = { 'plugins-hub': { HubPanel, HubIcon } };
assert.equal(Wrapper(tab.panel.props).type, HubPanel);
assert.equal(Wrapper(tab.tab.props).type, HubIcon);
assert.equal(effects.pop()(), undefined);
assert.equal(listeners.size, 0);

// Steam's minified names change between builds. Whatever React and the JSX runtime
// are called, even a name the wrapper uses itself, the wrapper still renders.
for (const name of ['w', 'r', 'l', 'P', 'f', 'a', 'R', 'J', 'W']) {
  const other = name === 'J' ? 'R' : 'J';
  const source = wrapperSource.slice(0, -wrapperArgs.length) + `(${name},${other}));`;
  const win = { ...fakeWindow, PLUGIN_LIST: fakeWindow.PLUGIN_LIST };
  const Renamed = new Function(name, other, 'window', `${source} return __pH;`)(React, jsx, win);
  assert.equal(Renamed({ n: 'HubPanel' }).type, HubPanel, `React named ${name}`);
  effects.pop();
}

console.log('Serve patch check passed against the installed Steam UI code.');
