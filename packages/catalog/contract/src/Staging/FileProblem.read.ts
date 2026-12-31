/**
 * What can be wrong with a file as a whole, so that it cannot be read or staged: one shape for the browser's reader
 * and for any server step that stages a file, so the screen says it the same way wherever it was found. The rule
 * this file protects: a problem in the person's file is data the screen shows (what is wrong, then what to do), never
 * a request error. A server step that stages a file answers 200 with a `StagingOutcome`, what it made or a
 * `FileProblem`; request errors stay for what is not the person's file (not signed in, not allowed, an upload that is
 * gone, the server broke).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { FileProblem } from "./values/FileProblem.value.ts"

/**
 * The outcome of a staging step: what the step made, or what is wrong with the file. Answered with 200 either way,
 * so a problem in the file reaches the screen as data and never as a request error. The handler returns
 * `Result.succeed(made)` or `Result.fail(fileProblem.noRows({ fileName, sheet }))`; the endpoint's `error` keeps only what
 * is not the file (`Forbidden`, a missing upload). On the page, `Effect.flatMap(answer, Effect.fromResult)` turns the
 * problem into the call's failure, and `sayError` says it.
 *
 * **Example** (Returning an empty upload as a file problem in the response)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import * as Result from "effect/Result"
 * import { StagingOutcome } from "@inventory/catalog-contract/Staging/FileProblem.read"
 * import { fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
 *
 * const codec = S.String.pipe(StagingOutcome, S.toCodecJson)
 * const problem = fileProblem.noRows({ fileName: "items.csv", sheet: O.none() })
 * const failure = Result.fail(problem)
 * const encoded = failure.pipe(S.encodeEffect(codec), Effect.runSync)
 * const read = Effect.runSync(S.decodeEffect(codec)(encoded))
 * const fileName = Result.match(read, { onSuccess: () => "", onFailure: (error) => error.fileName })
 * fileName // => "items.csv"
 * ```
 *
 * @category combinators
 */
export const StagingOutcome = <S extends S.Top>(success: S) =>
  S.Result(success, FileProblem).annotate({
    description: "What the staging step made, or what is wrong with the file (a FileProblem)"
  })
