import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import * as NodePath from "@effect/platform-node/NodePath"
import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { OutboxAttachmentDigest } from "@beep/m365-mcp/OutboxAttachmentSource"
import type {
  OutboxAuditError,
  OutboxAuditIdsShape,
  OutboxAuditLogShape,
  OutboxOpenDraft
} from "@beep/m365-mcp/OutboxAuditLog"
import {
  OutboxAuditIds,
  OutboxAuditLog,
  OutboxAuditRecord,
  OutboxDraftBasisClearedRecord,
  OutboxDraftBasisMarkedRecord,
  OutboxDraftClosedRecord,
  OutboxDraftCreatedRecord,
  OutboxDraftDeletedRecord,
  OutboxDraftIdentifiedRecord,
  OutboxEventCreatedRecord,
  OutboxSendIntentRecord,
  OutboxSendOutcomeRecord,
  openOutboxDrafts,
  outboxAuditFileName
} from "@beep/m365-mcp/OutboxAuditLog"
import { withStatics } from "@beep/schema/SchemaUtils"

import { DRAFT_ID, digestOf } from "./support/OutboxWorld.ts"
import { fcRuns } from "./support/fcRuns.ts"

const PlatformLayer = Layer.mergeAll(NodeFileSystem.layer, NodePath.layer)

const SequentialIds = Ref.make(0).pipe(
  Effect.map((counter) => {
    const next: OutboxAuditIdsShape["next"] = Ref.updateAndGet(counter, Num.increment).pipe(
      Effect.map((n) => `audit-${n}`)
    )
    return OutboxAuditIds.of({ next })
  }),
  Layer.effect(OutboxAuditIds)
)

const january = DateTime.makeUnsafe("2030-01-31T23:59:59Z")
const february = DateTime.makeUnsafe("2030-02-01T00:00:00Z")
const digest = OutboxAttachmentDigest.make({ name: "fixture.pdf", sha256: digestOf(7), size: 16 })

const draftCreated = (created: {
  readonly at: DateTime.Utc
  readonly attachments: ReadonlyArray<OutboxAttachmentDigest>
  readonly draftId: string
}): OutboxDraftCreatedRecord =>
  OutboxDraftCreatedRecord.make({
    at: created.at,
    attachments: created.attachments,
    auditId: "audit-0",
    bcc: [],
    cc: [],
    draftId: created.draftId,
    subject: "Fixture subject",
    to: ["first@example.test"]
  })

const AuditLine = S.fromJsonString(OutboxAuditRecord).pipe(
  withStatics((schema) => ({
    decodeUnknownResult: S.decodeUnknownResult(schema),
    encodeResult: S.encodeResult(schema)
  }))
)

const useLog = Effect.fnUntraced(function* <Answer, Failure, Requirement>(request: {
  readonly directory: string
  readonly use: (log: OutboxAuditLogShape) => Effect.Effect<Answer, Failure, Requirement>
}): Effect.fn.Return<
  Answer,
  Failure | OutboxAuditError,
  Requirement | FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const context = yield* Layer.build(OutboxAuditLog.layer(request.directory).pipe(Layer.provide(SequentialIds)))
  return yield* request.use(Context.get(context, OutboxAuditLog))
})

const tempDirectory = Effect.fnUntraced(function* (): Effect.fn.Return<
  string,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const madeTempDirectoryScoped = yield* fs.makeTempDirectoryScoped({ prefix: "outbox-audit-" })
  return path.join(madeTempDirectoryScoped, "audit")
})

