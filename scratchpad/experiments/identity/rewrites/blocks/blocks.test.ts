/**
 * What `$I.named` on a block changes and what it leaves alone, read from the library at run time.
 *
 * - The verify template's model, once with bare records (`Shelf/before.aggregate.ts`) and once with `$I.named`
 *   (`Shelf/after.aggregate.ts`): `Verify.aggregate` and `Verify.model` prove every rule in both, and the lock each
 *   writes is the same file, byte for byte.
 * - The real `Group` against its port: the lock its rules are written to is the same, and equals what the catalog's
 *   committed `Catalog.lock.json` keeps for them.
 * - Every name the library derives (stream id, object class, consumer, registry, service key, RPC tag) is the same.
 * - What does change: an event's and a rejection's schema identifier, and with it the OpenAPI component, the JSON
 *   Schema `$defs` key and Effect's decode message; and every block's `annotations` record carries `identifier`.
 *
 * @packageDocumentation
 */
import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as OpenApi from "effect/http-api/OpenApi"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as Str from "effect/String"

import * as Aggregate from "@alchemy.run/domain/Aggregate"
import * as DurableObjects from "@alchemy.run/domain/DurableObjects"
import * as Http from "@alchemy.run/domain/Http"
import { Story } from "@alchemy.run/domain/Story"
import * as Verify from "@alchemy.run/domain/Verify"

import { Group as RealGroup } from "../../../../../packages/catalog/domain/src/Group/Group.aggregate.ts"
import * as RealGroupDecided from "../../../../../packages/catalog/domain/src/Group/events/GroupDecided.event.ts"
import * as RealGroupUndone from "../../../../../packages/catalog/domain/src/Group/events/GroupUndone.event.ts"
import { DecidingGroup as RealDecidingGroup } from "../../../../../packages/catalog/domain/src/Review/DecidingGroup.decision.ts"
import { UndoingGroup as RealUndoingGroup } from "../../../../../packages/catalog/domain/src/Review/UndoingGroup.decision.ts"
import { Group } from "./Group/Group.aggregate.ts"
import * as GroupDecided from "./Group/events/GroupDecided.event.ts"
import * as GroupUndone from "./Group/events/GroupUndone.event.ts"
import { $I } from "./internal/identity.ts"
import * as Kinds from "./kinds.ts"
import { DecidingGroup } from "./Review/DecidingGroup.decision.ts"
import { UndoingGroup } from "./Review/UndoingGroup.decision.ts"
import * as After from "./Shelf/after.aggregate.ts"
import * as Before from "./Shelf/before.aggregate.ts"

const idOf = (schema: S.Top): string | undefined => SchemaAST.resolveIdentifier(schema.ast)

/** The `identifier` a block's record carries at run time: the library types the record as `Annotations`, which has none. */
const identifierOf = (record: object): unknown => Reflect.get(record, "identifier")

/** A lock Verify wrote, read back as text. */
const lockText = Effect.fnUntraced(function* (file: string) {
  const fs = yield* FileSystem.FileSystem
  return yield* fs.readFileString(file)
})

/** Each rule's text with its white space collapsed, as the library's own `Lock.normal` compares two. */
const normal = (text: string): string => pipe(text, Str.replace(/\s+/g, " "), Str.trim)

/** The lock file as Verify writes it: each rule's kind and text, under the model's or the aggregate's name. */
const LockFile = S.fromJsonString(
  S.Struct({
    version: S.Literal(1),
    rules: S.Record(S.String, S.Record(S.String, S.Struct({ kind: S.String, source: S.String })))
  })
)

/** Which rules of a lock to read: those kept under `key` whose name starts with `prefix`, the prefix dropped. */
interface Under {
  readonly text: string
  readonly key: string
  readonly prefix: string
}

/** The rules a lock keeps under one key, as `[name, "<kind>: <normalised text>"]`, by name. */
const rulesUnder = Effect.fnUntraced(function* (under: Under) {
  const lock = yield* S.decodeEffect(LockFile)(under.text)
  return pipe(
    R.toEntries(lock.rules[under.key] ?? {}),
    A.filter(([name]) => Str.startsWith(under.prefix)(name)),
    A.map(([name, rule]): readonly [string, string] => [
      Str.slice(under.prefix.length)(name),
      `${rule.kind}: ${normal(rule.source)}`
    ]),
    A.sort(Order.mapInput(Order.String, ([name]: readonly [string, string]) => name))
  )
})

