import type { Patch } from "./plugin";

export const chunkMarker = (chunk: string): string =>
    `sourceMappingURL=${chunk}.js.map`;

export const nullComponentExport = (chunk: string): Patch => ({
    find: chunkMarker(chunk),
    replacement: {
        match: /export\{\i as (\w+)\}/,
        replace: "const __chudalNull=()=>null;export{__chudalNull as $1}",
    },
});
