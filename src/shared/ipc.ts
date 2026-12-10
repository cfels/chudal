import type { PatchReport } from "./patchReport";
import type { PluginSettings, SettingsSnapshot } from "./settings";
import type { ThemeMeta, ThemeSettings } from "./themes";

export const IpcChannel = {
  RendererSource: "chudal:renderer-source",
  NativePlugins: "chudal:native-plugins",
  SettingsGet: "chudal:settings:get",
  SettingsSet: "chudal:settings:set",
  Relaunch: "chudal:relaunch",
  OpenPath: "chudal:open-path",
  PatchReport: "chudal:patch-report",
  Logo: "chudal:logo",
  MonacoAssets: "chudal:monaco-assets",
  ThemesList: "chudal:themes:list",
  ThemesRead: "chudal:themes:read",
  ThemesFetch: "chudal:themes:fetch",
  ThemesSet: "chudal:themes:set",
  ThemesChanged: "chudal:themes:changed",
  ClipsSearchGames: "chudal:clips:search-games",
  ClipsMoveFile: "chudal:clips:move-file",
  UpdateStatus: "chudal:update:status",
  UpdateCheck: "chudal:update:check",
  UpdateInstall: "chudal:update:install",
  PluginInvoke: "chudal:plugin:invoke",
  PluginEvent: "chudal:plugin:event",
} as const;

export interface MonacoAssets {
  readonly script: string;
  readonly css: string;
  readonly workers: Readonly<Record<"editor" | "css", string>>;
}

export interface MonacoStyles {
  readonly css: string;
  readonly workers: MonacoAssets["workers"];
}

export type ModLocation = "data" | "customCss" | "themes";

export interface ThemesNative {
  list(): Promise<readonly ThemeMeta[]>;
  read(id: string): Promise<string>;
  fetchOnline(link: string): Promise<string>;
  setSettings(settings: ThemeSettings): Promise<void>;
  onChanged(listener: () => void): () => void;
}

export interface GameCategoryOption {
  readonly categoryId: string;
  readonly categoryName: string;
  readonly thumbnail?: string;
}

export interface ClipMoveInput {
  readonly localContentId: string;
  readonly filePath: string;
  readonly gameName: string;
}

export interface ClipMoveResult {
  readonly localContentId: string;
  readonly oldPath: string;
  readonly newPath: string;
  readonly moved: boolean;
}

export interface ClipsNative {
  searchGames(
    query: string,
    authHeader?: string,
  ): Promise<readonly GameCategoryOption[]>;
  moveClipFile(input: ClipMoveInput): Promise<ClipMoveResult>;
}

export interface UpdateStatus {
  /** Version currently deployed in the payload folder. */
  readonly current: string;
}

export interface UpdateCheckResult {
  readonly current: string;
  readonly latest: string | null;
  readonly available: boolean;
}

export interface UpdateInstallResult {
  readonly updated: boolean;
  readonly version?: string;
  readonly message?: string;
}

export interface UpdateNative {
  status(): Promise<UpdateStatus>;
  check(): Promise<UpdateCheckResult>;
  install(): Promise<UpdateInstallResult>;
}

export type PluginEventListener = (event: string, payload: unknown) => void;

export interface chudalNative {
  readonly nativePlugins: readonly string[];
  readonly settings: {
    get(): SettingsSnapshot;
    set(plugin: string, settings: PluginSettings): Promise<void>;
  };
  relaunch(): Promise<void>;
  openPath(location: ModLocation): Promise<void>;
  patchReport(): Promise<PatchReport>;
  logo(): Promise<string | null>;
  loadMonaco(): Promise<MonacoStyles>;
  readonly themes: ThemesNative;
  readonly clips: ClipsNative;
  readonly update: UpdateNative;
  invoke(
    plugin: string,
    handler: string,
    args: readonly unknown[],
  ): Promise<unknown>;
  subscribe(plugin: string, listener: PluginEventListener): () => void;
}
