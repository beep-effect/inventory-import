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
import * as SqlClient from "effect/sql/SqlClient"
import * as SqlSchema from "effect/sql/SqlSchema"

import { D1 } from "@beep/d1/D1"
import { Shipped } from "@beep/locale/LocaleTag"

import { ReaderSettings } from "@inventory/access-contract/Session/values/ReaderSettings.value"
import { SignedInUser } from "@inventory/access-domain/Session/values/SignedInUser.value"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $AccessHostId } from "./internal/identity.ts"
import { readRefused, writeRefused } from "./internal/storage.ts"

const $I = $AccessHostId.create("ReaderPreferences")

/** Read a signed-in account's preferences, or save the language for the member who chose it. */
export interface ReaderPreferencesShape {
  readonly read: (user: SignedInUser) => Effect.Effect<O.Option<ReaderSettings>, StorageUnavailable>
  readonly save: (choice: {
    readonly member: Member
    readonly language: Shipped
  }) => Effect.Effect<void, StorageUnavailable | NotSignedIn>
}

export class ReaderPreferences extends Context.Service<ReaderPreferences, ReaderPreferencesShape>()(
  $I`ReaderPreferences`
) {}

/** Looks up the same active or earliest membership as the member directory. */
export const ReaderPreferencesD1 = Layer.effect(
  ReaderPreferences,
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    const { batch } = yield* D1
    const find = SqlSchema.findOneOption({
      Request: SignedInUser,
      Result: ReaderSettings,
      execute: ({ userId, active }) => sql`SELECT u.language, u.timeZone,
      (SELECT o.defaultLanguage FROM member m JOIN organization o ON o.id = m.organizationId
       WHERE m.userId = u.id ${O.match(active, { onNone: () => sql``, onSome: (id) => sql`AND m.organizationId = ${id}` })}
       ORDER BY m.createdAt, m.id LIMIT 1) AS defaultLanguage
      FROM user u WHERE u.id = ${userId}`
    })
    const change = D1.statement({
      Request: S.Struct({ member: MemberId, organization: OrganizationId, language: Shipped }),
      Result: S.Array(S.Struct({ language: Shipped })),
      execute: (r) => sql`UPDATE user SET language = ${r.language} WHERE id =
      (SELECT userId FROM member WHERE id = ${r.member} AND organizationId = ${r.organization} AND removedAt IS NULL)
      RETURNING language`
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
)
