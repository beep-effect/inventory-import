import { assert } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import * as BeepFileSystem from "@beep/utils/FileSystem"
import { fileURLToPath } from "@beep/utils/NodeUrl"

import { $I } from "../src/internal/identity.ts"
import type { EngineOptionsInput } from "../src/internal/types.ts"
import { EngineOptions } from "../src/internal/types.ts"

class LegacyOracle extends S.Opaque<LegacyOracle, { readonly brand: unique symbol }>()(
  S.Struct({
    fragments: S.Array(S.Tuple([S.String, EngineOptions, S.Boolean, S.String, S.String])),
    matches: S.Array(
      S.Tuple([
        // literal-case: the oracle fixture's own group names, read as written from its file
        S.Literals(["compliance", "engine-repetition", "repeated-segments"]),
        S.String,
        S.String,
        EngineOptions,
        S.Boolean
      ])
    ),
    samples: S.Array(
      S.Tuple([
        // literal-case: the oracle fixture's own group names, read as written from its file
        S.Literals(["compliance-default", "compliance-options", "minimatch-property", "public-facade"]),
        S.String,
        S.String,
        EngineOptions,
        S.Boolean
      ])
    ),
    optimizer: S.Array(
      S.Tuple([
        EngineOptions,
        S.Array(S.String),
        S.Array(S.String),
        S.String.pipe(S.Array, S.Array),
        S.String.pipe(S.Array, S.Array),
        S.String.pipe(S.Array, S.Array),
        S.Array(
          S.Tuple([
            S.Array(S.String),
            S.Boolean,
            S.String.pipe(S.Array, S.OptionFromNullOr),
            S.String.pipe(S.Array, S.Array)
          ])
        )
      ])
    ),
    patterns: S.Array(S.String),
    regexps: S.Array(
      S.Tuple([
        S.String,
        EngineOptions,
        S.OptionFromNullOr(S.String),
        S.String,
        S.Boolean,
        S.Array(S.Tuple([S.String, S.Boolean]))
      ])
    )
  }).pipe(
    $I.annotate("LegacyOracle", {
      description: "Recorded minimatch 10.2.6 inputs, outcomes and compiled expressions."
    })
  )
) {}

const ReferenceJson = S.Unknown.pipe(
  S.Array,
  S.fromJsonString,
  $I.annotate("ReferenceJson", { description: "A fixture reference array encoded as JSON text." })
)

const decoder = new TextDecoder()

const readReference = Effect.fn("LegacyOracle.readReference")(function* (
  name: string
): Effect.fn.Return<ReadonlyArray<unknown>, PlatformError.PlatformError | S.SchemaError> {
  const bytes = yield* BeepFileSystem.readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)))
  return yield* S.decodeEffect(ReferenceJson)(decoder.decode(bytes))
})

/**
 * Preserves the package's minimatch 10 dialect without installing the vulnerable old oracle.
 *
 * **Details**
 *
 * The fixture provenance binds the independent upstream executable and the
 * original test inputs. Current minimatch remains the oracle where its public
 * behavior agrees with this package's older contract.
 *
 * **Example** (Inspect the retained matching cases)
 *
 * ```ts
 * import { legacyOracle } from "./legacyOracle.ts";
 *
 * console.log(legacyOracle.matches.length); // 2043
 * ```
 *
 * @category testing
 */
export const legacyOracle = Effect.runSync(
  Effect.gen(function* () {
    const recorded = yield* Effect.all(
      {
        fragments: Effect.forEach(
          ["minimatch-v10-fragments-1.json", "minimatch-v10-fragments-2.json", "minimatch-v10-fragments-3.json"],
          readReference,
          { concurrency: 1 }
        ).pipe(Effect.map(A.flatten)),
        samples: Effect.forEach(
          [
            "minimatch-v10-compliance-default.json",
            "minimatch-v10-compliance-options.json",
            "minimatch-v10-minimatch-property.json",
            "minimatch-v10-public-facade.json"
          ],
          readReference,
          { concurrency: 1 }
        ).pipe(Effect.map(A.flatten)),
        matches: readReference("minimatch-v10-matches.json"),
        optimizer: readReference("minimatch-v10-optimizer.json"),
        patterns: readReference("minimatch-v10-patterns.json"),
        regexps: readReference("minimatch-v10-regexp.json")
      },
      { concurrency: 1 }
    )
    return yield* S.decodeUnknownEffect(LegacyOracle)(recorded)
  })
)

