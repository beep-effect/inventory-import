/**
 * Every package's generated tests in one process: the drift test of its written-out Encoded types
 * (`Encoded.check.ts`) and the examples of its doc blocks (`Examples.task.ts`). Git ignores them, and each package's
 * type-check, tests and build wait for the one turbo task that runs this, so none reads a file while it is written.
 *
 * **Details**
 *
 * What it refuses is what each of the two refuses, by the package, the file and the line, and both are always run: a
 * package that cannot be read, or a fence that cannot be made a test, stops no other package's files. The files written
 * are counted and not named, since a fresh checkout has them all to write.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { RepoError } from "../../Cli.errors.ts"
import type { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { out } from "../../Report.schema.ts"
import { ExamplesFinding, ExamplesRun } from "../Docs/Examples.schema.ts"
import { docsExamples, examplesSentence } from "../Docs/Examples.task.ts"
import { EncodedFinding, EncodedRun, encodedTests } from "./Encoded.check.ts"

/**
 * Writes every package's generated tests, or without `write` says which one is missing, stale or not needed.
 *
 * @category programs
 */
export const generatedTests = Effect.fn("GeneratedTests.run")(function* (run: {
  readonly write: boolean
}): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  const encoded = yield* encodedTests(EncodedRun.make({ write: run.write, only: O.none() }))
  const examples = yield* docsExamples(ExamplesRun.make({ write: run.write, only: O.none() }))
  const written =
    A.length(A.filter(encoded, EncodedFinding.guards.Wrote)) +
    A.length(A.filter(examples, ExamplesFinding.guards.Wrote))
  return [
    ...A.map(
      A.filter(encoded, (finding) => !EncodedFinding.guards.Wrote(finding)),
      EncodedFinding.encodedSentence
    ),
    ...A.map(
      A.filter(examples, (finding) => !ExamplesFinding.guards.Wrote(finding)),
      examplesSentence
    ),
    ...(run.write ? [out(`generated:write  ${written} files written or removed`)] : [])
  ]
})
