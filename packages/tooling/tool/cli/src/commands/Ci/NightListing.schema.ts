/**
 * What the steps of one night's relevance report hand each other, as schemas: the window the first step listed, with
 * its pull requests and runs, under the workflow run and the window asked for, and whether the report was printed.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { CensusSpan, WorkflowRun, count } from "./Census.schema.ts"
import { PullRequestRead } from "./CensusPulls.schema.ts"

/**
 * The night and the window a kept listing is for
 *
 * **Details**
 *
 * The workflow run whose steps share the listing, and the window as it was asked for: its ends are null when not given,
 * so the steps of one night ask for the same window however late each one starts.
 *
 * @see {@link NightAsk.Encoded} for fields such as `run` and `repository`
 * @category models
 */
export class NightAsk extends S.Opaque<NightAsk, { readonly brand: unique symbol }>()(
  S.Struct({
    run: S.NonEmptyString.pipe(S.annotateKey({ description: "The id of the workflow run whose steps share it" })),
    repository: S.String.pipe(S.annotateKey({ description: "The repository, <owner>/<name>" })),
    since: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "The window's first instant as asked for; null when not given" }),
      S.OptionFromNullOr
    ),
    until: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "The window's last instant as asked for; null when not given" }),
      S.OptionFromNullOr
    ),
    lookback: count("How many days before the window the runs are listed from")
  }).pipe($I.annotate("NightAsk", { description: "The night and the window a kept listing is for" }))
) {
  static readonly equivalence = S.toEquivalence(NightAsk)
}

export declare namespace NightAsk {
  /**
   * `NightAsk` on the wire.
   *
   * @see {@link NightAsk} for the schema that checks fields such as `run` and `repository`
   * @category models
   */
  export interface Encoded {
    readonly run: string
    readonly repository: string
    readonly since: string | null
    readonly until: string | null
    readonly lookback: number
  }
}

/**
 * The window one night's steps report on, listed once
 *
 * **Details**
 *
 * The window the first step fixed, the pull requests updated since shortly before it began and the runs listed for
 * them. `printed` is true once a step printed the report, so the steps after it end at once.
 *
 * @see {@link NightListing.Encoded} for fields such as `ask` and `span`
 * @see {@link NightAsk} for the night and window it is kept for
 * @category models
 */
export class NightListing extends S.Opaque<NightListing, { readonly brand: unique symbol }>()(
  S.Struct({
    ask: NightAsk,
    span: CensusSpan,
    pulls: S.Array(PullRequestRead).pipe(
      S.annotateKey({ description: "The pull requests updated since shortly before the window began" })
    ),
    runs: S.Array(WorkflowRun).pipe(S.annotateKey({ description: "Every run the listing gave" })),
    pushed: S.Array(S.String).pipe(
      S.annotateKey({ description: "The commit of every push run on main, those not ended when it was listed too" })
    ),
    printed: S.Boolean.pipe(
      S.annotateKey({ description: "Whether a step of the night printed the report" }),
      S.withConstructorDefault(Effect.succeed(false))
    )
  }).pipe($I.annotate("NightListing", { description: "The window one night's steps report on, listed once" }))
) {
  static readonly FromJson = S.fromJsonString(NightListing).pipe(
    withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec), encodeEffect: S.encodeEffect(codec) }))
  )
}

export declare namespace NightListing {
  /**
   * `NightListing` on the wire.
   *
   * @see {@link NightListing} for the schema that checks fields such as `ask` and `span`
   * @category models
   */
  export interface Encoded {
    readonly ask: NightAsk.Encoded
    readonly span: CensusSpan.Encoded
    readonly pulls: ReadonlyArray<PullRequestRead.Encoded>
    readonly runs: ReadonlyArray<WorkflowRun.Encoded>
    readonly pushed: ReadonlyArray<string>
    readonly printed: boolean
  }
}
