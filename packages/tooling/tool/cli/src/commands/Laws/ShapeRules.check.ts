/**
 * The shape rules R1 to R6, each held by a law (`listed.ts`). Their ledgers were emptied and deleted once
 * every place was fixed, so each refuses every place outside a named exception:
 *
 * **Details**
 *
 * - `service-shape:check` (R1): a service's shape is a named `XShape` interface, and its layer names each member,
 *   `const member: XShape["member"] = …`, ending `return X.of({ member, … })`.
 * - `fn-return:check` (R2): every `Effect.fn` and `Effect.fnUntraced` generator states `Effect.fn.Return<A, E, R>`.
 * - `dual:check` (R3, beside the older reader in `Shapes.check.ts`): a generator given a name, of two values or more,
 *   is `dual`, whatever its values are called. Widened: a plain function given a name at module scope, of two
 *   values or more, is `dual` too, but a React hook; that reader's ledger was emptied and deleted too, so it refuses
 *   every place. Widened again to class statics: a static method, or a static field holding a function, of a class at
 *   module scope.
 * - `schema-types:check` (R4, R5): an exported schema exports its types under its own name, and no code writes
 *   `typeof X.Type` or `typeof X.Encoded` but R4's own line.
 * - `opaque-structs:check` (R6): no named struct schema; each is an `S.Opaque` class.
 *
 * What none reads is what the shapes laws leave out (`shapesLeftOut`), the kit's hashed files among it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import { shapesLeftOut } from "./Shapes.check.ts"
import { isTest } from "./internal/idiomsCode.ts"
import type { ListedException, ListedSource, ListedSpec } from "./internal/listed.ts"
import { listedLaw, listedSentence } from "./internal/listed.ts"
import {
  clearSecretFields,
  generatorsNotDual,
  generatorsUntyped,
  generatorsWrapped,
  htmlViewHelperOffsets,
  innerNotDual,
  namedStructs,
  plainHelpersNotDual,
  schemaTypesBroken,
  servicesUnshaped,
  staticsNotDual,
  typesNotDual
} from "./internal/shapesCode.ts"
import type { Node } from "./internal/tryCode.ts"

/**
 * R1's exceptions: a layer whose service is a value it does not make, so `X.of({ member, … })` has nothing to name.
 * Adding one is the repository owner's decision.
 *
 * @category constants
 */
export const serviceShapeExceptions: ReadonlyArray<ListedException> = [
  {
    file: "packages/drivers/d1/src/D1.service.ts",
    places: 1,
    reason: "the layer passes the platform's D1 binding through; rebuilding it with X.of would lose each method's this"
  },
  {
    file: "packages/drivers/d1/src/D1.test-layer.ts",
    places: 1,
    reason: "the twin passes a D1 binding through; rebuilding it with X.of would lose each method's this"
  },
  {
    file: "packages/client/test/Counting.fixture.ts",
    places: 2,
    reason: "the Judged and Signed layers build RpcMiddleware services, whose value is a function with no members"
  },
  {
    file: "packages/access/host/src/SessionIdentity.adapter.ts",
    places: 1,
    reason: "the layer builds the Identity HTTP middleware, whose value is a function with no members"
  },
  {
    file: "packages/access/host/src/AccessTest.test-layer.ts",
    places: 1,
    reason: "the twin builds the Identity HTTP middleware, whose value is a function with no members"
  },
  {
    file: "packages/usage/domain/test/session.ts",
    places: 1,
    reason: "the twin builds the Session RpcMiddleware, whose value is a function with no members"
  },
  {
    file: "packages/catalog/domain/test/session.ts",
    places: 2,
    reason: "the two twins build the Session RpcMiddleware, whose value is a function with no members"
  },
  {
    file: "packages/usage/domain/test/inProcess.ts",
    places: 1,
    reason: "the twin builds the Session RpcMiddleware, whose value is a function with no members"
  },
  {
    file: "packages/access/web/test/People/People.test.ts",
    places: 1,
    reason: "the twin builds the Session RpcMiddleware, whose value is a function with no members"
  },
  {
    file: "apps/model/src/Session.layer.ts",
    places: 1,
    reason: "the layer builds the Session RpcMiddleware, whose value is a function with no members"
  },
  {
    file: "apps/inventory/src/server/SameOrigin.layer.ts",
    places: 1,
    reason: "the layer builds the SameOrigin HTTP middleware, whose value is a function with no members"
  },
  {
    file: "apps/inventory/src/server/Telemetry.layer.ts",
    places: 1,
    reason: "the layer provides Collector, a Context.Reference whose value is an Option of an exporter function"
  },
  {
    file: "apps/inventory/test/web/Telemetry/traceContext.test.ts",
    places: 1,
    reason:
      "the test client is HttpClient.make's value; rebuilding it with X.of would drop the prototype methods get() uses"
  },
  {
    file: "packages/infra/src/InfraStage.service.ts",
    places: 1,
    reason:
      "the service's value is the stage's plan, a tagged union of five plan classes, which no interface can extend"
  },
  {
    file: "packages/infra/src/InventoryLocal.stack.ts",
    places: 1,
    reason: "the layer provides Alchemy's State, whose value is an Effect of the store, not a record of members"
  }
]

