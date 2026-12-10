import {
  contextBridge,
  ipcRenderer,
  webFrame,
  type IpcRendererEvent,
} from "electron";
import {
  IpcChannel,
  type chudalNative,
  type ClipMoveInput,
  type ClipMoveResult,
  type GameCategoryOption,
  type MonacoAssets,
  type MonacoStyles,
  type PluginEventListener,
  type UpdateCheckResult,
  type UpdateInstallResult,
  type UpdateStatus,
} from "@shared/ipc";
import type { PatchReport } from "@shared/patchReport";
import type { SettingsSnapshot } from "@shared/settings";
import type { ThemeMeta } from "@shared/themes";
import { isMainWindowUrl } from "@shared/windows";

const subscribe = (
  plugin: string,
  listener: PluginEventListener,
): (() => void) => {
  const forward = (
    _event: IpcRendererEvent,
    source: string,
    name: string,
    payload: unknown,
  ): void => {
    if (source === plugin) listener(name, payload);
  };
  ipcRenderer.on(IpcChannel.PluginEvent, forward);
  return () => ipcRenderer.off(IpcChannel.PluginEvent, forward);
};

let monaco: Promise<MonacoStyles> | undefined;

const loadMonaco = (): Promise<MonacoStyles> =>
  (monaco ??= (
    ipcRenderer.invoke(IpcChannel.MonacoAssets) as Promise<MonacoAssets>
  ).then(async ({ script, css, workers }) => {
    await webFrame.executeJavaScript(script);
    return { css, workers };
  }));

const native: chudalNative = {
  nativePlugins: ipcRenderer.sendSync(
    IpcChannel.NativePlugins,
  ) as readonly string[],
  settings: {
    get: () => ipcRenderer.sendSync(IpcChannel.SettingsGet) as SettingsSnapshot,
    set: (plugin, settings) =>
      ipcRenderer.invoke(
        IpcChannel.SettingsSet,
        plugin,
        settings,
      ) as Promise<void>,
  },
  relaunch: () => ipcRenderer.invoke(IpcChannel.Relaunch) as Promise<void>,
  openPath: (location) =>
    ipcRenderer.invoke(IpcChannel.OpenPath, location) as Promise<void>,
  patchReport: () =>
    ipcRenderer.invoke(IpcChannel.PatchReport) as Promise<PatchReport>,
  logo: () => ipcRenderer.invoke(IpcChannel.Logo) as Promise<string | null>,
  loadMonaco,
  themes: {
    list: () =>
      ipcRenderer.invoke(IpcChannel.ThemesList) as Promise<
        readonly ThemeMeta[]
      >,
    read: (id) =>
      ipcRenderer.invoke(IpcChannel.ThemesRead, id) as Promise<string>,
    fetchOnline: (link) =>
      ipcRenderer.invoke(IpcChannel.ThemesFetch, link) as Promise<string>,
    setSettings: (settings) =>
      ipcRenderer.invoke(IpcChannel.ThemesSet, settings) as Promise<void>,
    onChanged: (listener) => {
      const forward = (): void => listener();
      ipcRenderer.on(IpcChannel.ThemesChanged, forward);
      return () => ipcRenderer.off(IpcChannel.ThemesChanged, forward);
    },
  },
  clips: {
    searchGames: (query, authHeader) =>
      ipcRenderer.invoke(
        IpcChannel.ClipsSearchGames,
        query,
        authHeader,
      ) as Promise<readonly GameCategoryOption[]>,
    moveClipFile: (input: ClipMoveInput) =>
      ipcRenderer.invoke(
        IpcChannel.ClipsMoveFile,
        input,
      ) as Promise<ClipMoveResult>,
  },
  update: {
    status: () =>
      ipcRenderer.invoke(IpcChannel.UpdateStatus) as Promise<UpdateStatus>,
    check: () =>
      ipcRenderer.invoke(IpcChannel.UpdateCheck) as Promise<UpdateCheckResult>,
    install: () =>
      ipcRenderer.invoke(
        IpcChannel.UpdateInstall,
      ) as Promise<UpdateInstallResult>,
  },
  invoke: (plugin, handler, args) =>
    ipcRenderer.invoke(IpcChannel.PluginInvoke, plugin, handler, args),
  subscribe,
};

if (
  location.protocol === "file:" &&
  process.isMainFrame &&
  isMainWindowUrl(location.pathname)
) {
  contextBridge.exposeInMainWorld("chudalNative", native);
  void webFrame.executeJavaScript(
    ipcRenderer.sendSync(IpcChannel.RendererSource) as string,
  );
}
