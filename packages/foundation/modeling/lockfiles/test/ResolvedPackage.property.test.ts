/**
 * Property tests for the {@link ResolvedPackage} schema codec.
 *
 * @packageDocumentation
 */

import { ResolvedPackage } from "@beep/lockfiles/ResolvedPackage"

import { roundTrips } from "./support/fcRuns.ts"

roundTrips("ResolvedPackage", ResolvedPackage)