/** A patch test's aggregate, which the patch's own test reads as source. */
const patchTest: {
  (places: number): (path: string) => ListedException
  (path: string, places: number): ListedException
} = dual(2, (path: string, places: number): ListedException => ({
  file: `packages/patches/test/alchemy-symbolic/${path}`,
  places,
  reason: "the patch's test reads this file as source and proves what a plain struct does"
}))

/**
 * R6's exceptions: a struct that cannot be an Opaque class without changing what the code does. Adding one is
 * the repository owner's decision.
 *
 * @category constants
 */
export const opaqueStructsExceptions: ReadonlyArray<ListedException> = [
  patchTest("03-a-schemas-own-guards/Exact.aggregate.ts", 1),
  patchTest("03-a-schemas-own-guards/Unread.aggregate.ts", 1),
  patchTest("05-a-structs-defaults/Clocked.aggregate.ts", 1),
  patchTest("05-a-structs-defaults/Listed.aggregate.ts", 1),
  patchTest("05-a-structs-defaults/Meter.aggregate.ts", 3),
  // The per-press structs of the review region, carried from ReviewRegion.schema.ts (11 places) when it split into a
  // file for each shape.
  ...A.map(
    [
      ["Draft/values/CellMark.value.ts", 2],
      ["Draft/values/Counts.value.ts", 1],
      ["Draft/values/Entry.value.ts", 4],
      ["Draft/values/FixGroup.value.ts", 1],
      ["Draft/values/ReviewState.value.ts", 1],
      ["Draft/values/UndoStep.value.ts", 1],
      ["Draft/values/Variant.value.ts", 1]
    ] as const,
    ([path, places]): ListedException => ({
      file: `packages/review/src/${path}`,
      places,
      reason:
        "the per-press structs stay plain: make copies its input, and the grid redraws a row only when it is a new object"
    })
  )
]

/**
 * R2's exceptions: a generator whose source text a lock stores, so stating its return type would change a proved
 * rule. Adding one is the repository owner's decision.
 *
 * @category constants
 */
