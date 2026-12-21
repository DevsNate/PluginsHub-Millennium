-- Plugins Hub backend: makes the hub one of Steam's own Quick Access tabs, and opens
-- game pages on the chosen tab, by patching Steam's UI code as it is served. The
-- frontend supplies what the hub's tab shows and the setting.

local logger = require("logger")
local millennium = require("millennium")

local TAB_KEY = "998"

-- Everything here goes into Millennium's patch list, which has to stay small: v3.6.2
-- stops Steam from starting if the list outgrows a pipe of about 4 KB. So the patch
-- only adds the tab; its icon and panel come from the frontend.
--
-- \1 is Steam's React module and \4 its JSX runtime (see the match below). W shows
-- one of the frontend's exports, and waits for it if the menu is opened before the
-- frontend has loaded. It is kept on window so React sees the same component if Steam
-- rebuilds the array. Without vrLocation "quick-access-menu", the tab stays out of
-- the VR dashboard.
--
-- Steam's minified names change between builds, and any of them can be the same as
-- a name the wrapper uses. So the wrapper gets React and the JSX runtime as R and J,
-- and its own names can't hide Steam's. __pH is not a name a minifier makes.
local TAB = [[{key:]] .. TAB_KEY .. [[,title:null,strTitle:"Plugins",tab:(0,\4.jsx)(__pH,{n:"HubIcon"}),panel:(0,\4.jsx)(__pH,{n:"HubPanel"}),vrLocation:"manual"}]]
local WRAPPER = [[var __pH=window.__pluginsHubW||(window.__pluginsHubW=function(R,J){return function(a){]]
    .. [[var w=window,r=R.useState(0)[1],P=w.PLUGIN_LIST?.["plugins-hub"]?.[a.n];]]
    .. [[R.useEffect(()=>{if(P)return;var f=()=>r(1);w.addEventListener("plugins-hub-ready",f);]]
    .. [[return ()=>{w.removeEventListener("plugins-hub-ready",f)}},[!P]);]]
    .. [[return P?(0,J.jsx)(P,{}):null}}(\1,\4));]]

-- Quick Access is a narrow strip, except for Friends: there Steam expands the whole
-- view, so the tab has room for its list and a chat beside it. The hub's tab is
-- expanded the same way, always. Steam expands while the Friends flag is set and
-- Friends is the open tab. \1 is Steam's hook for the open tab (the browser view
-- compares its result straight away, the embedded one keeps it first). It is called
-- once more next to Steam's own condition, so every hook runs on every render, and
-- Steam's condition is kept as it is for the other tabs.
local EXPAND = {
    {
        match = [[([\w$]+)(\(\)(?:,[\w$]+=[\w$]+)?==[\w$]+\.Friends,[\w$]+=)([\w$]+\(\(\)=>[\w$.]+\.qamFriendsExpanded\))&&([\w$]+)$]],
        replace = [[\1\2((t,f)=>t==]] .. TAB_KEY .. [[||f)(\1(),\3&&\4)]],
    },
}
local FRIENDS_EXPANDED = [[.\)[\s\S]{0,900}?qamFriendsExpanded\)&&[\w$]+]]

-- Steam's UI code was one sp.js until December 2026, and is split into hashed
-- chunk~<hex>.js files since. Millennium matches this against the file name.
local FILE = [[chunk~[0-9a-f]+\.js]]

local patches = {
    -- The useMemo in Steam's Quick Access menu that builds its tabs.
    {
        file = FILE,
        find = [[return [\w$]+\.useMemo\(\(\)=>\{let [\w$]+=\[[\w$]+&&\{key:[\w$.]+\.VoiceChat,tab:\(0,[\w$]+\.jsx\)[\s\S]*?\]\.filter\(Boolean\)]],
        transforms = {
            {
                match = [[^return ([\w$]+)(\.useMemo\(\(\)=>\{)(let [\w$]+=\[[\w$]+&&\{key:[\w$.]+\.VoiceChat,tab:\(0,)([\w$]+)([\s\S]*)\]\.filter\(Boolean\)$]],
                -- The space ends \2: Millennium reads \2var as a group named 2var.
                replace = [[return \1\2 ]] .. WRAPPER .. [[\3\4\5,]] .. TAB .. [[].filter(Boolean)]],
            },
        },
    },
    -- When the menu is its own browser view (Big Picture).
    {
        file = FILE,
        find = [[QuickAccessMenuBrowserView]] .. FRIENDS_EXPANDED,
        transforms = EXPAND,
    },
    -- When the menu is embedded in the Big Picture window.
    {
        file = FILE,
        find = [[QuickAccessMenuEmbedded]] .. FRIENDS_EXPANDED,
        transforms = EXPAND,
    },
    -- A game page's tab is part of its route, and a route without one opens Steam's
    -- first tab. That is the only case this fills in, so the page opens on the saved
    -- tab from its first render, and the tab the user picks still wins. An id Steam
    -- doesn't show, such as a tab Family View blocks, also opens Steam's first tab.
    {
        file = FILE,
        find = [[GamepadUI\.App\.Tab\([\w$,]+\),\[\]\)[^;]*;return[^;]*?,activeTab:[\w$]+]],
        transforms = {
            {
                match = [[(,activeTab:[\w$]+)$]],
                replace = [[\1??(()=>{try{return localStorage.getItem("plugins-hub.default-game-page-tab")}catch{return null}})()]],
            },
        },
    },
}

local function on_load()
    logger:info("Plugins Hub backend loaded")
    millennium.ready()
end

return {
    on_load = on_load,
    patches = patches,
}
