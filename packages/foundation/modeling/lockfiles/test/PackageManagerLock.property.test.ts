/**
 * Property tests for the {@link PackageManagerLock} schema codec.
 *
 * @packageDocumentation
 */

import { PackageManagerLock } from "@beep/lockfiles/PackageManagerLock"

import { roundTrips } from "./support/fcRuns.ts"

roundTrips("PackageManagerLock", PackageManagerLock)
