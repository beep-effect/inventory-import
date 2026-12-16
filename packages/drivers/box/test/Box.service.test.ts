/**
 * The Box service over a stand-in SDK client: a generated operation sends the decoded payload's fields in order and
 * decodes what the SDK answers, what the SDK throws becomes a redacted `BoxError`, a client without the operation fails
 * as `SdkShape`, a refused payload never reaches the SDK, an internal URL is refused before any call, and a caller's
 * cancellation reaches the SDK joined to the driver's, which is aborted when the call ends. The layers sign in from a
 * held token, a held grant or `CLOUD_BOX_TOKEN`, and a grant needs exactly one subject.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertNone, assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import type { EventsManager } from "box-node-sdk/lib/managers/events"
import type { FilesManager } from "box-node-sdk/lib/managers/files"
import type { UsersManager } from "box-node-sdk/lib/managers/users"

import { Box } from "@beep/box/Box"
import { BoxCcgConfig, BoxConfig, BoxDeveloperTokenConfig } from "@beep/box/BoxConfig"
import type { BoxError } from "@beep/box/BoxError"
import { boxSdkVersion } from "@beep/box/BoxError"
import { BoxMethodName, FileFull, Items } from "@beep/box/BoxModels"
import {
  Collaboration,
  Collaborations,
  CollaborationsOffsetPaginated,
  FolderFull,
  MetadataCascadePolicies,
  MetadataTemplates,
  Metadatas,
  RetentionPolicies,
  RetentionPolicyAssignments,
  SignRequests,
  SignTemplates,
  UserFull,
  Users,
  Webhooks
} from "@beep/box/BoxModels3"
import { throwInTest } from "@beep/test-throw"

import { callerProbe, failureOf, fileFull, keepSignal, seenSignal, signalHolds, userFull } from "./support/boxFakes.ts"

/** What box-node-sdk throws when Box answers 404: an error whose response info carries the status and ids. */
const notFound = (): Error =>
  Object.assign(new Error("404 Not Found: the confidential name 'Jane Doe.pdf'"), {
    name: "BoxApiError",
    responseInfo: { code: "not_found", requestId: "req-404", statusCode: 404 }
  })

/** Reading the signed-in user. */
const readUserMe = Box.use((box) => box.users.getUserMe({}))

/** Reading the signed-in user decodes the stand-in's record as a `UserFull`. */
const readsTheUser = readUserMe.pipe(
  Effect.map((user) => {
    assertTrue(S.is(UserFull)(user))
    strictEqual(user.id, "user-id")
  })
)

/** The service over a client whose `users.getUserMe` answers `answer` at once. */
const userMeAnswers = (answer: unknown): Layer.Layer<Box> =>
  Box.makeLayerFromClient({ users: { getUserMe: () => answer } })

