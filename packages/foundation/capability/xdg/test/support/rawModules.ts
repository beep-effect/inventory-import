/**
 * The package's own source modules and fixture files, read as text at build time.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

const sources: R.ReadonlyRecord<string, string> = import.meta.glob<string>("../../src/**/*.ts", {
  eager: true,
  import: "default",
  query: "?raw"
})

const fixtures: R.ReadonlyRecord<string, string> = import.meta.glob<string>("../fixtures/*.json", {
  eager: true,
  import: "default",
  query: "?raw"
})

/**
 * Every `src` module, keyed by its path below `src/` (`Xdg.ts`, `Absolute.ts`).
 *
 * @category constants
 */
export const sourceModules: R.ReadonlyRecord<string, string> = R.mapKeys(sources, Str.replace("../../src/", ""))

/**
 * The text of one fixture file, read by its name, when it exists.
 *
 * @category getters
 */
export const fixtureText = (name: string): O.Option<string> => R.get(fixtures, `../fixtures/${name}`)
