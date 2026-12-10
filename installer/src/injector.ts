import { existsSync } from "node:fs";
import {
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { extractArchive } from "@shared/updater";
import { readAsarFile, writeFlatAsar } from "./asar";
import {
  isArchiveBuild,
  type AsarPair,
  type InstallLocations,
} from "./locations";
import { stopMedal } from "./medalProcess";
import { isStubManifest, stubFiles, type AppManifest } from "./stub";

export type InjectionState = "missing-medal" | "clean" | "injected" | "foreign";

export interface InstallOptions {
  /** Allow repairing an install after Medal replaced its own app.asar. */
  readonly adoptUpdate?: boolean;
  /** Override the payload source (used by the remote updater). */
  readonly build?: string;
  /** Always redeploy the payload, even when `%APPDATA%\chudal\dist` exists. */
  readonly forcePayload?: boolean;
}

interface InstallMarker {
  readonly version?: string;
  readonly installedAt?: number;
}

const BUILD_ARTIFACTS = [
  "main.js",
  "preload.js",
  "renderer.js",
  "monaco/monaco.js",
  "monaco/monaco.css",
  "monaco/editor.worker.js",
  "monaco/css.worker.js",
] as const;

const readManifest = async (
  archive: string,
): Promise<AppManifest & Readonly<Record<string, unknown>>> =>
  JSON.parse(
    (await readAsarFile(archive, "package.json")).toString("utf8"),
  ) as AppManifest & Readonly<Record<string, unknown>>;

const movePair = async (from: AsarPair, to: AsarPair): Promise<void> => {
  await rename(from.archive, to.archive);
  if (existsSync(from.unpacked)) await rename(from.unpacked, to.unpacked);
};

const isGenuineMedal = (manifest: AppManifest): boolean =>
  /medal/i.test(manifest.name) || /medal/i.test(manifest.productName ?? "");

// Manual copy so the same code works from a real directory and from the
// read-only `dist` assets embedded in the compiled installer.
const copyTree = async (from: string, to: string): Promise<void> => {
  await mkdir(to, { recursive: true });
  for (const entry of await readdir(from, { withFileTypes: true })) {
    const source = join(from, entry.name);
    const destination = join(to, entry.name);
    if (entry.isDirectory()) await copyTree(source, destination);
    else await writeFile(destination, await readFile(source));
  }
};

export class Injector {
  public constructor(public readonly locations: InstallLocations) {}

  public async state(): Promise<InjectionState> {
    const { entry, relocated } = this.locations;
    if (!existsSync(entry.archive)) return "missing-medal";
    const isStub = await readManifest(entry.archive).then(
      (manifest) => isStubManifest(manifest),
      () => false,
    );
    if (isStub) return existsSync(relocated.archive) ? "injected" : "foreign";
    return existsSync(relocated.archive) ? "foreign" : "clean";
  }

  public payloadPresent(): boolean {
    return existsSync(join(this.locations.payload, "main.js"));
  }

  /** Backfill the update marker for installs made before it existed. */
  public async refreshMarker(): Promise<void> {
    if (
      existsSync(this.locations.installMarker) ||
      !existsSync(this.locations.relocated.archive)
    )
      return;
    const original = await readManifest(this.locations.relocated.archive);
    await writeFile(
      this.locations.installMarker,
      JSON.stringify(
        {
          version: original.version,
          installedAt: Date.now(),
        } satisfies InstallMarker,
        null,
        2,
      ),
    );
  }

  /**
   * Re-inject after Medal's updater replaced app.asar. Only accepts the case
   * where we left the previous install behind: a genuine Medal manifest in
   * both app.asar and _app.asar, our marker file, and a version change.
   */
  public async canAdoptUpdate(): Promise<boolean> {
    try {
      const marker = JSON.parse(
        await readFile(this.locations.installMarker, "utf8"),
      ) as InstallMarker;
      const entry = await readManifest(this.locations.entry.archive);
      const relocated = await readManifest(this.locations.relocated.archive);
      return (
        isGenuineMedal(entry) &&
        isGenuineMedal(relocated) &&
        !isStubManifest(entry) &&
        marker.version !== undefined &&
        marker.version !== entry.version
      );
    } catch {
      return false;
    }
  }

  public async install(options: InstallOptions = {}): Promise<void> {
    let state = await this.state();
    if (state === "missing-medal")
      throw new Error(`Medal not found at ${this.locations.entry.archive}`);
    if (state === "foreign") {
      if (!options.adoptUpdate || !(await this.canAdoptUpdate()))
        throw new Error(
          `${this.locations.relocated.archive} exists but was not created by this installer`,
        );
      // Medal updated itself in place. Drop the stale copy and install
      // over the fresh app.asar.
      await rm(this.locations.relocated.archive, { force: true });
      await rm(this.locations.relocated.unpacked, {
        recursive: true,
        force: true,
      });
      await rm(this.locations.installMarker, { force: true });
      state = "clean";
    }
    const source = options.build ?? this.locations.build;
    const deploy =
      options.build !== undefined ||
      options.forcePayload === true ||
      !this.payloadPresent();
    if (deploy) this.assertBuilt(source);

    await stopMedal();
    // Repairing after a Medal update must keep a remotely-updated payload;
    // only an explicit install (or a missing payload) redeploys.
    if (deploy) await this.deployPayload(source);
    if (state === "clean")
      await movePair(this.locations.entry, this.locations.relocated);
    const original = await readManifest(this.locations.relocated.archive);
    await writeFlatAsar(
      this.locations.entry.archive,
      stubFiles(original, this.locations.payload),
    );
    await writeFile(
      this.locations.installMarker,
      JSON.stringify(
        {
          version: original.version,
          installedAt: Date.now(),
        } satisfies InstallMarker,
        null,
        2,
      ),
    );
  }

  public async uninstall(): Promise<boolean> {
    const state = await this.state();
    if (state === "foreign")
      throw new Error(
        "Medal's resources were modified by something else, refusing to touch them",
      );
    if (state !== "injected") return false;
    await stopMedal();
    await rm(this.locations.entry.archive, { force: true });
    await movePair(this.locations.relocated, this.locations.entry);
    await rm(this.locations.installMarker, { force: true });
    return true;
  }

  private async deployPayload(source: string): Promise<void> {
    if (!isArchiveBuild(source)) {
      await rm(this.locations.payload, { recursive: true, force: true });
      await copyTree(source, this.locations.payload);
      return;
    }

    // External extractors cannot read Bun's embedded $bunfs paths, so stage the
    // archive on disk and swap the extracted directory into place.
    const staging = join(
      this.locations.data,
      `.installer-payload-${process.pid}`,
    );
    const archive = `${staging}.zip`;
    await mkdir(this.locations.data, { recursive: true });
    try {
      await rm(staging, { recursive: true, force: true });
      await rm(archive, { force: true });
      await writeFile(archive, await readFile(source));
      await extractArchive(archive, staging);
      await rm(this.locations.payload, { recursive: true, force: true });
      await rename(staging, this.locations.payload);
    } finally {
      await rm(archive, { force: true }).catch(() => undefined);
      await rm(staging, { recursive: true, force: true }).catch(
        () => undefined,
      );
    }
  }

  private assertBuilt(source: string): void {
    if (isArchiveBuild(source)) {
      if (!existsSync(source))
        throw new Error(`Missing build archive: ${source}`);
      return;
    }
    const missing = BUILD_ARTIFACTS.filter(
      (file) => !existsSync(join(source, file)),
    );
    if (missing.length > 0)
      throw new Error(
        `Missing build output (${missing.join(", ")}), run "bun run build" first`,
      );
  }
}
