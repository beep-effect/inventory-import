/**
 * The knowledge CLI as an agent runs it: `propose`, `get-work-item` and `list-my-proposals` reach the site's knowledge
 * routes with the grant read from the environment and print what the site answered. No run writes a file or starts a
 * process, so no hook, memory file or start-up list is left behind, and a call that cannot reach the site fails
 * "Not sent: no connection." and writes nothing. A missing setting is named, and nothing is sent. With `--sign-in` a
 * run waits for a device approval first, and neither the device code nor the token is ever printed.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stdio from "effect/Stdio"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Terminal from "effect/Terminal"
import * as Command from "effect/cli/Command"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestClock from "effect/testing/TestClock"
import * as TestConsole from "effect/testing/TestConsole"

import { Invariant } from "@inventory/kernel/Invariant"
import { ProposePayload, ProposedSource } from "@inventory/knowledge-contract/Propose.payload"
import { BlockerState } from "@inventory/knowledge-contract/values/BlockerState.value"
import { Correction } from "@inventory/knowledge-contract/values/Correction.value"
import type { KnowledgeNeed } from "@inventory/knowledge-contract/values/KnowledgeNeed.value"
import { Probe } from "@inventory/knowledge-contract/values/Probe.value"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"
import { WorkItemAnswer } from "@inventory/knowledge-contract/values/WorkItemAnswer.value"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"
import { MyProposalPage } from "@inventory/knowledge-domain/WorkItem/values/MyProposalPage.value"
import { knowledgeCommand } from "@inventory/knowledge-host/KnowledgeCli"
import { KnowledgeRoutes } from "@inventory/knowledge-host/KnowledgeRoutes"

import { KnowledgeNotGranted } from "../src/internal/deviceGrant.ts"
import {
  citedPullRequest,
  emptyPage,
  grantToken,
  notKnown,
  offline,
  receiptDigest,
  siteClient
} from "./knowledgeSite.ts"

const step = WorkItemRef.make("goals/knowledge-surfaces#5")

/** The time every run happens at, after the claims start. */
const today = DateTime.toEpochMillis(DateTime.makeUnsafe("2026-12-26T00:00:00.000Z"))

const encodeClaim = S.encodeEffect(S.fromJsonString(ProposePayload))

/** The claim the agent proposes. */
const claimed = ProposePayload.make({
  item: step,
  proposalId: ProposalId.make("p-cli"),
  state: BlockerState.Enum.Blocked,
  reason: Reason.cases.WaitsOnBenjamin.make({}),
  validFrom: DateTime.makeUnsafe("2026-12-01T00:00:00.000Z"),
  correction: O.none(),
  support: [ProposedSource.make({ pointer: citedPullRequest })],
  probes: [],
  head: 0,
  note: O.none(),
  session: O.none(),
  model: O.none()
})

/** The same claim, as the `--json` flag carries it. */
const claimJson = encodeClaim(claimed)

const stopped = (what: string) => Effect.die(Invariant.make({ message: `The knowledge CLI ${what}` }))

/**
 * The machine's files: every write is recorded, whether a file, a folder, a link, a move or an open handle, and an
 * open handle or a temporary file stops the test.
 */
const files = (writes: Ref.Ref<ReadonlyArray<string>>) => {
  const wrote = (path: string) => Ref.update(writes, A.append(path))
  return FileSystem.makeNoop({
    writeFile: wrote,
    writeFileString: wrote,
    makeDirectory: wrote,
    copy: wrote,
    copyFile: wrote,
    rename: wrote,
    symlink: wrote,
    link: wrote,
    truncate: wrote,
    open: (path) => wrote(path).pipe(Effect.andThen(stopped("opened a file"))),
    makeTempDirectory: () => wrote("a temporary folder").pipe(Effect.andThen(stopped("made a folder"))),
    makeTempFile: () => wrote("a temporary file").pipe(Effect.andThen(stopped("made a file")))
  })
}

/** The rest of the machine: paths, no input, a terminal nobody reads and no process. */
const machine = Layer.mergeAll(
  Path.layer,
  Stdio.layerTest({}),
  Layer.succeed(
    Terminal.Terminal,
    Terminal.make({
      columns: Effect.succeed(80),
      rows: Effect.succeed(24),
      size: stopped("read the terminal's size"),
      readInput: stopped("read the terminal"),
      readLine: stopped("read a line"),
      display: () => Effect.void
    })
  ),
  Layer.succeed(
    ChildProcessSpawner.ChildProcessSpawner,
    ChildProcessSpawner.make(() => stopped("started a process"))
  )
)

