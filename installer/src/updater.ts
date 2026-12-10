import {
  maybeUpdate as sharedMaybeUpdate,
  type UpdateOutcome,
} from "@shared/updater";
import type { InstallLocations } from "./locations";

export {
  MOD_VERSION,
  compareVersions,
  installedVersion,
  checkForUpdate,
} from "@shared/updater";
export type { RemoteBuild, UpdateCheck, UpdateOutcome } from "@shared/updater";

/** Installer-flavoured wrapper around the shared updater. */
export const maybeUpdate = (
  locations: InstallLocations,
  _data: string,
  log: (line: string) => void = () => undefined,
  options: { readonly force?: boolean } = {},
): Promise<UpdateOutcome> =>
  sharedMaybeUpdate(
    { data: locations.data, payload: locations.payload },
    log,
    options,
  );
