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

// The wire side named, so the OpenAPI document holds the shape once as a `FileProblem` component, referenced from
// every staging step. Annotation only.
const namedFileProblem = FileProblem.pipe(
  S.annotateEncoded({
    identifier: "FileProblem",
    description: "A file that cannot be staged, said for the person: what is wrong, and what to do about it"
  })
)

/**
 * The outcome of a staging step: what the step made, or what is wrong with the file. Answered with 200 either way,
 * so a problem in the file reaches the screen as data and never as a request error. The handler returns
 * `Result.succeed(made)` or `Result.fail(fileProblem.noRows({ fileName }))`; the endpoint's `error` keeps only what
 * is not the file (`Forbidden`, a missing upload). On the page, `Effect.flatMap(answer, Effect.fromResult)` turns the
 * problem into the call's failure, and `sayError` says it.
 *
 * @example
 * HttpApiEndpoint.post("beginUpload", "/uploads", { payload: UploadStart, success: StagingOutcome(UploadId), error: Forbidden })
 * // 200 {"_tag":"Failure","failure":{"_tag":"FileProblem","kind":"empty","fileName":"items.csv","problem":"...","todo":"..."}}
 */
export const StagingOutcome = <S extends S.Top>(success: S) =>
  S.Result(success, namedFileProblem).annotate({
    description: "What the staging step made, or what is wrong with the file (a FileProblem)"
  })
