import type { PluginDefinition } from "@shared/plugin";
import type { SettingsRouteLoader } from "./settings/route";

export interface chudalApi {
    readonly version: string;
    plugin(name: string): PluginDefinition | undefined;
    readonly loadSettingsRoute: SettingsRouteLoader;
}
