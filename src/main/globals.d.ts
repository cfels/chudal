import type { PatchHooks } from "./native";

declare global {
    var chudalMain:
        { plugin(name: string): PatchHooks | undefined } | undefined;
}
