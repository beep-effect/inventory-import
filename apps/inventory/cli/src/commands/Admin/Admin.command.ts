/**
 * An operator sends the same founding as the site's form. Only the site prepares the model command.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Cookies from "effect/http/Cookies"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"

import { RequestId } from "@inventory/kernel/Ids"
import { DepartureReport, DepartureRequest, DepartureStatus } from "@inventory/kernel/OrganizationRecords"

import {
  Founded,
  FoundingAsked,
  FoundingMessage,
  StoredFoundingAsked,
  adminRoute,
  departureRoute
} from "../../../../src/api/Founding.contract.ts"
import type { App } from "../../App.service.ts"
import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { signInLocalOperator } from "../Seeds/LocalFounding.task.ts"
import { localAccount, localDatabase } from "../Seeds/LocalRoster.task.ts"

const isLoopback = ({ hostname }: URL) =>
  A.contains(["localhost", "127.0.0.1", "[::1]"], hostname) || Str.endsWith(".localhost")(hostname)

const failed = (message: string) => CommandFailed.make({ message })

/** Decode exactly one of the two bodies before attaching credentials. @category programs */
const foundingBody = Effect.fnUntraced(function* (input: {
  readonly name: O.Option<string>
  readonly founder: O.Option<string>
  readonly organization: O.Option<string>
  readonly idempotencyKey: string
}): Effect.fn.Return<FoundingAsked.Encoded | StoredFoundingAsked.Encoded, CommandFailed> {
  const invalid = () =>
    failed("Give --name and --founder together or --organization alone, with a UUID for --idempotency-key.")
  const { name, founder, organization, idempotencyKey } = input
  if (O.isSome(organization) && O.isNone(name) && O.isNone(founder)) {
    return yield* StoredFoundingAsked.decodeEffect({ organizationId: organization.value, idempotencyKey }).pipe(
      Effect.flatMap(StoredFoundingAsked.encodeEffect),
      Effect.mapError(invalid)
    )
  }
  if (O.isNone(organization) && O.isSome(name) && O.isSome(founder)) {
    return yield* FoundingAsked.decodeEffect({ name: name.value, founder: founder.value, idempotencyKey }).pipe(
      Effect.flatMap(FoundingAsked.encodeEffect),
      Effect.mapError(invalid)
    )
  }
  return yield* invalid()
})

const refusal = (status: number) => {
  if (status === 409) return "The organization was founded already, or its first admin is a member already."
  if (status === 403) return "The operator cannot be the organization's first admin."
  return `The site refused the founding (HTTP ${status}).`
}

// Both commands send a bearer. Allow plain HTTP only for a site on this machine.
const requireSecureSite = (url: URL) =>
  url.protocol === "https:" || (url.protocol === "http:" && isLoopback(url))
    ? Effect.void
    : Effect.fail(failed("Give an HTTPS site URL; plain HTTP is accepted only for localhost."))

const operatorToken = Config.Redacted("INVENTORY_OPERATOR_TOKEN").pipe(
  Effect.mapError(() => failed("Set INVENTORY_OPERATOR_TOKEN to the operator's OAuth bearer."))
)

type FoundNeeds = App | FileSystem.FileSystem | HttpClient.HttpClient

type FoundingFlags = {
  readonly url: URL
  readonly name: O.Option<string>
  readonly founder: O.Option<string>
  readonly organization: O.Option<string>
}
type Signed = (request: HttpClientRequest.HttpClientRequest) => HttpClientRequest.HttpClientRequest

/** On this machine the founder may be named by the address they sign in with. */
const founderId = Effect.fnUntraced(function* (input: {
  readonly founder: string
  readonly cookies: Cookies.Cookies
}): Effect.fn.Return<string, CommandFailed, App | FileSystem.FileSystem> {
  if (!Str.includes("@")(input.founder)) return input.founder
  const file = yield* localDatabase(input.cookies)
  return yield* localAccount({ file, email: input.founder })
})

