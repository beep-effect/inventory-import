/**
 * Every `AppDirs` schema round-trips through its encoded form.
 *
 * @packageDocumentation
 */

import { describe } from "@effect/vitest"

import { roundTrips } from "@beep/schema-tests/RoundTrips"
import {
  AppDirKind,
  AppDirOverrides,
  AppDirsError,
  AppDirsNamespaceError,
  AppDirsOptions,
  AppDirsOverrideError,
  ResolvedAppDirs
} from "@beep/xdg/AppDirs"

describe("AppDirs schema laws", () => {
  roundTrips({ name: "AppDirKind", schema: AppDirKind })
  roundTrips({ name: "AppDirOverrides", schema: AppDirOverrides })
  roundTrips({ name: "AppDirsOptions", schema: AppDirsOptions })
  roundTrips({ name: "AppDirsNamespaceError", schema: AppDirsNamespaceError })
  roundTrips({ name: "AppDirsError", schema: AppDirsError })
  roundTrips({ name: "AppDirsOverrideError", schema: AppDirsOverrideError })
  roundTrips({ name: "ResolvedAppDirs", schema: ResolvedAppDirs })
})
