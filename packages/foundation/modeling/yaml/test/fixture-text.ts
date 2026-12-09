/**
 * Checked-in fixtures and package sources as text, read once from their bytes
 * (no newline normalization), so a suite compares positions with the file as
 * it is on disk.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { entriesIn, readText } from "./support/rawText.ts"

const fixtureFolders = ["explicit-key", "multi-doc", "comment-fidelity"]

const fixtures: Record<string, string> = R.fromEntries(
  A.flatMap(fixtureFolders, (folder) =>
    A.map(
      A.filter(entriesIn(`test/fixtures/${folder}`), (entry) => !entry.folder && Str.endsWith(".yaml")(entry.name)),
      (entry) => [`./fixtures/${folder}/${entry.name}`, readText(`test/fixtures/${folder}/${entry.name}`)] as const
    )
  )
)

const sourcePaths = [
  "YamlLint.ts",
  "YamlLintRule.schema.ts",
  ...A.map(
    A.filter(entriesIn("src/internal/rules"), (entry) => !entry.folder && Str.endsWith(".ts")(entry.name)),
    (entry) => `internal/rules/${entry.name}`
  )
]

const sources: Record<string, string> = R.fromEntries(
  A.map(sourcePaths, (path) => [`../src/${path}`, readText(`src/${path}`)] as const)
)

/**
 * The raw text of a checked-in fixture, addressed relative to `test/fixtures/`
 * (for example `"multi-doc/pnpm-lock-shape.yaml"`).
 */
export const fixtureText = (relative: string): string => O.getOrThrow(R.get(fixtures, `./fixtures/${relative}`))

/**
 * The raw text of a package source module, addressed relative to `src/`
 * (for example `"YamlLint.ts"` or `"internal/rules/truthy.ts"`).
 */
export const sourceText = (relative: string): string => O.getOrThrow(R.get(sources, `../src/${relative}`))

/** Every `.ts` module under `src/internal/rules/`, as `internal/rules/<file>` paths. */
export const ruleSourcePaths: ReadonlyArray<string> = A.map(
  A.filter(R.keys(sources), Str.startsWith("../src/internal/rules/")),
  Str.slice("../src/".length)
)
