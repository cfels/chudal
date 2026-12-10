# chudal — Agent Guide

chudal is a TypeScript client mod for the Medal desktop app (Electron). It injects a payload into Medal's `app.asar`, patches the renderer, and adds settings/features. A separate TypeScript/Bun installer and auto-repair loader keep the mod installed across Medal updates.

This file supplements the global `AGENTS.md`. Follow both. If they conflict, ask before proceeding.

## Non-negotiable working rules

- Do **not** rewrite, recode, restructure, or "modernize" working code unless explicitly asked. Make the smallest safe change that solves the stated problem.
- Do **not** replace the installer with a native launcher (C, C++, C#, Rust, Go, .NET, etc.). The installer is TypeScript and stays on the Bun toolchain. A Bun-compiled Windows exe is ~110 MB because it embeds the Bun runtime; that is expected. Optimize packaging and assets, not the runtime, unless the user explicitly changes this constraint.
- Preserve existing behavior and public contracts: IPC channels, settings IDs, plugin behavior, installer commands, updater asset names.
- Do not remove payload files, working features, or error handling just to make a number smaller.
- Never commit, tag, push, amend, rebase, or rewrite Git history without explicit permission. Leave changes uncommitted by default.
- Do not install/uninstall the mod, stop Medal, modify scheduled tasks or autostart entries, or touch real user data without permission. Use temporary fixtures for tests when possible.
- Do not add secrets, credentials, or private environment variables.
- Inspect the codebase before editing. Prefer existing patterns, naming, structure, and tooling over new abstractions or dependencies.
- Verify changes. Never claim a command passed if it was not actually run.

## Layout

- `src/main/` — Electron main process: patching, settings store, IPC bridge, native runtime, themes, auto-update loop.
- `src/preload/` — context bridge; exposes `chudalNative`.
- `src/renderer/` — Medal UI integration, settings tabs, Overview update card, shared UI components.
- `src/plugins/` — user-facing feature plugins and native integrations.
- `src/shared/` — shared constants, IPC types, logger, patcher, settings resolver, updater.
- `installer/` — standalone installer/loader package:
  - `installer/src/installer.ts` — CLI menu and commands.
  - `installer/src/injector.ts` — app.asar move/stub, payload deployment.
  - `installer/src/loader.ts` — `--watch` / `--ensure` auto-repair loader, scheduled task and autostart.
  - `installer/src/locations.ts` — Medal/data paths and build source resolution.
  - `installer/src/asar.ts` — minimal ASAR read/write.
  - `installer/src/updater.ts` — installer adapter over `src/shared/updater.ts`.
  - `installer/build.ts` — builds the app, packages the payload, compiles the installer.
- `scripts/build.ts` — desktop payload build (writes `dist/`).
- `dist/` — generated payload.
- `release/` — generated installer artifacts; ignored by Git.

## How the mod works

- Injection moves Medal's real `resources/app.asar` to `_app.asar` and writes a small stub `app.asar` that loads `%APPDATA%\chudal\dist\main.js`.
- A marker `_app.asar.chudal.json` records Medal's original version so the loader can safely adopt Medal updates.
- The loader copies the installer executable to `%APPDATA%\chudal\chudal-loader.exe`, registers a 5-minute scheduled task and a logon Run entry, then watches Medal and re-injects after updates.
- Runtime data lives in `%APPDATA%\chudal`: `dist/` payload, `loader.log`, `.update-check`, `.update-pending.json`.
- The updater checks `https://github.com/cfels/chudal/releases/latest` via the release redirect (no GitHub API), downloads `chudal-dist.zip` and `.sha256`, and deploys into `dist/`. Network checks are throttled (15 minutes); discovered updates persist and retry. Payload updates apply on the next Medal launch.
- The running mod also checks 20 seconds after startup and every 30 minutes as a fallback to the loader.

## Installer packaging

- `installer/build.ts` runs `scripts/build.ts`, compresses `dist/*` into `release/installer-payload.zip`, and embeds that single archive with Bun `compile.assets`.
- The embedded archive is available at `/$bunfs/root/installer-payload.zip`. External tools cannot read `$bunfs`, so `Injector.deployPayload` stages the archive to `%APPDATA%\chudal\.installer-payload-<pid>.zip`, extracts it, and swaps the result into `dist/`.
- `installer/src/locations.ts` resolves a development `dist/` directory first, then the embedded archive.
- Do not embed `dist/` raw again; that adds ~5.2 MB for no benefit.
- Do not add files to the payload archive that the app does not need at runtime. Inline sourcemaps are optional and currently kept to match the desktop build; discuss before changing desktop build output.

## Build and verification

Use Bun.

```sh
bun check --all
bun node_modules\typescript\bin\tsc --noEmit
bun run build
bun run installer
bun run inject_dev
```

- `bun run installer` writes `release/chudal-installer.exe` and `release/installer-payload.zip`.
- `bun run inject_dev` builds `dist/` and injects that directory (source-mode `installer/src/installer.ts install`, which forces payload redeploy). It stops Medal and rewrites `app.asar`, so only run it when the user intends to install the dev build.
- Safe smoke tests that do not touch Medal:
  - `release\chudal-installer.exe --paths`
  - `release\chudal-installer.exe --check-update`
  - `bun installer/src/cli.ts status`
- Do not run `install`, `uninstall`, `--ensure`, or `--watch` against a real install during routine work; they stop Medal and may register scheduled tasks or autostart entries.
- The release workflow in `.github/workflows/release.yml` runs on `v*` tags, sets `CHUDAL_VERSION`, builds the app and installer, creates `chudal-dist.zip` plus its SHA-256, and publishes the installer, zip, and hash. Keep those asset names and the `dist/*` layout stable.

## Update and UI contracts

- Add IPC channels and types in `src/shared/ipc.ts`, expose them in `src/preload/index.ts`, and handle them in `src/main/ipcBridge.ts`.
- `chudalNative.update` exposes `status`, `check`, and `install`.
- The Overview update UI is `src/renderer/settings/overview/UpdatesSection.tsx`, mounted from `OverviewTab.tsx`.

## Style

- Comments must explain non-obvious behavior; do not narrate obvious code.
- Prefer early returns, clear names, and explicit types where they help.
- Match existing formatting and naming. Do not introduce unnecessary dependencies or abstractions.
- Keep changes scoped to the requested task and preserve unrelated work.

## Git

- Leave changes uncommitted unless explicitly told to commit.
- Never push or tag without explicit permission.
- If authorized and GPG signing fails, use `git -c commit.gpgsign=false` / `git -c tag.gpgsign=false`.
