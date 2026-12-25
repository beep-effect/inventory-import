/**
 * Services shared by the model Worker's HTTP API and its scheduled work, the confirm-plan sweep, the item seed and the
 * finishing of cut-off confirms: the one session lookup, the catalog's stores and the access model's.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { WorkerEnvironment } from "@alchemy.run/cloudflare"
import * as Domain from "@alchemy.run/domain"

import type { AuditTrailStoreShape } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { AuditTrailStore } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { Mailer } from "@inventory/access-domain/People/Mailer.external"
import type { MemberRowStoreShape } from "@inventory/access-domain/People/MemberRowStore.port"
import { MemberRowStore } from "@inventory/access-domain/People/MemberRowStore.port"
import { OrganizationMirror } from "@inventory/access-domain/People/OrganizationMirror.port"
import type { PeopleListShape } from "@inventory/access-domain/People/PeopleList.port"
import { PeopleList } from "@inventory/access-domain/People/PeopleList.port"
import { demoClaims } from "@inventory/access-host/DemoInvitations.adapter"
import { MemberDirectoryD1 } from "@inventory/access-host/MemberDirectoryD1"
import { OrganizationMirrorBetterAuth } from "@inventory/access-host/OrganizationMirrorBetterAuth"
import { trialBrowserDatabaseLayer, trialConnection } from "@inventory/access-host/TrialPostgres"
import { CutOffConfirmsD1 } from "@inventory/catalog-host/CutOffConfirmsD1"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import { ItemsBeforeTheModelD1 } from "@inventory/catalog-host/ItemsBeforeTheModelD1"
import { Invariant } from "@inventory/kernel/Invariant"
import type { NoticeRecipientsShape } from "@inventory/kernel/NoticeRecipients"
import { NoticeRecipients } from "@inventory/kernel/NoticeRecipients"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup } from "@inventory/kernel/SessionLookup"

import { AccessStoresD1 } from "./Access.host.ts"
import { boundDatabase, receiptKeyBinding } from "./Bindings.rules.ts"
import { CatalogStoresD1 } from "./Catalog.host.ts"
import { catalogueOn } from "./CatalogueHistory.host.ts"
import { modelD1 } from "./Database.layer.ts"
import { KnowledgeStoresD1 } from "./Knowledge.host.ts"
import { departureOn, modelsOn } from "./Models.host.ts"
import { authDatabaseOver, secureCookiesSetting, sessionsOver } from "./SignIn.layer.ts"
import { ModelLogging, ModelObservability } from "./Telemetry.layer.ts"

/**
 * The directory and the Catalog's stores, confirm plans among them, capture one deferred client; the sweep reads the
 * same stores the models write. The access model's stores are built beside each session lookup, on its Better Auth.
 * Better Auth creates its Drizzle connection from the same binding for each execution.
 *
 * @category constructors
 */
