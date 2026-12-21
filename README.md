<div align="center">
<img src="thumb.webp" width="420" alt="The Plugins tab in Big Picture's Quick Access menu, with the list of Millennium plugins beside CSS Loader's panel">

[![License](https://img.shields.io/badge/license-GPL--2.0--only-informational)](LICENSE) ![Downloads](https://img.shields.io/github/downloads/DevsNate/PluginsHub-Millennium/total?label=downloads)
</div>

<h1 align="center"> Plugins Hub for Millennium </h1>

One plug tab in Steam Big Picture's Quick Access menu with the panels of all your [Millennium](https://steambrew.app) plugins, plus a setting for the tab game pages open on.

## Usage
Open Quick Access in Big Picture and select the plug tab. It opens wide, like Friends: your plugins are listed on the left, and the one you pick opens its panel on the right. The gear button opens Millennium's settings.

Open **Plugins Hub** in the list to choose the tab game pages open on: Steam Default, Activity, Your Stuff, Community or Game Info.

If Steam blocks browser storage, game pages open on Steam's default tab. A new tab preference takes effect once the hub can save it.

## Features
- The tab is part of Steam's own Quick Access menu from its first render.
- Opens wide like Friends, with the plugin list beside the open panel; it remembers the last plugin you opened.
- Lists every Millennium plugin with a panel as soon as it loads, including its title buttons.
- Game pages open straight on your chosen tab; tabs you pick yourself stay as they are.

## Installation
1. Install [Millennium](https://steambrew.app)
2. Download the latest release from [Releases](https://github.com/DevsNate/PluginsHub-Millennium/releases)
3. Copy `plugins-hub.star` into `Steam/millennium/plugins` (requires Steam's client from December 2026 or later and a Starlight-capable Millennium)
4. Restart Steam and enable Plugins Hub in Millennium's plugin settings

### For plugin authors
Any plugin that returns `content` and `icon` from `definePlugin` appears in the hub; nothing else is needed.

## Building
```bash
pnpm install
pnpm run build
```
The package is written to `dist/plugins-hub.star`; building does not install it
or restart Steam. A plain `starlight pack -o dist` (with `dist/` already created)
also builds it with no install, which is how Millennium's plugin database builds
plugins.

| Command | What it does |
|---|---|
| `pnpm dev` | Rebuilds on change |
| `pnpm check` | Runs every check in `scripts/checks/`; build first. The serve-patch check applies the patches to the installed Steam client's UI code (set `STEAM_PATH` if it isn't in the default folder) and skips without one |

## Project layout
```
backend/main.lua          Lua backend: the patches applied to Steam's UI code as it's served
frontend/
  index.tsx               Entry point: the hub's list, panels and settings
  registry.ts             Watches Millennium's panel registry
  game-tab.ts             The saved default game page tab
  icons.tsx               Inline icons
scripts/                  checks/ and the script that runs them
```

# Credits
**Panel layout:** adapted from [Decky Loader](https://github.com/SteamDeckHomebrew/decky-loader)  
**Icons:** Font Awesome Free (CC BY 4.0) and Bootstrap Icons (MIT)  
**Author:** [DevsNate](https://github.com/DevsNate)

# License
[GPL-2.0-only](LICENSE), the same as Decky Loader.
