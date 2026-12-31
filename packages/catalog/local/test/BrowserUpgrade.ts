/**
 * Only a private copy of the app bundles this fixture, in the place of the migrations. The first statement must be rolled back on
 * failure or the repaired version will encounter the same duplicate on its first attempt.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import { migrations as current } from "../src/internal/migrations.ts"

const index = 'create index "privateUpgrade" on "privatePress"(draft, id)'

/**
 * Select a fixed future version by the dedicated test worker's name. No SQL comes from the page.
 *
 * @category constants
 */
export const migrations =
  self.name === "private-csv-rejected"
    ? [...current, [index, index]]
    : self.name === "private-csv-corrected"
      ? [...current, [index]]
      : self.name === "private-csv-prior"
        ? // What the version before had, so that the ordinary worker then upgrades what it saved.
          A.dropRight(current, 1)
        : current
