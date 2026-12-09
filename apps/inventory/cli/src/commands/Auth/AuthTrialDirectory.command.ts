/**
 * Run the rest of the SCIM lifecycle against the deployed integration stage and read each membership change back
 * from its D1 roster.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import type { Credentials as CfCredentials } from "@distilled.cloud/cloudflare/Credentials"
import { CredentialsFromEnv as cloudflareCredentials } from "@distilled.cloud/cloudflare/Credentials"
import * as D1 from "@distilled.cloud/cloudflare/d1"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { UnknownValue } from "@beep/schema/Wire"

import { $I } from "../../../../src/internal/identity.ts"
import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"

const failed = (message: string) => CommandFailed.make({ message })

const trialHost = S.String.check(
  S.isPattern(/^inventory-website-auth-integration-[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/)
)
const coreUser = "urn:ietf:params:scim:schemas:core:2.0:User"
const coreGroup = "urn:ietf:params:scim:schemas:core:2.0:Group"
const patchOp = "urn:ietf:params:scim:api:messages:2.0:PatchOp"

class Resource extends S.Opaque<Resource, { readonly brand: unique symbol }>()(
  S.Struct({ id: S.String }).pipe($I.annotate("Resource", { description: "A SCIM resource the directory made" }))
) {}

class NamedGroup extends S.Opaque<NamedGroup, { readonly brand: unique symbol }>()(
  S.Struct({ id: S.String, displayName: S.String }).pipe(
    $I.annotate("NamedGroup", { description: "A SCIM group with its display name" })
  )
) {}

class Person extends S.Opaque<Person, { readonly brand: unique symbol }>()(
  S.Struct({ id: S.String, active: S.Boolean }).pipe(
    $I.annotate("Person", { description: "A SCIM person with their active flag" })
  )
) {}

class Membership extends S.Opaque<Membership, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String,
    userId: S.NullOr(S.String),
    role: S.String,
    // D1 keeps the removal instant as text; only its presence is read here.
    removedAt: S.NullOr(S.String)
  }).pipe($I.annotate("Membership", { description: "One of Dana's memberships on the trial's D1 roster" }))
) {}
const Memberships = S.Array(Membership).pipe(
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

// literal-case: HTTP method names.
const Method = LiteralKit(["GET", "POST", "PATCH", "DELETE"]).pipe(
  $I.annotate("Method", { description: "An HTTP method the directory lifecycle sends" })
)
type Method = typeof Method.Type

type Scim = (input: {
  readonly method: Method
  readonly path: string
  readonly status: number
  readonly body: O.Option<unknown>
  readonly credential?: Redacted.Redacted<string>
  readonly what: string
}) => Effect.Effect<HttpClientResponse.HttpClientResponse, CommandFailed, HttpClient.HttpClient>

type Held = { readonly prairie: Membership; readonly northline: Membership }

type Trial = {
  readonly scim: Scim
  readonly roster: Effect.Effect<Held, CommandFailed, CfCredentials | HttpClient.HttpClient>
}

const prairieViewer = ({ prairie }: Held) =>
  prairie.role === "viewer" && prairie.userId === "usr_dana" && prairie.removedAt === null
const prairieRemoved = ({ prairie }: Held) => prairie.userId === null && prairie.removedAt !== null
const northlineKept = ({ northline }: Held) => northline.userId === "usr_dana" && northline.removedAt === null

/** Succeed when the observation holds, otherwise stop with what was expected. */
const holds = (input: { readonly ok: boolean; readonly message: string }) =>
  input.ok ? Effect.void : Effect.fail(failed(input.message))

const decoded = <A>(input: {
  readonly response: HttpClientResponse.HttpClientResponse
  readonly schema: S.Codec<A>
  readonly what: string
}) =>
  HttpClientResponse.schemaBodyJson(input.schema)(input.response).pipe(
    Effect.mapError(() => failed(`${input.what} returned an unexpected body.`))
  )