describe("@beep/m365-mcp outbox audit log", () => {
  it.prop(
    "round-trips every record through one JSON line",
    [Arbitrary.schema(OutboxAuditRecord)],
    ([record]) => {
      const line = Result.getOrThrow(AuditLine.encodeResult(record))

      assert.notInclude(line, "\n")
      assert.isTrue(S.toEquivalence(OutboxAuditRecord)(Result.getOrThrow(AuditLine.decodeUnknownResult(line)), record))
    },
    { arbitrary: fcRuns(50) }
  )

  it("decodes a DraftCreated line without a basis key with an empty basis", () => {
    const lineWithoutBasisKey =
      '{"_tag":"DraftCreated","at":"2030-01-15T12:00:00.000Z","attachments":[],"auditId":"audit-0","bcc":[],"cc":[],"draftId":"draft-1","subject":"Fixture subject","to":["first@example.test"],"version":1}'
    const record = Result.getOrThrow(AuditLine.decodeUnknownResult(lineWithoutBasisKey))

    assert.deepStrictEqual(
      A.map(A.filter([record], OutboxAuditRecord.guards.DraftCreated), (created) => [
        A.length(created.basis),
        O.isNone(created.internetMessageId),
        created.draftId
      ]),
      [[0, true, DRAFT_ID]]
    )
  })

  it("keeps a draft open until it is deleted, sent or closed, with its latest mark state", () => {
    const at = january
    const open = openOutboxDrafts([
      draftCreated({ at, attachments: [], draftId: "deleted" }),
      OutboxDraftDeletedRecord.make({ at, auditId: "a", draftId: "deleted" }),
      draftCreated({ at, attachments: [], draftId: "sent" }),
      OutboxSendOutcomeRecord.make({ at, auditId: "b", draftId: "sent", outcome: "Sent" }),
      draftCreated({ at, attachments: [], draftId: "refused" }),
      OutboxSendOutcomeRecord.make({ at, auditId: "c", draftId: "refused", outcome: "Refused" }),
      draftCreated({ at, attachments: [], draftId: "closed" }),
      OutboxDraftClosedRecord.make({ at, auditId: "d", draftId: "closed", reason: "Missing" }),
      draftCreated({ at, attachments: [], draftId: "marked" }),
      OutboxDraftBasisMarkedRecord.make({ at, auditId: "e", draftId: "marked", fields: [] }),
      draftCreated({ at, attachments: [], draftId: "cleared" }),
      OutboxDraftBasisMarkedRecord.make({ at, auditId: "f", draftId: "cleared", fields: ["Start"] }),
      OutboxDraftBasisClearedRecord.make({ at, auditId: "g", draftId: "cleared" }),
      draftCreated({ at: february, attachments: [digest], draftId: "refused" })
    ])

    assert.deepStrictEqual(
      A.map(open, (draft) => [draft.created.draftId, draft.basisMarked, A.length(draft.created.attachments)]),
      [
        ["marked", true, 0],
        ["cleared", false, 0],
        ["refused", false, 1]
      ],
      "a later DraftCreated record of the same draft wins and moves it to the end"
    )
  })

  it("resolves a draft's message id from its creation record, else from the latest one learned", () => {
    const withId = OutboxDraftCreatedRecord.make({
      at: january,
      attachments: [],
      auditId: "audit-0",
      bcc: [],
      cc: [],
      draftId: "with-id",
      internetMessageId: O.some("<own@example.test>"),
      subject: "Fixture subject",
      to: ["first@example.test"]
    })
    const open = openOutboxDrafts([
      withId,
      draftCreated({ at: january, attachments: [], draftId: "learned" }),
      draftCreated({ at: january, attachments: [], draftId: "unknown" }),
      OutboxDraftIdentifiedRecord.make({
        at: january,
        auditId: "i1",
        draftId: "with-id",
        internetMessageId: "<other@example.test>"
      }),
      OutboxDraftIdentifiedRecord.make({
        at: january,
        auditId: "i2",
        draftId: "learned",
        internetMessageId: "<first@example.test>"
      }),
      OutboxDraftIdentifiedRecord.make({
        at: february,
        auditId: "i3",
        draftId: "learned",
        internetMessageId: "<latest@example.test>"
      })
    ])

    assert.deepStrictEqual(
      A.map(open, (draft) => [draft.created.draftId, draft.internetMessageId]),
      [
        ["with-id", O.some("<own@example.test>")],
        ["learned", O.some("<latest@example.test>")],
        ["unknown", O.none()]
      ]
    )
  })

  it.layer(PlatformLayer, { timeout: "10 seconds" })("on disk", (it) => {
    it.effect(
      "appends one line per record to the month's file in a private directory",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | OutboxAuditError,
        FileSystem.FileSystem | Path.Path | Scope.Scope
      > {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const directory = yield* tempDirectory()

        const ids = yield* useLog({
          directory,
          use: Effect.fnUntraced(function* (
            log: OutboxAuditLogShape
          ): Effect.fn.Return<ReadonlyArray<string>, OutboxAuditError> {
            const auditId = yield* log.nextAuditId
            yield* log.append(
              OutboxSendIntentRecord.make({
                at: january,
                attachments: [],
                auditId,
                bcc: [],
                cc: [],
                draftId: DRAFT_ID,
                subject: "Fixture subject",
                to: ["first@example.test"]
              })
            )
            yield* log.append(
              OutboxSendOutcomeRecord.make({ at: february, auditId, draftId: DRAFT_ID, outcome: "Sent" })
            )
            const nextAuditId = yield* log.nextAuditId
            return [auditId, nextAuditId]
          })
        })
        const names = pipe(yield* fs.readDirectory(directory), A.sort(Order.String))
        const lines = yield* Effect.forEach(
          names,
          (name) => fs.readFileString(path.join(directory, name)).pipe(Effect.map(Str.split("\n"))),
          { concurrency: 1 }
        )
        const stat = yield* fs.stat(directory)

        assert.deepStrictEqual(ids, ["audit-1", "audit-2"])
        assert.deepStrictEqual(names, ["2030-01.jsonl", "2030-02.jsonl"])
        assert.deepStrictEqual(
          A.map(lines, (fileLines) => A.map(fileLines, (line) => (Str.isEmpty(line) ? "" : "record"))),
          [
            ["", "record", ""],
            ["", "record", ""]
          ]
        )
        assert.deepStrictEqual(
          pipe(
            A.flatten(lines),
            A.filter(Str.isNonEmpty),
            A.map((line) => Result.getOrThrow(AuditLine.decodeUnknownResult(line))),
            A.map((record) => [record._tag, record.auditId])
          ),
          [
            ["SendIntent", "audit-1"],
            ["SendOutcome", "audit-1"]
          ]
        )
        assert.strictEqual(stat.mode & 0o777, 0o700)
        assert.strictEqual(
          outboxAuditFileName(draftCreated({ at: january, attachments: [], draftId: DRAFT_ID })),
          "2030-01.jsonl"
        )
      })
    )

    it.effect(
      "knows which drafts it recorded creating, across months, skipping a torn line",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | OutboxAuditError,
        FileSystem.FileSystem | Path.Path | Scope.Scope
      > {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const directory = yield* tempDirectory()

        const found = yield* useLog({
          directory,
          use: Effect.fnUntraced(function* (
            log: OutboxAuditLogShape
          ): Effect.fn.Return<ReadonlyArray<boolean>, OutboxAuditError | PlatformError.PlatformError> {
            const before = yield* log.hasCreatedDraft(DRAFT_ID)
            yield* log.append(draftCreated({ at: january, attachments: [digest], draftId: DRAFT_ID }))
            yield* log.append(draftCreated({ at: february, attachments: [], draftId: "other-draft" }))
            yield* fs.writeFileString(path.join(directory, "2030-02.jsonl"), '{"_tag":"DraftCrea', { flag: "a" })
            return [
              before,
              yield* log.hasCreatedDraft(DRAFT_ID),
              yield* log.hasCreatedDraft("other-draft"),
              yield* log.hasCreatedDraft("never-created")
            ]
          })
        })

        assert.deepStrictEqual(found, [false, true, true, false])
      })
    )

    it.effect(
      "reads the open drafts from a journal of only earlier record kinds and after a closing",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | OutboxAuditError,
        FileSystem.FileSystem | Path.Path | Scope.Scope
      > {
        const directory = yield* tempDirectory()

        const [before, after] = yield* useLog({
          directory,
          use: Effect.fnUntraced(function* (
            log: OutboxAuditLogShape
          ): Effect.fn.Return<
            readonly [ReadonlyArray<OutboxOpenDraft>, ReadonlyArray<unknown>],
            OutboxAuditError
          > {
            yield* log.append(draftCreated({ at: january, attachments: [], draftId: DRAFT_ID }))
            const earlier = yield* log.openDrafts
            yield* log.append(
              OutboxDraftClosedRecord.make({ at: february, auditId: "x", draftId: DRAFT_ID, reason: "Sent" })
            )
            const later = yield* log.openDrafts
            return [earlier, later] as const
          })
        })

        assert.deepStrictEqual(
          A.map(before, (draft) => draft.created.draftId),
          [DRAFT_ID]
        )
        assert.deepStrictEqual(after, [])
      })
    )

    it.effect(
      "returns the latest DraftCreated record of a draft, and none for a draft it did not create",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | OutboxAuditError,
        FileSystem.FileSystem | Path.Path | Scope.Scope
      > {
        const directory = yield* tempDirectory()

        const [found, missing] = yield* useLog({
          directory,
          use: Effect.fnUntraced(function* (
            log: OutboxAuditLogShape
          ): Effect.fn.Return<
            readonly [O.Option<OutboxDraftCreatedRecord>, O.Option<OutboxDraftCreatedRecord>],
            OutboxAuditError
          > {
            yield* log.append(draftCreated({ at: january, attachments: [], draftId: DRAFT_ID }))
            yield* log.append(draftCreated({ at: february, attachments: [digest], draftId: DRAFT_ID }))
            return [yield* log.createdDraft(DRAFT_ID), yield* log.createdDraft("never-created")] as const
          })
        })

        assertSome(
          O.map(found, (record) => A.length(record.attachments)),
          1
        )
        assertNone(missing)
      })
    )

    it.effect(
      "keeps the record appended after a torn fragment that has no trailing newline",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | OutboxAuditError,
        FileSystem.FileSystem | Path.Path | Scope.Scope
      > {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const directory = yield* tempDirectory()

        const found = yield* useLog({
          directory,
          use: Effect.fnUntraced(function* (
            log: OutboxAuditLogShape
          ): Effect.fn.Return<ReadonlyArray<boolean>, OutboxAuditError | PlatformError.PlatformError> {
            const tornFragmentNoNewline = '{"_tag":"DraftCrea'
            yield* fs.writeFileString(path.join(directory, "2030-01.jsonl"), tornFragmentNoNewline)
            yield* log.append(draftCreated({ at: january, attachments: [], draftId: DRAFT_ID }))
            yield* log.append(
              OutboxEventCreatedRecord.make({
                at: january,
                auditId: "audit-0",
                eventId: "event-1",
                subject: "Fixture event"
              })
            )
            return [
              yield* log.hasCreatedDraft(DRAFT_ID),
              yield* log.hasCreatedEvent("event-1"),
              yield* log.hasCreatedEvent(DRAFT_ID),
              yield* log.hasCreatedDraft("event-1")
            ]
          })
        })

        assert.deepStrictEqual(found, [true, true, false, false])
      })
    )

    it.effect(
      "surfaces a failed append as a typed error",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | OutboxAuditError | void,
        FileSystem.FileSystem | Path.Path | Scope.Scope
      > {
        const fs = yield* FileSystem.FileSystem
        const directory = yield* tempDirectory()

        const failure = yield* useLog({
          directory,
          use: Effect.fnUntraced(function* (
            log: OutboxAuditLogShape
          ): Effect.fn.Return<OutboxAuditError, OutboxAuditError | PlatformError.PlatformError | void, Scope.Scope> {
            yield* log.append(draftCreated({ at: january, attachments: [], draftId: DRAFT_ID }))
            yield* Effect.acquireRelease(fs.chmod(directory, 0o500), () => Effect.ignore(fs.chmod(directory, 0o700)))
            return yield* log
              .append(draftCreated({ at: february, attachments: [], draftId: DRAFT_ID }))
              .pipe(Effect.flip)
          })
        })

        assert.strictEqual(failure.reason, "Append", "a read-only directory refuses a new month's file")
      })
    )
  })
})