export const fnReturnExceptions: ReadonlyArray<ListedException> = [
  {
    file: "packages/usage/domain/src/Allowance/Allowance.transition.ts",
    places: 3,
    reason: "test/Usage.lock.json stores the three rules' source text, so a stated return type changes a proved rule"
  },
  {
    file: "packages/catalog/domain/src/Import/Import.transition.ts",
    places: 3,
    reason: "test/Catalog.lock.json stores the three rules' source text, so a stated return type changes a proved rule"
  },
  {
    file: "packages/catalog/domain/src/Review/Deciding.transition.ts",
    places: 1,
    reason: "test/Catalog.lock.json stores the one rule's source text, so a stated return type changes a proved rule"
  },
  {
    file: "packages/catalog/domain/src/Review/DecidingGroup.transition.ts",
    places: 1,
    reason: "test/Catalog.lock.json stores the one rule's source text, so a stated return type changes a proved rule"
  },
  {
    file: "packages/catalog/domain/src/Review/Undoing.transition.ts",
    places: 3,
    reason: "test/Catalog.lock.json stores the three rules' source text, so a stated return type changes a proved rule"
  },
  {
    file: "packages/catalog/domain/src/Review/UndoingGroup.transition.ts",
    places: 2,
    reason: "test/Catalog.lock.json stores the two rules' source text, so a stated return type changes a proved rule"
  }
]

/**
 * What the service-shape law is (R1).
 *
 * @category constants
 */
export const serviceShapeSpec: ListedSpec = {
  check: "service-shape:check",
  rule: "every service's shape is a named XShape interface, and its layers, its member-building helpers and every endpoint group name each member",
  instead:
    'a service whose shape is not a named interface, or a layer that does not name its members: declare export interface XShape { … } beside the service and write Context.Service<X, XShape>(); in the layer write each member as const member: XShape["member"] = …, then return X.of({ member, … }) with shorthand only (Layer.sync(X, () => { … }) for a layer of plain values). A helper returning XShape or a Pick of it names its members the same way and ends return { member, … }; an endpoint group (const xEndpoints = Effect.gen(…), or the object handed to handleAll) writes each endpoint as const name = Effect.fn("group.name")(…) and returns { name, … } in shorthand',
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: dual(2, (program: Node, _read: ListedSource): ReadonlyArray<number> => servicesUnshaped(program)),
  exceptions: serviceShapeExceptions
}

/**
 * What the generator return-type law is (R2).
 *
 * @category constants
 */
export const fnReturnSpec: ListedSpec = {
  check: "fn-return:check",
  rule: "every Effect.fn and Effect.fnUntraced generator states Effect.fn.Return<A, E, R>",
  instead:
    "a generator with no stated return type: write function* (…): Effect.fn.Return<A, E, R> { … }, with what it returns, its failure and what it needs",
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: dual(2, (program: Node, _read: ListedSource): ReadonlyArray<number> => generatorsUntyped(program)),
  exceptions: fnReturnExceptions
}

/**
 * R2's other half (a standing rule: functions returning effect generators always use Effect.fn or
 * Effect.fnUntraced): a plain function that returns `Effect.gen(…)` is a generator written the long way round, and
 * the half above never reads it, so a wrapped generator without a stated return type could pass.
 *
 * @category constants
 */
export const fnGenSpec: ListedSpec = {
  check: "fn-return:check",
  rule: "every function that returns an Effect generator is written Effect.fn or Effect.fnUntraced",
  instead:
    'a function returning Effect.gen(function* …): write Effect.fn("name")(function* (…): Effect.fn.Return<A, E, R> { … }) for a named step, or Effect.fnUntraced(function* (…): Effect.fn.Return<A, E, R> { … }) for a callback or a loop; a .pipe(…) after the gen goes after the generator, as Effect.fn\'s own pipeables or on the call',
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: dual(2, (program: Node, _read: ListedSource): ReadonlyArray<number> => generatorsWrapped(program)),
  exceptions: []
}

/**
 * What R3 adds to the dual law: a named generator of two values or more, whatever its values are called.
 *
 * @category constants
 */
export const dualGeneratorsSpec: ListedSpec = {
  check: "dual:check",
  rule: "every named Effect.fn and Effect.fnUntraced of two values or more is dual, its subject first",
  instead:
    'a named generator of two values or more that is not dual: put the value it acts on first, write its two signatures on the const, and wrap it: const f: { (b: B): (self: A) => Effect<…>; (self: A, b: B): Effect<…> } = dual(2, Effect.fn("f")(function* (self: A, b: B): Effect.fn.Return<…> { … })); an optional or rest value becomes one options value',
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: dual(2, (program: Node, _read: ListedSource): ReadonlyArray<number> => generatorsNotDual(program)),
  exceptions: []
}

