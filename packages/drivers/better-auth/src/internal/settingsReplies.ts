/**
 * The account settings responses the installed Better Auth plugins send to the browser.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { AccountSession, AuthenticatorEnrollment, ConsentedApp } from "../BetterAuthClient.schema.ts"
import { $I } from "./identity.ts"

class ListedSession extends S.Opaque<ListedSession, { readonly brand: unique symbol }>()(
  S.Struct({
    id: AccountSession.fields.id,
    token: AccountSession.fields.token,
    userAgent: AccountSession.fields.device,
    updatedAt: AccountSession.fields.updatedAt,
    expiresAt: AccountSession.fields.expiresAt
  }).pipe($I.annotate("ListedSession", { description: "One active session as returned by Better Auth" }))
) {}

class CurrentSessionId extends S.Opaque<CurrentSessionId, { readonly brand: unique symbol }>()(
  S.Struct({ id: AccountSession.fields.id }).pipe(
    $I.annotate("CurrentSessionId", { description: "The identifier of the session using this browser" })
  )
) {}

class LinkedLogin extends S.Opaque<LinkedLogin, { readonly brand: unique symbol }>()(
  S.Struct({
    providerId: S.NonEmptyString.annotateKey({ description: "The provider of the linked login" })
  }).pipe($I.annotate("LinkedLogin", { description: "The provider on one account linked to this member" }))
) {}

class Consent extends S.Opaque<Consent, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ConsentedApp.fields.id,
    clientId: ConsentedApp.fields.clientId,
    scopes: ConsentedApp.fields.scopes,
    referenceId: ConsentedApp.fields.referenceId
  }).pipe($I.annotate("Consent", { description: "One consent before reading its app's display name" }))
) {}

/**
 * The active sessions, including their reported user agents
 *
 * @see {@link listedSessions.Encoded} for the session rows returned by Better Auth
 * @category models
 */
export const listedSessions = S.Array(ListedSession.annotateKey({ description: "One active session" })).pipe(
  $I.annotate("ListedSessions", { description: "The active sessions, including their reported user agents" })
)
export type listedSessions = typeof listedSessions.Type
export declare namespace listedSessions {
  /**
   * The session rows returned by better auth.
   *
   * @see {@link listedSessions} for the schema that checks the session rows returned by Better Auth
   * @category models
   */
  export type Encoded = ReadonlyArray<{
    readonly id: string
    readonly token: string
    readonly userAgent?: string | null | undefined
    readonly updatedAt: Date
    readonly expiresAt: Date
  }>
}

/**
 * The current session read alongside the member's session list
 *
 * @see {@link CurrentSession.Encoded} for the identifier of the current browser session
 * @category models
 */
export class CurrentSession extends S.Opaque<CurrentSession, { readonly brand: unique symbol }>()(
  S.Struct({
    session: CurrentSessionId.annotateKey({ description: "The session whose cookie accompanies the request" })
  }).pipe(
    $I.annotate("CurrentSession", { description: "The current session read alongside the member's session list" })
  )
) {}
export declare namespace CurrentSession {
  /**
   * The identifier of the current browser session.
   *
   * @see {@link CurrentSession} for the schema that checks the identifier of the current browser session
   * @category models
   */
  export interface Encoded {
    readonly session: { readonly id: string }
  }
}

/**
 * Login accounts can include a credential or an SSO provider as well as a social provider
 *
 * @see {@link linkedLogins.Encoded} for the provider identifiers linked to the account
 * @category models
 */
export const linkedLogins = S.Array(LinkedLogin.annotateKey({ description: "One linked login" })).pipe(
  $I.annotate("LinkedLogins", {
    description: "Login accounts can include a credential or an SSO provider as well as a social provider"
  })
)
export type linkedLogins = typeof linkedLogins.Type
export declare namespace linkedLogins {
  /**
   * The provider identifiers linked to the account.
   *
   * @see {@link linkedLogins} for the schema that checks the provider identifiers linked to the account
   * @category models
   */
  export type Encoded = ReadonlyArray<{ readonly providerId: string }>
}

/**
 * OAuth consents belonging to this member
 *
 * @see {@link consents.Encoded} for the grants returned by the authorization server
 * @category models
 */
export const consents = S.Array(Consent.annotateKey({ description: "One consent for an OAuth client" })).pipe(
  $I.annotate("Consents", { description: "OAuth consents belonging to this member" })
)
export type consents = typeof consents.Type
export declare namespace consents {
  /**
   * The grants returned by the authorization server.
   *
   * @see {@link consents} for the schema that checks the grants returned by the authorization server
   * @category models
   */
  export type Encoded = ReadonlyArray<{
    readonly id: string
    readonly clientId: string
    readonly scopes: ReadonlyArray<string>
    readonly referenceId?: string | null | undefined
  }>
}

/**
 * The public display name of an OAuth client
 *
 * @see {@link OAuthClientName.Encoded} for the registered application name
 * @category models
 */
export class OAuthClientName extends S.Opaque<OAuthClientName, { readonly brand: unique symbol }>()(
  S.Struct({
    client_name: ConsentedApp.fields.name
  }).pipe($I.annotate("OAuthClientName", { description: "The public display name of an OAuth client" }))
) {}
export declare namespace OAuthClientName {
  /**
   * The registered application name.
   *
   * @see {@link OAuthClientName} for the schema that checks the registered application name
   * @category models
   */
  export interface Encoded {
    readonly client_name?: string | null | undefined
  }
}

/**
 * Better Auth confirmed that the session is no longer active
 *
 * @see {@link SessionRevoked.Encoded} for the confirmation of a session revocation
 * @category models
 */
export class SessionRevoked extends S.Opaque<SessionRevoked, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.Literal(true).annotateKey({ description: "Whether the target session was removed" })
  }).pipe($I.annotate("SessionRevoked", { description: "Better Auth confirmed that the session is no longer active" }))
) {}
export declare namespace SessionRevoked {
  /**
   * The confirmation of a session revocation.
   *
   * @see {@link SessionRevoked} for the schema that checks the confirmation of a session revocation
   * @category models
   */
  export interface Encoded {
    readonly status: true
  }
}

/**
 * The new recovery codes returned by Better Auth
 *
 * @see {@link NewBackupCodes.Encoded} for the replacement codes and rotation status
 * @category models
 */
export class NewBackupCodes extends S.Opaque<NewBackupCodes, { readonly brand: unique symbol }>()(
  S.Struct({
    backupCodes: AuthenticatorEnrollment.fields.backupCodes
  }).pipe($I.annotate("NewBackupCodes", { description: "The new recovery codes returned by Better Auth" }))
) {}
export declare namespace NewBackupCodes {
  /**
   * The replacement codes and rotation status.
   *
   * @see {@link NewBackupCodes} for the schema that checks the replacement codes and rotation status
   * @category models
   */
  export interface Encoded {
    readonly backupCodes: readonly [string, ...ReadonlyArray<string>]
  }
}
