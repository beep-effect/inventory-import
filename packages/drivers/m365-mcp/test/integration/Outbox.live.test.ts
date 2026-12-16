/**
 * The outbox against a real mailbox: a read, then (opted in) a draft prepared, read back and deleted, and a send
 * that is refused and audited. Every case skips unless the `M365_OUTBOX_*` settings are present.
 *
 * @packageDocumentation
 */

import * as NodeCrypto from "@effect/platform-node/NodeCrypto"
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import * as NodePath from "@effect/platform-node/NodePath"
import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Clock from "effect/Clock"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import type * as AiError from "effect/ai/AiError"

import type { TestContext } from "vitest"

import type { OutboxAttachmentError } from "@beep/m365-mcp/OutboxAttachmentSource"
import type { OutboxAuditError } from "@beep/m365-mcp/OutboxAuditLog"
import type { OutboxConfigError } from "@beep/m365-mcp/OutboxConfig"
import { loadOutboxConfig } from "@beep/m365-mcp/OutboxConfig"
import { makeOutboxToolkitHandlers } from "@beep/m365-mcp/OutboxHandlers"
import { makeOutboxLiveServices, outboxHandlerSettings } from "@beep/m365-mcp/OutboxServer"
import { OutboxDraftCreated, OutboxSendResult, OutboxToolkit } from "@beep/m365-mcp/OutboxTools"
import { M365, M365ListMessagesRequest } from "@beep/m365/M365"
import type { M365Error } from "@beep/m365/M365Error"

const SKIP_MESSAGE = "The live outbox smoke needs the M365_OUTBOX_* settings and, for writes, its opt-in."

/** A setting that is present, not empty and not an unresolved 1Password reference. */
const resolvedSetting = (name: string) =>
  Config.String(name).pipe(
    Config.option,
    Effect.map(O.filter((value) => Str.isNonEmpty(value) && !Str.startsWith("op://")(value)))
  )

const liveMailbox = Effect.map(
  Effect.all(
    {
      clientId: resolvedSetting("M365_OUTBOX_CLIENT_ID"),
      mailbox: resolvedSetting("M365_OUTBOX_MAILBOX"),
      privateKey: resolvedSetting("M365_OUTBOX_CERT_PRIVATE_KEY"),
      tenantId: resolvedSetting("M365_OUTBOX_TENANT_ID"),
      thumbprintSha256: resolvedSetting("M365_OUTBOX_CERT_THUMBPRINT_SHA256")
    },
    { concurrency: 1 }
  ),
  (settings) => O.map(O.all(settings), ({ mailbox }) => mailbox)
)

const optedIn = (name: string) =>
  Effect.map(
    resolvedSetting(name),
    O.exists((value) => value === "1")
  )

const PlatformLayer = Layer.mergeAll(NodeFileSystem.layer, NodePath.layer, NodeCrypto.layer)

const LiveLayer = Layer.unwrap(
  loadOutboxConfig().pipe(
    Effect.map((config) =>
      makeOutboxToolkitHandlers(outboxHandlerSettings(config)).pipe(Layer.provideMerge(makeOutboxLiveServices(config)))
    )
  )
).pipe(Layer.provideMerge(PlatformLayer))

type LiveServices = Layer.Success<typeof LiveLayer> | Scope.Scope

/** Everything a live case can fail with: its settings, the outbox services, the files, the toolkit and an empty answer. */
type LiveFailure =
  | AiError.AiError
  | Cause.NoSuchElementError
  | Config.ConfigError
  | M365Error
  | OutboxAttachmentError
  | OutboxAuditError
  | OutboxConfigError
  | PlatformError.PlatformError

/** Runs a live case against the configured mailbox when every setting and one of the opt-ins is present. */
const whenLive = Effect.fnUntraced(function* (live: {
  readonly body: (mailbox: string) => Effect.Effect<void, LiveFailure, LiveServices>
  readonly context: TestContext
  readonly optIns: ReadonlyArray<string>
}): Effect.fn.Return<void, LiveFailure, Scope.Scope> {
  const mailbox = yield* liveMailbox
  const flags = yield* Effect.forEach(live.optIns, optedIn, { concurrency: 1 })
  const allowed = A.isReadonlyArrayEmpty(live.optIns) || A.contains(flags, true)
  return yield* mailbox.pipe(
    O.filter(() => allowed),
    O.match({
      onNone: () => Effect.sync(() => live.context.skip(SKIP_MESSAGE)),
      onSome: (found) =>
        Layer.build(LiveLayer).pipe(
          Effect.flatMap((services) => live.body(found).pipe(Effect.provideContext(services)))
        )
    })
  )
})

const head = <A, E, R>(stream: Stream.Stream<A, E, R>) => Stream.runHead(stream).pipe(Effect.flatMap(Effect.fromOption))

const stagedAttachment = Effect.fnUntraced(function* (): Effect.fn.Return<
  { readonly auditDirectory: string; readonly file: string },
  LiveFailure,
  LiveServices
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const config = yield* loadOutboxConfig()
  const file = path.join(
    A.headNonEmpty(config.attachments.roots),
    `beep-outbox-live-smoke-${yield* Clock.currentTimeMillis}.txt`
  )
  yield* Effect.acquireRelease(
    fs.writeFileString(file, "Synthetic attachment written by the beep-m365-outbox live smoke.\n"),
    () =>
      fs
        .remove(file)
        .pipe(Effect.ignore({ log: "Warn", message: "The live smoke's staged attachment was left behind" }))
  )
  return { auditDirectory: config.auditDirectory, file }
})