/**
 * What "dual, widened" adds to the dual law: a plain function given a name at module scope, of two values or more,
 * whatever its values are called, but a React hook; its ledger was emptied and deleted. "Dual covers class statics"
 * adds a class's static method, or static field holding a function, of two values or more, on a class at module
 * scope. "Dual covers every function but a hook" adds a function type we declare with one signature (a member, an
 * alias, a typed `const`), a function declared inside another, an own object's member and a class's instance member;
 * a callback handed to a call stays free.
 *
 * **Details**
 *
 * decision: 2026-11-29-dual-every-named-helper
 * decision: 2026-11-30-dual-covers-class-statics
 * decision: 2026-11-30-dual-covers-every-function-but-a-hook
 *
 * @category constants
 */
export const dualPlainSpec: ListedSpec = {
  check: "dual:check",
  rule: "every function of two values or more that is not a callback handed to a call, and every function type we declare of two values or more, is dual, its subject first, but a React hook",
  instead:
    "a named function of two values or more that is not dual: put the value it acts on first, write its two signatures on the const, and wrap it: const f: { (b: B): (self: A) => C; (self: A, b: B): C } = dual(2, (self: A, b: B): C => …); a class's static the same, as a typed field: static readonly f: { (self: A, b: B): C; (b: B): (self: A) => C } = dual(2, (self: A, b: B): C => …); a function type we declare (an interface's or a type literal's member, a type alias, a typed const) is written as its two signatures, { (b: B): (self: A) => C; (self: A, b: B): C }, so what implements it is dual(…); a function declared inside another, an object's member and a class's instance member the same as a const; one whose order a library sets (a fake Storage's setItem, a stand-in for history.pushState) is given that library's type instead (satisfies Pick<Storage, \"setItem\">, const go: History[\"pushState\"]); an optional or rest value becomes one options value",
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: dual(2, (program: Node, _read: ListedSource): ReadonlyArray<number> => {
    const views = htmlViewHelperOffsets(program)
    return A.filter(
      A.dedupe([
        ...plainHelpersNotDual(program),
        ...staticsNotDual(program),
        ...typesNotDual(program),
        ...innerNotDual(program)
      ]),
      (offset) => !A.contains(views, offset)
    )
  }),
  exceptions: []
}

/**
 * What the schema-types law is (R4, R5).
 *
 * @category constants
 */
export const schemaTypesSpec: ListedSpec = {
  check: "schema-types:check",
  rule: "every exported schema exports its types under its own name, and no code writes typeof X.Type or typeof X.Encoded",
  instead:
    "a schema without its types, or a typeof X.Type or typeof X.Encoded: beside a non-class schema write export type X = typeof X.Type and export declare namespace X { export type Encoded = <written out> }; beside a class write export declare namespace X { export interface Encoded { … } }; where code names a schema's type write X, X.Encoded or a case's X.Case",
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: dual(2, (program: Node, _read: ListedSource): ReadonlyArray<number> => schemaTypesBroken(program)),
  exceptions: []
}

/**
 * SF-2's sensitive fields use a redacted schema, including in a tagged error.
 *
 * @category constants
 */