layer(NodeServices.layer)("blocks: the verify template's model, bare records against $I.named", (it) => {
  it.effect(
    "Verify.aggregate proves every rule in both, and writes the same lock, byte for byte",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem
          const path = yield* Path.Path
          const directory = yield* fs.makeTempDirectoryScoped()
          const before = yield* Verify.aggregate(Before.Shelf, {
            source: new URL("./Shelf/before.aggregate.ts", import.meta.url),
            lock: path.join(directory, "before.lock.json")
          })
          const after = yield* Verify.aggregate(After.Shelf, {
            source: new URL("./Shelf/after.aggregate.ts", import.meta.url),
            lock: path.join(directory, "after.lock.json")
          })
          const proved = A.map(after.rules, (rule) => `${rule.name}: ${rule.standing}`)
          expect(proved, Verify.render(after)).toEqual(A.map(after.rules, (rule) => `${rule.name}: proved`))
          expect(proved).toEqual(A.map(before.rules, (rule) => `${rule.name}: ${rule.standing}`))
          expect(A.map(after.proof.commands, (c) => c.command)).toEqual(["CountOne"])
          const beforeLock = yield* lockText(path.join(directory, "before.lock.json"))
          const afterLock = yield* lockText(path.join(directory, "after.lock.json"))
          expect(afterLock).toBe(beforeLock)
          expect(beforeLock).toContain('"Shelf"')
        })
      ),
    300_000
  )

  it.effect(
    "Verify.model through the Api: nothing undone in both, the same rules, the same lock",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem
          const path = yield* Path.Path
          const directory = yield* fs.makeTempDirectoryScoped()
          const before = yield* Verify.model(Before.Shelves, {
            apis: [Before.ShelvesApi],
            story: Story.make(Before.Shelves, {}),
            source: new URL("./Shelf/before.aggregate.ts", import.meta.url),
            lock: path.join(directory, "before.lock.json")
          })
          const after = yield* Verify.model(After.Shelves, {
            apis: [After.ShelvesApi],
            story: Story.make(After.Shelves, {}),
            source: new URL("./Shelf/after.aggregate.ts", import.meta.url),
            lock: path.join(directory, "after.lock.json")
          })
          expect(after.undone, Verify.render(after)).toEqual([])
          const standing = (report: Verify.Report) => A.map(report.rules, (rule) => `${rule.name}: ${rule.standing}`)
          expect(standing(after)).toEqual(standing(before))
          expect(standing(after)).toContain("Shelf.NeverMoreThanTheLimit: proved")
          const beforeLock = yield* lockText(path.join(directory, "before.lock.json"))
          const afterLock = yield* lockText(path.join(directory, "after.lock.json"))
          expect(afterLock).toBe(beforeLock)
          expect(beforeLock).toContain('"Shelves"')
        })
      ),
    300_000
  )
})

layer(NodeServices.layer)("blocks: the real Group's lock, before and after $I.named", (it) => {
  it.effect(
    "the port's rules lock as the real aggregate's do, and as Catalog.lock.json keeps them",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem
          const path = yield* Path.Path
          const directory = yield* fs.makeTempDirectoryScoped()
          // Group has no command of its own, so Verify.aggregate finds its sequences undone: it fails, after the
          // lock is written, and the lock is what is read here. The proof of its rules is Group.prove.test.ts.
          yield* Verify.aggregate(RealGroup, {
            source: new URL("../../../../../packages/catalog/domain/src/Group/Group.aggregate.ts", import.meta.url),
            lock: path.join(directory, "real.lock.json")
          }).pipe(Effect.asVoid, Effect.catchTag("NotVerified", () => Effect.void))
          yield* Verify.aggregate(Group, {
            source: new URL("./Group/Group.aggregate.ts", import.meta.url),
            lock: path.join(directory, "ported.lock.json")
          }).pipe(Effect.asVoid, Effect.catchTag("NotVerified", () => Effect.void))
          const real = yield* lockText(path.join(directory, "real.lock.json"))
          const ported = yield* lockText(path.join(directory, "ported.lock.json"))
          expect(ported).toBe(real)
          const committedFile = yield* path.fromFileUrl(
            new URL("../../../../../packages/catalog/domain/test/Catalog.lock.json", import.meta.url)
          )
          const committed = yield* fs.readFileString(committedFile)
          const ours = yield* rulesUnder({ text: real, key: "Group", prefix: "" })
          expect(ours.length).toBe(9)
          const kept = yield* rulesUnder({ text: committed, key: "Catalog", prefix: "Group." })
          expect(ours).toEqual(kept)
        })
      ),
    300_000
  )
})