export const modelServices = <A, E, R>(platform: Layer.Layer<A | Domain.Platform, E, R>) =>
  Layer.unwrap(
    Effect.gen(function* () {
      const env = yield* WorkerEnvironment
      const secureCookies = yield* secureCookiesSetting
      const database = boundDatabase(env)
      const sql = modelD1(database)
      // The session lookup and the access model's stores, over the site's database, or over the authentication
      // trial's when the stage binds one; each call is judged by the binding read then, so both answer alike.
      const connection = trialConnection(
        Effect.suspend(() => {
          const binding = env["AUTH_DATABASE"]
          return P.hasProperty(binding, "connectionString") && P.isString(binding.connectionString)
            ? Effect.succeed(binding.connectionString)
            : Effect.die(Invariant.make({ message: "The authentication trial has no PostgreSQL connection." }))
        })
      )
      const databaseContext = yield* Layer.build(sql)
      const trial = () => (O.isSome(R.get(env, "AUTH_DATABASE")) ? O.some(connection) : O.none())
      const departure = yield* departureOn({
        trial,
        retainedCopy: env["AUTH_RETAINED_COPY"] === "true",
        history: O.map(R.get(env, "CATALOGUE"), () => catalogueOn(() => env["CATALOGUE"]))
      }).pipe(Effect.provideContext(databaseContext))
      const signedIn = Layer.effectContext(
        Effect.gen(function* () {
          const primaryContext = yield* Layer.build(
            sessionsOver({
              auth: authDatabaseOver(database),
              directory: MemberDirectoryD1,
              secureCookies
            })
          )
          const integratedContext = yield* Layer.build(
            sessionsOver({
              auth: trialBrowserDatabaseLayer({ connection, database }),
              directory: MemberDirectoryD1,
              secureCookies
            })
          )
          // The access model's stores name people through the Better Auth each lookup was built on.
          const primaryAccess = yield* Layer.build(
            AccessStoresD1.pipe(
              Layer.provide(OrganizationMirror.none),
              Layer.provide(Layer.succeedContext(primaryContext))
            )
          )
          const integratedAccess = yield* Layer.build(
            AccessStoresD1.pipe(
              Layer.provide(OrganizationMirrorBetterAuth),
              Layer.provide(Layer.succeedContext(integratedContext))
            )
          )
          const primary = Context.merge(primaryContext, primaryAccess)
          const integrated = Context.merge(integratedContext, integratedAccess)
          const current = () => (O.isSome(R.get(env, "AUTH_DATABASE")) ? integrated : primary)
          const verdictOf: SessionLookupShape["verdictOf"] = Effect.fn("SessionLookup.verdictOf")((headers) =>
            Context.get(current(), SessionLookup).verdictOf(headers)
          )
          const memberNow: SessionLookupShape["memberNow"] = Effect.fn("SessionLookup.memberNow")((member) =>
            Context.get(current(), SessionLookup).memberNow(member)
          )
          const operatorOf: SessionLookupShape["operatorOf"] = Effect.fn("SessionLookup.operatorOf")((headers) =>
            Context.get(current(), SessionLookup).operatorOf(headers)
          )
          const write: MemberRowStoreShape["write"] = Effect.fn("MemberRowStore.write")((change) =>
            Context.get(current(), MemberRowStore).write(change)
          )
          const list: PeopleListShape["list"] = Effect.fn("PeopleList.list")((organization) =>
            Context.get(current(), PeopleList).list(organization)
          )
          const recent: AuditTrailStoreShape["recent"] = Effect.fn("AuditTrailStore.recent")((query) =>
            Context.get(current(), AuditTrailStore).recent(query)
          )
          const count: AuditTrailStoreShape["count"] = Effect.fn("AuditTrailStore.count")((organization) =>
            Context.get(current(), AuditTrailStore).count(organization)
          )
          const recipientOf: NoticeRecipientsShape["recipientOf"] = Effect.fn("NoticeRecipients.recipientOf")(
            (member) => Context.get(current(), NoticeRecipients).recipientOf(member)
          )
          return Context.make(SessionLookup, SessionLookup.of({ verdictOf, memberNow, operatorOf })).pipe(
            Context.add(MemberRowStore, MemberRowStore.of({ write })),
            Context.add(PeopleList, PeopleList.of({ list })),
            Context.add(AuditTrailStore, AuditTrailStore.of({ recent, count })),
            Context.add(NoticeRecipients, NoticeRecipients.of({ recipientOf })),
            // The sender reads no database, so both lookups share it.
            Context.add(Mailer, Context.get(primary, Mailer))
          )
        })
      ).pipe(Layer.provide(ModelLogging))
      const catalogStores = O.match(departure.history, {
        onNone: () => CatalogStoresD1,
        onSome: (history) => Layer.merge(CatalogStoresD1, history.layer(departure.records))
      })
      const models = modelsOn({
        departure,
        platform,
        sessions: signedIn,
        catalogStores,
        accessStores: signedIn,
        demoClaims: { grant: (invitationId) => Effect.flatMap(database, (db) => demoClaims(db).grant(invitationId)) },
        knowledgeStores: KnowledgeStoresD1,
        // Every isolate of the Worker signs with the stack's one secret, so a receipt one signs, another checks.
        receipts: Domain.SecretReceiptKey(Config.Redacted(receiptKeyBinding))
      })
      // The item seed's cron reads the items stored before the model from the same database the models write, the
      // cut-off confirms' cron finds them there and writes each with the site's own import store, and the probe
      // recheck's cron reads the knowledge model's version rows and probes as the model does.
      const finishing = Layer.merge(CutOffConfirmsD1, ImportStoreD1).pipe(
        Layer.provideMerge(SecureRandom.layerWebCrypto)
      )
      return Layer.mergeAll(
        models,
        catalogStores,
        ItemsBeforeTheModelD1,
        finishing,
        KnowledgeStoresD1,
        ModelObservability
      ).pipe(Layer.provide(sql))
    })
  )