/** The deployed site's SCIM routes and Dana's two memberships on its D1 roster, from the run's settings. */
const trial = Effect.gen(function* () {
  const host = yield* Config.schema(trialHost, "AUTH_INTEGRATION_TURNSTILE_HOST")
  const token = yield* Config.Redacted("AUTH_INTEGRATION_SCIM_TOKEN")
  const accountId = yield* Config.NonEmptyString("CLOUDFLARE_ACCOUNT_ID")
  const databaseId = yield* Config.NonEmptyString("AUTH_INTEGRATION_ROSTER_ID")
  const site = `https://${host}`
  const scim: Scim = Effect.fn("TrialDirectory.scim")(function* (input): Effect.fn.Return<
    HttpClientResponse.HttpClientResponse,
    CommandFailed,
    HttpClient.HttpClient
  > {
    const refused = () => failed(`${input.what} did not return HTTP ${input.status}.`)
    const request = HttpClientRequest.make(input.method)(`${site}/api/auth/scim/v2/${input.path}`, {
      headers: { accept: "application/scim+json" }
    }).pipe(HttpClientRequest.bearerToken(input.credential ?? token))
    const body = yield* O.map(input.body, UnknownValue.FromJson.encodeEffect).pipe(
      Effect.transposeOption,
      Effect.mapError(refused)
    )
    const sent = O.match(body, {
      onNone: () => request,
      onSome: (text) => HttpClientRequest.bodyText(request, text, "application/scim+json")
    })
    return yield* HttpClient.execute(sent).pipe(
      Effect.flatMap(HttpClientResponse.filterStatus((status) => status === input.status)),
      Effect.timeout("30 seconds"),
      Effect.mapError(refused)
    )
  })
  const roster = D1.queryDatabase({
    accountId,
    databaseId,
    sql: "SELECT id, userId, role, removedAt FROM member WHERE id IN ('mem_dana','mem_dana_northline') ORDER BY id",
    params: []
  }).pipe(
    Effect.map((answer) => answer.result[0]?.results ?? []),
    Effect.flatMap(Memberships.decodeUnknownEffect),
    Effect.mapError(() => failed("Could not read Dana's memberships from the deployed D1 roster.")),
    Effect.flatMap((rows) =>
      Effect.fromOption(
        O.all({
          prairie: A.findFirst(rows, (row) => row.id === "mem_dana"),
          northline: A.findFirst(rows, (row) => row.id === "mem_dana_northline")
        })
      ).pipe(
        Effect.mapError(() => failed("The deployed roster has no prepared Prairie and Northline memberships for Dana."))
      )
    )
  )
  const made: Trial = { scim, roster }
  return made
})

/** Refuse a foreign credential, then create the linked person. */
const enrol = Effect.fn("TrialDirectory.enrol")(function* ({
  scim
}: Trial): Effect.fn.Return<string, CommandFailed, HttpClient.HttpClient> {
  yield* scim({
    method: "GET",
    path: "Users",
    status: 401,
    body: O.none(),
    credential: Redacted.make("inventory-trial-unknown-directory"),
    what: "A request with another directory's credential"
  })
  yield* Console.log("A credential of no configured directory was refused (HTTP 401).")
  const what = "Creating the linked directory person"
  const person = yield* scim({
    method: "POST",
    path: "Users",
    status: 201,
    body: O.some({
      schemas: [coreUser],
      externalId: "employee-1",
      userName: "directory-user@example.test",
      emails: [{ value: "directory-user@example.test", primary: true }]
    }),
    what
  }).pipe(Effect.flatMap((response) => decoded({ response, schema: Resource, what })))
  yield* Console.log("Created the linked directory person (HTTP 201).")
  return person.id
})

/** Grant through a group, rename it, move the member out and back, then delete it. */
const groups = Effect.fn("TrialDirectory.groups")(function* (input: {
  readonly trial: Trial
  readonly person: string
}): Effect.fn.Return<void, CommandFailed, CfCredentials | HttpClient.HttpClient> {
  const { scim, roster } = input.trial
  const created = "Creating the viewers group"
  const group = yield* scim({
    method: "POST",
    path: "Groups",
    status: 201,
    body: O.some({
      schemas: [coreGroup],
      externalId: "inventory-viewers",
      displayName: "Inventory viewers",
      members: [{ value: input.person }]
    }),
    what: created
  }).pipe(Effect.flatMap((response) => decoded({ response, schema: Resource, what: created })))
  const groupPath = `Groups/${group.id}`
  const granted = yield* roster
  yield* holds({ ok: prairieViewer(granted), message: "The viewers group did not make Dana a Prairie viewer in D1." })
  yield* Console.log("Created the viewers group (HTTP 201); D1 holds Dana as a Prairie viewer.")
  const renaming = "Renaming the group"
  const renamed = yield* scim({
    method: "PATCH",
    path: groupPath,
    status: 200,
    body: O.some({
      schemas: [patchOp],
      Operations: [{ op: "replace", path: "displayName", value: "Prairie viewers" }]
    }),
    what: renaming
  }).pipe(Effect.flatMap((response) => decoded({ response, schema: NamedGroup, what: renaming })))
  yield* holds({ ok: renamed.displayName === "Prairie viewers", message: "The group did not take its new name." })
  yield* Console.log("Renamed the group (HTTP 200).")
  for (const op of ["remove", "add"] as const) {
    yield* scim({
      method: "PATCH",
      path: groupPath,
      status: 200,
      body: O.some({ schemas: [patchOp], Operations: [{ op, path: "members", value: [{ value: input.person }] }] }),
      what: `The group member ${op}`
    })
    yield* Console.log(`The group member ${op} was accepted (HTTP 200).`)
  }
  yield* scim({ method: "DELETE", path: groupPath, status: 204, body: O.none(), what: "Deleting the group" })
  yield* Console.log("Deleted the group (HTTP 204).")
})