describe("blocks: the names the library derives do not read the record", () => {
  it("the real Group, its events and decisions, against the port", () => {
    const names = (aggregate: typeof Group | typeof RealGroup) => [
      aggregate.aggregateName,
      aggregate.key,
      Aggregate.streamOf(aggregate.ref("imp-1/s-4")),
      DurableObjects.className("Catalog", `${aggregate.aggregateName}Aggregate`),
      DurableObjects.multiplexedName("Catalog", `${aggregate.aggregateName}Aggregate`, "imp-1/s-4")
    ]
    expect(names(Group)).toEqual(names(RealGroup))
    expect(names(Group)).toEqual([
      "Group",
      "alchemy/Domain/Aggregate/Group",
      "Group/imp-1/s-4",
      "Catalog.GroupAggregate",
      "Catalog.GroupAggregate/imp-1/s-4"
    ])
    expect([GroupDecided.Event.tag, GroupUndone.Event.tag]).toEqual([
      RealGroupDecided.Event.tag,
      RealGroupUndone.Event.tag
    ])
    expect([DecidingGroup.decisionName, DecidingGroup.key, UndoingGroup.decisionName, UndoingGroup.key]).toEqual([
      RealDecidingGroup.decisionName,
      RealDecidingGroup.key,
      RealUndoingGroup.decisionName,
      RealUndoingGroup.key
    ])
    expect(DecidingGroup.decisionName).toBe("DecideGroup")
  })

  it.effect("a stored event encodes the same, and decodes from what was stored before", () =>
    Effect.gen(function* () {
      const fields: (typeof RealGroupDecided.Event)["Encoded"] = {
        _tag: "GroupDecided",
        importId: "imp-1",
        organizationId: "org-1",
        change: 5,
        by: "ana",
        step: "s-4",
        patch: '{"brand":"Acme"}',
        rows: '["row-1","row-2"]',
        count: 2,
        madeOn: 1,
        label: "Fill brand",
        under: 0
      }
      const real = yield* S.decodeEffect(RealGroupDecided.Event)(fields)
      const stored = yield* S.encodeEffect(RealGroupDecided.Event)(real)
      const ported = yield* S.decodeEffect(GroupDecided.Event)(stored)
      const written = yield* S.encodeEffect(GroupDecided.Event)(ported)
      expect(written).toEqual(stored)
      expect(ported._tag).toBe("GroupDecided")
    })
  )

  it("every service key and RPC name of every other kind is written from the literal", () => {
    expect([
      Kinds.Bin.key,
      Kinds.Filling.key,
      Kinds.BinLevel.key,
      Kinds.BinLedger.key,
      Kinds.BinsFilled.key,
      Kinds.BinFeed.key,
      Kinds.PageWhenFull.key,
      Kinds.EmptyBin.key,
      Kinds.BringBinForward.key,
      Kinds.Pager.key,
      Kinds.FillBin.tag,
      Kinds.ForgetFills.rewriteName
    ]).toEqual([
      "alchemy/Domain/Aggregate/Bin",
      "alchemy/Domain/Decision/FillBin",
      "alchemy/Domain/View/BinLevel",
      "alchemy/Domain/Projection/BinLedger",
      "alchemy/Domain/Query/BinsFilled",
      "alchemy/Domain/Stream/BinFeed",
      "alchemy/Domain/Policy/PageWhenFull",
      "alchemy/Domain/Saga/EmptyBin",
      "alchemy/Domain/Compaction/BringBinForward",
      "alchemy/Domain/ExternalSystem/Pager",
      "FillBin",
      "ForgetFills"
    ])
    expect([
      DurableObjects.consumerClass("view", Kinds.BinLevel.viewName, 0),
      DurableObjects.consumerClass("projection", Kinds.BinLedger.projectionName, 0),
      DurableObjects.registryName("Policy", Kinds.PageWhenFull.policyName),
      DurableObjects.registryName("Stream", Kinds.BinFeed.streamName),
      DurableObjects.className(Kinds.Bins.modelName, "Domain")
    ]).toEqual(["BinLevelView", "BinLedgerProjection", "PageWhenFullPolicy", "BinFeedStream", "Bins.Domain"])
  })
})

