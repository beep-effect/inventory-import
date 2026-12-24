/**
 * What `goals done <slug>` judges and finds: the goal a person names, and each thing that still keeps the goal from
 * complete on `main` (its status, an unchecked box of its Acceptance, a step of its plan, a pull request still open),
 * closed by one verdict line.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { $I } from "../../internal/identity.ts"

/**
 * A goal's folder name, with or without the goals folder before it
 *
 * **Details**
 *
 * A person names the goal by its slug or by its folder, a closing slash dropped; either reads as the slug, of
 * lower-case letters, digits and hyphens.
 *
 * @see {@link GoalSlug.Encoded} for the goal slug supplied as a string
 * @category models
 */
export const GoalSlug = S.String.pipe(
  S.decodeTo(S.String.check(S.isPattern(/^[a-z0-9][a-z0-9-]*$/)), {
    decode: SchemaGetter.transform((said: string) => Str.replace(/^goals\//, "")(Str.replace(/\/+$/, "")(said))),
    encode: SchemaGetter.passthrough()
  }),
  $I.annotate("GoalSlug", { description: "A goal's folder name, with or without the goals folder before it" })
)

export type GoalSlug = typeof GoalSlug.Type

export declare namespace GoalSlug {
  /**
   * A goal's folder name, with or without the goals folder before it
   *
   * @see {@link GoalSlug} for the schema that checks the goal slug supplied as a string
   * @category models
   */
  export type Encoded = string
}

const lineKey = S.Int.pipe(S.annotateKey({ description: "The line of the file, counted from 1" }))
const saidKey = S.String.pipe(S.annotateKey({ description: "What the tool said on its one line of failure" }))

/**
 * A thing left before a goal is complete on main, or the verdict on the goal
 *
 * **Details**
 *
 * `goals done` finds each thing left, in order, and closes the list with one verdict.
 *
 * @see {@link GoalDoneFinding.Encoded} for the cases tagged `FetchFailed` and `NotOnMain` among others
 * @category models
 */
export const GoalDoneFinding = S.TaggedUnion({
  FetchFailed: { said: saidKey },
  NotOnMain: {},
  NotDone: {
    status: S.String.pipe(S.annotateKey({ description: "The SPEC's status as written; empty when it has none" }))
  },
  Dropped: {},
  Unchecked: {
    line: lineKey,
    text: S.String.pipe(S.annotateKey({ description: "The unchecked line of the Acceptance section, trimmed" }))
  },
  NoPlan: {},
  StepOpen: {
    line: lineKey,
    step: S.String.pipe(S.annotateKey({ description: "The step's first cell, its number" })),
    status: S.String.pipe(S.annotateKey({ description: "What the step's status cell holds" }))
  },
  OpenPullRequest: {
    number: S.Int.pipe(S.annotateKey({ description: "The pull request's number" })),
    title: S.String.pipe(S.annotateKey({ description: "Its title" })),
    url: S.String.pipe(S.annotateKey({ description: "Its address" }))
  },
  EvidenceInvalid: { said: saidKey },
  GitHubUnreachable: { said: saidKey },
  Complete: {},
  NotComplete: {}
}).pipe(
  $I.annotate("GoalDoneFinding", {
    description: "A thing left before a goal is complete on main, or the verdict on the goal"
  })
)

export type GoalDoneFinding = typeof GoalDoneFinding.Type

export declare namespace GoalDoneFinding {
  /**
   * A thing left before a goal is complete on main, or the verdict on the goal
   *
   * @see {@link GoalDoneFinding} for the schema that checks the cases tagged `FetchFailed` and `NotOnMain` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "FetchFailed"; readonly said: string }
    | { readonly _tag: "NotOnMain" }
    | { readonly _tag: "NotDone"; readonly status: string }
    | { readonly _tag: "Dropped" }
    | { readonly _tag: "Unchecked"; readonly line: number; readonly text: string }
    | { readonly _tag: "NoPlan" }
    | { readonly _tag: "StepOpen"; readonly line: number; readonly step: string; readonly status: string }
    | { readonly _tag: "OpenPullRequest"; readonly number: number; readonly title: string; readonly url: string }
    | { readonly _tag: "EvidenceInvalid"; readonly said: string }
    | { readonly _tag: "GitHubUnreachable"; readonly said: string }
    | { readonly _tag: "Complete" }
    | { readonly _tag: "NotComplete" }
}
