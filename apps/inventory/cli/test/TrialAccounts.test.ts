/**
 * The account-flows check verifies one-time handoff, username claims, shared-browser sessions, two-factor challenges
 * and second-operator recovery against a stateful stage twin and fails when any security invariant is violated.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { vi } from "vitest"

import { withStatics } from "@beep/schema/SchemaUtils"

import { CommandFailed } from "../src/Cli.errors.ts"
import { authTrialAccountsCommand, totpFromUri } from "../src/commands/Auth/AuthTrialAccounts.command.ts"
import { ranAgainst } from "./support/folder.ts"

const host = "inventory-website-auth-integration.account.workers.dev"
const origin = `https://${host}`
const env = {
  AUTH_INTEGRATION_TURNSTILE_HOST: host,
  AUTH_INTEGRATION_REVIEWER_PASSWORD: "reviewer-password-for-tests",
  AUTH_INTEGRATION_OPERATOR_PASSWORD: "operator-password-for-tests",
  AUTH_INTEGRATION_OPERATOR_TWO_PASSWORD: "operator-two-password-for-tests",
  AUTH_INTEGRATION_NORTHLINE_PASSWORD: "northline-password-for-tests"
}

const BodyFields = S.fromJsonString(S.Record(S.String, S.Unknown)).pipe(
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)
const Lowercase = S.String.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

const userIdByEmail: Readonly<Record<string, string>> = {
  "reviewer@inventory-trial.invalid": "usr_reviewer",
  "northline-member@inventory-trial.invalid": "usr_northline_only",
  "operator@inventory-trial.invalid": "usr_operator",
  "operator-two@inventory-trial.invalid": "usr_operator_two"
}

const orgsByUser: Readonly<Record<string, ReadonlyArray<string>>> = {
  usr_reviewer: ["org_prairie", "org_northline"],
  usr_northline_only: ["org_northline"],
  usr_operator: [],
  usr_operator_two: []
}

const isOperator = (userId: string): boolean => userId === "usr_operator" || userId === "usr_operator_two"

const parseCookies = (header: string): Record<string, string> => {
  const out: Record<string, string> = {}
  for (const part of Str.split(header, ";")) {
    const clean = Str.replace(/^\s+|\s+$/g, "")(part)
    Str.indexOf(clean, "=").pipe(
      O.filter((idx) => idx > 0),
      O.map((idx) => {
        out[Str.slice(clean, 0, idx)] = Str.slice(clean, idx + 1)
      })
    )
  }
  return out
}

const decodeBody = (body: unknown): Record<string, unknown> => {
  const text = P.isString(body)
    ? O.some(body)
    : body instanceof Uint8Array || body instanceof ArrayBuffer
      ? O.some(new TextDecoder().decode(body))
      : O.none<string>()
  return text.pipe(
    O.filter(Str.isNonEmpty),
    O.flatMap(BodyFields.decodeUnknownOption),
    O.getOrElse((): Record<string, unknown> => ({}))
  )
}

const sessionCookieName = "__Secure-inventory.session_token"
const twoFactorCookieName = "__Secure-inventory.two_factor"
const trustCookieName = "__Secure-inventory.trust_device"
const multiPrefix = "__Secure-inventory.session_token_multi-"
const sampleTotpUri = "otpauth://totp/Inventory:test?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Inventory"

interface InterceptInput {
  readonly method: string
  readonly pathname: string
  readonly search: string
  readonly body: Readonly<Record<string, unknown>>
}

interface SessionRecord {
  readonly token: string
  readonly userId: string
  readonly orgId: string
}

interface HandoffRecord {
  readonly userId: string
  readonly orgId: string
  readonly sourceToken: string
  readonly used: boolean
}

interface RecoveryEntry {
  readonly actorId: string
  readonly actorName: string
  readonly createdAt: string
}

interface RouteContext {
  readonly request: Request
  readonly url: URL
  readonly pathname: string
  readonly body: Readonly<Record<string, unknown>>
  readonly cookies: Readonly<Record<string, string>>
  readonly activeToken: O.Option<string>
  readonly activeSession: O.Option<SessionRecord>
}

interface BrowserAccountMatch {
  readonly token: string
  readonly userId: string
}

const jsonResponse = (input: { readonly text: string; readonly status: number }): Response =>
  new Response(input.text, { status: input.status, headers: { "content-type": "application/json" } })

const jsonWithCookies = (input: {
  readonly body: unknown
  readonly status: number
  readonly cookies: ReadonlyArray<string>
}) => {
  const headers = new Headers()
  for (const cookie of input.cookies) headers.append("set-cookie", cookie)
  return Response.json(input.body, { status: input.status, headers })
}

const activeOrgOf = (userId: string): string =>
  O.fromUndefinedOr(orgsByUser[userId]).pipe(
    O.flatMap((allowed) => A.get(allowed, 0)),
    O.getOrElse(() => "")
  )

const textField = (input: {
  readonly body: Readonly<Record<string, unknown>>
  readonly key: string
}): O.Option<string> => O.fromUndefinedOr(input.body[input.key]).pipe(O.filter(P.isString))

const entryFor = (userId: string) => ({ id: userId, name: userId, email: `${userId}@example.test` })

const unauthorized = () => Response.json({ code: "UNAUTHORIZED", message: "Unauthorized" }, { status: 401 })

const browserAccountChanged = () =>
  Response.json({ code: "BROWSER_ACCOUNT_CHANGED", message: "Changed" }, { status: 409 })

const recoveryForbidden = () => Response.json({ code: "RECOVERY_FORBIDDEN", message: "Forbidden" }, { status: 403 })

const canRecover = (input: { readonly actorId: string; readonly targetId: string }): boolean =>
  isOperator(input.actorId) && input.targetId !== input.actorId

const respondAuthed = (input: {
  readonly active: O.Option<SessionRecord>
  readonly run: (session: SessionRecord) => Response
}): Response =>
  O.match(input.active, {
    onNone: unauthorized,
    onSome: input.run
  })

const makeStageFetch = (intercept: (input: InterceptInput) => O.Option<Response>): typeof globalThis.fetch => {
  let seq = 0
  const nextId = (prefix: string) => {
    seq += 1
    return `${prefix}-${seq}`
  }
  const sessions: Record<string, SessionRecord> = {}
  const trustGrants: Record<string, string> = {}
  const handoffs: Record<string, HandoffRecord> = {}
  const usernameOwner: Record<string, string> = {}
  const ownerUsername: Record<string, string> = {}
  const twoFactorActive: Record<string, boolean> = {}
  const consumedBackupCodes: Record<string, boolean> = {}
  const recoveryLog: Record<string, ReadonlyArray<RecoveryEntry>> = {
    usr_reviewer: [],
    usr_northline_only: [],
    usr_operator: [],
    usr_operator_two: []
  }

  const isTrustedDevice = (input: { readonly userId: string; readonly cookies: Readonly<Record<string, string>> }) =>
    O.fromUndefinedOr(input.cookies[trustCookieName]).pipe(O.exists((token) => trustGrants[token] === input.userId))

  const issueTwoFactorRedirect = (userId: string): Response =>
    jsonWithCookies({
      body: { twoFactorRedirect: true, twoFactorMethods: ["totp"] },
      status: 200,
      cookies: [`${twoFactorCookieName}=${userId}; Path=/; HttpOnly; Secure`]
    })

  const issueSignedSession = (userId: string): Response => {
    const token = nextId("tok")
    sessions[token] = { token, userId, orgId: activeOrgOf(userId) }
    return jsonWithCookies({
      body: { user: { id: userId } },
      status: 200,
      cookies: [`${sessionCookieName}=${token}; Path=/; HttpOnly; Secure`]
    })
  }

  const completeSignIn = (input: {
    readonly userId: string
    readonly cookies: Readonly<Record<string, string>>
  }): Response =>
    twoFactorActive[input.userId] === true && !isTrustedDevice(input)
      ? issueTwoFactorRedirect(input.userId)
      : issueSignedSession(input.userId)

  const resolveSignInUser = (ctx: RouteContext): O.Option<string> =>
    ctx.pathname === "/api/auth/sign-in/email"
      ? textField({ body: ctx.body, key: "email" }).pipe(O.flatMap((email) => O.fromUndefinedOr(userIdByEmail[email])))
      : textField({ body: ctx.body, key: "username" }).pipe(
          O.flatMap(Lowercase.decodeOption),
          O.flatMap((lower) => O.fromUndefinedOr(usernameOwner[lower]))
        )

  const handleSignIn = (ctx: RouteContext): Response =>
    O.match(resolveSignInUser(ctx), {
      onNone: () => Response.json({ code: "INVALID_CREDENTIALS", message: "Invalid" }, { status: 401 }),
      onSome: (userId) => completeSignIn({ userId, cookies: ctx.cookies })
    })

  const handleGetSession = (ctx: RouteContext): Response =>
    O.match(ctx.activeSession, {
      onNone: () => jsonResponse({ text: "null", status: 200 }),
      onSome: (session) => Response.json({ user: { id: session.userId } }, { status: 200 })
    })

  const handleSignOut = (ctx: RouteContext): Response => {
    const clearHeaders: Array<string> = [
      `${sessionCookieName}=; Path=/; Max-Age=0`,
      `${twoFactorCookieName}=; Path=/; Max-Age=0`,
      `${trustCookieName}=; Path=/; Max-Age=0`
    ]
    O.fromUndefinedOr(ctx.cookies[trustCookieName]).pipe(
      O.map((trustToken) => {
        delete trustGrants[trustToken]
      })
    )
    ctx.activeToken.pipe(
      O.map((tok) => {
        delete sessions[tok]
      })
    )
    for (const [name, tok] of R.toEntries(ctx.cookies)) {
      if (Str.startsWith(multiPrefix)(name)) {
        delete sessions[tok]
        clearHeaders.push(`${name}=; Path=/; Max-Age=0`)
      }
    }
    return jsonWithCookies({ body: { success: true }, status: 200, cookies: clearHeaders })
  }

  const handleIdentitySession = (ctx: RouteContext): Response =>
    O.match(ctx.activeSession, {
      onNone: () => Response.json({ status: "SignedOut" }, { status: 200 }),
      onSome: (session) => Response.json({ status: "Ready", actor: { organizationId: session.orgId } }, { status: 200 })
    })

  const handleSetActiveOrg = (ctx: RouteContext): Response =>
    respondAuthed({
      active: ctx.activeSession,
      run: (session) =>
        O.match(
          O.all({
            targetOrg: textField({ body: ctx.body, key: "organizationId" }),
            allowed: O.fromUndefinedOr(orgsByUser[session.userId])
          }),
          {
            onNone: () => Response.json({ code: "FORBIDDEN", message: "Not a member." }, { status: 403 }),
            onSome: ({ targetOrg, allowed }) => {
              if (!A.contains(allowed, targetOrg)) {
                return Response.json({ code: "FORBIDDEN", message: "Not a member." }, { status: 403 })
              }
              sessions[session.token] = { ...session, orgId: targetOrg }
              return Response.json({ id: targetOrg, name: targetOrg }, { status: 200 })
            }
          }
        )
    })

  const handleHandoffStart = (ctx: RouteContext): Response =>
    respondAuthed({
      active: ctx.activeSession,
      run: (session) => {
        const code = nextId("handoff")
        handoffs[code] = { userId: session.userId, orgId: session.orgId, sourceToken: session.token, used: false }
        return Response.json({ token: code }, { status: 200 })
      }
    })

  const redeemValidHandoff = (input: { readonly code: string; readonly entry: HandoffRecord }): Response => {
    if (input.entry.used || P.isUndefined(sessions[input.entry.sourceToken])) {
      return Response.json({ code: "HANDOFF_REFUSED", message: "Refused" }, { status: 400 })
    }
    handoffs[input.code] = { ...input.entry, used: true }
    const token = nextId("tok")
    sessions[token] = { token, userId: input.entry.userId, orgId: input.entry.orgId }
    return jsonWithCookies({
      body: { status: true },
      status: 200,
      cookies: [`${sessionCookieName}=${token}; Path=/; HttpOnly; Secure`]
    })
  }

  const handleHandoffRedeem = (ctx: RouteContext): Response => {
    if (ctx.request.headers.get("origin") !== origin) {
      return Response.json({ _tag: "CrossSiteRequest" }, { status: 403 })
    }
    return O.match(
      textField({ body: ctx.body, key: "token" }).pipe(
        O.flatMap((code) => O.fromUndefinedOr(handoffs[code]).pipe(O.map((entry) => ({ code, entry }))))
      ),
      {
        onNone: () => Response.json({ code: "HANDOFF_REFUSED", message: "Refused" }, { status: 400 }),
        onSome: redeemValidHandoff
      }
    )
  }

  const handleUsernameCurrent = (ctx: RouteContext): Response =>
    respondAuthed({
      active: ctx.activeSession,
      run: (session) =>
        O.match(O.fromUndefinedOr(ownerUsername[session.userId]), {
          onNone: () => jsonResponse({ text: '{"username":null}', status: 200 }),
          onSome: (username) => Response.json({ username }, { status: 200 })
        })
    })

  const claimUsernameFor = (input: {
    readonly ctx: RouteContext
    readonly session: SessionRecord
    readonly candidate: string
  }) => {
    const owner = usernameOwner[input.candidate]
    if (P.isString(owner) && owner !== input.session.userId) {
      return Response.json({ code: "USERNAME_UNAVAILABLE", message: "Unavailable" }, { status: 409 })
    }
    textField({ body: input.ctx.body, key: "previous" }).pipe(
      O.flatMap(Lowercase.decodeOption),
      O.map((prev) => {
        delete usernameOwner[prev]
      })
    )
    usernameOwner[input.candidate] = input.session.userId
    ownerUsername[input.session.userId] = input.candidate
    return Response.json({ status: true }, { status: 200 })
  }

  const handleUsernameClaim = (ctx: RouteContext): Response =>
    respondAuthed({
      active: ctx.activeSession,
      run: (session) =>
        O.match(textField({ body: ctx.body, key: "username" }).pipe(O.flatMap(Lowercase.decodeOption)), {
          onNone: () => Response.json({ code: "BAD_REQUEST", message: "Invalid" }, { status: 400 }),
          onSome: (candidate) => claimUsernameFor({ ctx, session, candidate })
        })
    })

  const handleRememberAccount = (ctx: RouteContext): Response =>
    respondAuthed({
      active: ctx.activeSession,
      run: (session) =>
        jsonWithCookies({
          body: { status: true },
          status: 200,
          cookies: [`${multiPrefix}${session.token}=${session.token}; Path=/; HttpOnly; Secure`]
        })
    })

  const collectAccounts = (ctx: RouteContext): ReadonlyArray<BrowserAccountMatch> => {
    const items: Array<BrowserAccountMatch> = []
    const seen: Record<string, boolean> = {}
    const addToken = (tok: string) => {
      const rec = sessions[tok]
      if (!P.isUndefined(rec) && seen[tok] !== true) {
        seen[tok] = true
        items.push({ token: tok, userId: rec.userId })
      }
    }
    ctx.activeToken.pipe(O.map(addToken))
    for (const [name, tok] of R.toEntries(ctx.cookies)) {
      if (Str.startsWith(multiPrefix)(name)) addToken(tok)
    }
    return items
  }

  const findBrowserAccount = (ctx: RouteContext): O.Option<BrowserAccountMatch> =>
    textField({ body: ctx.body, key: "account" }).pipe(
      O.flatMap((acc) => A.findFirst(collectAccounts(ctx), (item) => item.userId === acc))
    )

  const handleListAccounts = (ctx: RouteContext): Response =>
    respondAuthed({
      active: ctx.activeSession,
      run: (session) =>
        Response.json(
          { current: session.userId, accounts: A.map(collectAccounts(ctx), ({ userId }) => entryFor(userId)) },
          { status: 200 }
        )
    })

  const handleSelectAccount = (ctx: RouteContext): Response =>
    respondAuthed({
      active: ctx.activeSession,
      run: (session) =>
        O.match(
          O.all({
            current: textField({ body: ctx.body, key: "current" }).pipe(O.filter((c) => c === session.userId)),
            account: findBrowserAccount(ctx)
          }),
          {
            onNone: browserAccountChanged,
            onSome: ({ account }) =>
              jsonWithCookies({
                body: { status: true },
                status: 200,
                cookies: [`${sessionCookieName}=${account.token}; Path=/; HttpOnly; Secure`]
              })
          }
        )
    })

  const handleRemoveAccount = (ctx: RouteContext): Response =>
    respondAuthed({
      active: ctx.activeSession,
      run: () =>
        O.match(findBrowserAccount(ctx), {
          onNone: browserAccountChanged,
          onSome: (match) => {
            delete sessions[match.token]
            return jsonWithCookies({
              body: { status: true },
              status: 200,
              cookies: [`${multiPrefix}${match.token}=; Path=/; Max-Age=0`]
            })
          }
        })
    })

  const handleRemainingAccounts = (ctx: RouteContext): Response =>
    O.match(ctx.activeSession, {
      onNone: () =>
        Response.json({ accounts: A.map(collectAccounts(ctx), ({ userId }) => entryFor(userId)) }, { status: 200 }),
      onSome: () => Response.json({ accounts: [] }, { status: 200 })
    })

  const handleContinueAccount = (ctx: RouteContext): Response =>
    O.match(ctx.activeSession, {
      onSome: browserAccountChanged,
      onNone: () =>
        O.match(findBrowserAccount(ctx), {
          onNone: browserAccountChanged,
          onSome: (match) =>
            jsonWithCookies({
              body: { status: true },
              status: 200,
              cookies: [`${sessionCookieName}=${match.token}; Path=/; HttpOnly; Secure`]
            })
        })
    })

  const handleTwoFactorEnable = (ctx: RouteContext): Response =>
    respondAuthed({
      active: ctx.activeSession,
      run: (session) =>
        Response.json(
          {
            method: "totp",
            totpURI: sampleTotpUri,
            backupCodes: A.makeBy(10, (i) => `backup-${session.userId}-${i}`)
          },
          { status: 200 }
        )
    })

  const completeTwoFactorCookie = (ctx: RouteContext): Response =>
    O.match(O.fromUndefinedOr(ctx.cookies[twoFactorCookieName]), {
      onNone: () => Response.json({ code: "INVALID_TWO_FACTOR_COOKIE", message: "Invalid" }, { status: 401 }),
      onSome: (userId) => {
        const token = nextId("tok")
        sessions[token] = { token, userId, orgId: activeOrgOf(userId) }
        const outCookies = [
          `${sessionCookieName}=${token}; Path=/; HttpOnly; Secure`,
          `${twoFactorCookieName}=; Path=/; Max-Age=0`
        ]
        if (ctx.body["trustDevice"] === true) {
          const trustToken = nextId("trust")
          trustGrants[trustToken] = userId
          outCookies.push(`${trustCookieName}=${trustToken}; Path=/; HttpOnly; Secure`)
        }
        return jsonWithCookies({ body: { token, user: { id: userId } }, status: 200, cookies: outCookies })
      }
    })

  const handleVerifyTotp = (ctx: RouteContext): Response =>
    O.match(O.fromUndefinedOr(ctx.cookies[twoFactorCookieName]), {
      onSome: () => completeTwoFactorCookie(ctx),
      onNone: () =>
        respondAuthed({
          active: ctx.activeSession,
          run: (session) => {
            twoFactorActive[session.userId] = true
            return Response.json({ token: session.token, user: { id: session.userId } }, { status: 200 })
          }
        })
    })

  const handleVerifyBackupCode = (ctx: RouteContext): Response => {
    const validPair = O.all({
      userId: O.fromUndefinedOr(ctx.cookies[twoFactorCookieName]),
      code: textField({ body: ctx.body, key: "code" }).pipe(O.filter((code) => consumedBackupCodes[code] !== true))
    })
    return O.match(validPair, {
      onNone: () => Response.json({ code: "INVALID_BACKUP_CODE", message: "Invalid backup code" }, { status: 401 }),
      onSome: ({ userId, code }) => {
        consumedBackupCodes[code] = true
        const token = nextId("tok")
        sessions[token] = { token, userId, orgId: activeOrgOf(userId) }
        return jsonWithCookies({
          body: { token, user: { id: userId } },
          status: 200,
          cookies: [
            `${sessionCookieName}=${token}; Path=/; HttpOnly; Secure`,
            `${twoFactorCookieName}=; Path=/; Max-Age=0`
          ]
        })
      }
    })
  }

  const handleRecoveryReview = (ctx: RouteContext): Response =>
    respondAuthed({
      active: ctx.activeSession,
      run: (session) =>
        O.match(
          O.all({
            email: textField({ body: ctx.body, key: "email" }),
            targetUser: textField({ body: ctx.body, key: "email" }).pipe(
              O.flatMap((email) => O.fromUndefinedOr(userIdByEmail[email]))
            )
          }),
          {
            onNone: recoveryForbidden,
            onSome: ({ email, targetUser }) =>
              canRecover({ actorId: session.userId, targetId: targetUser })
                ? Response.json(
                    { id: targetUser, name: targetUser, email, factorId: `factor-${targetUser}` },
                    { status: 200 }
                  )
                : recoveryForbidden()
          }
        )
    })

  const clearTargetSessions = (target: string) => {
    for (const [tok, rec] of R.toEntries(sessions)) {
      if (rec.userId === target) delete sessions[tok]
    }
  }

  const clearTargetTrust = (target: string) => {
    for (const [trustTok, uid] of R.toEntries(trustGrants)) {
      if (uid === target) delete trustGrants[trustTok]
    }
  }

  const appendRecoveryLog = (input: { readonly actorId: string; readonly target: string }) => {
    O.fromUndefinedOr(recoveryLog[input.target]).pipe(
      O.map((log) => {
        recoveryLog[input.target] = A.append(log, {
          actorId: input.actorId,
          actorName: input.actorId,
          createdAt: "2026-12-11T00:00:00Z"
        })
      })
    )
  }

  const handleRecoveryReset = (ctx: RouteContext): Response =>
    respondAuthed({
      active: ctx.activeSession,
      run: (session) =>
        O.match(textField({ body: ctx.body, key: "target" }), {
          onNone: recoveryForbidden,
          onSome: (target) => {
            if (!canRecover({ actorId: session.userId, targetId: target })) return recoveryForbidden()
            twoFactorActive[target] = false
            clearTargetSessions(target)
            clearTargetTrust(target)
            appendRecoveryLog({ actorId: session.userId, target })
            return Response.json({ status: true }, { status: 200 })
          }
        })
    })

  const handleRecoveryActivity = (ctx: RouteContext): Response =>
    respondAuthed({
      active: ctx.activeSession,
      run: (session) => {
        const param = O.fromNullOr(ctx.url.searchParams.get("target"))
        if (O.isSome(param) && !isOperator(session.userId)) return recoveryForbidden()
        const subject = O.getOrElse(param, () => session.userId)
        const entries = O.fromUndefinedOr(recoveryLog[subject]).pipe(
          O.getOrElse((): ReadonlyArray<RecoveryEntry> => [])
        )
        return Response.json({ canReview: isOperator(session.userId), entries }, { status: 200 })
      }
    })

  const handleAuthenticatorSettings = (ctx: RouteContext): Response =>
    respondAuthed({
      active: ctx.activeSession,
      run: (session) =>
        Response.json({ enabled: twoFactorActive[session.userId] === true, hasPassword: true }, { status: 200 })
    })

  const routes: Readonly<Record<string, (ctx: RouteContext) => Response>> = {
    "POST /api/auth/sign-in/email": handleSignIn,
    "POST /api/auth/sign-in/username": handleSignIn,
    "GET /api/auth/get-session": handleGetSession,
    "POST /api/auth/sign-out": handleSignOut,
    "GET /api/v1/identity/session": handleIdentitySession,
    "POST /api/auth/organization/set-active": handleSetActiveOrg,
    "POST /api/auth/browser-handoff/start": handleHandoffStart,
    "POST /api/auth/browser-handoff/redeem": handleHandoffRedeem,
    "GET /api/auth/username/current": handleUsernameCurrent,
    "POST /api/auth/username/claim": handleUsernameClaim,
    "POST /api/auth/browser-accounts/remember": handleRememberAccount,
    "GET /api/auth/browser-accounts/list": handleListAccounts,
    "POST /api/auth/browser-accounts/select": handleSelectAccount,
    "POST /api/auth/browser-accounts/remove": handleRemoveAccount,
    "GET /api/auth/browser-accounts/remaining": handleRemainingAccounts,
    "POST /api/auth/browser-accounts/continue": handleContinueAccount,
    "POST /api/auth/two-factor/enable": handleTwoFactorEnable,
    "POST /api/auth/two-factor/disable": () => new Response("", { status: 404 }),
    "POST /api/auth/two-factor/verify-totp": handleVerifyTotp,
    "POST /api/auth/two-factor/verify-backup-code": handleVerifyBackupCode,
    "POST /api/auth/account-recovery/review": handleRecoveryReview,
    "POST /api/auth/account-recovery/reset": handleRecoveryReset,
    "GET /api/auth/account-recovery/activity": handleRecoveryActivity,
    "GET /api/auth/authenticator/settings": handleAuthenticatorSettings,
    "GET /api/v1/activity": () => Response.json([], { status: 200 })
  }

  const dispatch = (input: {
    readonly request: Request
    readonly url: URL
    readonly pathname: string
    readonly body: Readonly<Record<string, unknown>>
  }): Response => {
    const cookies = O.fromNullOr(input.request.headers.get("cookie")).pipe(
      O.map(parseCookies),
      O.getOrElse((): Readonly<Record<string, string>> => ({}))
    )
    const activeToken = O.fromUndefinedOr(cookies[sessionCookieName])
    const activeSession = activeToken.pipe(O.flatMap((token) => O.fromUndefinedOr(sessions[token])))
    const ctx: RouteContext = {
      request: input.request,
      url: input.url,
      pathname: input.pathname,
      body: input.body,
      cookies,
      activeToken,
      activeSession
    }
    return O.match(O.fromUndefinedOr(routes[`${input.request.method} ${input.pathname}`]), {
      onNone: () => new Response("", { status: 404 }),
      onSome: (handler) => handler(ctx)
    })
  }

  const routeRequest = (input: {
    readonly request: Request
    readonly body: Readonly<Record<string, unknown>>
  }): Response => {
    const url = new URL(input.request.url)
    const pathname = url.pathname
    return O.getOrElse(
      intercept({ method: input.request.method, pathname, search: url.search, body: input.body }),
      () => dispatch({ request: input.request, url, pathname, body: input.body })
    )
  }

  const routeInput = (args: {
    readonly input: Parameters<typeof globalThis.fetch>[0]
    readonly init: Parameters<typeof globalThis.fetch>[1]
  }): Response => routeRequest({ request: new Request(args.input, args.init), body: decodeBody(args.init?.body) })

  const mockFetch = vi.fn<typeof globalThis.fetch>()
  mockFetch.mockImplementation((input, init) =>
    vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(routeInput({ input, init }))(input, init)
  )
  return mockFetch
}

const runAccounts = (intercept: (input: InterceptInput) => O.Option<Response>) =>
  ranAgainst({
    command: authTrialAccountsCommand,
    words: ["trial-accounts", "--no-expiry"],
    env,
    fetch: makeStageFetch(intercept)
  })

it.effect(
  "computes the RFC 6238 TOTP code from an enrollment URI and refuses invalid URIs",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const vector = yield* Effect.result(totpFromUri({ uri: sampleTotpUri, atMillis: 59_000 }))
    assertSuccess(vector, "287082")

    const malformed = yield* Effect.result(totpFromUri({ uri: "not-a-uri", atMillis: 59_000 }))
    assertFailure(malformed, CommandFailed.make({ message: "The authenticator enrollment URI is malformed." }))

    const invalidSecret = yield* Effect.result(
      totpFromUri({ uri: "otpauth://totp/Inventory:test?secret=1234", atMillis: 59_000 })
    )
    assertFailure(
      invalidSecret,
      CommandFailed.make({ message: "The TOTP secret contains an invalid Base32 character." })
    )
  })
)

it.effect(
  "verifies browser handoff, username claims, multi-session, two-factor and operator recovery",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const ran = yield* runAccounts(() => O.none())
    assertSuccess(ran.result, undefined)
    expect(ran.out).toEqual([
      "Verified browser handoff single redemption, racing refusal, reuse refusal, cross-origin refusal, sender sign-out independence and revoked-session refusal.",
      "Verified username claim, case-insensitive sign-in, collision refusal, rename and released-name isolation.",
      "Verified multi-session switching across organizations, stale-tab refusal, single-session removal and browser-wide sign-out preserving independent browsers.",
      "Verified two-factor enrollment, TOTP challenge, backup-code single use, trust revocation, second-operator self-recovery approval, shared-browser preservation and private recovery activity."
    ])
  })
)

it.effect(
  "fails when two racing browser handoff redemptions both succeed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    let redeemCount = 0
    const ran = yield* runAccounts(({ method, pathname }) => {
      if (method !== "POST" || pathname !== "/api/auth/browser-handoff/redeem") return O.none()
      redeemCount += 1
      if (redeemCount === 2 || redeemCount === 3) return O.some(Response.json({ status: true }, { status: 200 }))
      return O.none()
    })
    assertFailure(
      ran.result,
      CommandFailed.make({
        message: "Racing handoff redemptions returned statuses 200 and 200 instead of one 200 and one 400."
      })
    )
  })
)

it.effect(
  "fails when an operator self-recovery review is accepted",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const ran = yield* runAccounts(({ method, pathname, body }) => {
      if (
        method === "POST" &&
        pathname === "/api/auth/account-recovery/review" &&
        body["email"] === "operator@inventory-trial.invalid"
      ) {
        return O.some(
          Response.json(
            { id: "usr_operator", name: "Operator", email: "operator@inventory-trial.invalid", factorId: "f1" },
            { status: 200 }
          )
        )
      }
      return O.none()
    })
    assertFailure(
      ran.result,
      CommandFailed.make({
        message: "Refusing operator self-recovery review did not return HTTP 403 (got HTTP 200)."
      })
    )
  })
)

it.effect(
  "fails when a non-operator organization admin is allowed to read target recovery activity",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    let targetReads = 0
    const ran = yield* runAccounts(({ method, pathname, search }) => {
      if (
        method === "GET" &&
        pathname === "/api/auth/account-recovery/activity" &&
        search === "?target=usr_northline_only"
      ) {
        targetReads += 1
        if (targetReads === 2) {
          return O.some(Response.json({ canReview: false, entries: [] }, { status: 200 }))
        }
      }
      return O.none()
    })
    assertFailure(
      ran.result,
      CommandFailed.make({
        message:
          "Non-operator organization admin reading member recovery activity did not return HTTP 403 (got HTTP 200)."
      })
    )
  })
)

it.effect(
  "fails when organization activity leaks operator recovery information",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const ran = yield* runAccounts(({ method, pathname }) => {
      if (method === "GET" && pathname === "/api/v1/activity") {
        return O.some(
          Response.json(
            [
              {
                id: "00000000-0000-4000-8000-000000000123",
                organizationId: "org_northline",
                actorId: "usr_operator",
                actorName: "Operator",
                action: "recovery",
                detail: "Leaked authenticator recovery",
                agent: null,
                operator: null,
                reference: null,
                createdAt: "2026-12-11T00:00:00.000Z"
              }
            ],
            { status: 200 }
          )
        )
      }
      return O.none()
    })
    assertFailure(
      ran.result,
      CommandFailed.make({ message: "Organization activity feed leaked private account recovery details." })
    )
  })
)

it.effect(
  "fails when a cross-origin browser handoff redemption sets a cookie",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    let redeemed = false
    const ran = yield* runAccounts(({ method, pathname }) => {
      if (redeemed || method !== "POST" || pathname !== "/api/auth/browser-handoff/redeem") return O.none()
      redeemed = true
      return O.some(
        jsonWithCookies({
          body: { _tag: "CrossSiteRequest" },
          status: 403,
          cookies: [`${sessionCookieName}=leaked; Path=/; HttpOnly; Secure`]
        })
      )
    })
    assertFailure(ran.result, CommandFailed.make({ message: "Cross-origin browser handoff redemption set a cookie." }))
  })
)
