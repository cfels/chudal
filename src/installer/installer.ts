import { existsSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { MOD_NAME } from "@shared/constants";
import { Injector, type InjectionState } from "./injector";
import { ENSURE_FLAG, WATCH_FLAG, disableLoader, ensure, loaderPaths, removeLoader, setupLoader, watch } from "./loader";
import { resolveLocations } from "./locations";
import { checkForUpdate, installedVersion, maybeUpdate } from "./updater";

type Command = "install" | "uninstall" | "status";

const describe: Readonly<Record<InjectionState, string>> = {
    "missing-medal": "Medal is not installed",
    clean: `Medal is installed without ${MOD_NAME}`,
    injected: `${MOD_NAME} is injected`,
    foreign: "Medal's app.asar was modified by another tool",
};

const isCommand = (value: string | undefined): value is Command =>
    value === "install" || value === "uninstall" || value === "status";

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const inject = async (injector: Injector): Promise<void> => {
    await injector.install({ forcePayload: true });
    const loader = await setupLoader(injector.locations.data);
    console.log(`\n${MOD_NAME} injected. Open Medal settings and look for the ${MOD_NAME} section.`);
    console.log(
        loader
            ? "Auto-repair loader installed: Medal updates are re-injected automatically."
            : "Auto-repair loader is only available from the compiled installer.",
    );
};

const uninstall = async (injector: Injector): Promise<void> => {
    const data = injector.locations.data;
    await disableLoader(data).catch(() => undefined);
    const removed = await injector.uninstall();
    await removeLoader(data).catch(() => undefined);
    console.log(removed ? `\n${MOD_NAME} removed.` : "\nNothing to remove.");
};

const printStatus = async (injector: Injector): Promise<void> => {
    const data = injector.locations.data;
    console.log(describe[await injector.state()]);
    console.log(`Version: ${await installedVersion(injector.locations)}`);
    const paths = loaderPaths(data);
    console.log(
        existsSync(paths.exe)
            ? `Auto-repair loader: installed${existsSync(paths.disabled) ? " (disabled)" : ""}`
            : "Auto-repair loader: not installed",
    );
};

const run = async (injector: Injector, command: Command): Promise<void> => {
    switch (command) {
        case "install":
            await inject(injector);
            return;
        case "uninstall":
            await uninstall(injector);
            return;
        case "status":
            await printStatus(injector);
            return;
    }
};

const menu = async (injector: Injector): Promise<void> => {
    const terminal = createInterface({ input: process.stdin, output: process.stdout });
    terminal.on("SIGINT", () => {
        terminal.close();
        process.exit(0);
    });

    const ask = async (prompt: string): Promise<string> =>
        (await terminal.question(prompt)).trim();

    try {
        for (;;) {
            console.log("");
            console.log(`${MOD_NAME} installer`);
            console.log(`Status: ${describe[await injector.state()]}`);
            console.log("");
            console.log("  1. Inject");
            console.log("  2. Uninstall");
            console.log("  3. Refresh status");
            console.log("  4. Check for updates");
            console.log("  0. Exit");
            console.log("");

            const choice = await ask("Choose an option: ");
            if (choice === "0" || choice.toLowerCase() === "exit" || choice.toLowerCase() === "q") return;

            try {
                switch (choice) {
                    case "1":
                    case "inject":
                        await inject(injector);
                        break;
                    case "2":
                    case "uninstall":
                        await uninstall(injector);
                        break;
                    case "3":
                    case "status":
                        await printStatus(injector);
                        break;
                    case "4":
                    case "update": {
                        const outcome = await maybeUpdate(injector.locations, injector.locations.data, console.log, { force: true });
                        console.log(outcome.updated ? `\nUpdated to ${outcome.version}.` : `\n${outcome.message ?? "Already up to date."}`);
                        break;
                    }
                    default:
                        console.log("\nUnknown option.");
                        continue;
                }
            } catch (error) {
                console.error(`\n${message(error)}`);
            }

            await ask("\nPress Enter to continue...");
        }
    } finally {
        terminal.close();
    }
};

const main = async (args: readonly string[]): Promise<void> => {
    const medalIndex = args.indexOf("--medal");
    const medalRoot = medalIndex >= 0 ? args[medalIndex + 1] : undefined;
    const locations = medalRoot ? resolveLocations(medalRoot) : resolveLocations();
    const injector = new Injector(locations);

    if (args.includes(WATCH_FLAG)) {
        await watch(injector, locations.data);
        return;
    }
    if (args.includes(ENSURE_FLAG)) {
        await ensure(injector, locations.data);
        return;
    }
    if (args.includes("--paths")) {
        console.log(`data: ${locations.data}`);
        console.log(`payload: ${locations.payload}`);
        console.log(`build: ${locations.build}`);
        console.log(`build ready: ${existsSync(join(locations.build, "main.js"))}`);
        return;
    }
    if (args.includes("--check-update")) {
        try {
            const { current, remote } = await checkForUpdate(injector.locations, locations.data);
            console.log(`Installed: ${current}`);
            console.log(remote ? `Update available: ${remote.version}` : "Up to date");
        } catch (error) {
            console.log(`Could not check for updates: ${message(error)}`);
        }
        return;
    }
    if (args.includes("--update")) {
        const outcome = await maybeUpdate(injector.locations, locations.data, console.log, { force: true });
        console.log(outcome.updated ? `Updated to ${outcome.version}.` : outcome.message ?? "Already up to date.");
        return;
    }
    if (args.includes("--install-loader")) {
        const installed = await setupLoader(locations.data);
        console.log(
            installed
                ? "Auto-repair loader installed."
                : "Auto-repair loader is only available from the compiled installer.",
        );
        return;
    }

    const command = args.find(isCommand);
    if (command) {
        await run(injector, command);
        return;
    }
    await menu(injector);
};

await main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(message(error));
    process.exitCode = 1;
});
