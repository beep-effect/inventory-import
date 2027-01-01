/**
 * Only a private copy of the app bundles this fixture, in the place of the migrations. Every worker of that copy then
 * keeps the database of the version before, so an app built from the checkout upgrades what it saved.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import { migrations as current } from "../src/internal/migrations.ts"

/**
 * What the version before had: every migration but the newest.
 *
 * @category constants
 */
export const migrations = A.dropRight(current, 1)
