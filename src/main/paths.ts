import { app } from "electron";
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MOD_NAME, PAYLOAD_DIR, RELOCATED_ASAR } from "@shared/constants";

const LEGACY_MOD_NAME = "mepluh";
const LEGACY_ENTRIES = ["settings.json", "custom.css", "themes"] as const;
const LEGACY_MARKER = ".migrated-from-mepluh";

export interface ModPaths {
    readonly data: string;
    readonly settings: string;
    readonly customCss: string;
    readonly preload: string;
    readonly renderer: string;
    readonly monaco: string;
    readonly themes: string;
    readonly builtinThemes: string;
    readonly loader: string;
    readonly originalAsar: string;
}

export interface LegacyMigration {
    readonly from: string;
    readonly entries: readonly string[];
}

export const migrateLegacyData = (data: string): LegacyMigration | undefined => {
    const legacy = join(app.getPath("appData"), LEGACY_MOD_NAME);
    if (legacy === data || !existsSync(legacy)) return undefined;
    const marker = join(data, LEGACY_MARKER);
    if (existsSync(marker)) return undefined;
    mkdirSync(data, { recursive: true });
    const entries = LEGACY_ENTRIES.filter(entry => {
        const from = join(legacy, entry);
        const to = join(data, entry);
        if (!existsSync(from) || existsSync(to)) return false;
        cpSync(from, to, { recursive: true });
        return true;
    });
    writeFileSync(marker, `${legacy}\n`);
    return entries.length > 0 ? { from: legacy, entries } : undefined;
};

export const resolvePaths = (): ModPaths => {
    const data = join(app.getPath("appData"), MOD_NAME);
    const payload = join(data, PAYLOAD_DIR);
    return {
        data,
        settings: join(data, "settings.json"),
        customCss: join(data, "custom.css"),
        preload: join(payload, "preload.js"),
        renderer: join(payload, "renderer.js"),
        monaco: join(payload, "monaco"),
        themes: join(data, "themes"),
        builtinThemes: join(payload, "themes"),
        loader: join(data, `${MOD_NAME}-loader.exe`),
        originalAsar: join(process.resourcesPath, RELOCATED_ASAR)
    };
};
