/**
 * Property tests for the {@link ConfigDependencyLock} schema codec.
 *
 * @packageDocumentation
 */

import { ConfigDependencyLock } from "@beep/lockfiles/ConfigDependencyLock"

import { roundTrips } from "./support/fcRuns.ts"

roundTrips("ConfigDependencyLock", ConfigDependencyLock)
