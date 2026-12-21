/**
 * Plugins Hub - a Big Picture Quick Access hub for Millennium plugins.
 * Copyright (C) 2026 DevsNate
 *
 * The panel layout is adapted from Decky Loader's frontend, GPLv2 software
 * maintained by its contributors. This modified work is distributed under GPLv2.
 */
import {
  definePlugin,
  DialogButton,
  DropdownItem,
  ErrorBoundary,
  Field,
  Focusable,
  Navigation,
  PanelSection,
  PanelSectionRow,
  staticClasses,
} from 'millennium';
import { cloneElement, isValidElement, useMemo, useState, useSyncExternalStore } from 'react';
import type { CSSProperties, ReactElement, ReactNode } from 'react';
import { GAME_TAB_OPTIONS, migrateGameTab, readGameTab, writeGameTab } from './game-tab';
import { BsGearFill, FaPlug } from './icons';
import { currentPanels, getRevision, panelName, subscribe, stopWatching, watchRegistry } from './registry';
import type { PluginPanel } from './registry';

const titleStyles: CSSProperties = {
  display: 'flex',
  paddingRight: '16px',
  position: 'sticky',
  top: '0px',
};

const titleButtonStyles: CSSProperties = { height: '28px', width: '40px', minWidth: 0, padding: '10px 12px' };
const titleIconStyles: CSSProperties = { marginTop: '-4px', display: 'block' };

const sizedIcon = (icon?: ReactElement) => {
  if (!icon || !isValidElement(icon)) return <FaPlug />;
  const style = (icon.props as { style?: CSSProperties }).style;
  return cloneElement(icon as ReactElement<{ style?: CSSProperties }>, {
    style: { ...style, width: '1em', height: '1em', maxWidth: '1em', maxHeight: '1em' },
  });
};

const openMillenniumSettings = () => {
  Navigation.Navigate('/millennium/settings');
  Navigation.CloseSideMenus();
};

// The hub's tab is expanded like Friends (see backend/main.lua), and like Friends it
// lays out a list beside the selected item. Steam limits a tab's panel to 300 px
// and lifts that for Friends only, so the hub does the same for its own panel.
// Title bars sit above the scroll areas, so nothing scrolls under them and they
// need no background of their own. A theme's title background would stack on the
// menu's (twice for a plugin title view that is itself a Title) and darken the bar.
const PANEL_STYLES = `#quickaccess_content_998{max-width:unset}
#quickaccess_content_998 .${staticClasses.Title}{background:transparent!important;box-shadow:none!important}`;
const LIST_WIDTH = 240;
// The space between the list and the panel. It sits inside the list's column,
// so the two title bars meet and read as one bar across the panel.
const COLUMN_GAP = 24;

const columnStyles: CSSProperties = { display: 'flex', flexDirection: 'column', minHeight: 0, height: '100%' };
const scrollStyles: CSSProperties = { flex: 1, minHeight: 0, overflowY: 'auto', paddingTop: '16px' };
const listTitleStyles: CSSProperties = { ...titleStyles, paddingRight: `${16 + COLUMN_GAP}px` };
const listScrollStyles: CSSProperties = { ...scrollStyles, paddingRight: `${COLUMN_GAP}px` };

const PanelView = ({ pluginName, panel }: { pluginName: string; panel: PluginPanel }) => (
  <Focusable style={columnStyles}>
    <Focusable className={staticClasses.Title} style={titleStyles}>
      {panel.titleView ?? <div style={{ flex: 0.9 }}>{panelName(pluginName, panel)}</div>}
    </Focusable>
    <Focusable style={scrollStyles}>
      <ErrorBoundary>{panel.content}</ErrorBoundary>
    </Focusable>
  </Focusable>
);

// Steam's button row is a Field around a button, as ButtonItem with layout="below"
// draws it. Built here from those two, because Millennium's ButtonItem finds the
// bare inner button in Steam's December 2026 code and loses the row's padding and
// separator.
const ListButton = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <Field childrenLayout="below" childrenContainerWidth="max">
    <DialogButton onClick={onClick}>{children}</DialogButton>
  </Field>
);

const PanelList = ({ panels, active, open }: { panels: [string, PluginPanel][]; active?: string; open: (pluginName: string) => void }) => (
  <Focusable style={columnStyles}>
    <Focusable style={listTitleStyles} className={staticClasses.Title}>
      <div style={{ marginRight: 'auto', flex: 0.9 }}>Plugins</div>
      <DialogButton style={titleButtonStyles} onClick={openMillenniumSettings} onOKActionDescription="Millennium settings">
        <BsGearFill style={titleIconStyles} />
      </DialogButton>
    </Focusable>
    <Focusable style={listScrollStyles}>
      <PanelSection>
        {panels.length ? (
          panels.map(([pluginName, panel]) => (
            <PanelSectionRow key={pluginName}>
              <ListButton onClick={() => open(pluginName)}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontWeight: pluginName === active ? 'bold' : undefined }}>
                  {sizedIcon(panel.icon)}
                  <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{panelName(pluginName, panel)}</div>
                </div>
              </ListButton>
            </PanelSectionRow>
          ))
        ) : (
          <PanelSectionRow>No configurable Millennium plugins were found.</PanelSectionRow>
        )}
      </PanelSection>
    </Focusable>
  </Focusable>
);

// Kept while Steam runs, so the hub reopens on the plugin you had open.
let lastOpened: string | null = null;

const HubView = () => {
  const [activeName, setActiveName] = useState<string | null>(lastOpened);
  const revision = useSyncExternalStore(subscribe, getRevision);
  const panels = useMemo(currentPanels, [revision]);
  const active = activeName ? panels.find(([pluginName]) => pluginName === activeName) : undefined;
  const open = (pluginName: string) => {
    lastOpened = pluginName;
    setActiveName(pluginName);
  };

  return (
    <Focusable flow-children="row" style={{ display: 'flex', height: '100%' }}>
      <style>{PANEL_STYLES}</style>
      <div style={{ width: `${LIST_WIDTH + COLUMN_GAP}px`, flexShrink: 0 }}>
        <PanelList panels={panels} active={active?.[0]} open={open} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        {active ? (
          <PanelView pluginName={active[0]} panel={active[1]} />
        ) : (
          <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.6 }}>
            Select a plugin to open its panel
          </div>
        )}
      </div>
    </Focusable>
  );
};

const HubSettings = () => {
  const [gameTab, setGameTab] = useState(readGameTab);

  return (
    <PanelSection>
      <PanelSectionRow>
        <DropdownItem
          label="Default game page tab"
          description="The tab game pages open on."
          rgOptions={GAME_TAB_OPTIONS}
          selectedOption={gameTab}
          onChange={({ data }) => {
            if (writeGameTab(data)) setGameTab(data);
          }}
        />
      </PanelSectionRow>
    </PanelSection>
  );
};

// Rendered by the tab backend/main.lua adds to Steam's Quick Access menu.
export const HubIcon = FaPlug;
export const HubPanel = () => (
  <ErrorBoundary>
    <HubView />
  </ErrorBoundary>
);

watchRegistry();
migrateGameTab();

export default definePlugin(() => {
  window.dispatchEvent(new Event('plugins-hub-ready'));
  return {
    title: 'Plugins Hub',
    icon: <FaPlug />,
    content: <HubSettings />,
    onDismount: stopWatching,
  };
});
