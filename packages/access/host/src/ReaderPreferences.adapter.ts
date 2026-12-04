/**
 * The reader's preferences on D1. Only a signed-in account and its actual membership supply stored settings.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SqlSchema from "effect/sql/SqlSchema"

import { and, eq, isNull, sql } from "drizzle-orm"
import { QueryBuilder } from "drizzle-orm/sqlite-core"

import { D1 } from "@beep/d1/D1"
import { Drizzle } from "@beep/d1/Drizzle"
import { Shipped } from "@beep/locale/LocaleTag"

import { ReaderSettings } from "@inventory/access-contract/Session/values/ReaderSettings.value"
import { SignedInUser } from "@inventory/access-domain/Session/values/SignedInUser.value"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { member } from "./Member.table.ts"
import { organization } from "./Organization.table.ts"
import { user } from "./User.table.ts"
import { $I } from "./internal/identity.ts"
import { drizzleReads } from "./internal/reads.ts"
import { readRefused, writeRefused } from "./internal/storage.ts"

/**
 * Read a signed-in account's preferences, or save the language for the member who chose it.
 *
 * @category services
 */
export interface ReaderPreferencesShape {
  readonly read: (user: SignedInUser) => Effect.Effect<O.Option<ReaderSettings>, StorageUnavailable>
  readonly save: (choice: {
    readonly member: Member
    readonly language: Shipped
  }) => Effect.Effect<void, StorageUnavailable | NotSignedIn>
}

/**
 * Read and save account-level language and time-zone preferences.
 *
 * @category services
 */
export class ReaderPreferences extends Context.Service<ReaderPreferences, ReaderPreferencesShape>()(
  $I.id("ReaderPreferences")
) {}

/**
 * The organization's default language for a user: of the active membership, or else of the earliest, as the member
 * directory picks it. A subquery of the user's row.
 */
const defaultLanguageOf = (active: O.Option<string>) =>
  new QueryBuilder()
    .select({ defaultLanguage: organization.defaultLanguage })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(
      O.match(active, {
        onNone: () => eq(member.userId, user.id),
        onSome: (id) => and(eq(member.userId, user.id), eq(member.organizationId, id))
      })
    )
    .orderBy(member.createdAt, member.id)
    .limit(1)

/**
 * Looks up the same active or earliest membership as the member directory; read and written through Drizzle.
 *
 * @category layers
 */
export const ReaderPreferencesD1 = Layer.effect(
  ReaderPreferences,
  Effect.gen(function* () {
    const query = yield* drizzleReads
    const { batch } = yield* D1
    const find = SqlSchema.findOneOption({
      Request: SignedInUser,
      Result: ReaderSettings,
      execute: ({ userId, active }) =>
        query((db) =>
          db
            .select({
              language: user.language,
              timeZone: user.timeZone,
              defaultLanguage: sql<string | null>`${defaultLanguageOf(active)}`
            })
            .from(user)
            .where(eq(user.id, userId))
        )
    })
    // The account of a current member of the organization: a removed member changes nobody's language.
    const change = yield* Drizzle.statement({
      Request: S.Struct({ member: MemberId, organization: OrganizationId, language: Shipped }),
      Result: S.Array(S.Struct({ language: Shipped })),
      build: ({ request: r, db }) =>
        db
          .update(user)
          .set({ language: r.language })
          .where(
            eq(
              user.id,
              sql`${new QueryBuilder()
                .select({ userId: member.userId })
                .from(member)
                .where(
                  and(eq(member.id, r.member), eq(member.organizationId, r.organization), isNull(member.removedAt))
                )}`
            )
          )
          .returning({ language: user.language })
    })
    const read: ReaderPreferencesShape["read"] = (user) => find(user).pipe(readRefused("ReaderPreferences.read"))
    const save: ReaderPreferencesShape["save"] = Effect.fn("ReaderPreferences.save")(function* ({
      member,
      language
    }): Effect.fn.Return<void, StorageUnavailable | NotSignedIn> {
      const [rows] = yield* batch([change({ member: member.id, organization: member.organizationId, language })]).pipe(
        writeRefused("ReaderPreferences.save")
      )
      if (A.isReadonlyArrayEmpty(rows))
        return yield* NotSignedIn.make({ detail: AccessReason.cases.MembershipChanged.make({}) })
    })
    return ReaderPreferences.of({ read, save })
  })
).pipe(Layer.provide(Drizzle.layer))