/** Sign a founding with the operator's bearer, or on this machine as the local site's own operator. */
const foundingAccess = Effect.fnUntraced(function* (
  flags: FoundingFlags
): Effect.fn.Return<{ readonly founder: O.Option<string>; readonly signed: Signed }, CommandFailed, FoundNeeds> {
  const { url, founder } = flags
  const given = yield* Config.option(Config.String("INVENTORY_OPERATOR_TOKEN")).pipe(Effect.orElseSucceed(O.none))
  if (O.isSome(given) || !isLoopback(url)) {
    const token = yield* operatorToken
    return { founder, signed: HttpClientRequest.bearerToken(token) }
  }
  const { origin } = url
  const cookies = yield* signInLocalOperator(origin)
  const id = yield* founder.pipe(
    O.map((named) => founderId({ founder: named, cookies })),
    Effect.transposeOption
  )
  return { founder: id, signed: HttpClientRequest.setHeaders({ origin, cookie: Cookies.toCookieHeader(cookies) }) }
})

const found = Command.make(
  "found-organization",
  {
    url: Flag.String("url").pipe(Flag.withSchema(S.URLFromString), Flag.withDescription("The inventory site URL")),
    name: Flag.String("name").pipe(Flag.withDescription("The new organization's name"), Flag.optional),
    founder: Flag.String("founder").pipe(
      Flag.withDescription("The first admin's account id, or on this machine the address they sign in with"),
      Flag.optional
    ),
    organization: Flag.String("organization").pipe(
      Flag.withDescription("A stored organization id instead of --name and --founder"),
      Flag.optional
    ),
    idempotencyKey: Flag.String("idempotency-key").pipe(
      Flag.withDescription("Reuse this UUID on retry. A generated UUID is printed to stderr."),
      Flag.optional
    )
  },
  Effect.fn("admin.foundOrganization")(function* (flags: {
    readonly url: URL
    readonly name: O.Option<string>
    readonly founder: O.Option<string>
    readonly organization: O.Option<string>
    readonly idempotencyKey: O.Option<string>
  }): Effect.fn.Return<void, CommandFailed, FoundNeeds> {
    yield* requireSecureSite(flags.url)
    const key = O.getOrElse(flags.idempotencyKey, () => RequestId.make(SecureRandom.uuidV4Unsafe()))
    const { founder, signed } = yield* foundingAccess(flags)
    const body = yield* foundingBody({ ...flags, founder, idempotencyKey: key })
    const request = yield* HttpClientRequest.post(new URL(adminRoute, flags.url)).pipe(
      HttpClientRequest.bodyJson(body),
      Effect.mapError(() => failed("The founding request could not be written."))
    )
    if (O.isNone(flags.idempotencyKey)) yield* Console.error(`--idempotency-key ${key}`)
    const response = yield* request.pipe(
      signed,
      HttpClient.execute,
      Effect.mapError(() => failed("The site could not be reached. Retry with the same idempotency key."))
    )
    const text = yield* response.text.pipe(Effect.mapError(() => failed("The site's answer could not be read.")))
    if (response.status !== 201) {
      const reason = FoundingMessage.decodeJsonOption(text).pipe(
        O.match({ onSome: (answer) => answer.reason, onNone: () => refusal(response.status) })
      )
      return yield* failed(reason)
    }
    yield* Founded.decodeJsonEffect(text).pipe(
      Effect.mapError(() => failed("The site did not return a founding receipt."))
    )
    yield* Console.log(text)
  })
).pipe(
  Command.withDescription(
    "Found a new or stored organization using INVENTORY_OPERATOR_TOKEN, or without it on this machine as the local operator"
  ),
  example({
    words: "--url https://inventory.example --name Harbor --founder usr_hal",
    does: "Founds Harbor with usr_hal as its first admin"
  })
)

const accountHistory = "We keep the record of what operators did to people's accounts because it names no organization."

const inconsistentStatus = "The site returned an inconsistent removal status."

const removalRefusals = {
  More: inconsistentStatus,
  BusyWriter:
    "Retry after the write finishes. An interrupted write can delay the start of removal for up to an hour. People can still write meanwhile.",
  BusyRemoval: "Another removal is running. Retry after it finishes.",
  RetainedCopy: "Staging keeps a second PostgreSQL copy. Deploy the Postgres phase and run the same command again.",
  Missing: "No organization has that id.",
  WrongSlug: "The slug does not match this organization."
}