describe("Box", () => {
  const thrownSignal = seenSignal()
  /** The error of reading the signed-in user. */
  const userMeFailure = failureOf(readUserMe)

  it.layer(
    Box.makeLayerFromClient({
      users: {
        getUserMe: (_query, _headers, cancellationToken) => {
          keepSignal({ ref: thrownSignal, value: cancellationToken })
          return throwInTest(notFound())
        }
      } satisfies Pick<UsersManager, "getUserMe">
    })
  )((it) => {
    it.effect(
      "turns what the SDK throws into a redacted error with Box's status, code and request id",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Box> {
        const error = yield* userMeFailure

        strictEqual(error.reason, "ResponseStatus")
        assertSome(error.status, 404)
        assertSome(error.code, "not_found")
        assertSome(error.requestId, "req-404")
        assertSome(error.method, "users.getUserMe")
        assertSome(error.cause, "BoxApiError")
        assertTrue(!Str.includes("Jane Doe")(error.message))
        assertTrue(signalHolds({ ref: thrownSignal, check: (given) => given.aborted }))
      })
    )
  })

  it.layer(
    Box.makeLayerFromClient({
      users: {
        getUserMe: () =>
          throwInTest(
            Object.assign(new Error("must-not-leak"), {
              name: "RateLimitFailure",
              requestInfo: { body: "must-not-leak" },
              responseInfo: {
                code: "rate_limit",
                contextInfo: { retry: "later" },
                helpUrl: "https://box.dev/help",
                requestId: "request-id",
                statusCode: 429
              }
            })
          )
      }
    })
  )((it) => {
    it.effect(
      "translates SDK throws into sanitized BoxError values",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Box> {
        const error = yield* userMeFailure

        strictEqual(error.reason, "ResponseStatus")
        assertSome(error.method, "users.getUserMe")
        assertSome(error.status, 429)
        assertSome(error.code, "rate_limit")
        assertSome(error.requestId, "request-id")
        assertNone(error.context)
        strictEqual(error.sdkVersion, boxSdkVersion)
        assertSome(error.cause, "Unknown")
        assertFalse(Str.includes("must-not-leak")(error.message))
        assertFalse(Str.includes("box.dev")(String(error)))
      })
    )
  })

  it.layer(Box.makeLayerFromClient({}))((it) => {
    it.effect(
      "fails as SdkShape when the client has no such operation",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Box> {
        const error = yield* userMeFailure

        strictEqual(error.reason, "SdkShape")
        assertSome(error.method, "users.getUserMe")
      })
    )
  })

  it.layer(
    Box.makeLayerFromClient({
      zipDownloads: { getZipDownloadContent: () => throwInTest(new Error("the SDK was called")) }
    })
  )((it) => {
    /** The error of reading a zip download's content from `downloadUrl`. */
    const zipFailure = (downloadUrl: string) =>
      failureOf(Box.use((box) => Stream.runDrain(box.zipDownloads.getZipDownloadContent({ downloadUrl }))))

    it.effect(
      "refuses a payload that does not decode before the SDK is called",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Box> {
        const error = yield* zipFailure("http://example.com/zip")

        strictEqual(error.reason, "RequestEncoding")
      })
    )

    it.effect(
      "refuses a download URL in internal network space before the SDK is called",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Box> {
        const error = yield* zipFailure("https://127.0.0.1/zip")

        strictEqual(error.reason, "Transport")
        assertSome(error.cause, "BlockedHostError")
      })
    )
  })

  const eventSignal = seenSignal()

  it.layer(
    Box.makeLayerFromClient({
      events: {
        getEventStream: (_query, _headers, cancellationToken) => {
          keepSignal({ ref: eventSignal, value: cancellationToken })
          return throwInTest(notFound())
        }
      } satisfies Pick<EventsManager, "getEventStream">
    })
  )((it) => {
    it.effect(
      "fails the event stream with what the SDK throws, and aborts the driver's cancellation",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Box> {
        const error = yield* failureOf(Box.use((box) => Stream.runDrain(box.events.getEventStream({}))))

        strictEqual(error.reason, "ResponseStatus")
        assertSome(error.method, "events.getEventStream")
        assertTrue(signalHolds({ ref: eventSignal, check: (given) => given.aborted }))
      })
    )
  })

  const joinedSignal = seenSignal()
  const caller = new AbortController()

  it.layer(
    Box.makeLayerFromClient({
      files: {
        getFileById: (_fileId, optionalsInput) => {
          keepSignal({ ref: joinedSignal, value: optionalsInput?.cancellationToken })
          return throwInTest(notFound())
        }
      } satisfies Pick<FilesManager, "getFileById">
    })
  )((it) => {
    it.effect(
      "passes a caller's cancellation joined to the driver's",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Box> {
        yield* failureOf(
          Box.use((box) =>
            box.files.getFileById({ fileId: "12345", optionalsInput: { cancellationToken: caller.signal } })
          )
        )

        assertTrue(signalHolds({ ref: joinedSignal, check: (given) => given !== caller.signal && given.aborted }))
        assertTrue(!caller.signal.aborted)
      })
    )
  })
})

