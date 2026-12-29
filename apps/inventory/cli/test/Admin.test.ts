/**
 * The operator's command over a recording HTTP client.
 *
 * @packageDocumentation
 */

import { DatabaseSync } from "node:sqlite"

import { expect, it } from "@effect/vitest"
import { assertFailure, assertSome, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Str from "effect/String"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { OrganizationId, RequestId, UserId } from "@inventory/kernel/Ids"

import { FoundingAsked, StoredFoundingAsked } from "../../src/api/Founding.contract.ts"
import type { AppShape } from "../src/App.service.ts"
import { CommandFailed } from "../src/Cli.errors.ts"
import { adminCommand } from "../src/commands/Admin/Admin.command.ts"
import type { RanIn } from "./support/folder.ts"
import { cliOf, ranIn } from "./support/folder.ts"

const key = "0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61"
const site = "https://inventory.example"
const receipt = '{"organizationId":"org_harbor","memberId":"mem_hal"}'

const recording =
  (respond: () => Response) =>
  (env: { readonly INVENTORY_OPERATOR_TOKEN?: string }) =>
  (words: ReadonlyArray<string>) =>
    ranIn({
      tree: {},
      env,
      run: cliOf(adminCommand)(["admin", ...words]).pipe(
        Effect.provideServiceEffect(
          HttpClient.HttpClient,
          Effect.sync(() =>
            HttpClient.make((request) => {
              expect(env.INVENTORY_OPERATOR_TOKEN).toBeDefined()
              expect(request.method).toBe("POST")
              const removing = A.contains(words, "remove-organization")
              expect(request.url).toBe(`${site}/api/model/access/admin${removing ? "/departure" : ""}`)
              assertTrue(request.headers.authorization === "Bearer stand-in")
              assertTrue(request.body instanceof HttpBody.Uint8Array)
              const text = new TextDecoder().decode(request.body.body)
              if (removing) {
                expect(text).toBe('{"organizationId":"org_harbor","slug":"Harbor"}')
                return Effect.succeed(HttpClientResponse.fromWeb(request, respond()))
              }
              if (!A.contains(words, "--idempotency-key")) {
                const asked = FoundingAsked.decodeJsonOption(text)
                assertTrue(asked.pipe(O.exists((body) => RequestId.is(body.idempotencyKey))))
                return Effect.succeed(
                  HttpClientResponse.fromWeb(
                    request,
                    new Response('{"reason":"Choose a linked account."}', { status: 400 })
                  )
                )
              }
              if (A.contains(words, "--organization")) {
                assertSome(
                  StoredFoundingAsked.decodeJsonOption(text),
                  StoredFoundingAsked.make({
                    organizationId: OrganizationId.make("org_harbor"),
                    idempotencyKey: RequestId.make(key)
                  })
                )
              } else {
                assertSome(
                  FoundingAsked.decodeJsonOption(text),
                  FoundingAsked.make({
                    name: "Harbor",
                    founder: UserId.make("usr_hal"),
                    idempotencyKey: RequestId.make(key)
                  })
                )
              }
              return Effect.succeed(HttpClientResponse.fromWeb(request, new Response(receipt, { status: 201 })))
            })
          )
        )
      )
    })

const report = () => new Response('{"abandoned":1,"unresolved":2,"unreadableKeys":3}')
const runWith = recording(report)
const run = runWith({ INVENTORY_OPERATOR_TOKEN: "stand-in" })

it.effect(
  "lists founding and confirmed removal in admin --help",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const answer = yield* run(["--help"])
    expect(A.flatMap(adminCommand.subcommands, ({ commands }) => A.map(commands, (command) => command.name))).toEqual([
      "found-organization",
      "remove-organization"
    ])
    expect(A.join(answer.out, " ")).toContain("found-organization")
  })
)

it.effect(
  "posts the site's exact new and stored requests and prints the receipt",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    for (const flags of [
      ["--name", "Harbor", "--founder", "usr_hal"],
      ["--organization", "org_harbor"]
    ]) {
      const answer = yield* run(["found-organization", "--url", site, "--idempotency-key", key, ...flags])
      assertSuccess(answer.result, undefined)
      expect(answer.out).toEqual([receipt])
      expect(answer.err).toEqual([])
    }
  })
)

