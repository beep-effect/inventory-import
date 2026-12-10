/**
 * Property tests for the {@link BunExtension} schema codec.
 *
 * @packageDocumentation
 */

import { BunExtension } from "@beep/lockfiles/BunExtension"

import { roundTrips } from "./support/fcRuns.ts"

roundTrips("BunExtension", BunExtension)
