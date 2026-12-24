/**
 * The stage C ceilings of every package with screens add up to at most 0: the exception was split between them and
 * swept to nothing, when every package but `@inventory/ui` lost its ceiling file. `@inventory/ui` keeps one at 0 for
 * its profile's drift check; this keeps any package from bringing a ceiling back.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { StrictCeiling } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"

/**
 * The sum the ceilings may not pass.
 *
 * @category constants
 */
export const cap = 0

/**
 * A package's ceiling, the sum, or the sum above the cap
 *
 * **Details**
 *
 * What `quality ceilings` finds: each package's ceiling, their sum, and the sum above the cap.
 *
 * @see {@link CeilingsFinding.Encoded} for the input alternatives including `Ceiling.Encoded` and `Sum.Encoded`
 * @category models
 */
export const CeilingsFinding = S.TaggedUnion({
  Ceiling: {
    where: S.String.pipe(S.annotateKey({ description: "The package's folder, from the root" })),
    ceiling: S.Int.pipe(S.annotateKey({ description: "Its recorded ceiling" }))
  },
  Sum: {
    sum: S.Int.pipe(S.annotateKey({ description: "The ceilings added up" })),
    cap: S.Int.pipe(S.annotateKey({ description: "The number the sum may not pass" }))
  },
  AboveCap: {
    sum: S.Int.pipe(S.annotateKey({ description: "The ceilings added up" })),
    cap: S.Int.pipe(S.annotateKey({ description: "The number the sum passed" }))
  }
}).pipe(
  $I.annotate("CeilingsFinding", { description: "A package's ceiling, the sum, or the sum above the cap" }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    ceilingsSentence: schema.match({
      Ceiling: ({ where, ceiling }) => out(`  ${where}: ${ceiling}`),
      Sum: ({ sum, cap: limit }) => out(`ceilings:check  sum ${sum}, cap ${limit}`),
      AboveCap: ({ sum, cap: limit }) =>
        err(`ceilings:check FAIL  the stage C ceilings add up to ${sum}, above ${limit}`)
    })
  }))
)

export type CeilingsFinding = typeof CeilingsFinding.Type
export declare namespace CeilingsFinding {
  /**
   * Narrows `CeilingsFinding` to records whose `_tag` is `"Ceiling"`.
   *
   * @category models
   */
  export type Ceiling = Extract<CeilingsFinding, { readonly _tag: "Ceiling" }>
  /**
   * The wire representation of the `Ceiling` case of `CeilingsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Ceiling {
    /**
     * The `Ceiling` case of `CeilingsFinding` in its serialized form, with `where`, `ceiling`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Ceiling"
      readonly where: string
      readonly ceiling: number
    }
  }
  /**
   * Narrows `CeilingsFinding` to records whose `_tag` is `"Sum"`.
   *
   * @category models
   */
  export type Sum = Extract<CeilingsFinding, { readonly _tag: "Sum" }>
  /**
   * The wire representation of the `Sum` case of `CeilingsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Sum {
    /**
     * The `Sum` case of `CeilingsFinding` in its serialized form, with `sum`, `cap`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Sum"
      readonly sum: number
      readonly cap: number
    }
  }
  /**
   * Narrows `CeilingsFinding` to records whose `_tag` is `"AboveCap"`.
   *
   * @category models
   */
  export type AboveCap = Extract<CeilingsFinding, { readonly _tag: "AboveCap" }>
  /**
   * The wire representation of the `AboveCap` case of `CeilingsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace AboveCap {
    /**
     * The `AboveCap` case of `CeilingsFinding` in its serialized form, with `sum`, `cap`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "AboveCap"
      readonly sum: number
      readonly cap: number
    }
  }
  /**
   * The encoded form accepted by the `CeilingsFinding` schema.
   *
   * @see {@link CeilingsFinding} for the schema that distinguishes the cases including `Ceiling.Encoded` and `Sum.Encoded`
   * @category models
   */
  export type Encoded = Ceiling.Encoded | Sum.Encoded | AboveCap.Encoded
}

/**
 * Reads every `strict-ceiling.json` under `apps` and `packages` (at most four folders deep) and reports each, their
 * sum, and whether the sum is above the cap.
 *
 * @category programs
 */
export const ceilings = Effect.fn("Ceilings.ceilings")(function* (): Effect.fn.Return<
  ReadonlyArray<CeilingsFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const readCeiling = repo.json(StrictCeiling)
  const walk: {
    (depth: number): (dir: string) => Effect.Effect<ReadonlyArray<string>, RepoError>
    (dir: string, depth: number): Effect.Effect<ReadonlyArray<string>, RepoError>
  } = dual(
    2,
    Effect.fn("Ceilings.walk")(function* (
      dir: string,
      depth: number
    ): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
      if (depth > 3) return A.empty<string>()
      const entries = yield* repo.entries(dir)
      const nested = yield* Effect.forEach(
        A.filter(
          entries,
          (entry) => entry.directory && entry.name !== "node_modules" && !Str.startsWith(".")(entry.name)
        ),
        Effect.fnUntraced(function* (entry): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
          const file = repo.join(entry.path, "strict-ceiling.json")
          const present = yield* repo.exists(file)
          const below = yield* walk(entry.path, depth + 1)
          return A.appendAll(present ? A.of(file) : A.empty<string>(), below)
        }),
        { concurrency: 1 }
      )
      return A.flatten(nested)
    })
  )
  const inApps = yield* walk(repo.join(repo.root, "apps"), 0)
  const inPackages = yield* walk(repo.join(repo.root, "packages"), 0)
  const found = A.appendAll(inApps, inPackages)
  const rows = yield* Effect.forEach(
    found,
    (file) =>
      readCeiling(file).pipe(
        Effect.map((ceiling) => ({ where: repo.relative(repo.dirname(file), repo.root), ceiling: ceiling.ceiling }))
      ),
    { concurrency: 1 }
  )
  const sum = Num.sumAll(A.map(rows, (row) => row.ceiling))
  const said = A.append<CeilingsFinding, CeilingsFinding>(
    A.map(rows, (row): CeilingsFinding =>
      CeilingsFinding.cases.Ceiling.make({ where: row.where, ceiling: row.ceiling })
    ),
    CeilingsFinding.cases.Sum.make({ sum, cap })
  )
  return sum > cap
    ? A.append<CeilingsFinding, CeilingsFinding>(said, CeilingsFinding.cases.AboveCap.make({ sum, cap }))
    : said
})
