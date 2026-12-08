import type * as Monaco from "monaco-editor";

declare global {
    var chudalMonaco: typeof Monaco | undefined;
}
