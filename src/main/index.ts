import { app, session } from "electron";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { PRELOAD_ID } from "@shared/constants";
import { IpcChannel } from "@shared/ipc";
import { Logger } from "@shared/logger";
import { SourcePatcher } from "@shared/patcher";
import { isEnabled } from "@shared/settingsResolver";
import { maybeUpdate } from "@shared/updater";
import { plugins } from "@plugins";
import { natives } from "@plugins/natives";
import { registerIpcBridge } from "./ipcBridge";
import { NativeRuntime } from "./nativeRuntime";
import { NodeRequestGuard } from "./network/nodeRequestGuard";
import { RequestBlocker } from "./network/requestBlocker";
import { launchOriginalApp } from "./originalApp";
import { migrateLegacyData, resolvePaths } from "./paths";
import { MainModulePatcher } from "./patching/mainModulePatcher";
import { PatchLedger } from "./patching/patchLedger";
import { PatchedFileProtocol } from "./patching/patchedFileProtocol";
import { SettingsStore } from "./settingsStore";
import { ThemeService } from "./themes/themeService";

const log = new Logger("main");
const paths = resolvePaths();
const migration = migrateLegacyData(paths.data);
if (migration)
  log.info(`Imported ${migration.entries.join(", ")} from ${migration.from}`);
const debuggingPort = process.env["CHUDAL_REMOTE_DEBUGGING_PORT"];

if (debuggingPort)
  app.commandLine.appendSwitch("remote-debugging-port", debuggingPort);

// The loader lives in %APPDATA%\chudal and survives Medal updates (which only
// touch Medal's own install directory). Start it alongside Medal so it can
// re-inject the next time the install is found unmodified.
const startLoader = (): void => {
  if (!existsSync(paths.loader)) return;
  try {
    spawn(paths.loader, ["--watch"], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    }).unref();
  } catch (error) {
    log.warn("Could not start the auto-repair loader", error);
  }
};

// The loader covers installs where Medal is closed, but it can be stale or
// missing. Checking from the running mod as well means payload updates land
// even while Medal is open; they apply on the next launch.
const startUpdater = (): void => {
  const check = (): void => {
    void maybeUpdate(paths, (line) => log.info(line)).then(
      (outcome) => {
        if (outcome.updated)
          log.info(`Update ${outcome.version} ready; restart Medal to apply`);
      },
      (error: unknown) => log.warn("Update check failed", error),
    );
  };
  setTimeout(check, 20_000);
  setInterval(check, 30 * 60 * 1000);
};

try {
  const store = new SettingsStore(
    paths.settings,
    plugins,
    log.child("settings"),
  );
  const enabled = plugins.filter((plugin) => isEnabled(plugin, store.current));
  const runtime = new NativeRuntime(natives, store, paths, log.child("native"));
  const ledger = new PatchLedger(paths.originalAsar, log.child("patcher"));
  const fileProtocol = new PatchedFileProtocol(
    new SourcePatcher(enabled, "renderer"),
    ledger,
    log.child("patcher"),
  );
  const blocker = new RequestBlocker(runtime.blocklists, log.child("network"));
  const themes = new ThemeService(
    { builtin: paths.builtinThemes, local: paths.themes },
    log.child("themes"),
  );

  globalThis.chudalMain = { plugin: (name) => runtime.hooksOf(name) };
  registerIpcBridge({ paths, store, runtime, patches: ledger, themes });
  new MainModulePatcher(new SourcePatcher(enabled, "main"), ledger).hook();
  fileProtocol.hook();
  new NodeRequestGuard(blocker.urls, log.child("network:node")).install();

  app.once("ready", () => {
    blocker.install();
    session.defaultSession.registerPreloadScript({
      id: PRELOAD_ID,
      type: "frame",
      filePath: paths.preload,
    });
    fileProtocol.installFallback();
    runtime.start();
    themes.watch(() => runtime.broadcastCore(IpcChannel.ThemesChanged));
    log.info(
      `Loaded ${enabled.length}/${plugins.length} plugins:`,
      enabled.map((plugin) => plugin.name).join(", "),
    );
  });
} catch (error) {
  log.error("Initialisation failed, continuing unmodded", error);
}

startLoader();
startUpdater();
launchOriginalApp(paths.originalAsar);
