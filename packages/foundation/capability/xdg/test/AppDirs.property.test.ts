/**
 * Every `AppDirs` schema round-trips through its encoded form.
 *
 * @packageDocumentation
 */

import { describe } from "@effect/vitest"

import {
  AppDirKind,
  AppDirOverrides,
  AppDirsError,
  AppDirsNamespaceError,
  AppDirsOptions,
  AppDirsOverrideError,
  ResolvedAppDirs
} from "@beep/xdg/AppDirs"

import { roundTrips } from "./support/roundTrips.ts"

describe("AppDirs schema laws", () => {
  roundTrips({ name: "AppDirKind", schema: AppDirKind })
  roundTrips({ name: "AppDirOverrides", schema: AppDirOverrides })
  roundTrips({ name: "AppDirsOptions", schema: AppDirsOptions })
  roundTrips({ name: "AppDirsNamespaceError", schema: AppDirsNamespaceError })
  roundTrips({ name: "AppDirsError", schema: AppDirsError })
  roundTrips({ name: "AppDirsOverrideError", schema: AppDirsOverrideError })
  roundTrips({ name: "ResolvedAppDirs", schema: ResolvedAppDirs })
})
