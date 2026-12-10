import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  ENTRY_ASAR,
  MOD_NAME,
  PAYLOAD_DIR,
  RELOCATED_ASAR,
  UNPACKED_SUFFIX,
} from "@shared/constants";
import { PAYLOAD_ARCHIVE_NAME } from "./embed";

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

const asarPair = (archive: string): AsarPair => ({
  archive,
  unpacked: archive + UNPACKED_SUFFIX,
});

const developmentBuild = join(import.meta.dir, "..", "..", "dist");
const embeddedArchive = join(import.meta.dir, PAYLOAD_ARCHIVE_NAME);

/** The embedded payload is compressed; the development build is a directory. */
export const isArchiveBuild = (build: string): boolean =>
  build.toLowerCase().endsWith(".zip");

export const buildReady = (build: string): boolean =>
  isArchiveBuild(build)
    ? existsSync(build)
    : existsSync(join(build, "main.js"));

const resolveBuild = (): string =>
  existsSync(join(developmentBuild, "main.js"))
    ? developmentBuild
    : existsSync(embeddedArchive)
      ? embeddedArchive
      : developmentBuild;

export const resolveLocations = (
  medalRoot = join(requireEnv("LOCALAPPDATA"), "Medal"),
): InstallLocations => {
  const resources = join(medalRoot, "current", "resources");
  const data = join(requireEnv("APPDATA"), MOD_NAME);
  return {
    entry: asarPair(join(resources, ENTRY_ASAR)),
    relocated: asarPair(join(resources, RELOCATED_ASAR)),
    data,
    payload: join(data, PAYLOAD_DIR),
    build: resolveBuild(),
    installMarker: join(resources, `${RELOCATED_ASAR}.${MOD_NAME}.json`),
  };
};
