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
    const idx = clean.indexOf("=")
    if (idx > 0) {
      out[clean.slice(0, idx)] = clean.slice(idx + 1)
    }
  }
  return out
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
  readonly body: Record<string, unknown>
}

interface SessionRecord {
  readonly token: string
  readonly userId: string
  orgId: string
}

interface HandoffRecord {
  readonly userId: string
  readonly orgId: string
  readonly sourceToken: string
  used: boolean
}

interface RecoveryEntry {
  readonly actorId: string
  readonly actorName: string
  readonly createdAt: string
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

const activeOrgOf = (userId: string): string => {
  const allowed = orgsByUser[userId]
  if (P.isUndefined(allowed)) return ""
  const first = allowed[0]
  return P.isString(first) ? first : ""
}

const textField = (body: Readonly<Record<string, unknown>>, key: string): O.Option<string> =>
  O.fromUndefinedOr(body[key]).pipe(O.filter(P.isString))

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
  const recoveryLog: Record<string, Array<RecoveryEntry>> = {
    usr_reviewer: [],
    usr_northline_only: [],
    usr_operator: [],
    usr_operator_two: []
  }

  const unauthorized = () => Response.json({ code: "UNAUTHORIZED", message: "Unauthorized" }, { status: 401 })

  const respondAuthed = (active: O.Option<SessionRecord>, run: (session: SessionRecord) => Response): Response =>
    O.match(active, {
      onNone: unauthorized,
      onSome: run
    })

  const handleSignIn = (input: {
    readonly pathname: string
    readonly body: Record<string, unknown>
    readonly cookies: Record<string, string>
  }): Response => {
    const resolvedUserId =
      input.pathname === "/api/auth/sign-in/email"
        ? textField(input.body, "email").pipe(O.flatMap((email) => O.fromUndefinedOr(userIdByEmail[email])))
        : textField(input.body, "username").pipe(
            O.flatMap(Lowercase.decodeOption),
            O.flatMap((lower) => O.fromUndefinedOr(usernameOwner[lower]))
          )
    return O.match(resolvedUserId, {
      onNone: () => Response.json({ code: "INVALID_CREDENTIALS", message: "Invalid" }, { status: 401 }),
      onSome: (userId) => {
        const trustToken = input.cookies[trustCookieName]
        const deviceTrusted = P.isString(trustToken) && trustGrants[trustToken] === userId
        if (twoFactorActive[userId] === true && !deviceTrusted) {
          return jsonWithCookies({
            body: { twoFactorRedirect: true, twoFactorMethods: ["totp"] },
            status: 200,
            cookies: [`${twoFactorCookieName}=${userId}; Path=/; HttpOnly; Secure`]
          })
        }
        const token = nextId("tok")
        sessions[token] = { token, userId, orgId: activeOrgOf(userId) }
        return jsonWithCookies({
          body: { user: { id: userId } },
          status: 200,
          cookies: [`${sessionCookieName}=${token}; Path=/; HttpOnly; Secure`]
        })
      }
    })
  }

  const routeRequest = (request: Request, body: Record<string, unknown>): Response => {
    const url = new URL(request.url)
    const pathname = url.pathname
    return O.match(intercept({ method: request.method, pathname, search: url.search, body }), {
      onSome: (response) => response,
      onNone: () => dispatch(request, url, pathname, body)
    })
  }

