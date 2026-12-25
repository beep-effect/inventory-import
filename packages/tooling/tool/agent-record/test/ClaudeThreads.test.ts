/**
 * What a Claude Code session shows about its owner, line by line and read from files. Every owner, folder and session
 * here is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertNone, assertSome, deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import { ClientName, ClientOwner, MineOwner, OwnerList, PrivateOwner, storeName } from "@beep/agent-record-model/Owner"
import type { TransferStopped } from "@beep/agent-record/AgentRecordTool"
import { UnknownValue } from "@beep/schema/Wire"

import { readClaudeParts } from "../src/ClaudeThreads.task.ts"
import { runOutcomeReader } from "../src/Outcomes.task.ts"
import type { Shown } from "../src/ThreadSigns.rules.ts"
import { makeShownIn, remoteName } from "../src/ThreadSigns.rules.ts"
import { placeThreads } from "../src/Threads.rules.ts"

const home = "/home/x"
const work = `${home}/work/app`
const acme = ClientName.make("acme")
const list = OwnerList.make({
  listed: [
    { owner: MineOwner.make({}), folders: [`${home}/work`], remotes: ["git.example/x/*"] },
    {
      owner: ClientOwner.make({ name: acme }),
      folders: [`${home}/clients/acme`, `${home}/My Client`],
      remotes: ["git.example/x/acme-site"],
      servers: ["acme-files"],
      names: ["Acme Corp"]
    },
    { owner: PrivateOwner.make({}), folders: [`${home}/personal`] }
  ],
  sharedServers: ["mail"]
})

/** A line a person typed, or one marked as something else. */
const typed = ({ says, ...marks }: { readonly says: unknown } & Readonly<Record<string, unknown>>) => ({
  type: "user",
  cwd: work,
  message: { content: says },
  ...marks
})
const used = ({ name, input = {} }: { readonly name: string; readonly input?: unknown }) => ({
  type: "assistant",
  cwd: work,
  message: { content: [{ type: "tool_use", name, input }] }
})

const linesOf = (records: ReadonlyArray<unknown>) =>
  Effect.map(
    Effect.forEach(records, (record) => UnknownValue.FromJson.encodeUnknownEffect(record), { concurrency: 1 }),
    (lines) => A.join([...lines, ""], "\n")
  )
/** What a session's own transcript shows when it holds these records. */
const shownBy = Effect.fnUntraced(function* (
  ...records: ReadonlyArray<unknown>
): Effect.fn.Return<Shown, S.SchemaError, Path.Path> {
  const shownIn = yield* makeShownIn({ list, home })
  const lines = yield* linesOf(records)
  return shownIn({ lines, isMain: true })
})
const clientsBy = (...records: ReadonlyArray<unknown>) => Effect.map(shownBy(...records), ({ clients }) => clients)
const doubtsBy = (...records: ReadonlyArray<unknown>) => Effect.map(shownBy(...records), ({ doubts }) => doubts)

type Fails = PlatformError.PlatformError | S.SchemaError | SourceUnreadable | TransferStopped
type Needs = FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope

