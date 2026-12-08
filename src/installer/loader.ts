import { existsSync } from "node:fs";
import { appendFile, cp, mkdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { basename, join, resolve } from "node:path";
import { MOD_NAME } from "@shared/constants";
import { Injector } from "./injector";
import { isMedalRunning } from "./medalProcess";
import { maybeUpdate } from "./updater";

export const LOADER_NAME = `${MOD_NAME}-loader.exe`;
export const TASK_NAME = `${MOD_NAME}-loader`;
export const WATCH_FLAG = "--watch";
export const ENSURE_FLAG = "--ensure";

const DISABLED_FILE = ".loader-disabled";
const LOG_FILE = "loader.log";
const SCRIPT_FILE = `${MOD_NAME}-loader.vbs`;
const PIPE_NAME = `\\\\.\\pipe\\${MOD_NAME}-loader`;
const AUTOSTART_KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const AUTOSTART_NAME = `${MOD_NAME}-loader`;
const POLL_INTERVAL_MS = 5000;

export interface LoaderPaths {
    readonly exe: string;
    readonly script: string;
    readonly disabled: string;
    readonly log: string;
}

export const loaderPaths = (data: string): LoaderPaths => ({
    exe: join(data, LOADER_NAME),
    script: join(data, SCRIPT_FILE),
    disabled: join(data, DISABLED_FILE),
    log: join(data, LOG_FILE),
});

const delay = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const appendLog = async (data: string, line: string): Promise<void> => {
    try {
        await mkdir(data, { recursive: true });
        await appendFile(join(data, LOG_FILE), `[${new Date().toISOString()}] ${line}\n`);
    } catch {
        // Logging must never break the loader.
    }
};

export const isStandalone = (): boolean => {
    const executable = process.execPath.toLowerCase();
    return process.platform === "win32" && executable.endsWith(".exe") && !executable.endsWith("bun.exe") && !executable.endsWith("bunx.exe");
};

const runQuiet = async (command: readonly string[]): Promise<void> => {
    try {
        const child = Bun.spawn([...command], { stdin: "ignore", stdout: "ignore", stderr: "ignore", windowsHide: true });
        await child.exited;
    } catch {
        // Best effort: the loader is a convenience, never a hard requirement.
    }
};

const killWatcher = async (): Promise<void> => {
    if (basename(process.execPath).toLowerCase() === LOADER_NAME.toLowerCase()) return;
    await runQuiet(["taskkill", "/F", "/IM", LOADER_NAME]);
};

const spawnWatcher = (executable: string): void => {
    try {
        const child = Bun.spawn([executable, WATCH_FLAG], {
            stdin: "ignore",
            stdout: "ignore",
            stderr: "ignore",
            windowsHide: true,
            detached: true,
        });
        child.unref();
    } catch {
        // Ignore: Medal can still launch unmodded.
    }
};

const vbs = (): string => `Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
exe = fso.BuildPath(fso.GetParentFolderName(WScript.ScriptFullName), ${JSON.stringify(LOADER_NAME)})
shell.Run """" & exe & """ ${ENSURE_FLAG}", 0, False
`;

const registerTask = async (paths: LoaderPaths): Promise<void> => {
    const command = `"${wscriptPath()}" "${paths.script}"`;
    await runQuiet(["schtasks", "/Create", "/SC", "MINUTE", "/MO", "5", "/TN", TASK_NAME, "/TR", command, "/F"]);
};

const removeTask = async (): Promise<void> => {
    await runQuiet(["schtasks", "/Delete", "/TN", TASK_NAME, "/F"]);
};

const wscriptPath = (): string => join(process.env["SystemRoot"] ?? "C:\\Windows", "System32", "wscript.exe");

/** Start the watcher at logon so it is resident without waiting for the task. */
const registerAutostart = async (paths: LoaderPaths): Promise<void> => {
    await runQuiet(["reg", "add", AUTOSTART_KEY, "/v", AUTOSTART_NAME, "/t", "REG_SZ", "/d", `"${wscriptPath()}" "${paths.script}"`, "/f"]);
};

const removeAutostart = async (): Promise<void> => {
    await runQuiet(["reg", "delete", AUTOSTART_KEY, "/v", AUTOSTART_NAME, "/f"]);
};

/** Copy the running executable into %APPDATA%\chudal and keep it registered. */
export const setupLoader = async (data: string): Promise<boolean> => {
    if (!isStandalone()) return false;
    const paths = loaderPaths(data);
    await mkdir(data, { recursive: true });
    await rm(paths.disabled, { force: true });

    if (resolve(paths.exe).toLowerCase() !== resolve(process.execPath).toLowerCase()) {
        // The watcher may be running from this exact path, which would lock it.
        await killWatcher();
        try {
            await cp(process.execPath, paths.exe);
        } catch (error) {
            await appendLog(data, `could not install loader: ${message(error)}`);
            return false;
        }
    }

    await writeFile(paths.script, vbs(), "utf8");
    await registerTask(paths);
    await registerAutostart(paths);
    spawnWatcher(paths.exe);
    await appendLog(data, "loader installed");
    return true;
};

/** Stop the watcher before uninstalling so it cannot re-inject mid-uninstall. */
export const disableLoader = async (data: string): Promise<void> => {
    const paths = loaderPaths(data);
    await mkdir(data, { recursive: true });
    await writeFile(paths.disabled, `${Date.now()}\n`);
    await killWatcher();
};

/** Remove the scheduled task and helpers after a successful uninstall. */
export const removeLoader = async (data: string): Promise<void> => {
    const paths = loaderPaths(data);
    await removeTask();
    await removeAutostart();
    await rm(paths.script, { force: true });
    await rm(paths.exe, { force: true });
    await appendLog(data, "loader removed");
};

export const watch = async (injector: Injector, data: string): Promise<void> => {
    const paths = loaderPaths(data);
    if (existsSync(paths.disabled)) return;

    const server = createServer();
    const acquired = await new Promise<boolean>(resolve => {
        server.once("error", () => resolve(false));
        server.listen(PIPE_NAME, () => resolve(true));
    });
    if (!acquired) return;

    try {
        for (;;) {
            if (existsSync(paths.disabled)) return;
            try {
                // Pull a newer chudal build first; it lands in the payload folder
                // and the normal re-inject below will then use it.
                await maybeUpdate(injector.locations, data, line => void appendLog(data, line));
                const state = await injector.state();
                if (state === "injected") await injector.refreshMarker();
                const willing = state === "clean" || state === "foreign" || (state === "injected" && !injector.payloadPresent());
                if (willing && !(await isMedalRunning()) && (state !== "foreign" || (await injector.canAdoptUpdate()))) {
                    await injector.install({ adoptUpdate: true });
                    await appendLog(data, `re-injected (${state})`);
                }
            } catch (error) {
                await appendLog(data, `watch failed: ${message(error)}`);
            }
            await delay(POLL_INTERVAL_MS);
        }
    } finally {
        server.close();
    }
};

/** One-shot check used by the scheduled task; also restarts the watcher if needed. */
export const ensure = async (injector: Injector, data: string): Promise<void> => {
    const paths = loaderPaths(data);
    if (existsSync(paths.disabled)) return;

    try {
        await maybeUpdate(injector.locations, data, line => void appendLog(data, line));
        const state = await injector.state();
        if (state === "injected") await injector.refreshMarker();
        const willing = state === "clean" || state === "foreign" || (state === "injected" && !injector.payloadPresent());
        if (willing && !(await isMedalRunning()) && (state !== "foreign" || (await injector.canAdoptUpdate()))) {
            await injector.install({ adoptUpdate: true });
            await appendLog(data, `ensured (${state})`);
        }
    } catch (error) {
        await appendLog(data, `ensure failed: ${message(error)}`);
    }

    if (isStandalone() && existsSync(paths.exe)) spawnWatcher(paths.exe);
};