/** Read the roster and require Prairie removed and Northline kept. */
const removedFromPrairie = Effect.fn("TrialDirectory.removedFromPrairie")(function* (input: {
  readonly trial: Trial
  readonly message: string
}): Effect.fn.Return<void, CommandFailed, CfCredentials | HttpClient.HttpClient> {
  const held = yield* input.trial.roster
  yield* holds({ ok: prairieRemoved(held), message: input.message })
  yield* holds({ ok: northlineKept(held), message: "Dana's Northline membership changed with the Prairie directory." })
})

/** Deactivate, reactivate and delete the person, reading the roster after each change that moves it. */
const lifetime = Effect.fn("TrialDirectory.lifetime")(function* (input: {
  readonly trial: Trial
  readonly person: string
}): Effect.fn.Return<void, CommandFailed, CfCredentials | HttpClient.HttpClient> {
  const { scim } = input.trial
  const userPath = `Users/${input.person}`
  const active = (value: boolean) =>
    scim({
      method: "PATCH",
      path: userPath,
      status: 200,
      body: O.some({ schemas: [patchOp], Operations: [{ op: "replace", path: "active", value }] }),
      what: value ? "Reactivating the person" : "Deactivating the person"
    })
  yield* active(false)
  yield* removedFromPrairie({
    trial: input.trial,
    message: "Deactivation did not remove Dana's Prairie membership in D1."
  })
  yield* Console.log("Deactivated the person (HTTP 200); D1 removed Prairie and kept Northline.")
  yield* active(true)
  const reading = "Reading the reactivated person"
  const reactivated = yield* scim({ method: "GET", path: userPath, status: 200, body: O.none(), what: reading }).pipe(
    Effect.flatMap((response) => decoded({ response, schema: Person, what: reading }))
  )
  yield* holds({ ok: reactivated.active, message: "The directory still reads the person as inactive." })
  yield* Console.log("Reactivated the person (HTTP 200); the directory reads them as active.")
  yield* scim({ method: "DELETE", path: userPath, status: 204, body: O.none(), what: "Deleting the person" })
  yield* scim({ method: "GET", path: userPath, status: 404, body: O.none(), what: "Reading the deleted person" })
  yield* removedFromPrairie({ trial: input.trial, message: "Deletion left Dana a Prairie member in D1." })
  yield* Console.log("Deleted the person (HTTP 204, then 404); D1 holds Prairie removed and Northline kept.")
})

const lifecycle = Effect.gen(function* () {
  const made = yield* trial
  const person = yield* enrol(made)
  yield* groups({ trial: made, person })
  yield* lifetime({ trial: made, person })
}).pipe(Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }))

const run: Effect.Effect<void, CommandFailed | Config.ConfigError, CfCredentials | HttpClient.HttpClient> = lifecycle

/**
 * Create, group, deactivate, reactivate and delete the linked directory person on the deployed stage, refuse an
 * unknown directory's credential, and read Dana's two memberships from D1 after each change that moves them.
 *
 * @category commands
 */
export const authTrialDirectoryCommand = Command.make("trial-directory", {}, () => run).pipe(
  Command.provide(Layer.merge(cloudflareCredentials, FetchHttpClient.layer)),
  Command.withDescription("Run the rest of the SCIM lifecycle on the dedicated stage and read the roster back"),
  example({ does: "Runs the directory lifecycle against the prepared integration stage" })
)
