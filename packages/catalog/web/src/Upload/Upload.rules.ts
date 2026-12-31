/**
 * The upload screen reads its filename and progress bar from the state of the upload.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import * as UploadState from "./Upload.state.ts"
import { RowEstimate } from "./values/RowEstimate.value.ts"

class UploadProgress extends S.Opaque<UploadProgress, { readonly brand: unique symbol }>()(
  S.Struct({
    done: S.Int.pipe(
      S.annotateKey({ description: "Rows completed in the current step" }),
      S.withConstructorDefault(Effect.succeed(0))
    ),
    total: S.Option(S.Int).pipe(
      S.annotateKey({ description: "The total, while the reader knows it" }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("UploadProgress", {
      description: "Canonical progress for the upload's bar, including its indeterminate starting state"
    })
  )
) {}

/**
 * How far an upload is, for a bar: `done` of `total`, where `total` is None while nobody can know it. `done` never
 * passes `total`: a CSV's estimate is raised to the rows already read, and saved rows are capped at the file's rows.
 *
 * **Example** (Raising an estimate to the rows already read)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { progressOf } from "@inventory/catalog-web/Upload/Upload.rules"
 * import * as UploadState from "@inventory/catalog-web/Upload/Upload.state"
 * import { RowEstimate } from "@inventory/catalog-web/Upload/values/RowEstimate.value"
 *
 * const state = UploadState.State.cases.Reading.make({
 *   fileName: "items.csv", rowsRead: 52000, rows: RowEstimate.cases.About.make({ n: 50000 })
 * })
 * O.getOrNull(progressOf({ state }).total)
 * // => 52000
 * ```
 *
 * @category getters
 */
export const progressOf = (input: { readonly state: UploadState.State }): UploadProgress =>
  UploadState.State.matchOrElse(
    input.state,
    {
      Reading: (state) =>
        UploadProgress.make({
          done: Math.max(0, state.rowsRead),
          total: RowEstimate.match(state.rows, {
            Unknown: () => O.none(),
            About: ({ n }) => O.some(Math.max(n, state.rowsRead, 0)),
            Counted: ({ n }) => O.some(Math.max(n, state.rowsRead, 0))
          })
        }),
      Saving: (state) => {
        const saved = Math.max(0, state.rowsSaved)
        return UploadProgress.make({ done: Math.min(saved, state.rows), total: O.some(state.rows) })
      },
      Preparing: (state) => UploadProgress.make({ done: state.rows, total: O.some(state.rows) })
    },
    () => UploadProgress.make({})
  )

/**
 * The file an upload is of, as its state names it; none while nothing is chosen.
 *
 * **Example** (Finding the refused file)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
 * import { fileNameOf } from "@inventory/catalog-web/Upload/Upload.rules"
 * import * as UploadState from "@inventory/catalog-web/Upload/Upload.state"
 *
 * const problem = fileProblem.emptyFile({ fileName: "items_messy.csv" })
 * fileNameOf(UploadState.State.cases.Refused.make({ problem, workbook: O.none() }))
 * // => "items_messy.csv"
 * ```
 *
 * @category getters
 */
export const fileNameOf: (state: UploadState.State) => string = UploadState.State.match({
  Idle: () => "",
  Refused: (state) => state.problem.fileName,
  Reading: (state) => state.fileName,
  Saving: (state) => state.fileName,
  Preparing: (state) => state.fileName,
  Cancelling: (state) => state.fileName,
  Outdated: (state) => state.fileName,
  Failed: (state) => state.fileName
})