it.effect(
  "prints a generated retry key and returns the site's refusal for the entry point to report",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const answer = yield* run(["found-organization", "--url", site, "--name", "Harbor", "--founder", "usr_hal"])
    assertFailure(answer.result, CommandFailed.make({ message: "Choose a linked account." }))
    expect(answer.out).toEqual([])
    expect(answer.err).toHaveLength(1)
    expect(answer.err[0]).toMatch(/^--idempotency-key [0-9a-f-]{36}$/)
  })
)

it.effect(
  "refuses to send a founding request without the operator token",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const answer = yield* runWith({})([
      "found-organization",
      "--url",
      site,
      "--organization",
      "org_harbor",
      "--idempotency-key",
      key
    ])
    assertFailure(
      answer.result,
      CommandFailed.make({ message: "Set INVENTORY_OPERATOR_TOKEN to the operator's OAuth bearer." })
    )
    expect(answer.out).toEqual([])
    expect(answer.err).toEqual([])
  })
)

it.effect(
  "sends the exact typed slug and reports both categories of records left unassigned",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const answer = yield* run([
      "remove-organization",
      "--url",
      site,
      "--organization",
      "org_harbor",
      "--slug",
      "Harbor"
    ])
    assertSuccess(answer.result, undefined)
    expect(answer.out).toEqual([
      "We keep the record of what operators did to people's accounts because it names no organization.",
      "Organization removed. Abandoned writes: 1. Unassigned historical records retained: 2. Personal keys without readable ownership retained: 3. We keep the record of what operators did to people's accounts because it names no organization."
    ])
  })
)

const removeWith = (respond: () => Response) =>
  recording(respond)({ INVENTORY_OPERATOR_TOKEN: "stand-in" })([
    "remove-organization",
    "--url",
    site,
    "--organization",
    "org_harbor",
    "--slug",
    "Harbor"
  ])

it.effect(
  "continues only on More and recognizes a lost final response",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    let calls = 0
    const answer = yield* removeWith(() =>
      ++calls === 1 ? new Response('{"reason":"More"}', { status: 202 }) : report()
    )
    expect(calls).toBe(2)
    assertSuccess(answer.result, undefined)
    const repeated = yield* removeWith(() => new Response('{"reason":"AlreadyRemoved"}', { status: 409 }))
    assertSuccess(repeated.result, undefined)
    expect(repeated.out).toContainEqual(expect.stringContaining("already removed"))
  })
)
it.effect(
  "distinguishes a refused removal from unavailable storage",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    for (const [body, message] of [
      [
        '{"reason":"BusyWriter"}',
        "Retry after the write finishes. An interrupted write can delay the start of removal for up to an hour. People can still write meanwhile."
      ],
      ['{"reason":"BusyRemoval"}', "Another removal is running. Retry after it finishes."],
      [
        '{"reason":"RetainedCopy"}',
        "Staging keeps a second PostgreSQL copy. Deploy the Postgres phase and run the same command again."
      ],
      ['{"reason":"WrongSlug"}', "The slug does not match this organization."],
      ['{"reason":"Missing"}', "No organization has that id."],
      [
        '{"reason":"StillSettling","stream":"Import/file"}',
        "A decision is still settling on Import/file. Retry with the same id and slug."
      ]
    ] as const) {
      const reply = yield* removeWith(() => new Response(body, { status: 409 }))
      assertFailure(reply.result, CommandFailed.make({ message }))
    }
    for (const status of [502, 503]) {
      const unavailable = yield* removeWith(() => new Response(null, { status }))
      assertFailure(
        unavailable.result,
        CommandFailed.make({
          message:
            "Removal may have started and writes to this organization may be closed. Storage is still being erased or could not be reached. Run the same command again with the same id and slug."
        })
      )
    }
  })
)

const localSite = "https://inventory-checkout.localhost:2443"

