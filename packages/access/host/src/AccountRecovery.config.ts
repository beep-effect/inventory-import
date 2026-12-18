/**
 * Account-private authenticator recovery in the PostgreSQL stage's browser handler.
 * The {@link accountRecovery} plugin limits account review and resets to {@link namedOperators}.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { createAuthEndpoint, freshSessionMiddleware, sensitiveSessionMiddleware } from "better-auth/api"
import type { Pool } from "pg"

import { hook } from "@beep/better-auth/Hooks"
import { EmailString } from "@beep/schema/Email"

import { RequestId, UserId } from "@inventory/kernel/Ids"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"
import { recoveryActivity, resetAuthenticator, reviewRecoveryAccount } from "./internal/recoveryActivity.ts"

const operatorList = S.String.pipe(
  S.decodeTo(S.Array(EmailString), {
    decode: SchemaGetter.split(),
    encode: SchemaGetter.transform((emails) => A.join(emails, ","))
  })
)

/**
 * Read the stage's explicitly named operator accounts. An unconfigured stage grants no operator authority.
 * {@link accountRecovery} limits review and resets to these operators. A nonempty list disables self-service
 * creation in {@link organizationCreation}.
 *
 * @category programs
 */
export const namedOperators = Config.schema(operatorList, "AUTH_OPERATOR_EMAILS").pipe(Config.withDefault([]))

/**
 * Resolve self-service organization creation from the host route and the list parsed by {@link namedOperators}.
 *
 * @category constructors
 */
export const organizationCreation = (host: { readonly postgresAuth?: boolean }) =>
  namedOperators.pipe(
    Config.map((operators) => ({
      operators,
      canCreateOrganization: host.postgresAuth === true ? false : A.isReadonlyArrayEmpty(operators)
    }))
  )

/**
 * An {@link AuthPluginDeclaration} exposing {@link recoveryActivity} for personal history and
 * {@link reviewRecoveryAccount} followed by {@link resetAuthenticator} for operators from {@link namedOperators}.
 * All three endpoints use the session store.
 *
 * @category constructors
 */
export const accountRecovery = (input: {
  readonly pool: Pool
  readonly operators: ReadonlyArray<string>
}): AuthPluginDeclaration => ({
  id: "account-recovery",
  stores: PluginStores.Enum.Postgres,
  plugins: [
    {
      id: "account-recovery",
      endpoints: {
        recoveryActivity: createAuthEndpoint(
          "/account-recovery/activity",
          {
            method: "GET",
            query: S.toStandardSchemaV1(S.Struct({ target: S.OptionFromOptionalKey(UserId) })),
            use: [sensitiveSessionMiddleware]
          },
          (ctx) => {
            const { session, user } = ctx.context.session
            ctx.setHeader("Cache-Control", "private, no-store")
            return recoveryActivity({
              ...input,
              actor: { userId: user.id, sessionId: session.id },
              target: ctx.query.target
            }).pipe(hook)
          }
        ),
        reviewRecoveryAccount: createAuthEndpoint(
          "/account-recovery/review",
          {
            method: "POST",
            body: S.toStandardSchemaV1(S.Struct({ email: EmailString })),
            use: [sensitiveSessionMiddleware]
          },
          (ctx) => {
            const { session, user } = ctx.context.session
            ctx.setHeader("Cache-Control", "private, no-store")
            return reviewRecoveryAccount({
              ...input,
              actor: { userId: user.id, sessionId: session.id },
              email: ctx.body.email
            }).pipe(hook)
          }
        ),
        resetLostAuthenticator: createAuthEndpoint(
          "/account-recovery/reset",
          {
            method: "POST",
            body: S.toStandardSchemaV1(
              S.Struct({
                target: UserId,
                factorId: S.NonEmptyString,
                operationId: RequestId,
                identityVerified: S.Literal(true)
              })
            ),
            use: [freshSessionMiddleware]
          },
          (ctx) => {
            const { session, user } = ctx.context.session
            ctx.setHeader("Cache-Control", "private, no-store")
            return resetAuthenticator({
              ...input,
              target: ctx.body.target,
              operationId: ctx.body.operationId,
              factorId: ctx.body.factorId,
              actor: { userId: user.id, sessionId: session.id }
            }).pipe(Effect.as({ status: true }), hook)
          }
        )
      }
    }
  ],
  disabledPaths: []
})
