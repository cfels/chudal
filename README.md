<p align="center">
  <a href="https://github.com/cfels/chudal">
    <img src="src/assets/Logo.svg" alt="chudal" width="400" />
  </a>
</p>

<p align="center"><b>An improved fork of mepluh.</b></p>

<p align="center">
  <a href="#features">Features</a> · <a href="#install">Install</a> · <a href="#plugins">Plugins</a> · <a href="#themes">Themes</a> · <a href="CONTRIBUTING.md">Contributing</a>
</p>

---

![chudal settings](src/assets/settings.png)

## Features

- 🚫 **No ads.** Every ad slot, sponsored card and promo campaign is gone.
- 🕵️ **No telemetry.** Analytics, session replay and crash reporting are blocked.
- ⚙️ **Native settings.** chudal lives inside Medal's own settings, built with Medal's own components.
- 🎨 **Themes.** Catppuccin, Transparency, your own `.css` files or any theme URL, applied live.
- ✏️ **Custom CSS.** A built-in Monaco editor with autocomplete and live preview.
- 🎬 **Clip tools.** Offline playback, arrow-key seeking, zoomable videos and screenshots, and a Clip Categorizer.

## Install

### Standalone installer (no Bun needed)

```sh
bun run installer
```

This produces `release/chudal-installer.exe`, a single executable with the whole payload embedded. Run it, choose **Inject**, and the target machine needs nothing else. The installer also copies an auto-repair loader into `%APPDATA%\chudal` and registers a hidden background task, so Medal updates are re-injected automatically instead of requiring a manual reinstall. Choose **Uninstall** to remove both.

### From source

Requires Windows, Medal and [Bun](https://bun.sh).

```sh
git clone https://github.com/cfels/chudal
cd chudal
bun install
bun run inject
```

Open Medal's settings and look for the **chudal** section.

The auto-repair loader keeps the current build injected after Medal updates. To remove chudal, run `bun run uninject` or use the installer's **Uninstall** option.

### Updates

If you want to update manually:

```sh
chudal-installer.exe --check-update
chudal-installer.exe --update
```

## Plugins

| Plugin           | What it does                                                                     |
| ---------------- | -------------------------------------------------------------------------------- |
| NoAds            | Removes every ad slot and blocks Medal's ad session.                             |
| NoPromotions     | Removes sponsored cards, promo announcements and campaign banners.               |
| NoTelemetry      | Blocks Amplitude, session replay, Sentry and LaunchDarkly uploads.               |
| NoAutoUpdate     | Disables Medal's own updater so chudal is not replaced.                          |
| CustomCSS        | Applies `%APPDATA%\chudal\custom.css` live.                                      |
| FeatureFlags     | Overrides Medal's feature flags.                                                 |
| RichPresence     | Custom Discord rich presence.                                                    |
| UnlockSoundAlerts| Unlocks Medal's sound alerts.                                                    |
| ClipsOnly        | Hides social and online tabs for a local-first library.                          |
| OfflinePlayback  | Plays local clips from disk when offline instead of waiting on remote streams.   |
| ArrowSeek        | Arrow keys seek videos and navigate between media.                               |
| ScreenshotZoom   | Zoom, pan and window-fullscreen screenshots; adds a Copy button.                 |
| VideoZoom        | Scroll-wheel zoom and pan on videos, with window-only fullscreen.                |
| StartOnClips     | Opens the Library page on boot instead of Home.                                  |
| DesktopGameDetect| Categorizes Screen Recording clips under the running game.                       |
| NoPremiumUpsells | **In works.** Hides Premium upsell rows, badges and menu items (opt-in).         |
| DevTools         | Opens DevTools with F12 or Ctrl+Shift+I.                                         |

## Clip Categorizer

Open **chudal → Clip Categorizer** to move old Screen Recording clips into their game folders, rename them like DesktopGameDetect, and update their game in Medal while keeping the original dates.

## Themes

Drop any `.css` file into `%APPDATA%\chudal\themes` and enable it under **chudal → Themes**. Online themes work too: paste a link.

Built in: **Catppuccin** (Latte, Frappé, Macchiato, Mocha), OLED. Change the Catppuccin accent with `:root { --ctp-accent: var(--ctp-pink); }` in Custom CSS.

## License

[GPL-3.0-or-later](LICENSE)