layer(NodeServices.layer)("what a session shows about its owner", (it) => {
  it.effect(
    "finds a client's file in any tool's input, however its path is written",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Path.Path> {
      const inputs = [
        { file_path: `${home}/clients/acme/a.md` },
        { file_path: `${home}/My Client/a b.md` },
        { command: "cd ~/clients/acme && ls" },
        { command: `cat "$HOME/clients/acme/a.md"` },
        { command: "cat ../../clients/acme/a.md" },
        { edits: [{ path: `${home}/clients/acme` }] }
      ]
      const found = yield* Effect.forEach(inputs, (input) => clientsBy(used({ name: "Any", input })), {
        concurrency: 1
      })
      deepStrictEqual(
        found,
        A.map(inputs, () => [acme])
      )
      const asked = yield* clientsBy(used({ name: "mcp__acme-files__read" }))
      deepStrictEqual(asked, [acme])
    })
  )

  it.effect(
    "takes no sign from a neighbour's name, a tool's prose or what a tool answered",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Path.Path> {
      const client = `${home}/clients/acme/a.md`
      const found = yield* clientsBy(
        used({ name: "Bash", input: { command: `ls ${home}/clients/acme-two`, description: `not ${client}` } }),
        used({ name: "Write", input: { file_path: `${work}/a.md`, content: client } }),
        used({ name: "WebFetch", input: { url: `https://git.example${client}` } }),
        typed({ says: [{ type: "tool_result", content: client }] })
      )
      deepStrictEqual(found, [])
    })
  )

  it.effect(
    "doubts a shared server, a connector known by a number, and a listed name that a person typed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Path.Path> {
      const queued = { type: "queued_command", commandMode: "prompt", prompt: "and acme-corp?" }
      const shared = yield* Effect.forEach(
        ["mcp__mail__search", "mcp__0a1b2c3d-0000-4000-8000-00000000000f__search"],
        (name) => doubtsBy(used({ name })),
        { concurrency: 1 }
      )
      deepStrictEqual(shared, [["SharedServer"], ["SharedServer"]])
      const named = yield* Effect.forEach(
        [typed({ says: "What did ACME Corp want?" }), { type: "attachment", cwd: work, attachment: queued }],
        (record) => doubtsBy(record),
        { concurrency: 1 }
      )
      deepStrictEqual(named, [["ClientNamed"], ["ClientNamed"]])
      const none = yield* doubtsBy(
        typed({ says: "What did Acme Corporation want?" }),
        typed({ says: "Acme Corp", isMeta: true }),
        typed({ says: "Acme Corp", isCompactSummary: true }),
        typed({ says: "<system-reminder>Acme Corp</system-reminder>" }),
        used({ name: "mcp__search__web", input: { query: "Acme Corp" } })
      )
      deepStrictEqual(none, [])
    })
  )

  it.effect(
    "keeps a copy apart from a started session, and counts a line it cannot read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Path.Path> {
      const links = [
        { id: "compacted", via: "compact" },
        { id: "resumed", via: "resume" },
        { id: "starter", via: "subprocess" },
        { id: "some later way", via: "a word not known yet" }
      ]
      const shownIn = yield* makeShownIn({ list, home })
      const lines = yield* linesOf([
        { type: "derived-from", sessions: links },
        { type: "continued-in", continuedInSessionId: "went on in" },
        typed({ says: "go", forkedFrom: { sessionId: "forked" } }),
        { type: "file-history-snapshot", cwd: 3 },
        { type: "user", cwd: 3 }
      ])
      const shown = shownIn({ lines: `${lines}{"type":"user","cwd":\n`, isMain: false })
      deepStrictEqual(shown.sameThreadAs, ["compacted", "resumed", "went on in", "forked"])
      deepStrictEqual(shown.startedBy, ["starter", "some later way"])
      deepStrictEqual(shown.ran, [{ folder: work, lines: 1 }])
      deepStrictEqual(shown.unread, 2)
    })
  )

  it("reads a remote's address however git writes it", () => {
    const written = [
      "git@git.example:X/Acme-Site.git",
      "https://user:word@git.example/x/acme-site",
      "ssh://git@git.example:2222/x/acme-site.git",
      "https://git.example/x/acme-site/"
    ]
    deepStrictEqual(
      A.map(written, remoteName),
      A.map(written, () => O.some("git.example/x/acme-site"))
    )
    assertNone(remoteName("/srv/git/acme-site.git"))
    assertSome(remoteName("git.example:acme-site.git"), "git.example/acme-site")
  })
})

layer(NodeServices.layer)("the sessions of a projects folder", (it) => {
  it.effect(
    "places a thread by its children, by its repository's remote, and to sort when a file of it cannot be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped()
      const git = (...args: Array<string>) => runOutcomeReader({ program: "git", cwd: root, args })
      yield* git("init", "site")
      yield* git("-C", "site", "remote", "add", "upstream", "https://git.example/someone/site")
      yield* git("-C", "site", "remote", "add", "origin", "git@git.example:x/acme-site.git")
      const projects = path.join(root, "projects")
      const plant = Effect.fnUntraced(function* (made: {
        readonly file: string
        readonly records: ReadonlyArray<unknown>
      }): Effect.fn.Return<void, Fails> {
        const target = path.join(projects, made.file)
        yield* fs.makeDirectory(path.dirname(target), { recursive: true })
        const lines = yield* linesOf(made.records)
        yield* fs.writeFileString(target, lines)
      })
      yield* plant({ file: "-work/plain.jsonl", records: [typed({ says: "go" })] })
      yield* plant({ file: "-work/parent.jsonl", records: [typed({ says: "go" })] })
      yield* plant({
        file: "-work/parent/subagents/agent-1.jsonl",
        records: [used({ name: "Read", input: { file_path: `${home}/clients/acme/a.md` } })]
      })
      yield* plant({
        file: "-elsewhere/copy.jsonl",
        records: [typed({ says: "go", forkedFrom: { sessionId: "parent" } })]
      })
      yield* plant({ file: "-site/in-site.jsonl", records: [{ type: "user", cwd: path.join(root, "site") }] })
      yield* plant({ file: "-gone/gone.jsonl", records: [{ type: "user", cwd: path.join(root, "gone") }] })
      yield* plant({ file: "-work/shut.jsonl", records: [typed({ says: "go" })] })
      yield* fs.makeDirectory(path.join(projects, "-work/shut"))
      yield* fs.symlink(path.join(root, "nowhere"), path.join(projects, "-work/shut/agent-1.jsonl"))

      const { parts, unreadFiles, unreadLines } = yield* readClaudeParts({ projects: [projects], list, home })
      const placed = A.map(placeThreads(parts), (thread) => [
        A.join(
          A.sort(
            A.map(thread.parts, ({ session }) => session),
            Str.Order
          ),
          "+"
        ),
        storeName(thread.placement.owner),
        thread.placement.rule
      ])
      deepStrictEqual(A.sort(placed, A.makeOrder(Str.Order)), [
        ["copy+parent", "client-acme", "ClientFiles"],
        ["gone", "private", "NoOwner"],
        ["in-site", "client-acme", "ClientFiles"],
        ["plain", "mine", "OwnFolder"],
        ["shut", "private", "PartUnread"]
      ])
      deepStrictEqual([unreadFiles, unreadLines], [1, 0])
    })
  )
})
