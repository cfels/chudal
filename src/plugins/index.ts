import type { PluginDefinition } from "@shared/plugin";
import arrowSeek from "./arrowSeek";
import clipsOnly from "./clipsOnly";
import customCss from "./customCss";
import desktopGameDetect from "./desktopGameDetect";
import devTools from "./devTools";
import featureFlags from "./featureFlags";
import noAds from "./noAds";
import noAutoUpdate from "./noAutoUpdate";
import noPremiumUpsells from "./noPremiumUpsells";
import noPromotions from "./noPromotions";
import noTelemetry from "./noTelemetry";
import offlinePlayback from "./offlinePlayback";
import richPresence from "./richPresence";
import screenshotZoom from "./screenshotZoom";
import settings from "./settings";
import startOnClips from "./startOnClips";
import unlockSoundAlerts from "./unlockSoundAlerts";
import videoZoom from "./videoZoom";

export const plugins: readonly PluginDefinition[] = [
    settings,
    noAds,
    noPromotions,
    noTelemetry,
    noAutoUpdate,
    featureFlags,
    customCss,
    richPresence,
    unlockSoundAlerts,
    clipsOnly,
    offlinePlayback,
    arrowSeek,
    screenshotZoom,
    videoZoom,
    startOnClips,
    desktopGameDetect,
    noPremiumUpsells,
    devTools,
];
