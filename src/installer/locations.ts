import { existsSync } from "node:fs";
import { join } from "node:path";
import { ENTRY_ASAR, MOD_NAME, PAYLOAD_DIR, RELOCATED_ASAR, UNPACKED_SUFFIX } from "@shared/constants";

export interface AsarPair {
    readonly archive: string;
    readonly unpacked: string;
}

export interface InstallLocations {
    readonly entry: AsarPair;
    readonly relocated: AsarPair;
    readonly data: string;
    readonly payload: string;
    readonly build: string;
    readonly installMarker: string;
}

const requireEnv = (name: string): string => {
    const value = process.env[name];
    if (!value) throw new Error(`Environment variable ${name} is not set`);
    return value;
};

const asarPair = (archive: string): AsarPair => ({ archive, unpacked: archive + UNPACKED_SUFFIX });

const developmentBuild = join(import.meta.dir, "..", "..", "dist");
const embeddedBuild = join(import.meta.dir, "dist");

const resolveBuild = (): string =>
    [developmentBuild, embeddedBuild].find(candidate => existsSync(join(candidate, "main.js"))) ?? developmentBuild;

export const resolveLocations = (medalRoot = join(requireEnv("LOCALAPPDATA"), "Medal")): InstallLocations => {
    const resources = join(medalRoot, "current", "resources");
    const data = join(requireEnv("APPDATA"), MOD_NAME);
    return {
        entry: asarPair(join(resources, ENTRY_ASAR)),
        relocated: asarPair(join(resources, RELOCATED_ASAR)),
        data,
        payload: join(data, PAYLOAD_DIR),
        build: resolveBuild(),
        installMarker: join(resources, `${RELOCATED_ASAR}.${MOD_NAME}.json`)
    };
};
