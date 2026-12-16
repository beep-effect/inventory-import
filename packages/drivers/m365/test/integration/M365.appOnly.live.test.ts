/**
 * The app-only lane against Microsoft Graph itself, scoped to one mailbox: it lists the contact folders, reads a page
 * of messages and the master categories, and, each only on its own opt-in, creates one marked synthetic contact and one
 * uniquely keyed event, finds each again and deletes it. Every case skips unless the `M365_APP_ONLY_*` settings are
 * set, not blank and not unresolved `op://` references.
 *
 * @packageDocumentation
 */

import { describe, layer } from "@effect/vitest"
import { assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import type * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import type * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import type { TestContext } from "vitest"

import type { M365Shape } from "@beep/m365/M365"
import {
  M365,
  M365ContactDraft,
  M365CreateContactRequest,
  M365CreateEventRequest,
  M365DeleteContactRequest,
  M365DeleteEventRequest,
  M365EventDraft,
  M365FindEventsByIdempotencyKeyRequest,
  M365ListContactFoldersRequest,
  M365ListContactsRequest,
  M365ListMasterCategoriesRequest,
  M365ListMessagesRequest,
  M365_CONTACT_SEED_PROPERTY_ID,
  m365AllDayWindow
} from "@beep/m365/M365"
import { M365AppOnlyConfigInput, M365CertificateCredential } from "@beep/m365/M365Config"
import type { M365Error } from "@beep/m365/M365Error"
import type { GraphContact } from "@beep/m365/M365Graph"
import { GraphContactProperty } from "@beep/m365/M365Graph"
import { addDays, todayEffect } from "@beep/schema/LocalDate"

import { LiveLane, liveLaneLayer } from "../support/liveLane.ts"
import { optedIn, setting } from "../support/liveSettings.ts"

const SKIP_MESSAGE =
  "Live app-only Graph calls need M365_APP_ONLY_{CLIENT_ID,TENANT_ID,MAILBOX,CERT_PRIVATE_KEY,CERT_THUMBPRINT_SHA256}."

const SEED_CATEGORY = "beep-practice-contacts-seed"

/** The settings of the live cases. */
interface LiveEnv {
  readonly clientId: string
  readonly mailbox: string
  readonly privateKey: string
  readonly tenantId: string
  readonly thumbprintSha256: string
}

/** What a live case does once its settings are found. */
type LiveCase = (input: {
  readonly m365: M365Shape
  readonly userId: O.Option<string>
}) => Effect.Effect<void, M365Error | Config.ConfigError>

/** Every setting the cases need, or none when one is missing. */
const liveEnv = Effect.all(
  {
    clientId: setting("M365_APP_ONLY_CLIENT_ID"),
    mailbox: setting("M365_APP_ONLY_MAILBOX"),
    privateKey: setting("M365_APP_ONLY_CERT_PRIVATE_KEY"),
    tenantId: setting("M365_APP_ONLY_TENANT_ID"),
    thumbprintSha256: setting("M365_APP_ONLY_CERT_THUMBPRINT_SHA256")
  },
  { concurrency: 1 }
).pipe(Effect.map(O.all))

/** The live app-only lane for the settings, with no retries. */
const liveLayer = (env: LiveEnv): Layer.Layer<M365, M365Error> =>
  M365.makeAppOnlyLiveLayer(
    M365AppOnlyConfigInput.make({
      clientId: env.clientId,
      maxRetries: S.Natural.make(0),
      credential: M365CertificateCredential.make({
        privateKey: Redacted.make(env.privateKey),
        thumbprintSha256: env.thumbprintSha256
      }),
      tenantId: env.tenantId
    })
  )

/** The app-only lane of the suite, scoped to the configured mailbox. */
const liveLane = liveLaneLayer({
  env: liveEnv,
  layer: liveLayer,
  userId: (env) => O.some(env.mailbox)
})

/** Runs a live case over the scoped mailbox, skipping it when a setting is missing or its opt-in is not set. */
const whenConfigured = Effect.fnUntraced(function* (live: {
  readonly context: TestContext
  readonly optIn: O.Option<string>
  readonly body: LiveCase
}): Effect.fn.Return<void, M365Error | Config.ConfigError, LiveLane> {
  const lane = yield* LiveLane
  const allowed = yield* O.match(live.optIn, { onNone: () => Effect.succeed(true), onSome: optedIn })
  const ready = allowed ? lane.found : O.none()
  return yield* O.match(ready, {
    onNone: () => Effect.sync(() => live.context.skip(SKIP_MESSAGE)),
    onSome: live.body
  })
})

/** Whether a contact is the one created, still carrying its marker and seed category. */
const isMarked =
  (input: { readonly id: string; readonly marker: string }) =>
  (contact: GraphContact): boolean =>
    contact.id === input.id &&
    O.exists(contact.singleValueExtendedProperties, (properties) =>
      A.some(properties, (property) => property.id === M365_CONTACT_SEED_PROPERTY_ID && property.value === input.marker)
    ) &&
    O.exists(contact.categories, A.contains(SEED_CATEGORY))

/** Whether a page of contacts, or a page after it, holds the marked contact. */
const findMarked = Effect.fnUntraced(function* (input: {
  readonly m365: M365Shape
  readonly userId: O.Option<string>
  readonly id: string
  readonly marker: string
  readonly nextLink: O.Option<string>
}): Effect.fn.Return<boolean, M365Error> {
  const page = yield* input.m365.listContacts(
    M365ListContactsRequest.make({ userId: input.userId, nextLink: input.nextLink, expandMarker: true })
  )
  return A.some(page.value, isMarked(input))
    ? true
    : yield* O.match(page["@odata.nextLink"], {
        onNone: () => Effect.succeed(false),
        onSome: (next) => findMarked({ ...input, nextLink: O.some(next) })
      })
})

describe("@beep/m365 app-only live integration (M365_APP_ONLY_*)", () => {
  layer(liveLane, { excludeTestServices: true, timeout: "60 seconds" })("the scoped mailbox", (it) => {
    it.effect(
      "contacts smoke: lists the contact folders of the scoped mailbox",
      Effect.fnUntraced(function* (
        context: TestContext
      ): Effect.fn.Return<void, M365Error | Config.ConfigError, LiveLane> {
        yield* whenConfigured({
          context,
          optIn: O.none(),
          body: ({ m365, userId }) =>
            m365.listContactFolders(M365ListContactFoldersRequest.make({ userId })).pipe(Effect.asVoid)
        })
      })
    )

    it.effect(
      "contacts smoke: creates one marked synthetic contact, reads it back, and deletes it (M365_LIVE_CONTACTS_WRITE=1)",
      Effect.fnUntraced(function* (
        context: TestContext
      ): Effect.fn.Return<void, M365Error | Config.ConfigError, LiveLane> {
        yield* whenConfigured({
          context,
          optIn: O.some("M365_LIVE_CONTACTS_WRITE"),
          body: Effect.fnUntraced(function* ({ m365, userId }): Effect.fn.Return<void, M365Error> {
            const millis = yield* Clock.currentTimeMillis
            const marker = `smoke-${millis}`
            const created = yield* m365.createContact(
              M365CreateContactRequest.make({
                userId,
                contact: M365ContactDraft.make({
                  displayName: "[beep contacts smoke] safe to delete",
                  emailAddresses: [],
                  businessPhones: [],
                  categories: [SEED_CATEGORY],
                  singleValueExtendedProperties: [
                    GraphContactProperty.make({ id: M365_CONTACT_SEED_PROPERTY_ID, value: marker })
                  ]
                })
              })
            )
            const found = yield* findMarked({ m365, userId, id: created.id, marker, nextLink: O.none() }).pipe(
              Effect.ensuring(
                m365.deleteContact(M365DeleteContactRequest.make({ userId, contactId: created.id })).pipe(Effect.orDie)
              )
            )

            assertTrue(found)
          })
        })
      })
    )

    it.effect(
      "reads one page of messages and the master categories of the scoped mailbox",
      Effect.fnUntraced(function* (
        context: TestContext
      ): Effect.fn.Return<void, M365Error | Config.ConfigError, LiveLane> {
        yield* whenConfigured({
          context,
          optIn: O.none(),
          body: Effect.fnUntraced(function* ({ m365, userId }): Effect.fn.Return<void, M365Error> {
            yield* m365.listMessages(M365ListMessagesRequest.make({ orderby: O.some("receivedDateTime desc"), userId }))
            yield* m365.listMasterCategories(M365ListMasterCategoriesRequest.make({ userId }))
          })
        })
      })
    )

    it.effect(
      "creates one uniquely keyed test event, finds it by key, and deletes it (M365_LIVE_WRITE=1)",
      Effect.fnUntraced(function* (
        context: TestContext
      ): Effect.fn.Return<void, M365Error | Config.ConfigError, LiveLane> {
        yield* whenConfigured({
          context,
          optIn: O.some("M365_LIVE_WRITE"),
          body: Effect.fnUntraced(function* ({ m365, userId }): Effect.fn.Return<void, M365Error> {
            const today = yield* todayEffect
            const millis = yield* Clock.currentTimeMillis
            const idempotencyKey = `beep-live-smoke:${millis}`
            const window = m365AllDayWindow(addDays(today, 1), "UTC")
            const created = yield* m365.createEvent(
              M365CreateEventRequest.make({
                event: M365EventDraft.make({
                  start: window.start,
                  end: window.end,
                  isAllDay: true,
                  showAs: O.some("free"),
                  subject: "[beep live smoke] safe to delete"
                }),
                idempotencyKey: O.some(idempotencyKey),
                userId
              })
            )
            const found = yield* m365
              .findEventsByIdempotencyKey(M365FindEventsByIdempotencyKeyRequest.make({ idempotencyKey, userId }))
              .pipe(
                Effect.ensuring(
                  m365.deleteEvent(M365DeleteEventRequest.make({ eventId: created.id, userId })).pipe(Effect.ignore)
                )
              )

            deepStrictEqual(
              A.map(found.value, (event) => event.id),
              [created.id]
            )
          })
        })
      })
    )
  })
})