// One database for each stack this checkout ever ran. Only the running site's holds the session it just opened.
const keptDatabases = [
  { file: Str.repeat(64)("a"), session: "earlier", account: "usr_earlier" },
  { file: Str.repeat(64)("b"), session: "opened", account: "usr_hal" }
]

const withDatabases = Effect.fnUntraced(function* (
  root: string
): Effect.fn.Return<Partial<AppShape>, never, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const directory = path.join(root, ".alchemy", "local", "d1", "cloudflare-runtime-D1DatabaseObject")
  yield* fs.makeDirectory(directory, { recursive: true }).pipe(Effect.orDie)
  yield* Effect.sync(() => {
    for (const { file, session, account } of keptDatabases) {
      using db = new DatabaseSync(path.join(directory, `${file}.sqlite`))
      db.exec("CREATE TABLE session (token TEXT); CREATE TABLE user (id TEXT, email TEXT)")
      db.prepare("INSERT INTO session VALUES (?)").run(session)
      db.prepare("INSERT INTO user VALUES (?, 'hal@example.test')").run(account)
    }
  })
  return { file: (...segments) => path.join(root, "apps", "inventory", ...segments) }
})

type Sent = { readonly path: string; readonly cookie: O.Option<string>; readonly body: string }

/** Found on this machine with no token set. Answers how it ended and each request the site was sent. */
const foundLocally = Effect.fnUntraced(function* (
  founder: string
): Effect.fn.Return<{ readonly answer: RanIn<unknown>; readonly sent: ReadonlyArray<Sent> }> {
  const sent: Array<Sent> = []
  const client = HttpClient.make((request) => {
    assertTrue(request.body instanceof HttpBody.Uint8Array)
    expect(request.headers).not.toHaveProperty("authorization")
    expect(request.headers.origin).toBe(localSite)
    const { pathname } = new URL(request.url)
    sent.push({
      path: pathname,
      cookie: O.fromUndefinedOr(request.headers.cookie),
      body: new TextDecoder().decode(request.body.body)
    })
    const answer =
      pathname === "/api/auth/sign-in/email"
        ? new Response("{}", { headers: { "set-cookie": "inventory.session_token=opened.signature; Path=/" } })
        : new Response(receipt, { status: 201 })
    return Effect.succeed(HttpClientResponse.fromWeb(request, answer))
  })
  const words = ["admin", "found-organization", "--url", localSite, "--name", "Harbor", "--founder", founder]
  const answer = yield* ranIn({
    tree: {},
    env: {},
    tools: withDatabases,
    run: cliOf(adminCommand)([...words, "--idempotency-key", key]).pipe(
      Effect.provideService(HttpClient.HttpClient, client)
    )
  })
  return { answer, sent }
})

it.effect.each(["usr_hal", "hal@example.test"])(
  "founds on this machine as the local operator, without a token, for %s",
  Effect.fnUntraced(function* (founder): Effect.fn.Return<void> {
    const { answer, sent } = yield* foundLocally(founder)
    assertSuccess(answer.result, undefined)
    expect(answer.out).toEqual([receipt])
    expect(A.map(sent, ({ path }) => path)).toEqual(["/api/auth/sign-in/email", "/api/model/access/admin"])
    expect(sent[0]?.body).toContain('"email":"priya@example-works.test"')
    expect(sent[1]?.cookie).toEqual(O.some("inventory.session_token=opened.signature"))
    assertSome(
      FoundingAsked.decodeJsonOption(sent[1]?.body ?? ""),
      FoundingAsked.make({ name: "Harbor", founder: UserId.make("usr_hal"), idempotencyKey: RequestId.make(key) })
    )
  })
)

it.effect(
  "founds nothing on this machine for an address no account signs in with",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const { answer, sent } = yield* foundLocally("nobody@example.test")
    assertFailure(
      answer.result,
      CommandFailed.make({ message: "No account on the local site signs in with nobody@example.test." })
    )
    expect(A.map(sent, ({ path }) => path)).toEqual(["/api/auth/sign-in/email"])
  })
)