describe("Box generated operations", () => {
  const cachedPartArguments = MutableRef.make<ReadonlyArray<unknown>>([])

  it.layer(
    Box.makeLayerFromClient({
      chunkedUploads: {
        getCachedUploadPart: (...args: ReadonlyArray<unknown>) => {
          MutableRef.set(cachedPartArguments, args)
          return undefined
        }
      }
    })
  )((it) => {
    it.effect(
      "forwards cached-part arguments and preserves an absent cache result",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, BoxError, Box> {
        const part = yield* Box.use((box) =>
          box.chunkedUploads.getCachedUploadPart({
            planUrl: "https://box.example/plan",
            offset: 0,
            size: 42,
            sha512: "part-sha512"
          })
        )

        strictEqual(part, undefined)
        deepStrictEqual(MutableRef.get(cachedPartArguments), ["https://box.example/plan", 0, 42, "part-sha512"])
      })
    )
  })

  it.layer(
    Box.makeLayerFromClient({
      downloads: { getDownloadFileUrl: (fileId: string) => `https://box.example/files/${fileId}/download` },
      users: { getUserMe: () => userFull }
    })
  )((it) => {
    it.effect("wraps SDK JSON operations in decoded success schemas", () => readsTheUser)

    it.effect(
      "keeps generated JSON operations alongside handwritten byte operations",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, BoxError, Box> {
        const box = yield* Box
        const url = yield* box.downloads.getDownloadFileUrl({ fileId: "file-id" })

        assertTrue(BoxMethodName.is["downloads.downloadFile"]("downloads.downloadFile"))
        assertTrue(BoxMethodName.is["downloads.getDownloadFileUrl"]("downloads.getDownloadFileUrl"))
        assertTrue(P.isFunction(box.downloads.downloadFile))
        strictEqual(url, "https://box.example/files/file-id/download")
      })
    )
  })

  it.layer(userMeAnswers({ ...userFull, jobTitle: undefined, phone: undefined }))((it) => {
    it.effect("decodes responses whose absent optional fields are present-but-undefined keys", () => readsTheUser)
  })

  it.layer(
    userMeAnswers(
      Object.defineProperty({ id: "user-id", type: "user" }, "__proto__", {
        enumerable: true,
        value: { polluted: true }
      })
    )
  )((it) => {
    it.effect(
      "decodes responses carrying a raw __proto__ key",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, BoxError, Box> {
        const user = yield* readUserMe

        strictEqual(user.id, "user-id")
        assertFalse(Reflect.has(user, "polluted"))
        assertFalse(Reflect.has({}, "polluted"))
      })
    )
  })

  const directProbe = callerProbe()

  it.layer(
    Box.makeLayerFromClient({
      users: {
        getUserMe: (_query: unknown, _headers: unknown, cancellationToken: unknown) => {
          directProbe.observe(cancellationToken)
          return userFull
        }
      }
    })
  )((it) => {
    it.effect(
      "preserves direct caller cancellation tokens for generated methods",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, BoxError, Box> {
        const user = yield* Box.use((box) => box.users.getUserMe({ cancellationToken: directProbe.caller.signal }))

        strictEqual(user.id, "user-id")
        assertSome(MutableRef.get(directProbe.seen), { own: false, before: false, after: true })
      })
    )
  })

  const optionalsProbe = callerProbe()

  it.layer(
    Box.makeLayerFromClient({
      downloads: {
        getDownloadFileUrl: (fileId: string, optionalsInput: { readonly cancellationToken?: AbortSignal }) => {
          optionalsProbe.observe(optionalsInput.cancellationToken)
          return `https://box.example/${fileId}`
        }
      }
    })
  )((it) => {
    it.effect(
      "preserves optionalsInput caller cancellation tokens for generated methods",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, BoxError, Box> {
        const url = yield* Box.use((box) =>
          box.downloads.getDownloadFileUrl({
            fileId: "file-id",
            optionalsInput: { cancellationToken: optionalsProbe.caller.signal }
          })
        )

        strictEqual(url, "https://box.example/file-id")
        assertSome(MutableRef.get(optionalsProbe.seen), { own: false, before: false, after: true })
      })
    )
  })
})

