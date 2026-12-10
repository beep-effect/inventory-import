/**
 * Property tests for the {@link PnpmCatalogs} and {@link PnpmExtension} schema codecs.
 *
 * @packageDocumentation
 */

import { PnpmCatalogs, PnpmExtension } from "@beep/lockfiles/PnpmExtension"

import { roundTrips } from "./support/fcRuns.ts"

roundTrips("PnpmCatalogs", PnpmCatalogs)
roundTrips("PnpmExtension", PnpmExtension)