/** What `machine` gives a run. */
type Machine = Path.Path | Stdio.Stdio | Terminal.Terminal | ChildProcessSpawner.ChildProcessSpawner

/** The environment an agent's shell holds: the site's address and the grant. */
const granted = { KNOWLEDGE_SITE: "https://site.test", KNOWLEDGE_TOKEN: grantToken }

/**
 * Runs the CLI with `words`, `environment` as its environment and `client` as its connection: none when it ended
 * well, or the sentence it failed with.
 */
const ran = Effect.fnUntraced(function* (call: {
  readonly words: ReadonlyArray<string>
  readonly client: HttpClient.HttpClient
  readonly writes: Ref.Ref<ReadonlyArray<string>>
  readonly environment: Readonly<Record<string, string>>
}): Effect.fn.Return<O.Option<string>, never, Machine> {
  const run = Context.make(HttpClient.HttpClient, call.client).pipe(
    Context.add(FileSystem.FileSystem, files(call.writes)),
    Context.add(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(call.environment))
  )
  return yield* Command.runWith(knowledgeCommand, { version: "0.0.0" })(call.words).pipe(
    Effect.match({ onFailure: (failure) => O.some(failure.message), onSuccess: () => O.none() }),
    Effect.provideContext(run)
  )
})

/**
 * A run against the site with the knowledge routes mounted, `environment` as the shell's, and what the site's grant
 * check and model saw.
 */
const ranAgainstSite = Effect.fnUntraced(function* (run: {
  readonly words: ReadonlyArray<string>
  readonly environment: Readonly<Record<string, string>>
}): Effect.fn.Return<
  {
    readonly failed: O.Option<string>
    readonly sent: ReadonlyArray<string>
    readonly asked: ReadonlyArray<KnowledgeNeed>
    readonly writes: ReadonlyArray<string>
  },
  never,
  Scope.Scope | Machine
> {
  const sent = yield* Ref.make<ReadonlyArray<string>>([])
  const asked = yield* Ref.make<ReadonlyArray<KnowledgeNeed>>([])
  const writes = yield* Ref.make<ReadonlyArray<string>>([])
  const client = yield* siteClient({ routes: KnowledgeRoutes, asked, sent })
  yield* TestClock.setTime(today)
  const failed = yield* ran({ words: run.words, client, writes, environment: run.environment })
  const sentLines = yield* Ref.get(sent)
  const askedNeeds = yield* Ref.get(asked)
  const written = yield* Ref.get(writes)
  return { failed, sent: sentLines, asked: askedNeeds, writes: written }
})

/** The secret a run polls with: it must never be printed. */
const deviceCode = "device-code-secret"

/** The shell of an agent with no grant: the site and the registered client. */
const ungranted = { KNOWLEDGE_SITE: "https://site.test", KNOWLEDGE_CLIENT: "agents-client" }

/**
 * The site with its two sign-in routes in front: each poll takes the next answer of `polls`, and a poll after the
 * last one is still pending. Every request to a sign-in route is recorded, as its path and its body.
 */
const signInSite = Effect.fnUntraced(function* (site: {
  readonly client: HttpClient.HttpClient
  readonly polls: ReadonlyArray<{ readonly status: number; readonly body: unknown }>
}): Effect.fn.Return<{
  readonly client: HttpClient.HttpClient
  readonly signIns: Ref.Ref<ReadonlyArray<string>>
  readonly pollsAt: Ref.Ref<ReadonlyArray<number>>
}> {
  const signIns = yield* Ref.make<ReadonlyArray<string>>([])
  const pollsAt = yield* Ref.make<ReadonlyArray<number>>([])
  const left = yield* Ref.make(site.polls)
  const pending = { status: 400, body: { error: "authorization_pending" } }
  const respond = Effect.fnUntraced(function* (
    request: HttpClientRequest.HttpClientRequest
  ): Effect.fn.Return<HttpClientResponse.HttpClientResponse> {
    const { pathname } = new URL(request.url)
    const body = yield* HttpServerRequest.fromClientRequest(request).text.pipe(Effect.orDie)
    yield* Ref.update(signIns, A.append(`${pathname} ${body}`))
    if (pathname === "/api/auth/device/code")
      return HttpClientResponse.fromWeb(
        request,
        Response.json({
          device_code: deviceCode,
          user_code: "ABCD-EFGH",
          verification_uri: "https://elsewhere.test/device",
          expires_in: 600,
          interval: 5
        })
      )
    const now = yield* DateTime.now
    yield* Ref.update(pollsAt, A.append(Duration.toSeconds(DateTime.distance(DateTime.makeUnsafe(today), now))))
    const answer = yield* Ref.modify(
      left,
      A.matchLeft({ onEmpty: () => [pending, []], onNonEmpty: (next, rest) => [next, rest] })
    )
    return HttpClientResponse.fromWeb(request, Response.json(answer.body, { status: answer.status }))
  })
  const client = HttpClient.make((request) =>
    Str.startsWith("/api/auth/")(new URL(request.url).pathname) ? respond(request) : site.client.execute(request)
  )
  return { client, signIns, pollsAt }
})

