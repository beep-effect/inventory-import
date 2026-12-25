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
import { ClientName, ClientOwner, MineOwner, Owner, OwnerList, PrivateOwner } from "@beep/agent-record-model/Owner"
import type { TransferStopped } from "@beep/agent-record/AgentRecordTool"
import { UnknownValue } from "@beep/schema/Wire"

import { readClaudeParts } from "../src/ClaudeThreads.task.ts"
import { runOutcomeReader } from "../src/Outcomes.task.ts"
import type { Shown } from "../src/ThreadSigns.rules.ts"
import { beginsAtCompaction, makeShownIn, remoteName } from "../src/ThreadSigns.rules.ts"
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

  it.effect(
    "finds a client's file that a person mentioned, that the harness put in, and that a person's own command read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Path.Path> {
      const file = `${home}/clients/acme/a.md`
      const put = (attachment: unknown) => ({ type: "attachment", cwd: work, attachment })
      const records = [
        put({ type: "file", filename: file }),
        put({ type: "edited_text_file", filename: "../../clients/acme/a.md" }),
        put({ type: "directory", path: `${home}/clients/acme` }),
        put({ type: "some later kind", paths: [`${work}/b.md`, file] }),
        put({ type: "some later kind", mentions: [{ path: file }] }),
        typed({ says: "<bash-input>cat ~/clients/acme/a.md</bash-input>" }),
        typed({ says: [{ type: "text", text: "<bash-input>cat ~/clients/acme/a.md</bash-input>" }] })
      ]
      const found = yield* Effect.forEach(records, (record) => clientsBy(record), { concurrency: 1 })
      deepStrictEqual(
        found,
        A.map(records, () => [acme])
      )
      const answered = yield* shownBy(typed({ says: `<bash-stdout>Acme Corp ${file}</bash-stdout>` }))
      deepStrictEqual([answered.clients, answered.doubts], [[], []])
    })
  )

  it.effect(
    "reads the server from a tool for a server's resources, and a client from a path that a person typed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Path.Path> {
      const resource = (server: string) => used({ name: "ReadMcpResourceTool", input: { server, uri: "a:b" } })
      const files = yield* clientsBy(resource("acme-files"))
      deepStrictEqual(files, [acme])
      const mail = yield* doubtsBy(resource("mail"))
      deepStrictEqual(mail, ["SharedServer"])
      const every = yield* doubtsBy(used({ name: "ReadMcpResourceTool", input: { uri: "a:b" } }))
      deepStrictEqual(every, [])
      const path = yield* doubtsBy(typed({ says: "Compare it with ~/clients/acme/a.md." }))
      deepStrictEqual(path, ["ClientNamed"])
    })
  )

  it.effect(
    "takes a typed name from the session's own transcript only, and not from an agent's line in it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Path.Path> {
      const shownIn = yield* makeShownIn({ list, home })
      const lines = yield* linesOf([typed({ says: "What did Acme Corp want?" })])
      deepStrictEqual(shownIn({ lines, isMain: true }).doubts, ["ClientNamed"])
      deepStrictEqual(shownIn({ lines, isMain: false }).doubts, [])
      const asked = yield* doubtsBy(typed({ says: "Acme Corp", isSidechain: true }))
      deepStrictEqual(asked, [])
    })
  )

  it.effect(
    "links a copy by the session that asked for its answers, and doubts a link to a session nobody knows",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Path.Path> {
      const copied = yield* shownBy(
        { ...used({ name: "Any" }), sessionId: "own", requestSessionId: "source" },
        typed({ says: "go", isSidechain: true, sessionId: "parent" })
      )
      deepStrictEqual(copied.sameThreadAs, ["source", "parent"])
      const from = (via: string) => ({ type: "derived-from", sessions: [{ type: "unknown", id: null, via }] })
      const known = yield* shownBy(from("launch"), from("subprocess"))
      deepStrictEqual([known.doubts, known.startedBy, known.unread], [["StarterUnknown"], [], 0])
      const half = yield* doubtsBy(from("compact"))
      deepStrictEqual(half, ["HalfMissing"])
    })
  )

  it("knows a transcript that begins with a summary of what was said before", () => {
    const summary = `{"type":"user","isCompactSummary":true,"message":{"content":"so far"}}`
    const boundary = `{"type":"system","subtype":"compact_boundary"}`
    const words = `{"type":"user","message":{"content":"go"}}`
    const other = `{"type":"file-history-snapshot","held":{"type":"user"}}`
    const texts = [
      `${other}\n${boundary}\n${summary}\n`,
      `${summary}\n${words}\n`,
      `${words}\n${boundary}\n`,
      `${other}\n`
    ]
    deepStrictEqual(A.map(texts, beginsAtCompaction), [true, true, false, false])
  })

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

