/**
 * Property tests for the {@link LockfileIntegrity} and {@link WorkspaceManifest} schema codecs.
 *
 * @packageDocumentation
 */

import { LockfileIntegrity, WorkspaceManifest } from "@beep/lockfiles/LockfileIntegrity"

import { roundTrips } from "./support/fcRuns.ts"

roundTrips("LockfileIntegrity", LockfileIntegrity)
roundTrips("WorkspaceManifest", WorkspaceManifest)