/** A run of `words` with `--sign-in`, the clock moved on until it ends, against a site whose polls answer `polls`. */
const ranSigningIn = Effect.fnUntraced(function* (run: {
  readonly words: ReadonlyArray<string>
  readonly polls: ReadonlyArray<{ readonly status: number; readonly body: unknown }>
}): Effect.fn.Return<
  {
    readonly failed: O.Option<string>
    readonly sent: ReadonlyArray<string>
    readonly signIns: ReadonlyArray<string>
    readonly pollsAt: ReadonlyArray<number>
    readonly writes: ReadonlyArray<string>
  },
  never,
  Scope.Scope | Machine
> {
  const sent = yield* Ref.make<ReadonlyArray<string>>([])
  const asked = yield* Ref.make<ReadonlyArray<KnowledgeNeed>>([])
  const writes = yield* Ref.make<ReadonlyArray<string>>([])
  const inner = yield* siteClient({ routes: KnowledgeRoutes, asked, sent })
  const site = yield* signInSite({ client: inner, polls: run.polls })
  yield* TestClock.setTime(today)
  const ended = yield* Ref.make(false)
  const running = yield* Effect.forkScoped(
    ran({ words: [...run.words, "--sign-in"], client: site.client, writes, environment: ungranted }).pipe(
      Effect.ensuring(Ref.set(ended, true))
    )
  )
  // Yield to the request fiber before advancing the simulated polling interval.
  yield* Effect.yieldNow.pipe(
    Effect.andThen(TestClock.adjust(Duration.seconds(5))),
    Effect.andThen(Ref.get(ended)),
    Effect.repeat({ until: (over) => over, times: 1000 })
  )
  const failed = yield* Fiber.join(running)
  return {
    failed,
    sent: yield* Ref.get(sent),
    signIns: yield* Ref.get(site.signIns),
    pollsAt: yield* Ref.get(site.pollsAt),
    writes: yield* Ref.get(writes)
  }
})

/** Everything a run printed, on either stream, as one text. */
const everythingPrinted = Effect.gen(function* () {
  const out = yield* TestConsole.logLines
  const err = yield* TestConsole.errorLines
  return A.join(A.map([...out, ...err], String), "\n")
})

