import { rm } from "node:fs/promises";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const outfile = join(root, "release", "chudal-installer.exe");

// Rebuild the payload first so the executable always embeds fresh files.
await import("./build");

await rm(outfile, { force: true });

const result = await Bun.build({
    entrypoints: [join(root, "src", "installer", "installer.ts")],
    compile: {
        outfile,
        assets: [join(root, "dist")],
    },
    target: "bun",
    minify: { syntax: true, whitespace: true },
});

if (!result.success) throw new AggregateError(result.logs, "Failed to build the installer executable");

console.log(`built installer -> ${outfile}`);
