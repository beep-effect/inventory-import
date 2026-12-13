/**
 * Disk-backed fixture corpus loader for the inert `.fixture` lockfile captures.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import * as FileSystem from "@beep/utils/FileSystem"
import * as NodeUrl from "@beep/utils/NodeUrl"

const FIXTURE_SUFFIX = ".fixture"
const LIVE_LOCKFILE_NAMES: ReadonlyArray<string> = ["bun.lock", "package-lock.json", "pnpm-lock.yaml", "yarn.lock"]
const FIXTURES_DIR = NodeUrl.fileURLToPath(new URL("../fixtures", import.meta.url))
const UTF8_DECODER = new TextDecoder()

const walkFiles = (input: { readonly dir: string; readonly prefix: string }): ReadonlyArray<string> => {
  const entries = Effect.runSync(FileSystem.readdirSync(input.dir, { withFileTypes: true }))
  return A.flatMap(entries, (entry) => {
    const relative = Str.isEmpty(input.prefix) ? entry.name : `${input.prefix}/${entry.name}`
    const fullPath = `${input.dir}/${entry.name}`
    return entry.isDirectory() ? walkFiles({ dir: fullPath, prefix: relative }) : [relative]
  })
}

const allFixtureFiles = walkFiles({ dir: FIXTURES_DIR, prefix: "" })

const readUtf8 = (relative: string): string =>
  UTF8_DECODER.decode(Effect.runSync(FileSystem.readFileSync(`${FIXTURES_DIR}/${relative}`)))

const logicalPathOf = (relative: string): string => Str.slice(0, relative.length - FIXTURE_SUFFIX.length)(relative)

const baseNameOf = (relative: string): string => A.lastNonEmpty(Str.split("/")(relative))

/**
 * Every stored capture, keyed by its logical (original) filename relative to the fixtures directory without the
 * `.fixture` suffix.
 *
 * @category constants
 */
export const corpus: Readonly<Record<string, string>> = R.fromEntries(
  A.map(
    A.filter(allFixtureFiles, Str.endsWith(FIXTURE_SUFFIX)),
    (relative) => [logicalPathOf(relative), readUtf8(relative)] as const
  )
)

/**
 * Read an inert historical capture verbatim for the lockfile parser.
 *
 * @category getters
 */
export const fixture = (relative: string): string =>
  O.getOrThrowWith(R.get(corpus, relative), () => new Error(`no stored fixture ${relative}${FIXTURE_SUFFIX}`))

/**
 * Logical lockfile filenames stored without the inert `.fixture` suffix — always empty when the corpus is healthy.
 *
 * @category constants
 */
export const unsuffixedCaptures: ReadonlyArray<string> = A.filter(allFixtureFiles, (relative) =>
  A.contains(LIVE_LOCKFILE_NAMES, baseNameOf(relative))
)