const sameOptions = S.toEquivalence(EngineOptions)

type FragmentRow = (typeof legacyOracle.fragments)[number]

const fragmentsByPattern: HashMap.HashMap<string, ReadonlyArray<FragmentRow>> = A.reduce(
  legacyOracle.fragments,
  HashMap.empty<string, ReadonlyArray<FragmentRow>>(),
  (acc: HashMap.HashMap<string, ReadonlyArray<FragmentRow>>, row: FragmentRow) => {
    const next: ReadonlyArray<FragmentRow> = acc.pipe(
      HashMap.get(row[0]),
      O.match({
        onNone: (): ReadonlyArray<FragmentRow> => [row],
        onSome: (rows): ReadonlyArray<FragmentRow> => A.append(rows, row)
      })
    )
    return acc.pipe(HashMap.set(row[0], next))
  }
)

/**
 * Reconstructs an upstream fragment result from recorded literal or regular-expression data.
 *
 * **Example** (Match an empty repeated fragment)
 *
 * ```ts
 * import { legacyFragment } from "./legacyOracle.ts";
 *
 * import * as P from "effect/Predicate";
 *
 * const fragment = legacyFragment("*(a|)", { dot: false });
 * console.log(P.isString(fragment) ? fragment === "" : fragment.test("")); // true
 * ```
 *
 * @category testing
 */
export const legacyFragment: {
  (options?: EngineOptionsInput): (pattern: string) => string | RegExp
  (pattern: string, options?: EngineOptionsInput): string | RegExp
} = dual(
  (args) => P.isString(args[0]),
  (pattern: string, options?: EngineOptionsInput): string | RegExp => {
    const expectedOptions = O.match(O.fromUndefinedOr(options), {
      onNone: () => EngineOptions.make({}),
      onSome: (given) => EngineOptions.make(given)
    })
    const row = HashMap.get(fragmentsByPattern, pattern).pipe(
      O.flatMap((rows) => A.findFirst(rows, ([, recorded]) => sameOptions(recorded, expectedOptions))),
      O.getOrThrowWith(() => new Error(`Missing independent legacy fragment: ${pattern}`))
    )
    return Bool.match(row[2], {
      onTrue: () => new RegExp(row[3], row[4]),
      onFalse: () => row[3]
    })
  }
)

/**
 * Samples independently recorded inputs and outcomes from an original property-generator domain.
 *
 * **Example** (Draw a reproducible upstream reference case)
 *
 * ```ts
 * import { legacySamples } from "./legacyOracle.ts";
 * import * as Arbitrary from "effect/Arbitrary";
 * import * as Effect from "effect/Effect";
 *
 * const examples = Arbitrary.sampleEffect(legacySamples("compliance-default"), { count: 1, seed: 0 });
 * Effect.runPromise(examples).then((rows) => console.log(rows.length)); // 1
 * ```
 *
 * @category testing
 */
export const legacySamples = (suite: (typeof legacyOracle.samples)[number][0]) =>
  A.match(
    A.filter(legacyOracle.samples, ([name]) => name === suite),
    {
      onEmpty: () => assert.fail(`Missing independent legacy samples: ${suite}`),
      onNonEmpty: (rows) =>
        S.Finite.check(S.isInt(), S.isBetween({ minimum: 0, maximum: rows.length - 1 })).pipe(
          Arbitrary.schema,
          Arbitrary.map((index) =>
            A.get(rows, index).pipe(O.getOrThrowWith(() => new Error("Generated reference index was out of bounds")))
          )
        )
    }
  )
