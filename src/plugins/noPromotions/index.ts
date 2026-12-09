import { chunkMarker } from "@shared/chunkPatches";
import { definePlugin } from "@shared/plugin";

export default definePlugin({
  name: "NoPromotions",
  description:
    "Drops Medal's promotional campaigns: sponsored library cards, promo announcements, notifications and banners.",
  category: "Privacy",
  enabledByDefault: true,
  patches: [
    {
      find: /promotionalCtas:\i,dismissedCtas:\i,dismissCta:/,
      replacement: {
        match: /promotionalCtas:\i(?=,dismissedCtas:\i,dismissCta:)/,
        replace: "promotionalCtas:{}",
      },
    },
    {
      find: chunkMarker("renderer-LibraryClips"),
      replacement: {
        match: /sponsorCard:\i(?=[,}])/g,
        replace: "sponsorCard:null",
      },
    },
  ],
});
