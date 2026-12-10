import { existsSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { PAYLOAD_ARCHIVE_NAME } from "./src/embed";

const root = join(import.meta.dir, "..");
const release = join(root, "release");
const outfile = join(release, "chudal-installer.exe");
const payloadArchive = join(release, PAYLOAD_ARCHIVE_NAME);
const icon = join(root, "src", "assets", "chudal.ico");

const run = (command: readonly string[], label: string): void => {
  const result = Bun.spawnSync([...command], {
    stdout: "inherit",
    stderr: "inherit",
  });
  if (result.exitCode !== 0)
    throw new Error(`${label} failed (exit code ${result.exitCode})`);
};

const psQuote = (value: string): string => `'${value.replaceAll("'", "''")}'`;

// Rebuild the payload first so the executable always embeds fresh files.
await import("../scripts/build");

await mkdir(release, { recursive: true });
try {
  await rm(outfile, { force: true });
} catch {
  throw new Error(
    `Could not overwrite ${outfile}. Close the running installer and build again.`,
  );
}

// Bun's compile embeds assets verbatim. Compressing the payload keeps the
// executable focused on the runtime instead of carrying ~6.8 MB of raw files.
run(
  [
    "powershell",
    "-NoProfile",
    "-NonInteractive",
    "-Command",
    `Compress-Archive -Path ${psQuote(join(root, "dist", "*"))} -DestinationPath ${psQuote(payloadArchive)} -Force`,
  ],
  "Package payload",
);

const result = await Bun.build({
  entrypoints: [join(import.meta.dir, "src", "installer.ts")],
  compile: {
    outfile,
    assets: [payloadArchive],
    ...(existsSync(icon) ? { windows: { icon } } : {}),
  },
  target: "bun",
  minify: { syntax: true, whitespace: true },
});

if (!result.success)
  throw new AggregateError(
    result.logs,
    "Failed to build the installer executable",
  );

const size = (Bun.file(outfile).size / 1024 / 1024).toFixed(1);
console.log(`built installer -> ${outfile} (${size} MB)`);
