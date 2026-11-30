/**
 * The mutants of a patch that teaches the prover something, as `beep mutants patches` reads them: a `mutants.json`
 * beside a patch's test (`packages/patches/test/<package>/<patch>/mutants.json`), naming the installed package and
 * each wrong reading, one text replaced in one of its files; and what a run of them finds, one line each.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { $RepoCliId } from "@beep/identity/packages"

const $I = $RepoCliId.create("commands/Mutants/PatchMutants.schema")

const key = S.String.pipe(S.annotateKey({ description: "The mutant's key" }))
const file = S.String.pipe(S.annotateKey({ description: "The file it changes, from the installed package's folder" }))
const folder = S.String.pipe(S.annotateKey({ description: "The patch's test folder, from packages/patches" }))
const why = S.String.pipe(S.annotateKey({ description: "The wrong reading it makes, in words" }))
const count = S.Int.pipe(S.annotateKey({ description: "How many" }))

/**
 * One wrong reading of a patch's model: one text replaced in one file of the installed package.
 *
 * @category schemas
 */
export class PatchMutantEntry extends S.Class<PatchMutantEntry, { readonly brand: unique symbol }>(
  $I`PatchMutantEntry`
)(
  {
    key,
    file,
    old: S.String.pipe(S.annotateKey({ description: "The text replaced, found exactly once" })),
    new: S.String.pipe(S.annotateKey({ description: "What replaces it" })),
    why
  },
  $I.annote("PatchMutantEntry", { description: "One mutant of a patch, as its mutants.json lists it" })
) {}

/** `PatchMutantEntry` as it is written. */
export declare namespace PatchMutantEntry {
  export interface Encoded {
    readonly key: string
    readonly file: string
    readonly old: string
    readonly new: string
    readonly why: string
  }
}

/**
 * A patch's `mutants.json`: the installed package its mutants change, and the mutants.
 *
 * @category schemas
 */
export class PatchMutantsFile extends S.Class<PatchMutantsFile, { readonly brand: unique symbol }>(
  $I`PatchMutantsFile`
)(
  {
    package: S.String.pipe(S.annotateKey({ description: "The installed package, as node_modules names it" })),
    mutants: S.Array(PatchMutantEntry).pipe(S.annotateKey({ description: "Its mutants, in order" }))
  },
  $I.annote("PatchMutantsFile", { description: "The mutants beside one patch's test" })
) {}

/** `PatchMutantsFile` as it is written. */
export declare namespace PatchMutantsFile {
  export interface Encoded {
    readonly package: string
    readonly mutants: ReadonlyArray<PatchMutantEntry.Encoded>
  }
}

/**
 * One mutant to run: its entry, with the package it changes and the test folder that must notice it.
 *
 * @category schemas
 */
export class PatchMutant extends S.Class<PatchMutant, { readonly brand: unique symbol }>($I`PatchMutant`)(
  {
    entry: PatchMutantEntry.pipe(S.annotateKey({ description: "The mutant as its file lists it" })),
    package: S.String.pipe(S.annotateKey({ description: "The installed package it changes" })),
    folder
  },
  $I.annote("PatchMutant", { description: "A patch's mutant with its package and test folder" })
) {}

/** `PatchMutant` as it is written. */
export declare namespace PatchMutant {
  export interface Encoded {
    readonly entry: PatchMutantEntry.Encoded
    readonly package: string
    readonly folder: string
  }
}

/**
 * What vitest gave for one copy: how many tests failed and passed, or nothing (no report, a file that ran no test, a
 * run out of time).
 *
 * @category schemas
 */
export class PatchRunResult extends S.Class<PatchRunResult, { readonly brand: unique symbol }>($I`PatchRunResult`)(
  {
    failed: count,
    passed: count
  },
  $I.annote("PatchRunResult", { description: "The failed and passed tests of one run of a copy" })
) {}

/** `PatchRunResult` as it is written. */
export declare namespace PatchRunResult {
  export interface Encoded {
    readonly failed: number
    readonly passed: number
  }
}

/**
 * What a run of the patches' mutants says, one line each, in the order it says them.
 *
 * @category schemas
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
}).pipe($I.annoteSchema("PatchMutantsFinding", { description: "One line of a run of the patches' mutants" }))

/** The decoded value of `PatchMutantsFinding`. */
export type PatchMutantsFinding = typeof PatchMutantsFinding.Type

/** `PatchMutantsFinding` as it is written. */
export declare namespace PatchMutantsFinding {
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
