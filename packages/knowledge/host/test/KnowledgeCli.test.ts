/**
 * The knowledge CLI as an agent runs it: `propose`, `get-work-item` and `list-my-proposals` reach the site's knowledge
 * routes with the grant read from the environment and print what the site answered. No run writes a file or starts a
 * process, so no hook, memory file or start-up list is left behind, and a call that cannot reach the site fails
 * "Not sent: no connection." and writes nothing.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stdio from "effect/Stdio"
import * as Terminal from "effect/Terminal"
import * as Command from "effect/cli/Command"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestConsole from "effect/testing/TestConsole"

import { vi } from "vitest"

import { Invariant } from "@inventory/kernel/Invariant"
import { ProposePayload, ProposedSource } from "@inventory/knowledge-contract/Propose.payload"
import { BlockerState } from "@inventory/knowledge-contract/values/BlockerState.value"
import type { KnowledgeNeed } from "@inventory/knowledge-contract/values/KnowledgeNeed.value"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"
import { WorkItemAnswer } from "@inventory/knowledge-contract/values/WorkItemAnswer.value"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"
import { MyProposalPage } from "@inventory/knowledge-domain/WorkItem/values/MyProposalPage.value"
import { knowledgeCommand } from "@inventory/knowledge-host/KnowledgeCli"
import { KnowledgeRoutes } from "@inventory/knowledge-host/KnowledgeRoutes"

import { citedPullRequest, emptyPage, grantToken, notKnown, receiptDigest, siteHandler } from "./knowledgeSite.ts"

const step = WorkItemRef.make("goals/knowledge-surfaces#5")

/** The claim the agent proposes, as the `--json` flag carries it. */
const claimJson = S.encodeEffect(S.fromJsonString(ProposePayload))(
  ProposePayload.make({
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
)

/**
 * What a run may touch on the machine, every write recorded: a file, a folder, a link, a move or an open handle. A
 * process the CLI starts stops the test.
 */
const machine = (writes: Ref.Ref<ReadonlyArray<string>>) => {
  const wrote = (path: string) => Ref.update(writes, A.append(path))
  const stopped = (what: string) => Effect.die(Invariant.make({ message: `The knowledge CLI ${what}` }))
  return Layer.mergeAll(
    FileSystem.layerNoop({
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
    }),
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
}

/** A fetch that hands each request to the site in process. */
const reaching = (site: (request: Request) => Promise<Response>) =>
  vi.fn<typeof globalThis.fetch>((input, init) => site(new Request(input, init)))

/** A fetch with no connection: every request fails before it leaves. */
const offline = vi.fn<typeof globalThis.fetch>(() =>
  Promise.reject(Invariant.make({ message: "The machine has no connection" }))
)

/** Runs the CLI with `words`, the grant in its environment: none when it ended well, or the sentence it failed with. */
const ran = Effect.fnUntraced(function* (call: {
  readonly words: ReadonlyArray<string>
  readonly fetch: typeof globalThis.fetch
  readonly writes: Ref.Ref<ReadonlyArray<string>>
}): Effect.fn.Return<O.Option<string>> {
  return yield* Command.runWith(knowledgeCommand, { version: "0.0.0" })(call.words).pipe(
    Effect.match({ onFailure: (failure) => O.some(failure.message), onSuccess: () => O.none() }),
    Effect.provide(FetchHttpClient.layer.pipe(Layer.provide(Layer.succeed(FetchHttpClient.Fetch, call.fetch)))),
    Effect.provide(machine(call.writes)),
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromUnknown({ KNOWLEDGE_SITE: "http://site.test", KNOWLEDGE_TOKEN: grantToken })
    )
  )
})

/** A run against the site with the knowledge routes mounted, and what the site's model was sent. */
const ranAgainstSite = Effect.fnUntraced(function* (words: ReadonlyArray<string>): Effect.fn.Return<
  {
    readonly failed: O.Option<string>
    readonly sent: ReadonlyArray<string>
    readonly asked: ReadonlyArray<KnowledgeNeed>
    readonly writes: ReadonlyArray<string>
  },
  never,
  Scope.Scope
> {
  const sent = yield* Ref.make<ReadonlyArray<string>>([])
  const asked = yield* Ref.make<ReadonlyArray<KnowledgeNeed>>([])
  const writes = yield* Ref.make<ReadonlyArray<string>>([])
  const site = yield* siteHandler({ routes: KnowledgeRoutes, asked, sent })
  const failed = yield* ran({ words, fetch: reaching(site), writes })
  return { failed, sent: yield* Ref.get(sent), asked: yield* Ref.get(asked), writes: yield* Ref.get(writes) }
})

it.effect(
  "propose sends the claim to the Propose route with the propose grant and prints the receipt",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
    const claim = yield* claimJson
    const run = yield* ranAgainstSite(["propose", "--json", claim])
    assertNone(run.failed)
    expect(run.asked).toEqual(["Propose"])
    expect(run.sent).toEqual(["submit p-cli"])
    expect(yield* TestConsole.logLines).toEqual([`{"proposalId":"p-cli","digest":"${receiptDigest}"}`])
    expect(run.writes).toEqual([])
  }, Effect.scoped)
)

it.effect(
  "get-work-item reads the step with the read grant and prints the answer",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
    const run = yield* ranAgainstSite([
      "get-work-item",
      "--item",
      step,
      "--valid-at",
      "2026-12-17T00:00:00.000Z",
      "--known-at",
      "2026-12-17T00:00:00.000Z"
    ])
    assertNone(run.failed)
    expect(run.asked).toEqual(["Read"])
    expect(run.sent).toEqual([`work-item ${step}`])
    const printed = yield* S.decodeUnknownEffect(S.Array(S.fromJsonString(WorkItemAnswer)))(yield* TestConsole.logLines)
    expect(printed).toEqual([notKnown])
    expect(run.writes).toEqual([])
  }, Effect.scoped)
)

it.effect(
  "list-my-proposals reads the caller's own proposals from the cursor given and prints the page",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
    const run = yield* ranAgainstSite(["list-my-proposals", "--after", "cursor-1"])
    assertNone(run.failed)
    expect(run.asked).toEqual(["Read"])
    expect(run.sent).toEqual(["my-proposals after cursor-1"])
    const printed = yield* S.decodeUnknownEffect(S.Array(S.fromJsonString(MyProposalPage)))(yield* TestConsole.logLines)
    expect(printed).toEqual([emptyPage])
    expect(run.writes).toEqual([])
  }, Effect.scoped)
)

it.effect(
  "offline, a proposal fails with the one sentence and writes no local file",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const writes = yield* Ref.make<ReadonlyArray<string>>([])
    const claim = yield* claimJson
    const failed = yield* ran({ words: ["propose", "--json", claim], fetch: offline, writes })
    assertSome(failed, "Not sent: no connection.")
    expect(yield* Ref.get(writes)).toEqual([])
  })
)
