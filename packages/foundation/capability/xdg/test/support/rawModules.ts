/**
 * The package's own source modules and fixture files, read as text at build time.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

const sources: Readonly<Record<string, string>> = import.meta.glob<string>("../../src/**/*.ts", {
  eager: true,
  import: "default",
  query: "?raw"
})

const fixtures: Readonly<Record<string, string>> = import.meta.glob<string>("../fixtures/*.json", {
  eager: true,
  import: "default",
  query: "?raw"
})

/**
 * Every `src` module, keyed by its path below `src/` (`Xdg.ts`, `Absolute.ts`).
 *
 * @category constants
 */
export const sourceModules: Readonly<Record<string, string>> = R.fromEntries(
  A.map(R.toEntries(sources), ([key, text]) => [Str.replace("../../src/", "")(key), text] as const)
)

/**
 * The text of one fixture file under `test/fixtures/`, when it exists.
 *
 * @category getters
 */
export const fixtureText = (name: string): O.Option<string> => R.get(fixtures, `../fixtures/${name}`)