describe("Box provisioning operations", () => {
  /** An empty page, as every list the provisioning reads answers here. */
  const emptyEntries = () => ({ entries: [] })

  it.layer(
    Box.makeLayerFromClient({
      files: { getFileById: () => fileFull },
      folderMetadata: { getFolderMetadata: emptyEntries },
      folders: {
        getFolderById: () => ({ id: "folder-id", name: "Fixture folder", type: "folder" }),
        getFolderItems: emptyEntries
      },
      listCollaborations: {
        getCollaborations: emptyEntries,
        getFileCollaborations: emptyEntries,
        getFolderCollaborations: emptyEntries,
        getGroupCollaborations: emptyEntries
      },
      metadataCascadePolicies: { getMetadataCascadePolicies: emptyEntries },
      metadataTemplates: {
        getEnterpriseMetadataTemplates: emptyEntries,
        getGlobalMetadataTemplates: emptyEntries,
        getMetadataTemplatesByInstanceId: emptyEntries
      },
      retentionPolicies: { getRetentionPolicies: emptyEntries },
      retentionPolicyAssignments: { getRetentionPolicyAssignments: emptyEntries },
      signRequests: { getSignRequests: emptyEntries },
      signTemplates: { getSignTemplates: emptyEntries },
      userCollaborations: { getCollaborationById: () => ({ id: "collaboration-id", type: "collaboration" }) },
      users: { getUsers: emptyEntries },
      webhooks: { getWebhooks: emptyEntries }
    })
  )((it) => {
    it.effect(
      "decodes every Box provisioning discovery surface",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, BoxError, Box> {
        const box = yield* Box
        const file = yield* box.files.getFileById({ fileId: "file-id" })
        const folder = yield* box.folders.getFolderById({ folderId: "folder-id" })
        const folderItems = yield* box.folders.getFolderItems({ folderId: "folder-id" })
        const folderMetadata = yield* box.folderMetadata.getFolderMetadata({ folderId: "folder-id" })
        const folderCollaborations = yield* box.listCollaborations.getFolderCollaborations({ folderId: "folder-id" })
        const pendingCollaborations = yield* box.listCollaborations.getCollaborations({
          queryParams: { status: "pending" }
        })
        const fileCollaborations = yield* box.listCollaborations.getFileCollaborations({ fileId: "file-id" })
        const groupCollaborations = yield* box.listCollaborations.getGroupCollaborations({ groupId: "group-id" })
        const cascadePolicies = yield* box.metadataCascadePolicies.getMetadataCascadePolicies({
          queryParams: { folderId: "folder-id" }
        })
        const enterpriseTemplates = yield* box.metadataTemplates.getEnterpriseMetadataTemplates({})
        const globalTemplates = yield* box.metadataTemplates.getGlobalMetadataTemplates({})
        const instanceTemplates = yield* box.metadataTemplates.getMetadataTemplatesByInstanceId({
          queryParams: { metadataInstanceId: "instance-id" }
        })
        const retentionPolicies = yield* box.retentionPolicies.getRetentionPolicies({})
        const retentionAssignments = yield* box.retentionPolicyAssignments.getRetentionPolicyAssignments({
          retentionPolicyId: "policy-id"
        })
        const signRequests = yield* box.signRequests.getSignRequests({})
        const signTemplates = yield* box.signTemplates.getSignTemplates({})
        const collaboration = yield* box.userCollaborations.getCollaborationById({
          collaborationId: "collaboration-id"
        })
        const users = yield* box.users.getUsers({})
        const webhooks = yield* box.webhooks.getWebhooks({})

        const decoded = [
          S.is(FileFull)(file),
          S.is(FolderFull)(folder),
          S.is(Items)(folderItems),
          S.is(Metadatas)(folderMetadata),
          S.is(Collaborations)(folderCollaborations),
          S.is(CollaborationsOffsetPaginated)(pendingCollaborations),
          S.is(Collaborations)(fileCollaborations),
          S.is(CollaborationsOffsetPaginated)(groupCollaborations),
          S.is(MetadataCascadePolicies)(cascadePolicies),
          S.is(MetadataTemplates)(enterpriseTemplates),
          S.is(MetadataTemplates)(globalTemplates),
          S.is(MetadataTemplates)(instanceTemplates),
          S.is(RetentionPolicies)(retentionPolicies),
          S.is(RetentionPolicyAssignments)(retentionAssignments),
          S.is(SignRequests)(signRequests),
          S.is(SignTemplates)(signTemplates),
          S.is(Collaboration)(collaboration),
          S.is(Users)(users),
          S.is(Webhooks)(webhooks)
        ]
        assertTrue(A.every(decoded, identity))
        strictEqual(file.id, "file-id")
        strictEqual(collaboration.id, "collaboration-id")
      })
    )

    it.effect(
      "exposes the provisioning mutation operations required by the reconciler",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Box> {
        const box = yield* Box
        const operations = [
          box.userCollaborations.createCollaboration,
          box.userCollaborations.updateCollaborationById,
          box.userCollaborations.deleteCollaborationById,
          box.webhooks.createWebhook,
          box.webhooks.updateWebhookById,
          box.webhooks.deleteWebhookById,
          box.signRequests.createSignRequest,
          box.signRequests.cancelSignRequest,
          box.signRequests.resendSignRequest
        ]

        assertTrue(A.every(operations, P.isFunction))
      })
    )
  })
})

