/**
 * Vitest's JUnit report, read for the one thing its JSON report leaves out: the error of a describe block whose
 * `beforeAll` or `afterAll` failed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { flow } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { SuiteFailure } from "./Mutants.schema.ts"

// The reporter escapes `<`, `>`, `&` and both quotes in every attribute and every text it writes, so no printed line
// can end an element or an attribute early.
const testCase = /<testcase classname="([^"]*)" name="([^"]*)"[^>]*>([\s\S]*?)<\/testcase>/g
const failure = /<failure(?: message="([^"]*)")?(?: type="([^"]*)")?>/

/** Text as it was before the reporter escaped it; `&amp;` last, so an escaped entity stays the text it was. */
const unescaped = flow(
  Str.replaceAll("&lt;", "<"),
  Str.replaceAll("&gt;", ">"),
  Str.replaceAll("&quot;", '"'),
  Str.replaceAll("&apos;", "'"),
  Str.replaceAll("&amp;", "&")
)

/** What a group of a match holds, unescaped; empty where the report leaves the attribute out. */
const written = (held: string | undefined): string =>
  O.match(O.fromNullishOr(held), { onNone: () => "", onSome: unescaped })

/**
 * Every failure a JUnit report gives, each under the name the report has for it.
 *
 * **Details**
 *
 * A describe block goes by its own title, a file's own hook by none. A failed test is here too, under the titles of
 * its describe blocks and its own joined with ` > `: a reader looks for the describe blocks it knows from the JSON
 * report.
 *
 * **Example** (Reading the error of a set-up)
 *
 * ```ts
 * import { suiteFailures } from "./JUnit.rules.ts"
 *
 * const report = `<testcase classname="test/Shop.test.ts" name="selling" time="0.1">
 *   <failure message="" type="NotPermitted">
 *   </failure>
 * </testcase>`
 *
 * suiteFailures(report)[0]?.said // => "NotPermitted"
 * ```
 *
 * @category converting
 */
export const suiteFailures = (report: string): ReadonlyArray<SuiteFailure> =>
  A.filterMap(A.fromIterable(Str.matchAll(testCase)(report)), (match) =>
    O.match(Str.match(failure)(`${match[3]}`), {
      onNone: () => Result.failVoid,
      onSome: (error) => {
        const file = written(match[1])
        const name = written(match[2])
        return Result.succeed(
          SuiteFailure.make({
            file,
            suite: name === file ? O.none() : O.some(name),
            said: A.join(A.filter([written(error[2]), Str.trim(written(error[1]))], Str.isNonEmpty), ": ")
          })
        )
      }
    })
  )
