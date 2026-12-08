export const SETTINGS_TABS = [
    { id: "overview", label: "chudal", route: "chudal" },
    { id: "plugins", label: "Plugins", route: "chudal-plugins" },
    { id: "themes", label: "Themes", route: "chudal-themes" },
    { id: "css", label: "Custom CSS", route: "chudal-css" },
    { id: "clips", label: "Clip Categorizer", route: "chudal-clips" },
    { id: "patches", label: "Patch Report", route: "chudal-patches" },
] as const;

export type SettingsTab = (typeof SETTINGS_TABS)[number];
export type SettingsTabId = SettingsTab["id"];

export const settingsPath = (id: SettingsTabId): string =>
    `/settings/${SETTINGS_TABS.find((tab) => tab.id === id)?.route ?? ""}`;
