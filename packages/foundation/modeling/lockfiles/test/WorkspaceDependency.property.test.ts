/**
 * Property tests for the {@link WorkspaceDependency} schema codec.
 *
 * @packageDocumentation
 */

import { WorkspaceDependency } from "@beep/lockfiles/WorkspaceDependency"

import { roundTrips } from "./support/fcRuns.ts"

roundTrips("WorkspaceDependency", WorkspaceDependency)
