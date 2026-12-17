/**
 * The package quality loop's four laws. The loop saw each pattern in three packages or more. Each law
 * reads the syntax tree of every code file, as the shape-rules laws do (`listed.ts`), and prints the fix. Each
 * has a ledger of the places when it came, one part a package, and that number only falls (`ledger.ts`).
 *
 * **Details**
 *
 * - `test-asserts:check`: a test narrows a `Result`, an `Exit` or an `Option` with an `effect/vitest` assert that
 *   names the expected value, never `assertTrue(Result.isSuccess(x))` and its kin, nor
 *   `expect(O.isSome(x)).toBe(true)`. Only test files are read. Its safe fix (`testAssertsRewrites`) writes an `Option`
 *   asserted `None` by hand as `assertNone(x)`, and `expect(G).toBe(true)` and `.toBe(false)` of a guard the assert does
 *   not narrow by hand as `assertTrue(G)` and `assertFalse(G)`, with the imports they change.
 * - `option-identity:check`: where the defaults law does not read (`defaultsReads`: the tooling packages and
 *   the app's CLI), an `Option` with a fallback is `O.getOrElse(x, () => y)`, never `O.match` whose `onSome`
 *   gives its value back. Everywhere else the defaults law reads, and counts both as a fallback: an `O.match` identity
 *   is a fallback. The kit's vendored components are read by neither: a registry writes them. Its safe fix
 *   (`optionIdentityRewrites`) writes each place it can prove is Effect's `O` and `identity` as `O.getOrElse`, and
 *   removes an import the rewrites leave unread.
 * - `literal-aliases:check`: a named set of words is a `LiteralKit` of `@beep/schema` and its type, never a type alias
 *   that is a union of string literals. An alias inside a `declare namespace` (a schema's encoded side) is not read.
 * - `test-bodies:check`: a test body that runs a generator is `Effect.fnUntraced(function* () { … })`, never an arrow
 *   that gives back `Effect.gen(…)`. Only test files are read. Its safe fix writes the arrow as `Effect.fnUntraced`
 *   where that runs the body as the arrow did (`testBodyRewrites`).
 *
 * What none of them reads is what the shapes laws leave out (`shapesLeftOut`), with the kit's hashed files.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import type { RewriteDraft } from "../Fix/Fix.schema.ts"
import { defaultsReads } from "./Defaults.check.ts"
import { shapesLeftOut } from "./Shapes.check.ts"
import { isTest } from "./internal/idiomsCode.ts"
import { ledgerShard } from "./internal/ledger.ts"
import type { ListedSource, ListedSpec } from "./internal/listed.ts"
import { listedLaw, listedSentence } from "./internal/listed.ts"
import {
  handNarrowings,
  identityMatches,
  literalUnionAliases,
  testBodyRewrites,
  thunkedGenerators
} from "./internal/loopLawsCode.ts"
import { optionIdentityRewrites } from "./internal/optionIdentityFix.ts"
import { testAssertsRewrites } from "./internal/testAssertsFix.ts"
import type { Node } from "./internal/tryCode.ts"
import { vendoredFolders } from "./internal/uiPackages.ts"

/**
 * What the hand-narrowed test law is.
 *
 * @category constants
 */
export const testAssertsSpec: ListedSpec = {
  check: "test-asserts:check",
  rule: "every test narrows a Result, an Exit or an Option with the assert that names the expected value",
  instead:
    "a test narrows a Result, an Exit or an Option by hand: write the assert of @effect/vitest/utils that names the value, assertSuccess(result, expected), assertFailure(result, expected), assertSome(option, expected), assertNone(option), assertExitSuccess(exit, expected) or assertExitFailure(exit, cause); where the value is not known beforehand, write yield* Effect.fromResult(result), yield* exit or yield* Effect.fromOption(option) in the test's Effect.fnUntraced body; for a schema's guard, assertTrue(S.is(X)(value))",
  ledger: O.some(ledgerShard("test-asserts")),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  readsEdit: isTest,
  offsets: dual(2, (program: Node, read: ListedSource): ReadonlyArray<number> =>
    isTest(read.file) ? handNarrowings(program) : A.empty()
  ),
  fix: dual(2, (program: Node, read: ListedSource): ReadonlyArray<RewriteDraft> =>
    isTest(read.file) ? testAssertsRewrites({ program, read }) : A.empty()
  ),
  exceptions: []
}