describe("blocks: what $I.named does change", () => {
  it("an event's and a rejection's schema identifier: the record reaches Schema.TaggedClass and Schema.TaggedError", () => {
    expect([idOf(Before.Counted), idOf(Before.ShelfFull)]).toEqual(["Counted", "ShelfFull"])
    expect([idOf(After.Counted), idOf(After.ShelfFull)]).toEqual([
      "@inventory/catalog-domain/Counted",
      "@inventory/catalog-domain/ShelfFull"
    ])
    expect([idOf(RealGroupDecided.Event), idOf(GroupDecided.Event)]).toEqual([
      "GroupDecided",
      "@inventory/catalog-domain/GroupDecided"
    ])
    // A rejection's other keys still reach its schema: the HTTP status Effect reads from the AST.
    expect(SchemaAST.resolve(After.ShelfFull.ast)?.["httpApiStatus"]).toBe(409)
  })

  it("a command's and a rewrite's schema keep the tag as identifier: their record never reaches the schema", () => {
    expect([idOf(Before.CountOne), idOf(After.CountOne), idOf(Kinds.ForgetFills)]).toEqual([
      "CountOne",
      "CountOne",
      "ForgetFills"
    ])
  })

  it("every block that takes a record keeps it whole on `annotations`, identifier included", () => {
    const records = R.map(
      {
        Event: Kinds.Filled.annotations,
        Rejection: Kinds.BinFull.annotations,
        Command: Kinds.FillBin.annotations,
        Aggregate: Kinds.Bin.annotations,
        Decision: Kinds.Filling.annotations,
        View: Kinds.BinLevel.annotations,
        Projection: Kinds.BinLedger.annotations,
        Query: Kinds.BinsFilled.annotations,
        Stream: Kinds.BinFeed.annotations,
        ExternalSystem: Kinds.Pager.annotations,
        Policy: Kinds.PageWhenFull.annotations,
        Saga: Kinds.EmptyBin.annotations,
        Compaction: Kinds.BringBinForward.annotations,
        Rewrite: Kinds.ForgetFills.annotations,
        Model: Kinds.Bins.annotations,
        Api: Kinds.BinsApi.annotations
      },
      identifierOf
    )
    expect(records).toEqual({
      Event: "@inventory/catalog-domain/Filled",
      Rejection: "@inventory/catalog-domain/BinFull",
      Command: "@inventory/catalog-domain/FillBin",
      Aggregate: "@inventory/catalog-domain/Bin",
      Decision: "@inventory/catalog-domain/Filling",
      View: "@inventory/catalog-domain/BinLevel",
      Projection: "@inventory/catalog-domain/BinLedger",
      Query: "@inventory/catalog-domain/BinsFilled",
      Stream: "@inventory/catalog-domain/BinFeed",
      ExternalSystem: "@inventory/catalog-domain/Pager",
      Policy: "@inventory/catalog-domain/PageWhenFull",
      Saga: "@inventory/catalog-domain/EmptyBin",
      Compaction: "@inventory/catalog-domain/BringBinForward",
      Rewrite: "@inventory/catalog-domain/ForgetFills",
      Model: "@inventory/catalog-domain/Bins",
      Api: "@inventory/catalog-domain/BinsApi"
    })
    expect(Kinds.CurrentBinKeeper.key).toBe($I.id("CurrentBinKeeper"))
  })

  it("the OpenAPI document names the rejection's component from the identifier; paths and operations stay", () => {
    const document = (api: typeof Before.ShelvesApi | typeof After.ShelvesApi) =>
      OpenApi.fromApi(Http.toHttpApi(api, { expose: ["CountOne"] }).api)
    const before = document(Before.ShelvesApi)
    const after = document(After.ShelvesApi)
    const schemas = (doc: OpenApi.OpenAPISpec) =>
      A.sort(R.keys(doc.components.schemas), Order.String)
    expect(R.keys(after.paths)).toEqual(R.keys(before.paths))
    expect({ before: schemas(before), after: schemas(after) }).toMatchInlineSnapshot(`
      {
        "after": [
          "CommandIdReusedEncoded",
          "ConsistencyTimeoutEncoded",
          "_inventory_catalog-domain_ShelfFullEncoded",
        ],
        "before": [
          "CommandIdReusedEncoded",
          "ConsistencyTimeoutEncoded",
          "ShelfFullEncoded",
        ],
      }
    `)
  })

  it("Effect's message for a value that is not the event is the same: none of these names the identifier", () => {
    const before = S.decodeUnknownExit(S.toCodecJson(Before.Counted))
    const after = S.decodeUnknownExit(S.toCodecJson(After.Counted))
    for (const input of [null, "text", { _tag: "Other" }, { _tag: "Counted", shelf: 1 }]) {
      expect(String(after(input))).toBe(String(before(input)))
    }
  })

  it("JSON Schema names the event's definition from the identifier", () => {
    const defs = (schema: S.Top) => R.keys(S.toJsonSchemaDocument(schema).definitions)
    expect({ before: defs(Before.Counted), after: defs(After.Counted) }).toMatchInlineSnapshot(`
      {
        "after": [
          "@inventory/catalog-domain/CountedEncoded",
        ],
        "before": [
          "CountedEncoded",
        ],
      }
    `)
  })
})
