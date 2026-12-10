import { describe } from "@effect/vitest"

import {
  CachingPackageManager,
  DefaultCacheDirectoryOptions,
  PackageManagerCache
} from "@beep/npm-spec/PackageManagerCache"

import { roundTrips } from "./support/fcRuns.ts"

describe("PackageManagerCache property floor", () => {
  roundTrips("CachingPackageManager", CachingPackageManager)
  roundTrips("DefaultCacheDirectoryOptions", DefaultCacheDirectoryOptions)
  roundTrips("PackageManagerCache.Manager", PackageManagerCache.Manager)
})
