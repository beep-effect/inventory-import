import { expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import { flow } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"

import type { CanonicalizationLimitExceeded } from "@beep/rdf/Canonical"
import type { ProvRecord } from "@beep/rdf/Prov"
import { Activity, Agent, Entity, ObjectRef, ProvBundle, SoftwareAgent } from "@beep/rdf/Prov"
import type { ProvRdfCodecError } from "@beep/rdf/ProvRdf"
import { datasetToProvBundle, provBundleToDataset } from "@beep/rdf/ProvRdf"
import type { Dataset } from "@beep/rdf/Rdf"
import type { SourceTextEntityError } from "@beep/rdf/SourceTextEntity"
import { fromDataset, toDataset } from "@beep/rdf/SourceTextEntity"
import { SourceTextIdentity } from "@beep/text/SourceTextIdentity"

import { fcRuns } from "./support/fcRuns.ts"
import { checkPartialLens } from "./support/lensLaws.ts"

const L62 = "L6-2 projection is deterministic and kept fields satisfy GetPut and PutGet"

const runs = { arbitrary: fcRuns(50) }

const identity = Arbitrary.schema(SourceTextIdentity)

const refPool = ["ref:a", "ref:b", "https://example.test/c", "urn:example:d"]

const poolIndex = Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 0, maximum: 3 })))

const links = Arbitrary.map(
  Arbitrary.array(poolIndex, { maxLength: 3 }),
  flow(
    A.map((index) =>
      A.get(refPool, index).pipe(
        O.match({
          onNone: () => ObjectRef.make("ref:a"),
          onSome: ObjectRef.make
        })
      )
    ),
    A.match({ onEmpty: O.none, onNonEmpty: O.some })
  )
)

const optional = <T>(item: Arbitrary.Arbitrary<T>): Arbitrary.Arbitrary<O.Option<T>> =>
  Arbitrary.map(Arbitrary.array(item, { maxLength: 1 }), A.head)

const instant = S.Int.check(S.isBetween({ minimum: 0, maximum: 4_102_444_800_000 })).pipe(
  Arbitrary.schema,
  Arbitrary.map((millis) => DateTime.makeUnsafe(millis))
)

const scalar = Arbitrary.schema(S.Union([S.String, S.Int, S.Boolean]))

const recordKind = Arbitrary.schema(S.Literals(["Entity", "Activity", "Agent", "SoftwareAgent"]))

const drawnRecord = Arbitrary.all({
  kind: recordKind,
  links: Arbitrary.all([links, links, links, links, links, links]),
  times: Arbitrary.all([optional(instant), optional(instant)]),
  value: optional(scalar),
  name: optional(S.String.pipe(Arbitrary.schema))
})

const withId = (options: {
  readonly drawn: typeof drawnRecord extends Arbitrary.Arbitrary<infer T> ? T : never
  readonly index: number
}) => {
  const { drawn, index } = options
  const id = ObjectRef.makeOption(`record:${index}`)
  const [first, second, third, fourth, fifth, sixth] = drawn.links
  const [start, end] = drawn.times
  const cases = {
    Entity: (): ProvRecord =>
      Entity.make({
        id,
        wasGeneratedBy: first,
        wasAttributedTo: second,
        hadPrimarySource: third,
        wasQuotedFrom: fourth,
        wasRevisionOf: fifth,
        wasDerivedFrom: sixth,
        generatedAtTime: start,
        invalidatedAtTime: end,
        value: drawn.value
      }),
    Activity: (): ProvRecord =>
      Activity.make({ id, used: first, wasAssociatedWith: second, startedAtTime: start, endedAtTime: end }),
    Agent: (): ProvRecord => Agent.make({ id, name: drawn.name }),
    SoftwareAgent: (): ProvRecord => SoftwareAgent.make({ id, name: drawn.name })
  }
  return cases[drawn.kind]()
}

const bundle = Arbitrary.map(Arbitrary.array(drawnRecord, { maxLength: 5 }), (drawn) =>
  ProvBundle.make({ records: A.map(drawn, (entry, index) => withId({ drawn: entry, index })) })
)

const linkSet = (refs: O.Option<ReadonlyArray<ObjectRef>>): O.Option<ReadonlyArray<ObjectRef>> =>
  O.flatMap(refs, flow(A.dedupe, A.sort(Order.String), A.match({ onEmpty: O.none, onNonEmpty: O.some })))

const normalRecord = (record: ProvRecord): ProvRecord =>
  record.provType === "Entity"
    ? Entity.make(
        Struct.assign(record, {
          wasGeneratedBy: linkSet(record.wasGeneratedBy),
          wasAttributedTo: linkSet(record.wasAttributedTo),
          hadPrimarySource: linkSet(record.hadPrimarySource),
          wasQuotedFrom: linkSet(record.wasQuotedFrom),
          wasRevisionOf: linkSet(record.wasRevisionOf),
          wasDerivedFrom: linkSet(record.wasDerivedFrom)
        })
      )
    : record.provType === "Activity"
      ? Activity.make(
          Struct.assign(record, {
            used: linkSet(record.used),
            wasAssociatedWith: linkSet(record.wasAssociatedWith)
          })
        )
      : record

const recordSet = (target: ProvBundle) => HashSet.fromIterable(A.map(target.records, normalRecord))

const sourceTextLens = {
  get: toDataset,
  put: fromDataset,
  omitted: (source: SourceTextIdentity) => source.scopeRef,
  quotient: (pair: { readonly left: SourceTextIdentity; readonly right: SourceTextIdentity }) =>
    Eq.equals(pair.left, pair.right)
}

const provBundleLens = {
  get: (source: ProvBundle) => Effect.fromResult(provBundleToDataset(source)),
  put: () => (view: Dataset) => Effect.fromResult(datasetToProvBundle(view)),
  omitted: () => undefined,
  quotient: (pair: { readonly left: ProvBundle; readonly right: ProvBundle }) =>
    Eq.equals(recordSet(pair.left), recordSet(pair.right))
}

it.layer(Digest.layerWebCrypto, { timeout: "120 seconds" })(L62, (it) => {
  it.effect.prop(
    `${L62}: SourceTextEntity`,
    [identity, identity],
    Effect.fnUntraced(function* ([source, other]): Effect.fn.Return<
      void,
      SourceTextEntityError | S.SchemaError | CanonicalizationLimitExceeded,
      Digest.Digest
    > {
      const { accepted } = yield* checkPartialLens({ lens: sourceTextLens, source, other })
      expect(accepted).toBeGreaterThanOrEqual(1)
    }),
    runs
  )

  it.effect.prop(
    `${L62}: ProvBundle and Dataset`,
    [bundle, bundle],
    Effect.fnUntraced(function* ([source, other]): Effect.fn.Return<
      void,
      ProvRdfCodecError | CanonicalizationLimitExceeded,
      Digest.Digest
    > {
      const { accepted } = yield* checkPartialLens({ lens: provBundleLens, source, other })
      expect(accepted).toBeGreaterThanOrEqual(1)
    }),
    runs
  )
})
