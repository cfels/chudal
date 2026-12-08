import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const outfile = join(root, "release", "chudal-installer.exe");
const icon = join(root, "src", "assets", "chudal.ico");

// Rebuild the payload first so the executable always embeds fresh files.
await import("./build");

try {
    await rm(outfile, { force: true });
} catch {
    throw new Error(`Could not overwrite ${outfile}. Close the running installer and build again.`);
}

const result = await Bun.build({
    entrypoints: [join(root, "src", "installer", "installer.ts")],
    compile: {
        outfile,
        assets: [join(root, "dist")],
        ...(existsSync(icon) ? { windows: { icon } } : {}),
    },
    target: "bun",
    minify: { syntax: true, whitespace: true },
});

if (!result.success) throw new AggregateError(result.logs, "Failed to build the installer executable");

console.log(`built installer -> ${outfile}`);
