/**
 * The mutants of a patch that teaches the prover something, as `beep mutants patches` reads them: a `mutants.json`
 * beside a patch's test, naming the installed package and
 * each wrong reading, one text replaced in one of its files; and what a run of them finds, one line each.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

const key = S.String.pipe(S.annotateKey({ description: "The mutant's key" }))
const file = S.String.pipe(S.annotateKey({ description: "The file it changes, from the installed package's folder" }))
const folder = S.String.pipe(S.annotateKey({ description: "The patch's test folder, from packages/patches" }))
const why = S.String.pipe(S.annotateKey({ description: "The wrong reading it makes, in words" }))
const count = S.Int.pipe(S.annotateKey({ description: "How many" }))

/**
 * One mutant of a patch, as its mutants.json lists it
 *
 * **Details**
 *
 * One wrong reading of a patch's model: one text replaced in one file of the installed package.
 *
 * @see {@link PatchMutantEntry.Encoded} for fields such as `key` and `file`
 * @category models
 */
export class PatchMutantEntry extends S.Class<PatchMutantEntry, { readonly brand: unique symbol }>(
  $I.id("PatchMutantEntry")
)(
  {
    key,
    file,
    old: S.String.pipe(S.annotateKey({ description: "The text replaced, found exactly once" })),
    new: S.String.pipe(S.annotateKey({ description: "What replaces it" })),
    why
  },
  { description: "One mutant of a patch, as its mutants.json lists it" }
) {}

export declare namespace PatchMutantEntry {
  /**
   * `PatchMutantEntry` as it is written.
   *
   * @see {@link PatchMutantEntry} for the schema that checks fields such as `key` and `file`
   * @category models
   */
  export interface Encoded {
    readonly key: string
    readonly file: string
    readonly old: string
    readonly new: string
    readonly why: string
  }
}

/**
 * The mutants beside one patch's test
 *
 * **Details**
 *
 * A patch's `mutants.json`: the installed package its mutants change, and the mutants.
 *
 * @see {@link PatchMutantsFile.Encoded} for the `package` and `mutants` fields
 * @category models
 */
export class PatchMutantsFile extends S.Class<PatchMutantsFile, { readonly brand: unique symbol }>(
  $I.id("PatchMutantsFile")
)(
  {
    package: S.String.pipe(S.annotateKey({ description: "The installed package, as node_modules names it" })),
    mutants: S.Array(PatchMutantEntry).pipe(S.annotateKey({ description: "Its mutants, in order" }))
  },
  { description: "The mutants beside one patch's test" }
) {}

export declare namespace PatchMutantsFile {
  /**
   * `PatchMutantsFile` as it is written.
   *
   * @see {@link PatchMutantsFile} for the schema that checks the `package` and `mutants` fields
   * @category models
   */
  export interface Encoded {
    readonly package: string
    readonly mutants: ReadonlyArray<PatchMutantEntry.Encoded>
  }
}

/**
 * A patch's mutant with its package and test folder
 *
 * **Details**
 *
 * One mutant to run: its entry, with the package it changes and the test folder that must notice it.
 *
 * @see {@link PatchMutant.Encoded} for fields such as `entry` and `package`
 * @category models
 */
export class PatchMutant extends S.Class<PatchMutant, { readonly brand: unique symbol }>($I.id("PatchMutant"))(
  {
    entry: PatchMutantEntry.pipe(S.annotateKey({ description: "The mutant as its file lists it" })),
    package: S.String.pipe(S.annotateKey({ description: "The installed package it changes" })),
    folder
  },
  { description: "A patch's mutant with its package and test folder" }
) {}

export declare namespace PatchMutant {
  /**
   * `PatchMutant` as it is written.
   *
   * @see {@link PatchMutant} for the schema that checks fields such as `entry` and `package`
   * @category models
   */
  export interface Encoded {
    readonly entry: PatchMutantEntry.Encoded
    readonly package: string
    readonly folder: string
  }
}

/**
 * The failed and passed tests of one run of a copy
 *
 * **Details**
 *
 * What vitest gave for one copy: how many tests failed and passed, or nothing (no report, a file that ran no test, a
 * run out of time).
 *
 * @see {@link PatchRunResult.Encoded} for the `failed` and `passed` fields
 * @category models
 */
export class PatchRunResult extends S.Class<PatchRunResult, { readonly brand: unique symbol }>($I.id("PatchRunResult"))(
  {
    failed: count,
    passed: count
  },
  { description: "The failed and passed tests of one run of a copy" }
) {}

export declare namespace PatchRunResult {
  /**
   * `PatchRunResult` as it is written.
   *
   * @see {@link PatchRunResult} for the schema that checks the `failed` and `passed` fields
   * @category models
   */
  export interface Encoded {
    readonly failed: number
    readonly passed: number
  }
}

/**
 * One line of a run of the patches' mutants
 *
 * **Details**
 *
 * What a run of the patches' mutants says, one line each, in the order it says them.
 *
 * @see {@link PatchMutantsFinding.Encoded} for the cases tagged `Listed` and `Unknown` among others
 * @see {@link PatchRunResult} for the result retained after a baseline failure
 * @category models
 */
export const PatchMutantsFinding = S.TaggedUnion({
  Listed: { key, folder, why },
  Unknown: { keys: S.Array(S.String).pipe(S.annotateKey({ description: "The keys asked for that no mutant has" })) },
  NoMutants: {},
  BaselineFailed: {
    folder,
    result: S.Option(PatchRunResult).pipe(S.annotateKey({ description: "What the unchanged copy gave, if anything" }))
  },
  BaselinePassed: { folder, passed: count },
  NotApplied: { key, file, times: count },
  NotCode: { key, file },
  NoResult: { key },
  LetThrough: { key, why },
  Held: { key, failed: count, total: count },
  Summary: { held: count, total: count }
}).pipe($I.annotate("PatchMutantsFinding", { description: "One line of a run of the patches' mutants" }))

export type PatchMutantsFinding = typeof PatchMutantsFinding.Type

export declare namespace PatchMutantsFinding {
  /**
   * `PatchMutantsFinding` as it is written.
   *
   * @see {@link PatchMutantsFinding} for the schema that checks the cases tagged `Listed` and `Unknown` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Listed"; readonly key: string; readonly folder: string; readonly why: string }
    | { readonly _tag: "Unknown"; readonly keys: ReadonlyArray<string> }
    | { readonly _tag: "NoMutants" }
    | {
        readonly _tag: "BaselineFailed"
        readonly folder: string
        readonly result: O.Option<PatchRunResult.Encoded>
      }
    | { readonly _tag: "BaselinePassed"; readonly folder: string; readonly passed: number }
    | { readonly _tag: "NotApplied"; readonly key: string; readonly file: string; readonly times: number }
    | { readonly _tag: "NotCode"; readonly key: string; readonly file: string }
    | { readonly _tag: "NoResult"; readonly key: string }
    | { readonly _tag: "LetThrough"; readonly key: string; readonly why: string }
    | { readonly _tag: "Held"; readonly key: string; readonly failed: number; readonly total: number }
    | { readonly _tag: "Summary"; readonly held: number; readonly total: number }
}