interface Places {
  readonly root: string
  readonly write: (made: { readonly file: string; readonly lines: string }) => Effect.Effect<void, Fails>
  /** Write a file under the projects folder that holds these records. */
  readonly plant: (made: {
    readonly file: string
    readonly records: ReadonlyArray<unknown>
  }) => Effect.Effect<void, Fails>
  /** Make a repository with one remote. */
  readonly clone: (made: { readonly folder: string; readonly remote: string }) => Effect.Effect<void, Fails, Needs>
  /** Where each thread is kept, and why, in the order of its sessions' names. */
  readonly placed: (owners: OwnerList) => Effect.Effect<ReadonlyArray<ReadonlyArray<string>>, Fails, Needs>
}

/** Repositories and projects folders under one new folder that is gone after the test. */
const makePlaces = Effect.fnUntraced(function* (): Effect.fn.Return<Places, Fails, Needs> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = yield* fs.makeTempDirectoryScoped()
  const projects = path.join(root, "projects")
  const write = Effect.fnUntraced(function* (made: {
    readonly file: string
    readonly lines: string
  }): Effect.fn.Return<void, Fails> {
    const target = path.join(projects, made.file)
    yield* fs.makeDirectory(path.dirname(target), { recursive: true })
    yield* fs.writeFileString(target, made.lines)
  })
  return {
    root,
    write,
    plant: ({ file, records }: { readonly file: string; readonly records: ReadonlyArray<unknown> }) =>
      Effect.flatMap(linesOf(records), (lines) => write({ file, lines })),
    clone: Effect.fnUntraced(function* (made: {
      readonly folder: string
      readonly remote: string
    }): Effect.fn.Return<void, Fails, Needs> {
      const git = (...args: Array<string>) => runOutcomeReader({ program: "git", cwd: root, args })
      yield* git("init", made.folder)
      yield* git("-C", made.folder, "remote", "add", "origin", made.remote)
    }),
    placed: Effect.fnUntraced(function* (
      owners: OwnerList
    ): Effect.fn.Return<ReadonlyArray<ReadonlyArray<string>>, Fails, Needs> {
      const { parts } = yield* readClaudeParts({ projects: [projects], list: owners, home })
      const rows = A.map(placeThreads(parts), (thread) => [
        A.join(
          A.sort(
            A.map(thread.parts, ({ session }) => session),
            Str.Order
          ),
          "+"
        ),
        Owner.storeName(thread.placement.owner),
        thread.placement.rule
      ])
      return A.sort(rows, A.makeOrder(Str.Order))
    })
  }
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
        Owner.storeName(thread.placement.owner),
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

  it.effect(
    "knows a client's repository by its remote alone, for a folder, a file it opened and a folder that is gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const path = yield* Path.Path
      const { root, plant, clone, placed } = yield* makePlaces()
      yield* clone({ folder: "code/site", remote: "git@git.example:x/acme-site.git" })
      yield* clone({ folder: "code/own", remote: "git@git.example:x/own.git" })
      yield* clone({ folder: "code/diary", remote: "git@git.example:x/diary.git" })
      const at = (...parts: Array<string>) => path.join(root, "code", ...parts)
      const ranIn = (cwd: string) => ({ type: "user", cwd })
      const read = (file: string) => used({ name: "Read", input: { file_path: file } })
      yield* plant({ file: "-a/in-site.jsonl", records: [ranIn(at("site"))] })
      yield* plant({ file: "-a/in-gone-worktree.jsonl", records: [ranIn(at("site", ".worktrees", "gone", "src"))] })
      yield* plant({ file: "-a/opened.jsonl", records: [ranIn(at("own")), read(at("site", "a.md"))] })
      yield* plant({ file: "-a/opened-gone.jsonl", records: [ranIn(at("own")), read(at("site", "gone", "a.md"))] })
      yield* plant({ file: "-a/opened-own.jsonl", records: [ranIn(at("own")), read(at("diary", "a.md"))] })
      yield* plant({ file: "-a/in-diary.jsonl", records: [ranIn(at("diary"))] })
      const owners = OwnerList.make({
        listed: [
          { owner: MineOwner.make({}), folders: [at(), `${home}/work`] },
          { owner: ClientOwner.make({ name: acme }), remotes: ["git.example/x/acme-site"] },
          { owner: PrivateOwner.make({}), remotes: ["git.example/x/diary"] }
        ]
      })
      const found = yield* placed(owners)
      deepStrictEqual(found, [
        ["in-diary", "private", "ListedPrivate"],
        ["in-gone-worktree", "client-acme", "ClientFiles"],
        ["in-site", "client-acme", "ClientFiles"],
        ["opened", "client-acme", "ClientFiles"],
        ["opened-gone", "client-acme", "ClientFiles"],
        ["opened-own", "mine", "OwnFolder"]
      ])
    })
  )

  it.effect(
    "is to sort when the repository of a file it opened cannot be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, plant, placed } = yield* makePlaces()
      yield* fs.makeDirectory(path.join(root, "broken"))
      yield* fs.writeFileString(path.join(root, "broken/.git"), "gitdir: /nowhere/at/all")
      const opened = used({ name: "Read", input: { file_path: path.join(root, "broken/a.md") } })
      yield* plant({ file: "-a/one.jsonl", records: [typed({ says: "go" }), opened] })
      const found = yield* placed(list)
      deepStrictEqual(found, [["one", "private", "PartUnread"]])
    })
  )

  it.effect(
    "judges a last line that has no newline, and doubts one that was cut off",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { write, placed } = yield* makePlaces()
      const own = yield* linesOf([typed({ says: "go" })])
      const opened = yield* linesOf([used({ name: "Read", input: { file_path: `${home}/clients/acme/a.md` } })])
      yield* write({ file: "-a/whole.jsonl", lines: `${own}${Str.trimEnd(opened)}` })
      yield* write({ file: "-a/alone.jsonl", lines: Str.trimEnd(opened) })
      yield* write({ file: "-a/cut.jsonl", lines: `${own}${Str.slice(0, 40)(opened)}` })
      const found = yield* placed(list)
      deepStrictEqual(found, [
        ["alone", "client-acme", "ClientFiles"],
        ["cut", "private", "PartUnread"],
        ["whole", "client-acme", "ClientFiles"]
      ])
    })
  )

  it.effect(
    "is to sort when it begins at a compaction of a thread that no line names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { plant, placed } = yield* makePlaces()
      const summary = typed({ says: "so far", isCompactSummary: true })
      yield* plant({ file: "-a/half.jsonl", records: [summary] })
      yield* plant({ file: "-a/source.jsonl", records: [typed({ says: "go" })] })
      yield* plant({ file: "-a/linked.jsonl", records: [{ ...summary, forkedFrom: { sessionId: "source" } }] })
      // One session with a transcript in two folders, of which one holds the beginning.
      yield* plant({ file: "-a/twice.jsonl", records: [summary] })
      yield* plant({ file: "-b/twice.jsonl", records: [typed({ says: "go" }), summary] })
      const found = yield* placed(list)
      deepStrictEqual(found, [
        ["half", "private", "HalfMissing"],
        ["linked+source", "mine", "OwnFolder"],
        ["twice", "mine", "OwnFolder"]
      ])
    })
  )

  it.effect(
    "joins an agent's transcript that stands beside its parent's, and doubts one that names no parent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { plant, placed } = yield* makePlaces()
      const opened = used({ name: "Read", input: { file_path: `${home}/clients/acme/a.md` } })
      yield* plant({ file: "-a/parent.jsonl", records: [typed({ says: "go" })] })
      yield* plant({ file: "-a/agent-1.jsonl", records: [{ ...opened, isSidechain: true, sessionId: "parent" }] })
      yield* plant({ file: "-a/agent-2.jsonl", records: [typed({ says: "Ask Acme Corp" })] })
      const found = yield* placed(list)
      deepStrictEqual(found, [
        ["agent-1+parent", "client-acme", "ClientFiles"],
        ["agent-2", "private", "HalfMissing"]
      ])
    })
  )
})