const prepare = Effect.fnUntraced(function* (draft: {
  readonly mailbox: string
  readonly subject: string
}): Effect.fn.Return<
  { readonly auditDirectory: string; readonly created: OutboxDraftCreated; readonly file: string },
  LiveFailure,
  LiveServices
> {
  const toolkit = yield* OutboxToolkit
  const staged = yield* stagedAttachment()
  const output = yield* toolkit
    .handle("m365_outbox_create_draft", {
      attachmentPaths: [staged.file],
      body: "Synthetic message written by the beep-m365-outbox live smoke. Safe to delete.",
      bodyType: "text",
      subject: draft.subject,
      to: [draft.mailbox]
    })
    .pipe(Effect.flatMap(head))
  assert.isFalse(output.isFailure)
  const created = yield* Effect.fromOption(O.liftPredicate(output.result, OutboxDraftCreated.is))
  return { auditDirectory: staged.auditDirectory, created, file: staged.file }
})

describe("@beep/m365-mcp outbox live smoke (M365_OUTBOX_*)", () => {
  it.live(
    "acquires a token and reads one page of messages, writing nothing",
    Effect.fnUntraced(function* (context: TestContext): Effect.fn.Return<void, LiveFailure, Scope.Scope> {
      yield* whenLive({
        body: Effect.fnUntraced(function* (mailbox: string): Effect.fn.Return<void, LiveFailure, LiveServices> {
          const m365 = yield* M365
          const messages = yield* m365.listMessages(
            M365ListMessagesRequest.make({ filter: O.some("isDraft eq true"), userId: O.some(mailbox) })
          )

          yield* Effect.logInfo("M365 outbox live: read completed", { draftCount: A.length(messages.value) })
          assert.isAtLeast(A.length(messages.value), 0)
        }),
        context,
        optIns: []
      })
    }),
    120_000
  )

  it.live(
    "prepares a draft with one synthetic attachment, reads it back and deletes it (M365_OUTBOX_LIVE_WRITE=1)",
    Effect.fnUntraced(function* (context: TestContext): Effect.fn.Return<void, LiveFailure, Scope.Scope> {
      yield* whenLive({
        body: Effect.fnUntraced(function* (mailbox: string): Effect.fn.Return<void, LiveFailure, LiveServices> {
          const toolkit = yield* OutboxToolkit
          const prepared = yield* prepare({
            mailbox,
            subject: `beep outbox live smoke (draft only) ${yield* Clock.currentTimeMillis}`
          })
          const draftId = prepared.created.draftId

          const view = yield* toolkit.handle("m365_outbox_get_draft", { draftId }).pipe(
            Effect.flatMap(head),
            Effect.onError(() =>
              toolkit
                .handle("m365_outbox_delete_draft", { draftId })
                .pipe(Effect.ignore({ log: "Warn", message: "The live smoke's draft could not be deleted" }))
            )
          )
          const deleted = yield* toolkit.handle("m365_outbox_delete_draft", { draftId }).pipe(Effect.flatMap(head))

          yield* Effect.logInfo("M365 outbox live: draft prepared and deleted", {
            attachmentCount: A.length(prepared.created.attachments)
          })
          assert.isFalse(view.isFailure)
          assert.isFalse(deleted.isFailure)
          assert.lengthOf(prepared.created.attachments, 1)
        }),
        context,
        optIns: ["M365_OUTBOX_LIVE_WRITE", "M365_OUTBOX_LIVE_SEND"]
      })
    }),
    120_000
  )

  it.live(
    "refuses to send a matching draft, audits the refusal once and deletes the draft (M365_OUTBOX_LIVE_SEND=1)",
    Effect.fnUntraced(function* (context: TestContext): Effect.fn.Return<void, LiveFailure, Scope.Scope> {
      yield* whenLive({
        body: Effect.fnUntraced(function* (mailbox: string): Effect.fn.Return<void, LiveFailure, LiveServices> {
          const fs = yield* FileSystem.FileSystem
          const path = yield* Path.Path
          const toolkit = yield* OutboxToolkit
          const subject = `beep outbox live smoke ${yield* Clock.currentTimeMillis}`
          const prepared = yield* prepare({ mailbox, subject })
          const draftId = prepared.created.draftId

          const sent = yield* toolkit
            .handle("m365_outbox_send_draft", {
              draftId,
              expect: {
                attachments: A.map(prepared.created.attachments, (attachment) => ({
                  name: attachment.name,
                  sha256: attachment.sha256,
                  size: attachment.size
                })),
                bcc: [],
                cc: [],
                subject,
                to: [mailbox]
              }
            })
            .pipe(Effect.flatMap(head))
          const deleted = yield* toolkit.handle("m365_outbox_delete_draft", { draftId }).pipe(Effect.flatMap(head))
          assert.isFalse(sent.isFailure)
          const result = yield* Effect.fromOption(O.liftPredicate(sent.result, OutboxSendResult.is))
          const names = yield* fs.readDirectory(prepared.auditDirectory)
          const texts = yield* Effect.forEach(
            names,
            (name) => fs.readFileString(path.join(prepared.auditDirectory, name)),
            { concurrency: 1 }
          )
          const lines = pipe(texts, A.flatMap(Str.split("\n")), A.filter(Str.includes(`"${result.auditId}"`)))

          yield* Effect.logInfo("M365 outbox live: send refused", {
            auditId: result.auditId,
            auditRecordCount: A.length(lines),
            outcome: result.outcome
          })
          assert.strictEqual(result.outcome, "Refused")
          assert.deepStrictEqual(result.mismatches, ["VersionUnbound"])
          assert.isTrue(result.auditRecorded)
          assert.lengthOf(lines, 1)
          assert.isTrue(A.some(lines, Str.includes(`"_tag":"SendOutcome"`)))
          assert.isFalse(deleted.isFailure)
        }),
        context,
        optIns: ["M365_OUTBOX_LIVE_SEND"]
      })
    }),
    120_000
  )
})