/**
 * What the identity-match law is.
 *
 * @category constants
 */
export const optionIdentitySpec: ListedSpec = {
  check: "option-identity:check",
  rule: "where the defaults law does not read (packages/tooling, apps/inventory/cli; never the kit's vendored components), every Option with a fallback is read with O.getOrElse, never O.match with an identity onSome",
  instead:
    "O.match whose onSome gives its value back is O.getOrElse: write O.getOrElse(option, () => fallback), or pipe(option, O.getOrElse(() => fallback)). Everywhere else the defaults law counts both as a fallback (SF-5)",
  ledger: O.some(ledgerShard("option-identity")),
  leftOut: [...shapesLeftOut, ...vendoredFolders],
  leavesHashedKit: true,
  readsEdit: (file) => !defaultsReads(file),
  offsets: dual(2, (program: Node, read: ListedSource): ReadonlyArray<number> =>
    defaultsReads(read.file) ? [] : identityMatches(program)
  ),
  fix: dual(2, (program: Node, read: ListedSource): ReadonlyArray<RewriteDraft> =>
    defaultsReads(read.file) ? A.empty() : optionIdentityRewrites(program, read)
  ),
  exceptions: []
}

/**
 * What the literal-alias law is.
 *
 * @category constants
 */
export const literalAliasesSpec: ListedSpec = {
  check: "literal-aliases:check",
  rule: "every named set of words is a LiteralKit, never a type alias that is a union of string literals",
  instead:
    'a type alias that is a union of string literals: make it a LiteralKit and take the type from it, const Outcome = LiteralKit(["Ready", "LeftOut"]); type Outcome = typeof Outcome.Type (import { LiteralKit } from "@beep/schema/LiteralKit")',
  ledger: O.some(ledgerShard("literal-aliases")),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: dual(2, (program: Node, _read: ListedSource): ReadonlyArray<number> => literalUnionAliases(program)),
  exceptions: []
}

/**
 * What the test-body law is.
 *
 * @category constants
 */
export const testBodiesSpec: ListedSpec = {
  check: "test-bodies:check",
  rule: "every test body that runs a generator is Effect.fnUntraced, never an arrow giving back Effect.gen",
  instead:
    "a test body is an arrow that gives back Effect.gen: write Effect.fnUntraced(function* () { … }), and for Effect.scoped(Effect.gen(…)) write Effect.fnUntraced(function* () { … }, Effect.scoped)",
  ledger: O.some(ledgerShard("test-bodies")),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  readsEdit: isTest,
  offsets: dual(2, (program: Node, read: ListedSource): ReadonlyArray<number> =>
    isTest(read.file) ? thunkedGenerators(program) : A.empty()
  ),
  fix: dual(2, (program: Node, read: ListedSource): ReadonlyArray<RewriteDraft> =>
    isTest(read.file) ? testBodyRewrites({ program, source: read.source }) : A.empty()
  ),
  exceptions: []
}

/**
 * `laws test-asserts`: what `testAssertsSpec` asks, over every test file git would commit.
 *
 * @category programs
 */
export const testAsserts = listedLaw(testAssertsSpec)

/**
 * `laws option-identity`: what `optionIdentitySpec` asks, over every code file git would commit.
 *
 * @category programs
 */
export const optionIdentity = listedLaw(optionIdentitySpec)

/**
 * `laws literal-aliases`: what `literalAliasesSpec` asks, over every code file git would commit.
 *
 * @category programs
 */
export const literalAliases = listedLaw(literalAliasesSpec)

/**
 * `laws test-bodies`: what `testBodiesSpec` asks, over every test file git would commit.
 *
 * @category programs
 */
export const testBodies = listedLaw(testBodiesSpec)

/**
 * The lines `laws test-asserts` prints.
 *
 * @category formatting
 */
export const testAssertsSentence = listedSentence(testAssertsSpec)

/**
 * The lines `laws option-identity` prints.
 *
 * @category formatting
 */
export const optionIdentitySentence = listedSentence(optionIdentitySpec)

/**
 * The lines `laws literal-aliases` prints.
 *
 * @category formatting
 */
export const literalAliasesSentence = listedSentence(literalAliasesSpec)

/**
 * The lines `laws test-bodies` prints.
 *
 * @category formatting
 */
export const testBodiesSentence = listedSentence(testBodiesSpec)