export const secretFieldsSpec: ListedSpec = {
  ...schemaTypesSpec,
  rule: "passwords, tokens, signing secrets, API keys, private keys and email fields are redacted",
  instead:
    "a sensitive schema field holding clear text: use S.RedactedFromValue for a wire string or S.Redacted for an already wrapped value (schema-first.md, SF-2)",
  offsets: dual(2, (program: Node, read: ListedSource): ReadonlyArray<number> =>
    isTest(read.file) ? [] : clearSecretFields(program)
  ),
  exceptions: [
    {
      file: "packages/access/contract/src/Session/values/TestAccountsOffer.value.ts",
      places: 1,
      reason: "the public local-only test password is offered on the sign-in page"
    },
    {
      file: "packages/drivers/github/src/GitHubApp.service.ts",
      places: 1,
      reason: "GitHub's public bot no-reply address is published commit metadata, not a credential"
    },
    {
      file: "packages/drivers/git/src/GitModels.schema.ts",
      places: 2,
      reason: "git's commit author and committer emails are published commit metadata, not a credential"
    },
    {
      file: "packages/foundation/modeling/package-json/src/Person.schema.ts",
      places: 2,
      reason: "public package.json author and contributor email metadata is published text, not a credential"
    },
    {
      file: "packages/foundation/modeling/sbom/src/SbomDocument.ts",
      places: 1,
      reason: "public SPDX and CycloneDX SBOM contact email metadata is published text, not a credential"
    }
  ]
}

/**
 * The SF-2 check and its printed findings.
 *
 * @category programs
 */
export const secretFields = listedLaw(secretFieldsSpec)
/**
 * Render a clear sensitive field found by SF-2.
 *
 * @category formatting
 */
export const secretFieldsSentence = listedSentence(secretFieldsSpec)

/**
 * What the opaque-structs law is (R6).
 *
 * @category constants
 */
export const opaqueStructsSpec: ListedSpec = {
  check: "opaque-structs:check",
  rule: "every named struct schema is an S.Opaque class",
  instead:
    'a named S.Struct or S.TaggedStruct: write class X extends S.Opaque<X, { readonly brand: unique symbol }>()(S.Struct({ … }).pipe($I.annotate("X", { description }))) {} with export declare namespace X { export interface Encoded { … } }, and build it with X.make({ … })',
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: true,
  offsets: dual(2, (program: Node, _read: ListedSource): ReadonlyArray<number> => namedStructs(program)),
  exceptions: opaqueStructsExceptions
}

/**
 * `laws service-shape`.
 *
 * @category programs
 */
export const serviceShapes = listedLaw(serviceShapeSpec)
/**
 * `laws fn-return`.
 *
 * @category programs
 */
export const fnReturns = listedLaw(fnReturnSpec)
/**
 * The wrapped-generator half of `laws fn-return`.
 *
 * @category programs
 */
export const fnGens = listedLaw(fnGenSpec)
/**
 * R3's half of `laws dual`.
 *
 * @category programs
 */
export const dualGenerators = listedLaw(dualGeneratorsSpec)
/**
 * The widened half of `laws dual`.
 *
 * @category programs
 */
export const dualPlain = listedLaw(dualPlainSpec)
/**
 * `laws schema-types`.
 *
 * @category programs
 */
export const schemaTypes = listedLaw(schemaTypesSpec)
/**
 * `laws opaque-structs`.
 *
 * @category programs
 */
export const opaqueStructs = listedLaw(opaqueStructsSpec)

/**
 * The lines `laws service-shape` prints.
 *
 * @category formatting
 */
export const serviceShapeSentence = listedSentence(serviceShapeSpec)
/**
 * The lines `laws fn-return` prints.
 *
 * @category formatting
 */
export const fnReturnSentence = listedSentence(fnReturnSpec)
/**
 * The lines the wrapped-generator half of `laws fn-return` prints.
 *
 * @category formatting
 */
export const fnGenSentence = listedSentence(fnGenSpec)
/**
 * The lines R3's half of `laws dual` prints.
 *
 * @category formatting
 */
export const dualGeneratorsSentence = listedSentence(dualGeneratorsSpec)
/**
 * The lines the widened half of `laws dual` prints.
 *
 * @category formatting
 */
export const dualPlainSentence = listedSentence(dualPlainSpec)
/**
 * The lines `laws schema-types` prints.
 *
 * @category formatting
 */
export const schemaTypesSentence = listedSentence(schemaTypesSpec)
/**
 * The lines `laws opaque-structs` prints.
 *
 * @category formatting
 */
export const opaqueStructsSentence = listedSentence(opaqueStructsSpec)
