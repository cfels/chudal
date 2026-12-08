import type { chudalNative } from "@shared/ipc";
import type { chudalApi } from "./api";

declare global {
    var chudalNative: chudalNative;
    var chudal: chudalApi;
    const chudal_VERSION: string;
}