layer(machine, { buildPerTest: true })("the knowledge CLI", (it) => {
  it.effect(
    "propose sends the claim to the Propose route with the propose grant and prints the receipt",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope | Machine> {
      const claim = yield* claimJson
      const run = yield* ranAgainstSite({ words: ["propose", "--json", claim], environment: granted })
      assertNone(run.failed)
      expect(run.asked).toEqual(["Propose"])
      expect(run.sent).toEqual(["submit p-cli"])
      const printed = yield* TestConsole.logLines
      expect(printed).toEqual([`{"proposalId":"p-cli","digest":"${receiptDigest}"}`])
      expect(run.writes).toEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "get-work-item reads the step with the read grant and prints the answer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope | Machine> {
      const run = yield* ranAgainstSite({
        words: [
          "get-work-item",
          "--item",
          step,
          "--valid-at",
          "2026-12-17T00:00:00.000Z",
          "--known-at",
          "2026-12-17T00:00:00.000Z"
        ],
        environment: granted
      })
      assertNone(run.failed)
      expect(run.asked).toEqual(["Read"])
      expect(run.sent).toEqual([`work-item ${step}`])
      const lines = yield* TestConsole.logLines
      const printed = yield* S.decodeUnknownEffect(WorkItemAnswer.pipe(S.fromJsonString, S.Array))(lines)
      expect(printed).toEqual([notKnown])
      expect(run.writes).toEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "list-my-proposals reads the caller's own proposals from the cursor given and prints the page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope | Machine> {
      const run = yield* ranAgainstSite({ words: ["list-my-proposals", "--after", "cursor-1"], environment: granted })
      assertNone(run.failed)
      expect(run.asked).toEqual(["Read"])
      expect(run.sent).toEqual(["my-proposals after cursor-1"])
      const lines = yield* TestConsole.logLines
      const printed = yield* S.decodeUnknownEffect(MyProposalPage.pipe(S.fromJsonString, S.Array))(lines)
      expect(printed).toEqual([emptyPage])
      expect(run.writes).toEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "offline, a proposal fails with the one sentence and writes no local file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Machine> {
      const writes = yield* Ref.make<ReadonlyArray<string>>([])
      const claim = yield* claimJson
      yield* TestClock.setTime(today)
      const failed = yield* ran({ words: ["propose", "--json", claim], client: offline, writes, environment: granted })
      assertSome(failed, "Not sent: no connection.")
      const written = yield* Ref.get(writes)
      expect(written).toEqual([])
    })
  )

  it.effect(
    "without a grant in the environment, a proposal names the missing setting and sends nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope | Machine> {
      const claim = yield* claimJson
      const run = yield* ranAgainstSite({
        words: ["propose", "--json", claim],
        environment: { KNOWLEDGE_SITE: "https://site.test" }
      })
      assertSome(
        run.failed,
        "Not sent: KNOWLEDGE_TOKEN is not set or cannot be read. Run the command again with --sign-in to ask Benjamin for a grant."
      )
      expect(run.asked).toEqual([])
      expect(run.sent).toEqual([])
      expect(run.writes).toEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "refuses to send the grant in clear text to another machine, naming the site setting",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope | Machine> {
      const claim = yield* claimJson
      const run = yield* ranAgainstSite({
        words: ["propose", "--json", claim],
        environment: { KNOWLEDGE_SITE: "http://site.test", KNOWLEDGE_TOKEN: grantToken }
      })
      expect(O.exists(run.failed, Str.startsWith("Not sent: KNOWLEDGE_SITE is not set or cannot be read."))).toBe(true)
      expect(run.asked).toEqual([])
      expect(run.sent).toEqual([])
      expect(run.writes).toEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "with --sign-in, a proposal waits for the approval, slows down when told and is sent with the grant",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope | Machine> {
      const claim = yield* claimJson
      const run = yield* ranSigningIn({
        words: ["propose", "--json", claim],
        polls: [
          { status: 400, body: { error: "authorization_pending" } },
          { status: 400, body: { error: "slow_down" } },
          { status: 200, body: { access_token: grantToken, token_type: "Bearer", expires_in: 3600 } }
        ]
      })
      assertNone(run.failed)
      expect(run.sent).toEqual(["submit p-cli"])
      expect(run.writes).toEqual([])
      expect(A.length(run.signIns)).toBe(4)
      const gaps = A.zipWith(run.pollsAt, [0, ...run.pollsAt], (at, before) => at - before)
      expect(A.zipWith(gaps, [5, 5, 10], (gap, least) => gap >= least)).toEqual([true, true, true])
      const asked = A.join(run.signIns, "\n")
      expect(asked).toContain('"scope":"knowledge:propose"')
      expect(asked).not.toContain("knowledge:read")
      const out = yield* TestConsole.logLines
      expect(out).toEqual([`{"proposalId":"p-cli","digest":"${receiptDigest}"}`])
      const printed = yield* everythingPrinted
      expect(printed).toContain("https://site.test/device?user_code=ABCD-EFGH")
      expect(printed).toContain("https://site.test/knowledge/sign/p-cli")
      expect(printed).not.toContain("elsewhere.test")
      expect(printed).not.toContain(deviceCode)
      expect(printed).not.toContain(grantToken)
    }, Effect.scoped)
  )

  it.effect(
    "with --sign-in, a read asks for the read scope alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope | Machine> {
      const run = yield* ranSigningIn({
        words: ["list-my-proposals"],
        polls: [{ status: 200, body: { access_token: grantToken } }]
      })
      assertNone(run.failed)
      expect(run.sent).toEqual(["my-proposals"])
      const asked = A.join(run.signIns, "\n")
      expect(asked).toContain('"scope":"knowledge:read"')
      expect(asked).not.toContain("knowledge:propose")
    }, Effect.scoped)
  )

  it.effect(
    "a grant failure encodes only its tag and reason",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const denied = KnowledgeNotGranted.make({ end: "Denied" })
      const encoded: KnowledgeNotGranted.Encoded = yield* KnowledgeNotGranted.encodeEffect(denied)
      expect(encoded).toEqual(Struct.pick(denied, ["_tag", "end"]))
    })
  )

  it.effect(
    "a denied request sends nothing and says to ask why",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope | Machine> {
      const claim = yield* claimJson
      const run = yield* ranSigningIn({
        words: ["propose", "--json", claim],
        polls: [{ status: 400, body: { error: "access_denied" } }]
      })
      assertSome(run.failed, "Not sent: Benjamin denied the request. Ask him why before you ask for another grant.")
      expect(run.sent).toEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "a code nobody approves stops the run when it expires",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope | Machine> {
      const claim = yield* claimJson
      const run = yield* ranSigningIn({
        words: ["propose", "--json", claim],
        polls: []
      })
      assertSome(
        run.failed,
        "Not sent: the code expired before it was approved. Run the command again when Benjamin is there to approve it."
      )
      expect(run.sent).toEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "an expired grant says how to ask for a new one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope | Machine> {
      const run = yield* ranAgainstSite({
        words: ["list-my-proposals"],
        environment: { ...granted, KNOWLEDGE_TOKEN: "an-expired-token" }
      })
      const said = yield* Effect.fromOption(run.failed).pipe(Effect.orDie)
      expect(said).toContain("(401)")
      expect(said).toContain("UnreadableGrant")
      expect(said).toContain("run the command again with --sign-in")
      expect(said).not.toContain("an-expired-token")
      expect(run.sent).toEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "example-proposal prints a claim the route's schema reads and check-proposal passes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope | Machine> {
      const printed = yield* ranAgainstSite({ words: ["example-proposal"], environment: {} })
      assertNone(printed.failed)
      const lines = yield* TestConsole.logLines
      const [claim] = yield* S.decodeUnknownEffect(ProposePayload.pipe(S.fromJsonString, S.Array))(lines)
      expect(claim?.item).toBe("goals/knowledge-app#3")
      const checked = yield* ranAgainstSite({
        words: ["check-proposal", "--json", A.join(A.map(lines, String), "\n")],
        environment: {}
      })
      assertNone(checked.failed)
      expect(checked.sent).toEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "revision zero is never a published refutation target",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope | Machine> {
      const claim = yield* encodeClaim(
        ProposePayload.make(
          Struct.assign(claimed, {
            head: 1,
            correction: O.some(Correction.cases.Refuted.make({ refutes: 0 })),
            probes: [Probe.cases.GoalDone.make({ goal: "forms" })]
          })
        )
      )
      const run = yield* ranSigningIn({ words: ["propose", "--json", claim], polls: [] })
      const said = yield* Effect.fromOption(run.failed).pipe(Effect.orDie)
      expect(said).toContain("from 1 through head")
      expect(run.signIns).toEqual([])
      expect(run.sent).toEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "a goal probe cannot clear a step and costs no device approval",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope | Machine> {
      const claim = yield* encodeClaim(
        ProposePayload.make(
          Struct.assign(claimed, {
            state: BlockerState.Enum.Cleared,
            reason: Reason.cases.WaitsOnStep.make({ goal: "forms", step: 2 }),
            probes: [Probe.cases.GoalDone.make({ goal: "forms" })]
          })
        )
      )
      const run = yield* ranSigningIn({ words: ["propose", "--json", claim], polls: [] })
      const said = yield* Effect.fromOption(run.failed).pipe(Effect.orDie)
      expect(said).toContain("leave it to Benjamin")
      expect(run.signIns).toEqual([])
      expect(run.sent).toEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "a claim with problems names them all, is not sent and asks nobody for a grant",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope | Machine> {
      const claim = yield* encodeClaim(
        ProposePayload.make(
          Struct.assign(claimed, {
            state: BlockerState.Enum.Cleared,
            validFrom: DateTime.makeUnsafe("2027-01-01T00:00:00.000Z"),
            head: 1
          })
        )
      )
      const run = yield* ranSigningIn({
        words: ["propose", "--json", claim],
        polls: []
      })
      const said = yield* Effect.fromOption(run.failed).pipe(Effect.orDie)
      expect(said).toContain("validFrom is in the future")
      expect(said).toContain("Add correction")
      expect(said).toContain("needs a probe")
      expect(run.signIns).toEqual([])
      expect(run.sent).toEqual([])
    }, Effect.scoped)
  )
})
