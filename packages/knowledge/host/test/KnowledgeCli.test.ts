/**
 * The knowledge CLI as an agent runs it: `propose`, `get-work-item` and `list-my-proposals` reach the site's knowledge
 * routes with the grant read from the environment and print what the site answered. No run writes a file or starts a
 * process, so no hook, memory file or start-up list is left behind, and a call that cannot reach the site fails
 * "Not sent: no connection." and writes nothing. A missing setting is named, and nothing is sent.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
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
import * as HttpClient from "effect/http/HttpClient"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestConsole from "effect/testing/TestConsole"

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
  const failed = yield* ran({ words: run.words, client, writes, environment: run.environment })
  const sentLines = yield* Ref.get(sent)
  const askedNeeds = yield* Ref.get(asked)
  const written = yield* Ref.get(writes)
  return { failed, sent: sentLines, asked: askedNeeds, writes: written }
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
      assertSome(run.failed, "Not sent: KNOWLEDGE_TOKEN is not set or cannot be read.")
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
      assertSome(run.failed, "Not sent: KNOWLEDGE_SITE is not set or cannot be read.")
      expect(run.asked).toEqual([])
      expect(run.sent).toEqual([])
      expect(run.writes).toEqual([])
    }, Effect.scoped)
  )
})
