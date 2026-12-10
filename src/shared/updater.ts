import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import {
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import pkg from "../../package.json" with { type: "json" };
import { MOD_NAME } from "./constants";

/** Version baked into the payload that ships with this build. */
export const MOD_VERSION: string = pkg.version;

const REPOSITORY = ((): string => {
  const url = String(
    (pkg.repository as { url?: string } | undefined)?.url ?? "",
  );
  const match = /github\.com[/:]([^/]+)\/([^/.]+)/i.exec(url);
  return match?.[1] && match[2]
    ? `${match[1]}/${match[2]}`
    : `cfels/${MOD_NAME}`;
})();

// The release page (not the API) so unauthenticated clients never hit GitHub's
// 60-requests-per-hour API limit. `/releases/latest` redirects to the tag.
const DEFAULT_MANIFEST_URL = `https://github.com/${REPOSITORY}/releases/latest`;
const ZIP_ASSET = `${MOD_NAME}-dist.zip`;

// A release can drop just after a check, so keep this short enough for the
// watcher to pick it up without hammering GitHub.
const CHECK_INTERVAL_MS = Number(
  process.env["CHUDAL_UPDATE_INTERVAL_MS"] ?? 15 * 60 * 1000,
);
const RETRY_INTERVAL_MS = 60_000;
const FETCH_TIMEOUT_MS = 15_000;
const DOWNLOAD_TIMEOUT_MS = 120_000;
const REQUIRED_FILES = ["main.js", "preload.js", "renderer.js"] as const;

const message = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const updateState = (data: string) => ({
  check: join(data, ".update-check"),
  pending: join(data, ".update-pending.json"),
  staging: join(data, ".update"),
});

/** The parts of the install directory the updater needs. */
export interface UpdatePaths {
  readonly data: string;
  readonly payload: string;
}

export interface RemoteBuild {
  readonly version: string;
  readonly url: string;
  readonly sha256?: string;
  readonly sha256Url?: string;
}

export interface UpdateCheck {
  readonly current: string;
  readonly remote: RemoteBuild | null;
}

export interface UpdateOutcome {
  readonly updated: boolean;
  readonly version?: string;
  readonly message?: string;
}

interface PendingUpdate {
  readonly remote: RemoteBuild;
  readonly attemptedAt?: number;
}

const userAgent = `${MOD_NAME}/${MOD_VERSION}`;

const fetchJson = async (url: string): Promise<unknown> => {
  const response = await fetch(url, {
    headers: { accept: "application/json", "user-agent": userAgent },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`${url} -> HTTP ${response.status}`);
  return response.json();
};

const assetDownloadUrl = (
  assets: unknown,
  match: (name: string) => boolean,
): string | undefined => {
  if (!Array.isArray(assets)) return undefined;
  for (const asset of assets) {
    if (!asset || typeof asset !== "object") continue;
    const record = asset as { name?: unknown; browser_download_url?: unknown };
    if (
      typeof record.name === "string" &&
      typeof record.browser_download_url === "string" &&
      match(record.name)
    )
      return record.browser_download_url;
  }
  return undefined;
};

const stripTag = (value: string): string => value.replace(/^v/i, "").trim();

/**
 * Accept a direct `{ version, url?, sha256? }` manifest, a `{ version }` file
 * served next to the assets, or a GitHub API release payload.
 */
const decodeRemote = (payload: unknown, source?: string): RemoteBuild => {
  if (!payload || typeof payload !== "object")
    throw new Error("Invalid update manifest");
  const record = payload as Record<string, unknown>;

  if (typeof record["version"] === "string") {
    const version = stripTag(record["version"]);
    if (typeof record["url"] === "string") {
      return {
        version,
        url: record["url"],
        ...(typeof record["sha256"] === "string"
          ? { sha256: record["sha256"].trim().toLowerCase() }
          : {}),
      };
    }
    if (source) {
      // `version.json` next to the assets: derive the sibling download URLs.
      const base = source.slice(0, source.lastIndexOf("/"));
      return {
        version,
        url: `${base}/${ZIP_ASSET}`,
        sha256Url: `${base}/${ZIP_ASSET}.sha256`,
      };
    }
  }

  if (typeof record["tag_name"] === "string") {
    const version = stripTag(record["tag_name"]);
    const assets = record["assets"];
    const url =
      assetDownloadUrl(assets, (name) => name === ZIP_ASSET) ??
      assetDownloadUrl(assets, (name) => name.toLowerCase().endsWith(".zip"));
    if (!url) throw new Error(`Release ${version} has no ${ZIP_ASSET} asset`);
    const sha256Url = assetDownloadUrl(assets, (name) =>
      name.toLowerCase().endsWith(".sha256"),
    );
    return {
      version,
      url,
      ...(sha256Url ? { sha256Url } : {}),
    };
  }

  throw new Error("Unrecognised update manifest");
};

const isLatestReleaseUrl = (url: string): boolean =>
  /\/releases\/latest\/?$/i.test(url);

/** Resolve the tag from the `/releases/latest` redirect without using the API. */
const resolveLatestRelease = async (url: string): Promise<RemoteBuild> => {
  const response = await fetch(url, {
    redirect: "manual",
    headers: { "user-agent": userAgent },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  const location = response.headers.get("location") ?? response.url;
  const tag = /\/releases\/tag\/([^/?#]+)/i.exec(location)?.[1];
  if (!tag) {
    if (response.status === 404)
      throw new Error(`No releases published at ${url}`);
    throw new Error(
      `Could not resolve the latest release (HTTP ${response.status})`,
    );
  }
  const base = url.replace(/\/releases\/latest\/?$/i, "");
  const download = `${base}/releases/latest/download`;
  return {
    version: decodeURIComponent(stripTag(tag)),
    url: `${download}/${ZIP_ASSET}`,
    sha256Url: `${download}/${ZIP_ASSET}.sha256`,
  };
};

const manifestUrl = async (data: string): Promise<string> => {
  const override = process.env["CHUDAL_UPDATE_MANIFEST"];
  if (override) return override;
  try {
    const config = JSON.parse(
      await readFile(join(data, "update.json"), "utf8"),
    ) as { manifestUrl?: unknown; url?: unknown };
    const candidate =
      typeof config.manifestUrl === "string"
        ? config.manifestUrl
        : typeof config.url === "string"
          ? config.url
          : undefined;
    if (candidate) return candidate;
  } catch {
    // No local override, use the default.
  }
  return DEFAULT_MANIFEST_URL;
};

/** Version currently deployed in `%APPDATA%\chudal\dist`. */
export const installedVersion = async (paths: UpdatePaths): Promise<string> => {
  try {
    const manifest = JSON.parse(
      await readFile(join(paths.payload, "version.json"), "utf8"),
    ) as { version?: unknown };
    if (typeof manifest.version === "string" && manifest.version.length > 0)
      return manifest.version;
  } catch {
    // Fall through.
  }
  // Payloads from before `version.json` existed are treated as oldest so the
  // updater replaces them once; otherwise the embedded version would make a
  // stale payload look up to date.
  return existsSync(join(paths.payload, "main.js")) ? "0.0.0" : MOD_VERSION;
};

/** Simple numeric comparison; a pre-release suffix sorts before its release. */
export const compareVersions = (left: string, right: string): number => {
  const parts = (value: string): readonly number[] =>
    stripTag(value)
      .split("-")[0]!
      .split(".")
      .map((part) => Number.parseInt(part, 10) || 0);
  const a = parts(left);
  const b = parts(right);
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) return difference < 0 ? -1 : 1;
  }
  return 0;
};

export const checkForUpdate = async (
  paths: UpdatePaths,
): Promise<UpdateCheck> => {
  const current = await installedVersion(paths);
  const url = await manifestUrl(paths.data);
  const remote = isLatestReleaseUrl(url)
    ? await resolveLatestRelease(url)
    : decodeRemote(await fetchJson(url), url);
  return {
    current,
    remote: compareVersions(remote.version, current) > 0 ? remote : null,
  };
};

const shouldCheck = async (data: string): Promise<boolean> => {
  if (process.env["CHUDAL_FORCE_UPDATE"] === "1") return true;
  try {
    const { mtimeMs } = await stat(updateState(data).check);
    return Date.now() - mtimeMs >= CHECK_INTERVAL_MS;
  } catch {
    return true;
  }
};

const recordCheck = async (data: string): Promise<void> => {
  try {
    await mkdir(data, { recursive: true });
    await writeFile(updateState(data).check, String(Date.now()));
  } catch {
    // A missing throttle file only means the next check runs a little earlier.
  }
};

const readPending = async (data: string): Promise<PendingUpdate | null> => {
  try {
    const parsed = JSON.parse(
      await readFile(updateState(data).pending, "utf8"),
    ) as PendingUpdate;
    if (
      parsed &&
      parsed.remote &&
      typeof parsed.remote.version === "string" &&
      typeof parsed.remote.url === "string"
    )
      return parsed;
  } catch {
    // No pending update.
  }
  return null;
};

const writePending = async (
  data: string,
  pending: PendingUpdate,
): Promise<void> => {
  try {
    await mkdir(data, { recursive: true });
    await writeFile(
      updateState(data).pending,
      JSON.stringify(pending, null, 2),
    );
  } catch {
    // Losing the marker only means the next network check repeats the work.
  }
};

const clearPending = async (data: string): Promise<void> => {
  await rm(updateState(data).pending, { force: true }).catch(() => undefined);
};

const download = async (url: string, destination: string): Promise<Buffer> => {
  const response = await fetch(url, {
    redirect: "follow",
    headers: { "user-agent": userAgent },
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`${url} -> HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  await writeFile(destination, bytes);
  return bytes;
};

const expectedSha256 = async (
  remote: RemoteBuild,
): Promise<string | undefined> => {
  if (remote.sha256) return remote.sha256.trim().toLowerCase();
  if (!remote.sha256Url) return undefined;
  const response = await fetch(remote.sha256Url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) return undefined;
  return (await response.text()).trim().split(/\s+/)[0]?.toLowerCase();
};

const powershellQuote = (value: string): string =>
  `'${value.replaceAll("'", "''")}'`;

/** Run a command, resolving to the stderr on failure and `null` on success. */
const run = (command: readonly string[]): Promise<string | null> =>
  new Promise((resolve) => {
    try {
      const child = spawn(command[0] ?? "", command.slice(1), {
        stdio: ["ignore", "ignore", "pipe"],
        windowsHide: true,
      });
      let stderr = "";
      child.stderr?.on("data", (chunk) => {
        stderr += String(chunk);
      });
      child.once("error", (error) => resolve(message(error)));
      child.once("close", (code) =>
        resolve(code === 0 ? null : stderr.trim() || `exit code ${code}`),
      );
    } catch (error) {
      resolve(message(error));
    }
  });

export const extractArchive = async (
  archive: string,
  destination: string,
): Promise<void> => {
  await mkdir(destination, { recursive: true });
  const attempts: readonly (readonly string[])[] = [
    ["tar", "-xf", archive, "-C", destination],
    [
      join(process.env["SystemRoot"] ?? "C:\\Windows", "System32", "tar.exe"),
      "-xf",
      archive,
      "-C",
      destination,
    ],
    [
      "powershell",
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      `Expand-Archive -LiteralPath ${powershellQuote(archive)} -DestinationPath ${powershellQuote(destination)} -Force`,
    ],
  ];
  let lastError = "no extractor available";
  for (const attempt of attempts) {
    const failure = await run(attempt);
    if (failure === null) return;
    lastError = failure.trim();
  }
  throw new Error(`Could not extract ${basename(archive)}: ${lastError}`);
};

/** Find the directory inside the extracted archive that actually holds main.js. */
const locateBuild = async (root: string): Promise<string> => {
  if (existsSync(join(root, "main.js"))) return root;
  const direct = [join(root, "dist"), join(root, MOD_NAME)];
  for (const candidate of direct)
    if (existsSync(join(candidate, "main.js"))) return candidate;
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (entry.isDirectory() && existsSync(join(root, entry.name, "main.js")))
      return join(root, entry.name);
  }
  throw new Error("Downloaded update does not contain main.js");
};

export const applyUpdate = async (
  paths: UpdatePaths,
  remote: RemoteBuild,
): Promise<string> => {
  const state = updateState(paths.data);
  await rm(state.staging, { recursive: true, force: true });
  await mkdir(state.staging, { recursive: true });

  const archive = join(state.staging, ZIP_ASSET);
  const bytes = await download(remote.url, archive);

  const expected = await expectedSha256(remote);
  if (expected && createHash("sha256").update(bytes).digest("hex") !== expected)
    throw new Error("Update checksum mismatch, keeping the current install");

  const extracted = join(state.staging, "payload");
  await extractArchive(archive, extracted);
  const build = await locateBuild(extracted);
  for (const file of REQUIRED_FILES) {
    if (!existsSync(join(build, file)))
      throw new Error(`Update is missing ${file}`);
  }

  await rm(paths.payload, { recursive: true, force: true });
  await mkdir(dirname(paths.payload), { recursive: true });
  await rename(build, paths.payload);
  if (!existsSync(join(paths.payload, "version.json")))
    await writeFile(
      join(paths.payload, "version.json"),
      JSON.stringify({ version: remote.version }, null, 2),
    );
  await rm(state.staging, { recursive: true, force: true });
  return remote.version;
};

/**
 * Check for and apply a newer chudal build.
 *
 * The network check is throttled, but an update that was already discovered is
 * remembered in `.update-pending.json` and retried even while the throttled
 * window is active. That way a release noticed while Medal was busy is applied
 * on the next opportunity instead of waiting for the throttle to expire.
 */
export const maybeUpdate = async (
  paths: UpdatePaths,
  log: (line: string) => void = () => undefined,
  options: { readonly force?: boolean } = {},
): Promise<UpdateOutcome> => {
  const networkDue = options.force || (await shouldCheck(paths.data));
  let pending = await readPending(paths.data);

  if (networkDue) {
    try {
      const check = await checkForUpdate(paths);
      await recordCheck(paths.data);
      if (!check.remote) {
        await clearPending(paths.data);
        return { updated: false, message: `up to date (${check.current})` };
      }
      pending = { remote: check.remote };
      await writePending(paths.data, pending);
    } catch (error) {
      // Record failures too, otherwise every watcher tick would retry.
      await recordCheck(paths.data);
      if (!pending)
        return {
          updated: false,
          message: `update check failed: ${message(error)}`,
        };
    }
  }

  if (!pending) return { updated: false };

  const current = await installedVersion(paths);
  if (compareVersions(pending.remote.version, current) <= 0) {
    await clearPending(paths.data);
    return { updated: false, message: `up to date (${current})` };
  }

  if (
    !options.force &&
    pending.attemptedAt !== undefined &&
    Date.now() - pending.attemptedAt < RETRY_INTERVAL_MS
  )
    return {
      updated: false,
      message: `update ${pending.remote.version} pending`,
    };

  await writePending(paths.data, {
    remote: pending.remote,
    attemptedAt: Date.now(),
  });

  try {
    const version = await applyUpdate(paths, pending.remote);
    await clearPending(paths.data);
    log(`updated ${current} -> ${version}`);
    return { updated: true, version };
  } catch (error) {
    return { updated: false, message: `update failed: ${message(error)}` };
  }
};