  const dispatch = (request: Request, url: URL, pathname: string, body: Record<string, unknown>): Response => {
    const rawCookie = request.headers.get("cookie")
    const cookies = P.isString(rawCookie) ? parseCookies(rawCookie) : {}
    const activeToken = cookies[sessionCookieName]
    const activeSession = P.isString(activeToken) ? O.fromUndefinedOr(sessions[activeToken]) : O.none<SessionRecord>()

    if (
      request.method === "POST" &&
      (pathname === "/api/auth/sign-in/email" || pathname === "/api/auth/sign-in/username")
    ) {
      return handleSignIn({ pathname, body, cookies })
    }

    if (request.method === "GET" && pathname === "/api/auth/get-session") {
      return O.match(activeSession, {
        onNone: () => jsonResponse({ text: "null", status: 200 }),
        onSome: (session) => Response.json({ user: { id: session.userId } }, { status: 200 })
      })
    }

    if (request.method === "POST" && pathname === "/api/auth/sign-out") {
      const clearHeaders: Array<string> = [
        `${sessionCookieName}=; Path=/; Max-Age=0`,
        `${trustCookieName}=; Path=/; Max-Age=0`
      ]
      const trustToken = cookies[trustCookieName]
      if (P.isString(trustToken)) delete trustGrants[trustToken]
      if (P.isString(activeToken)) delete sessions[activeToken]
      for (const [name, tok] of R.toEntries(cookies)) {
        if (Str.startsWith(multiPrefix)(name)) {
          delete sessions[tok]
          clearHeaders.push(`${name}=; Path=/; Max-Age=0`)
        }
      }
      return jsonWithCookies({ body: { success: true }, status: 200, cookies: clearHeaders })
    }

    if (request.method === "GET" && pathname === "/api/v1/identity/session") {
      return O.match(activeSession, {
        onNone: () => Response.json({ status: "SignedOut" }, { status: 200 }),
        onSome: (session) =>
          Response.json({ status: "Ready", actor: { organizationId: session.orgId } }, { status: 200 })
      })
    }

    if (request.method === "POST" && pathname === "/api/auth/organization/set-active") {
      return respondAuthed(activeSession, (session) =>
        O.match(
          O.all({
            targetOrg: textField(body, "organizationId"),
            allowed: O.fromUndefinedOr(orgsByUser[session.userId])
          }),
          {
            onNone: () => Response.json({ code: "FORBIDDEN", message: "Not a member." }, { status: 403 }),
            onSome: ({ targetOrg, allowed }) => {
              if (!A.contains(allowed, targetOrg)) {
                return Response.json({ code: "FORBIDDEN", message: "Not a member." }, { status: 403 })
              }
              session.orgId = targetOrg
              return Response.json({ id: targetOrg, name: targetOrg }, { status: 200 })
            }
          }
        )
      )
    }

    if (request.method === "POST" && pathname === "/api/auth/browser-handoff/start") {
      return respondAuthed(activeSession, (session) => {
        const code = nextId("handoff")
        handoffs[code] = { userId: session.userId, orgId: session.orgId, sourceToken: session.token, used: false }
        return Response.json({ token: code }, { status: 200 })
      })
    }

    if (request.method === "POST" && pathname === "/api/auth/browser-handoff/redeem") {
      if (request.headers.get("origin") !== origin) {
        return Response.json(
          { code: "HANDOFF_ORIGIN", message: "Open Inventory on the issuing site." },
          { status: 403 }
        )
      }
      return O.match(textField(body, "token").pipe(O.flatMap((code) => O.fromUndefinedOr(handoffs[code]))), {
        onNone: () => Response.json({ code: "HANDOFF_REFUSED", message: "Refused" }, { status: 400 }),
        onSome: (entry) => {
          if (entry.used || P.isUndefined(sessions[entry.sourceToken])) {
            return Response.json({ code: "HANDOFF_REFUSED", message: "Refused" }, { status: 400 })
          }
          entry.used = true
          const token = nextId("tok")
          sessions[token] = { token, userId: entry.userId, orgId: entry.orgId }
          return jsonWithCookies({
            body: { status: true },
            status: 200,
            cookies: [`${sessionCookieName}=${token}; Path=/; HttpOnly; Secure`]
          })
        }
      })
    }

    if (request.method === "GET" && pathname === "/api/auth/username/current") {
      return respondAuthed(activeSession, (session) =>
        O.fromUndefinedOr(ownerUsername[session.userId]).pipe(
          O.match({
            onNone: () => jsonResponse({ text: '{"username":null}', status: 200 }),
            onSome: (username) => Response.json({ username }, { status: 200 })
          })
        )
      )
    }

    if (request.method === "POST" && pathname === "/api/auth/username/claim") {
      return respondAuthed(activeSession, (session) =>
        O.match(textField(body, "username").pipe(O.flatMap(Lowercase.decodeOption)), {
          onNone: () => Response.json({ code: "BAD_REQUEST", message: "Invalid" }, { status: 400 }),
          onSome: (candidate) => {
            const owner = usernameOwner[candidate]
            if (P.isString(owner) && owner !== session.userId) {
              return Response.json({ code: "USERNAME_UNAVAILABLE", message: "Unavailable" }, { status: 409 })
            }
            O.map(textField(body, "previous").pipe(O.flatMap(Lowercase.decodeOption)), (prev) => {
              delete usernameOwner[prev]
            })
            usernameOwner[candidate] = session.userId
            ownerUsername[session.userId] = candidate
            return Response.json({ status: true }, { status: 200 })
          }
        })
      )
    }

    if (request.method === "POST" && pathname === "/api/auth/browser-accounts/remember") {
      return respondAuthed(activeSession, (session) =>
        jsonWithCookies({
          body: { status: true },
          status: 200,
          cookies: [`${multiPrefix}${session.token}=${session.token}; Path=/; HttpOnly; Secure`]
        })
      )
    }

    const collectAccounts = () => {
      const items: Array<{ readonly token: string; readonly userId: string }> = []
      const seen: Record<string, boolean> = {}
      const addToken = (tok: string) => {
        const rec = sessions[tok]
        if (!P.isUndefined(rec) && seen[tok] !== true) {
          seen[tok] = true
          items.push({ token: tok, userId: rec.userId })
        }
      }
      if (P.isString(activeToken)) addToken(activeToken)
      for (const [name, tok] of R.toEntries(cookies)) {
        if (Str.startsWith(multiPrefix)(name)) addToken(tok)
      }
      return items
    }

    const entryFor = (userId: string) => ({ id: userId, name: userId, email: `${userId}@example.test` })

    if (request.method === "GET" && pathname === "/api/auth/browser-accounts/list") {
      return respondAuthed(activeSession, (session) =>
        Response.json(
          { current: session.userId, accounts: A.map(collectAccounts(), ({ userId }) => entryFor(userId)) },
          { status: 200 }
        )
      )
    }

    if (request.method === "POST" && pathname === "/api/auth/browser-accounts/select") {
      return respondAuthed(activeSession, (session) =>
        O.match(
          O.all({
            current: textField(body, "current").pipe(O.filter((c) => c === session.userId)),
            account: textField(body, "account").pipe(
              O.flatMap((acc) => A.findFirst(collectAccounts(), (item) => item.userId === acc))
            )
          }),
          {
            onNone: () => Response.json({ code: "BROWSER_ACCOUNT_CHANGED", message: "Changed" }, { status: 409 }),
            onSome: ({ account }) =>
              jsonWithCookies({
                body: { status: true },
                status: 200,
                cookies: [`${sessionCookieName}=${account.token}; Path=/; HttpOnly; Secure`]
              })
          }
        )
      )
    }

    if (request.method === "POST" && pathname === "/api/auth/browser-accounts/remove") {
      return respondAuthed(activeSession, () =>
        O.match(
          textField(body, "account").pipe(
            O.flatMap((acc) => A.findFirst(collectAccounts(), (item) => item.userId === acc))
          ),
          {
            onNone: () => Response.json({ code: "BROWSER_ACCOUNT_CHANGED", message: "Changed" }, { status: 409 }),
            onSome: (match) => {
              delete sessions[match.token]
              return jsonWithCookies({
                body: { status: true },
                status: 200,
                cookies: [`${multiPrefix}${match.token}=; Path=/; Max-Age=0`]
              })
            }
          }
        )
      )
    }

    if (request.method === "GET" && pathname === "/api/auth/browser-accounts/remaining") {
      return O.match(activeSession, {
        onNone: () =>
          Response.json({ accounts: A.map(collectAccounts(), ({ userId }) => entryFor(userId)) }, { status: 200 }),
        onSome: () => Response.json({ accounts: [] }, { status: 200 })
      })
    }

    if (request.method === "POST" && pathname === "/api/auth/browser-accounts/continue") {
      return O.match(activeSession, {
        onSome: () => Response.json({ code: "BROWSER_ACCOUNT_CHANGED", message: "Changed" }, { status: 409 }),
        onNone: () =>
          O.match(
            textField(body, "account").pipe(
              O.flatMap((acc) => A.findFirst(collectAccounts(), (item) => item.userId === acc))
            ),
            {
              onNone: () => Response.json({ code: "BROWSER_ACCOUNT_CHANGED", message: "Changed" }, { status: 409 }),
              onSome: (match) =>
                jsonWithCookies({
                  body: { status: true },
                  status: 200,
                  cookies: [`${sessionCookieName}=${match.token}; Path=/; HttpOnly; Secure`]
                })
            }
          )
      })
    }

    if (request.method === "POST" && pathname === "/api/auth/two-factor/enable") {
      return respondAuthed(activeSession, (session) =>
        Response.json(
          {
            method: "totp",
            totpURI: sampleTotpUri,
            backupCodes: A.makeBy(10, (i) => `backup-${session.userId}-${i}`)
          },
          { status: 200 }
        )
      )
    }

    if (request.method === "POST" && pathname === "/api/auth/two-factor/disable") {
      return new Response("", { status: 404 })
    }

    if (request.method === "POST" && pathname === "/api/auth/two-factor/verify-totp") {
      return O.match(activeSession, {
        onSome: (session) => {
          twoFactorActive[session.userId] = true
          return Response.json({ token: session.token, user: { id: session.userId } }, { status: 200 })
        },
        onNone: () => {
          const userId = cookies[twoFactorCookieName]
          if (!P.isString(userId)) {
            return Response.json({ code: "INVALID_TWO_FACTOR_COOKIE", message: "Invalid" }, { status: 401 })
          }
          const token = nextId("tok")
          sessions[token] = { token, userId, orgId: activeOrgOf(userId) }
          const outCookies = [
            `${sessionCookieName}=${token}; Path=/; HttpOnly; Secure`,
            `${twoFactorCookieName}=; Path=/; Max-Age=0`
          ]
          if (body["trustDevice"] === true) {
            const trustToken = nextId("trust")
            trustGrants[trustToken] = userId
            outCookies.push(`${trustCookieName}=${trustToken}; Path=/; HttpOnly; Secure`)
          }
          return jsonWithCookies({ body: { token, user: { id: userId } }, status: 200, cookies: outCookies })
        }
      })
    }

    if (request.method === "POST" && pathname === "/api/auth/two-factor/verify-backup-code") {
      const userId = cookies[twoFactorCookieName]
      return O.match(textField(body, "code"), {
        onNone: () => Response.json({ code: "INVALID_BACKUP_CODE", message: "Invalid backup code" }, { status: 401 }),
        onSome: (code) => {
          if (!P.isString(userId) || consumedBackupCodes[code] === true) {
            return Response.json({ code: "INVALID_BACKUP_CODE", message: "Invalid backup code" }, { status: 401 })
          }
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

    if (request.method === "POST" && pathname === "/api/auth/account-recovery/review") {
      return respondAuthed(activeSession, (session) =>
        O.match(
          O.all({
            email: textField(body, "email"),
            targetUser: textField(body, "email").pipe(O.flatMap((e) => O.fromUndefinedOr(userIdByEmail[e])))
          }),
          {
            onNone: () => Response.json({ code: "RECOVERY_FORBIDDEN", message: "Forbidden" }, { status: 403 }),
            onSome: ({ email, targetUser }) => {
              if (!isOperator(session.userId) || targetUser === session.userId) {
                return Response.json({ code: "RECOVERY_FORBIDDEN", message: "Forbidden" }, { status: 403 })
              }
              return Response.json(
                { id: targetUser, name: targetUser, email, factorId: `factor-${targetUser}` },
                { status: 200 }
              )
            }
          }
        )
      )
    }

    if (request.method === "POST" && pathname === "/api/auth/account-recovery/reset") {
      return respondAuthed(activeSession, (session) =>
        O.match(textField(body, "target"), {
          onNone: () => Response.json({ code: "RECOVERY_FORBIDDEN", message: "Forbidden" }, { status: 403 }),
          onSome: (target) => {
            if (!isOperator(session.userId) || target === session.userId) {
              return Response.json({ code: "RECOVERY_FORBIDDEN", message: "Forbidden" }, { status: 403 })
            }
            twoFactorActive[target] = false
            for (const [tok, rec] of R.toEntries(sessions)) {
              if (rec.userId === target) delete sessions[tok]
            }
            for (const [trustTok, uid] of R.toEntries(trustGrants)) {
              if (uid === target) delete trustGrants[trustTok]
            }
            const log = recoveryLog[target]
            if (!P.isUndefined(log)) {
              log.push({ actorId: session.userId, actorName: session.userId, createdAt: "2026-12-11T00:00:00Z" })
            }
            return Response.json({ status: true }, { status: 200 })
          }
        })
      )
    }

    if (request.method === "GET" && pathname === "/api/auth/account-recovery/activity") {
      return respondAuthed(activeSession, (session) => {
        const param = url.searchParams.get("target")
        if (P.isString(param) && !isOperator(session.userId)) {
          return Response.json({ code: "RECOVERY_FORBIDDEN", message: "Forbidden" }, { status: 403 })
        }
        const subject = P.isString(param) ? param : session.userId
        const entries = recoveryLog[subject]
        return Response.json(
          { canReview: isOperator(session.userId), entries: P.isUndefined(entries) ? [] : entries },
          { status: 200 }
        )
      })
    }

    if (request.method === "GET" && pathname === "/api/auth/authenticator/settings") {
      return respondAuthed(activeSession, (session) =>
        Response.json({ enabled: twoFactorActive[session.userId] === true, hasPassword: true }, { status: 200 })
      )
    }

    if (request.method === "GET" && pathname === "/api/v1/activity") {
      return Response.json([], { status: 200 })
    }

    return new Response("", { status: 404 })
  }

  return (input, init) => {
    const request = new Request(input, init)
    const decodedBody = P.isString(init?.body) ? BodyFields.decodeUnknownOption(init.body) : O.none()
    return Promise.resolve(
      O.match(decodedBody, {
        onNone: () => routeRequest(request, {}),
        onSome: (fields) => routeRequest(request, fields)
      })
    )
  }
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
    const vector = yield* totpFromUri({ uri: sampleTotpUri, atMillis: 59_000 })
    expect(vector).toBe("287082")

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
        return O.some(Response.json([{ id: "act_leak", actorId: "usr_operator" }], { status: 200 }))
      }
      return O.none()
    })
    assertFailure(
      ran.result,
      CommandFailed.make({ message: "Organization activity feed leaked private account recovery details." })
    )
  })
)