describe("Box layer constructors", () => {
  /** The service offers its operations, read from whichever layer built it. */
  const offersOperations = Box.use((box) =>
    Effect.sync(() => {
      assertTrue(P.isFunction(box.users.getUserMe))
      assertTrue(P.isFunction(box.downloads.downloadFile))
    })
  )

  it.layer(Box.makeLayer(BoxDeveloperTokenConfig.make({ token: Redacted.make("box-token") })))((it) => {
    it.effect("builds a developer-token layer from explicit configuration", () => offersOperations)
  })

  it.layer(
    Box.makeCcgLayer(
      BoxCcgConfig.make({
        clientId: "client-id",
        clientSecret: Redacted.make("client-secret"),
        enterpriseId: O.some("enterprise-id")
      })
    )
  )((it) => {
    it.effect("builds a client-credentials layer from explicit configuration", () => offersOperations)
  })

  it.layer(
    Box.layer.pipe(Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ CLOUD_BOX_TOKEN: "box-token" }))))
  )((it) => {
    it.effect("builds the live developer-token layer from CLOUD_BOX_TOKEN", () => offersOperations)
  })
})

describe("BoxConfig", () => {
  /** The configuration layer over a stand-in environment. */
  const configOver = (environment: unknown): Layer.Layer<BoxConfig, BoxError> =>
    BoxConfig.layer.pipe(Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(environment))))

  it.layer(configOver({ CLOUD_BOX_TOKEN: "a token" }))((it) => {
    it.effect(
      "reads the developer token from CLOUD_BOX_TOKEN",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, BoxConfig> {
        const config = yield* BoxConfig

        strictEqual(config.token.pipe(Redacted.value), "a token")
      })
    )
  })

  it.effect(
    "fails as Config when CLOUD_BOX_TOKEN is missing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const error = yield* configOver({}).pipe(Layer.build, Effect.scoped, failureOf)

      strictEqual(error.reason, "Config")
      strictEqual(error.sdkVersion, boxSdkVersion)
    })
  )

  it.effect(
    "refuses a grant with both subjects or neither",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const secret = Redacted.make("a secret")
      const decode = S.decodeUnknownEffect(BoxCcgConfig)

      const neither = yield* Effect.isFailure(decode({ clientId: "a client", clientSecret: secret }))
      const both = yield* Effect.isFailure(
        decode({ clientId: "a client", clientSecret: secret, enterpriseId: "1", userId: "2" })
      )
      const one = yield* Effect.isFailure(decode({ clientId: "a client", clientSecret: secret, userId: "2" }))

      assertTrue(neither)
      assertTrue(both)
      assertTrue(!one)
    })
  )
})