const removalConflict = (reply: DepartureStatus) => {
  if (reply.reason === "AlreadyRemoved") return Console.log(`This organization was already removed. ${accountHistory}`)
  if (reply.reason === "StillSettling")
    return Effect.fail(
      failed(
        `A decision is still settling${reply.stream === undefined ? "" : ` on ${reply.stream}`}. Retry with the same id and slug.`
      )
    )
  return Effect.fail(failed(removalRefusals[reply.reason]))
}

/** Only a 202 carrying More permits another request. A 409 always stops the loop. */
const removalStatus = Effect.fnUntraced(function* (
  response: HttpClientResponse.HttpClientResponse
): Effect.fn.Return<O.Option<DepartureStatus>, CommandFailed> {
  const reply = yield* response.text.pipe(
    Effect.flatMap(DepartureStatus.decodeJsonEffect),
    Effect.mapError(() => failed("The site did not return a valid removal status."))
  )
  if (response.status === 409) return O.some(reply)
  if (reply.reason !== "More") return yield* failed(inconsistentStatus)
  return O.none()
})

const removalReceipt = Effect.fnUntraced(function* (
  response: HttpClientResponse.HttpClientResponse
): Effect.fn.Return<void, CommandFailed> {
  if (response.status === 502 || response.status === 503)
    return yield* failed(
      "Removal may have started and writes to this organization may be closed. Storage is still being erased or could not be reached. Run the same command again with the same id and slug."
    )
  if (response.status !== 200) return yield* failed(`The site did not confirm deletion (HTTP ${response.status}).`)
  const report = yield* response.text.pipe(
    Effect.flatMap(DepartureReport.decodeJsonEffect),
    Effect.mapError(() => failed("The site did not return a departure report."))
  )
  return yield* Console.log(
    `Organization removed. Abandoned writes: ${report.abandoned}. Unassigned historical records retained: ${report.unresolved}. Personal keys without readable ownership retained: ${report.unreadableKeys}. ${accountHistory}`
  )
})

const remove = Command.make(
  "remove-organization",
  {
    url: Flag.String("url").pipe(Flag.withSchema(S.URLFromString), Flag.withDescription("The inventory site URL")),
    organization: Flag.String("organization").pipe(Flag.withDescription("The organization id to erase")),
    slug: Flag.String("slug").pipe(
      Flag.withDescription(`Type the exact stored slug to confirm permanent deletion. ${accountHistory}`)
    )
  },
  Effect.fn("admin.removeOrganization")(function* (flags: {
    readonly url: URL
    readonly organization: string
    readonly slug: string
  }): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
    yield* requireSecureSite(flags.url)
    yield* Console.log(accountHistory)
    const body = yield* DepartureRequest.decodeEffect({ organizationId: flags.organization, slug: flags.slug }).pipe(
      Effect.mapError(() => failed("Give the organization id and type its exact slug to confirm deletion."))
    )
    const token = yield* operatorToken
    const request = yield* HttpClientRequest.post(new URL(departureRoute, flags.url)).pipe(
      HttpClientRequest.schemaBodyJson(DepartureRequest)(body),
      Effect.mapError(() => failed("The departure request could not be written."))
    )
    const send = request.pipe(
      HttpClientRequest.bearerToken(token),
      HttpClient.execute,
      Effect.mapError(() => failed("The site did not answer. Retry with the same id and slug."))
    )
    for (;;) {
      const response = yield* send
      if (!A.contains([202, 409], response.status)) return yield* removalReceipt(response)
      const conflict = yield* removalStatus(response)
      if (O.isSome(conflict)) return yield* removalConflict(conflict.value)
    }
  })
).pipe(
  Command.withDescription(
    "Permanently delete one organization after typing its exact slug using INVENTORY_OPERATOR_TOKEN"
  ),
  example({
    words: "--url https://inventory.example --organization org_harbor --slug harbor",
    does: "Confirms permanent removal of the Harbor organization"
  })
)

/** The operator's commands. @category programs */
export const adminCommand = Command.make("admin").pipe(
  Command.withDescription("Manage organizations as a verified operator"),
  example({ words: "--help", does: "Lists the operator's commands" }),
  Command.withSubcommands([found, remove])
)
