/**
 * What a Claude Code session shows about its owner, line by line and read from files. Every owner, folder and session
 * here is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertNone, assertSome, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { SourceUnreadable } from "@beep/agent-record-model/AgentRecord"
import {
  ClientName,
  ClientOwner,
  ListedOwner,
  MineOwner,
  Owner,
  OwnerList,
  PrivateOwner
} from "@beep/agent-record-model/Owner"
import type { TransferStopped, ViewStopped } from "@beep/agent-record/AgentRecordTool"
import { UnknownValue } from "@beep/schema/Wire"

import { Beginning, Opening } from "../src/ClaudeLine.schema.ts"
import { readClaudeParts } from "../src/ClaudeThreads.task.ts"
import { runOutcomeReader } from "../src/Outcomes.task.ts"
import type { Shown } from "../src/ThreadSigns.rules.ts"
import { beginningOf, makeShownIn, remoteName } from "../src/ThreadSigns.rules.ts"
import { placeThreads } from "../src/Threads.rules.ts"
import { modelLine, privateModels } from "./support/ModelLines.fixture.ts"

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
    (lines) => A.join([...lines, modelLine()], "\n")
  )
/** What a session's own transcript shows when it holds these records. */
const shownBy = Effect.fnUntraced(function* (
  ...records: ReadonlyArray<unknown>
): Effect.fn.Return<Shown, S.SchemaError, Path.Path> {
  const shownIn = yield* makeShownIn({ list, home })
  const lines = yield* linesOf(records)
  return shownIn({ lines, isMain: true }).shown
})
const clientsBy = (...records: ReadonlyArray<unknown>) => Effect.map(shownBy(...records), ({ clients }) => clients)
const doubtsBy = (...records: ReadonlyArray<unknown>) => Effect.map(shownBy(...records), ({ doubts }) => doubts)

type Fails = PlatformError.PlatformError | S.SchemaError | SourceUnreadable | TransferStopped | ViewStopped
type Needs = FileSystem.FileSystem | Path.Path | Digest.Digest | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope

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
      const connector = "0a1b2c3d-0000-4000-8000-00000000000f"
      const shownIn = yield* makeShownIn({
        list: OwnerList.make({ listed: [{ owner: ClientOwner.make({ name: acme }), servers: [connector] }] }),
        home
      })
      const lines = yield* linesOf([used({ name: `mcp__${connector}__search` })])
      const listed = shownIn({ lines, isMain: true }).shown
      deepStrictEqual([listed.clients, listed.doubts], [[acme], []])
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
        ...A.map(
          [
            `[T3 Code: the agent in T3 thread "t-1" sent this message, not the user.]`,
            `[T3 Code: scheduled task "s-1" sent this prompt, not the user typing in this chat.]`,
            "[T3 Code: this message came through T3 Code's tools, not from the user typing in this chat.]",
            "[T3 Code: a later kind of note, not from the user.]",
            "<task-notification>",
            "<local-command-stdout>",
            "<bash-stdout>",
            "Delegated task node:1 reached a terminal state.",
            `Delegated task "Look it up" [completed]`,
            "Delegated task [failed]",
            "Delegated task node:1 is blocked on a question.",
            "Delegated task finished. Read the result with task_status {}",
            "Delegated tasks finished. Call task_status once per taskId in []",
            "The thread you launched, t-2, ended: completed.",
            "Note: the T3 server restarted, and this background work was cancelled before it finished.",
            "Update on pull request #1 (https://git.example/1), which T3 Code is watching for you:",
            "Context handoff (summary):\n",
            "Context handoff (summary, tail). 2 handoff records;"
          ],
          (start) => typed({ says: `${start} Acme Corp` })
        ),
        ...A.map([{ isMeta: true }, { commandMode: "task-notification" }], (marks) => ({
          type: "attachment",
          cwd: work,
          attachment: { ...queued, ...marks }
        })),
        typed({ says: "<system-reminder>\nAcme Corp\n</system-reminder>" }),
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
        { id: "copied", via: "fork" },
        { id: "branched", via: "branch" },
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
      const { shown } = shownIn({ lines: `${lines}{"type":"user","cwd":\n`, isMain: false })
      deepStrictEqual(shown.sameThreadAs, ["compacted", "resumed", "copied", "branched", "forked"])
      deepStrictEqual(shown.goesOnIn, ["went on in"])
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
      const some = yield* doubtsBy(typed({ says: "Compare it with ~/clients/ac*/a.md." }))
      deepStrictEqual(some, ["ClientNamed"])
    })
  )

  it.effect(
    "reads what a person said when they refused a tool's use, and nothing else that a tool answered",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Path.Path> {
      const refused = "The user doesn't want to proceed with this tool use."
      const answer = (answered: { readonly content: string; readonly is_error: boolean }) =>
        typed({ says: [{ type: "tool_result", ...answered }] })
      const said = yield* doubtsBy(
        answer({ content: `${refused} To tell you how to proceed, the user said:\nask Acme Corp`, is_error: true })
      )
      deepStrictEqual(said, ["ClientNamed"])
      const none = yield* doubtsBy(
        answer({ content: `${refused} the user said:\nask Acme Corp`, is_error: false }),
        answer({ content: "Failed. the user said:\nask Acme Corp", is_error: true }),
        answer({ content: `${refused} Acme Corp was in the command.`, is_error: true })
      )
      deepStrictEqual(none, [])
    })
  )

  it.effect(
    "reads the server of what the harness put in, and counts a line whose block it cannot read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Path.Path> {
      const put = (server: string) => ({
        type: "attachment",
        cwd: work,
        attachment: { type: "mcp_resource", server, uri: "a:b" }
      })
      const files = yield* clientsBy(put("acme-files"))
      deepStrictEqual(files, [acme])
      const mail = yield* doubtsBy(put("mail"))
      deepStrictEqual(mail, ["SharedServer"])
      const broken = yield* shownBy(typed({ says: [{ type: "text", text: null }] }))
      deepStrictEqual(broken.unread, 1)
    })
  )

  it.effect(
    "names every doubt in the order that the rules weigh them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Path.Path> {
      const from = (via: string) => ({ type: "derived-from", sessions: [{ id: null, via }] })
      const doubts = yield* doubtsBy(
        typed({ says: "What did Acme Corp want?" }),
        used({ name: "Bash", input: { command: "cat ~/clients/ac*/a.md" } }),
        used({ name: "mcp__mail__search" }),
        from("compact"),
        from("launch")
      )
      deepStrictEqual(doubts, ["StarterUnknown", "HalfMissing", "SharedServer", "FolderUnclear", "ClientNamed"])
    })
  )

  it.effect(
    "takes a typed name from the session's own transcript only, and not from an agent's line in it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Path.Path> {
      const shownIn = yield* makeShownIn({ list, home })
      const lines = yield* linesOf([typed({ says: "What did Acme Corp want?" })])
      deepStrictEqual(shownIn({ lines, isMain: true }).shown.doubts, ["ClientNamed"])
      deepStrictEqual(shownIn({ lines, isMain: false }).shown.doubts, [])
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
      deepStrictEqual(copied.sameThreadAs, ["source", "own", "parent"])
      const from = (via: string) => ({ type: "derived-from", sessions: [{ type: "unknown", id: null, via }] })
      const known = yield* shownBy(from("launch"), from("subprocess"))
      deepStrictEqual([known.doubts, known.startedBy, known.unread], [["StarterUnknown"], [], 0])
      const half = yield* doubtsBy(from("compact"))
      deepStrictEqual(half, ["HalfMissing"])
    })
  )

  it.effect(
    "reads what a person gave a command of the harness that is stored as no message",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Path.Path> {
      const ran = (args: string) => ({
        type: "system",
        subtype: "local_command",
        cwd: work,
        content: `<command-name>/add-dir</command-name>\n<command-args>${args}</command-args>`
      })
      const said = yield* Effect.forEach(
        [ran("~/clients/acme"), ran("Acme Corp"), { ...ran("Acme Corp"), subtype: "some later kind" }],
        (record) => doubtsBy(record),
        { concurrency: 1 }
      )
      deepStrictEqual(said, [["ClientNamed"], ["ClientNamed"], []])
    })
  )

  it.effect(
    "knows a server by its own name and by the one in its tools' names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Path.Path> {
      const shownIn = yield* makeShownIn({
        list: OwnerList.make({
          listed: [{ owner: ClientOwner.make({ name: acme }), servers: ["plugin_acme_files"] }],
          sharedServers: ["claude.ai Mail"]
        }),
        home
      })
      const read = (server: string) => used({ name: "ReadMcpResourceTool", input: { server, uri: "a:b" } })
      const client = yield* linesOf([read("plugin:acme:files")])
      deepStrictEqual(shownIn({ lines: client, isMain: true }).shown.clients, [acme])
      const shared = yield* Effect.forEach(
        [read("claude.ai Mail"), used({ name: "mcp__claude_ai_Mail__search" })],
        (record) => Effect.map(linesOf([record]), (lines) => shownIn({ lines, isMain: true }).shown.doubts),
        { concurrency: 1 }
      )
      deepStrictEqual(shared, [["SharedServer"], ["SharedServer"]])
    })
  )

  it("knows a transcript that begins with a summary of what was said before", () => {
    const summary = `{"type":"user","isCompactSummary":true,"message":{"content":"so far"}}`
    const boundary = `{"type":"system","subtype":"compact_boundary"}`
    const words = `{"type":"user","message":{"content":"go"}}`
    const other = `{"type":"file-history-snapshot","held":{"type":"user"}}`
    const notice = `{"type":"system","subtype":"informational"}`
    const texts = [
      `${other}\n${boundary}\n${summary}\n`,
      `${summary}\n${words}\n`,
      // What the harness itself wrote first is no message.
      `${notice}\n${boundary}\n${words}\n`,
      `${words}\n${boundary}\n`,
      `${other}\n`,
      `${notice}\n`
    ]
    deepStrictEqual(
      A.map(texts, (lines) => O.map(beginningOf(lines), ({ isLaterHalf }) => isLaterHalf)),
      [O.some(true), O.some(true), O.some(true), O.some(false), O.none(), O.none()]
    )
  })

  it.effect(
    "reads the mark that a later half begins at, and no opening in one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const written = "2031-01-01T00:00:00.000Z"
      const boundary = { type: "system", subtype: "compact_boundary", uuid: "mark-1", timestamp: written }
      const words = typed({ says: "go", timestamp: written })
      const later = yield* linesOf([boundary, words])
      assertSome(
        beginningOf(later),
        Beginning.make({
          at: O.some(DateTime.makeUnsafe(written)),
          isLaterHalf: true,
          compaction: O.some("mark-1"),
          line: O.none(),
          opening: O.none()
        })
      )
      const notice = { type: "system", subtype: "informational", timestamp: "2030-01-01T00:00:00.000Z" }
      const first = yield* linesOf([notice, words, boundary])
      assertSome(
        beginningOf(first),
        Beginning.make({
          at: O.some(DateTime.makeUnsafe(written)),
          isLaterHalf: false,
          compaction: O.none(),
          line: O.none(),
          opening: O.some(Opening.make({ words: "go", at: O.some(DateTime.makeUnsafe(written)), isInT3: false }))
        })
      )
    })
  )

  it.effect(
    "judges words that only begin as a machine's do, and those after a reminder or a machine's words",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Path.Path> {
      const sent = `[T3 Code: the agent in T3 thread "t-1" sent this message, not the user.]`
      const restarted = "Note: the T3 server restarted, and this background work was cancelled before it finished."
      const handedOver = "Context handoff (summary):\nThe index was read."
      const found = yield* Effect.forEach(
        [
          "Update on pull request #12 for Acme Corp: is it merged?",
          "Delegated task finished for Acme Corp?",
          "Note: the T3 server restarted while I wrote to Acme Corp",
          "Context handoff (short) for Acme Corp",
          "<system-reminder>\nThe date changed.\n</system-reminder>\n\nAsk Acme Corp",
          ...A.map([restarted, handedOver, `${sent} Start.`], (first) => `${first}\n\nUser message:\nAsk Acme Corp`)
        ],
        (says) => doubtsBy(typed({ says })),
        { concurrency: 1 }
      )
      deepStrictEqual(
        found,
        A.map(found, () => ["ClientNamed"])
      )
      const byAgent = yield* doubtsBy(typed({ says: `${restarted}\n\nUser message:\n${sent}\n\nAsk Acme Corp` }))
      deepStrictEqual(byAgent, [])
    })
  )

  it.effect(
    "opens with the first words given to it, on one line and without what the harness put before them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const written = "2031-01-01T00:00:00.000Z"
      const reminder = "<system-reminder>\nThe date changed.\n</system-reminder>"
      const lines = yield* linesOf([
        typed({ says: "a note of the harness", isMeta: true }),
        typed({ says: "a sub-agent's", isSidechain: true }),
        typed({ says: reminder }),
        typed({ says: [{ type: "tool_result", content: "an answer" }] }),
        typed({
          says: [
            { type: "text", text: `${reminder}\n\nRead  the\nhandbook` },
            { type: "text", text: "and its index" }
          ],
          timestamp: written,
          entrypoint: "t3-code"
        }),
        typed({ says: "later" })
      ])
      assertSome(
        O.flatMap(beginningOf(lines), ({ opening }) => opening),
        Opening.make({
          words: "Read the handbook and its index",
          at: O.some(DateTime.makeUnsafe(written)),
          isInT3: true
        })
      )
    })
  )

  it.effect(
    "leaves out what T3 Code brought from another service, and knows the name T3 Code had before",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const brought = `<external_issue updated_at="now">\nBroken\n</external_issue>\nIt says so\n</external_issue>`
      const read = Effect.fnUntraced(function* (
        entrypoint: string
      ): Effect.fn.Return<O.Option<Beginning>, S.SchemaError> {
        const lines = yield* linesOf([typed({ says: `${brought}\n\nFix the menu`, entrypoint })])
        return beginningOf(lines)
      })
      const found = yield* Effect.forEach(["t3-code", "sdk-ts", "cli"], (one) => read(one), { concurrency: 1 })
      deepStrictEqual(
        A.map(found, (one) =>
          one.pipe(
            O.flatMap(({ opening }) => opening),
            O.map(({ words, isInT3 }) => [words, isInT3])
          )
        ),
        A.map([true, true, false], (isInT3) => O.some(["Fix the menu", isInT3]))
      )
    })
  )

  it.effect(
    "keeps the words that it started other threads with, and no other tool's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Path.Path> {
      const written = "2031-01-01T00:00:00.000Z"
      const inputs = [
        { name: "mcp__t3-code__delegate_task", input: { task: "Read\n it" } },
        { name: "mcp__t3-code__t3_thread_launch", input: { message: "Launch it", title: "One" } },
        { name: "mcp__t3-code__create_threads", input: { threads: [{ prompt: "First" }, { title: "Empty" }] } },
        { name: "mcp__t3-code__delegate_task", input: { task: 1 } },
        { name: "mcp__t3-code__t3_thread_send", input: { message: "Sent" } }
      ]
      const { told } = yield* shownBy(...A.map(inputs, (one) => ({ ...used(one), timestamp: written })))
      const at = O.some(DateTime.makeUnsafe(written))
      deepStrictEqual(told, [
        { words: "Read it", at },
        { words: "Launch it", at },
        { words: "First", at }
      ])
    })
  )

  it.effect(
    "takes nothing from the session that a person cleared the screen of",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Path.Path> {
      const sessions = [
        { id: "before", via: "clear" },
        { id: null, via: "clear" }
      ]
      const { sameThreadAs, startedBy, doubts } = yield* shownBy({ type: "derived-from", sessions })
      deepStrictEqual([sameThreadAs, startedBy, doubts], [[], [], []])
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

interface Places {
  readonly root: string
  readonly projects: string
  readonly write: (made: { readonly file: string; readonly lines: string }) => Effect.Effect<void, Fails>
  /** Write a file under the projects folder that holds these records. */
  readonly plant: (made: {
    readonly file: string
    readonly records: ReadonlyArray<unknown>
  }) => Effect.Effect<void, Fails>
  /** Run git in the new folder. */
  readonly git: (...args: ReadonlyArray<string>) => Effect.Effect<string, Fails, Needs>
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
  const git = (...args: Array<string>) => runOutcomeReader({ program: "git", cwd: root, args })
  return {
    root,
    projects,
    write,
    git,
    plant: ({ file, records }: { readonly file: string; readonly records: ReadonlyArray<unknown> }) =>
      Effect.flatMap(linesOf(records), (lines) => write({ file, lines })),
    clone: Effect.fnUntraced(function* (made: {
      readonly folder: string
      readonly remote: string
    }): Effect.fn.Return<void, Fails, Needs> {
      yield* git("init", made.folder)
      yield* git("-C", made.folder, "remote", "add", "origin", made.remote)
    }),
    placed: Effect.fnUntraced(function* (
      owners: OwnerList
    ): Effect.fn.Return<ReadonlyArray<ReadonlyArray<string>>, Fails, Needs> {
      const { parts } = yield* readClaudeParts({ models: privateModels, projects: [projects], list: owners, home })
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

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))("the sessions of a projects folder", (it) => {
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

      const { parts, unreadFiles, unreadLines } = yield* readClaudeParts({
        models: privateModels,
        projects: [projects],
        list,
        home
      })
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
        ["gone", "private", "FolderGone"],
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
        ["opened-own", "private", "OpenedPrivate"]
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
    "follows a remote that is a folder on this machine to the repository it was cloned from",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, plant, clone, git, placed } = yield* makePlaces()
      const at = (...parts: Array<string>) => path.join(root, "code", ...parts)
      const site = "git@git.example:x/acme-site.git"
      yield* clone({ folder: "code/site", remote: site })
      yield* git("init", "--bare", "code/bare.git")
      yield* git("-C", "code/bare.git", "remote", "add", "origin", site)
      yield* fs.symlink(at("site"), at("linked"))
      const remotes = {
        "by-path": at("site"),
        "by-address": `file://${at("site")}`,
        "by-settings": "../site/.git",
        "by-bare": "../bare.git",
        "by-bare-name": "../bare",
        "by-link": "../linked",
        "by-each-other": "../by-each-other",
        "by-gone": at("gone"),
        "by-lost": "/nowhere/at/all"
      }
      yield* Effect.forEach(
        R.toEntries(remotes),
        ([name, remote]) =>
          Effect.andThen(
            clone({ folder: `code/${name}`, remote }),
            plant({ file: `-a/${name}.jsonl`, records: [{ type: "user", cwd: at(name) }] })
          ),
        { concurrency: 1, discard: true }
      )
      const owners = OwnerList.make({
        listed: [
          { owner: MineOwner.make({}), folders: [root] },
          { owner: ClientOwner.make({ name: acme }), remotes: ["git.example/x/acme-site"] }
        ]
      })
      const found = yield* placed(owners)
      deepStrictEqual(found, [
        ["by-address", "client-acme", "ClientFiles"],
        ["by-bare", "client-acme", "ClientFiles"],
        ["by-bare-name", "client-acme", "ClientFiles"],
        ["by-each-other", "mine", "OwnFolder"],
        // A folder that is gone but listed is known by the list.
        ["by-gone", "mine", "OwnFolder"],
        ["by-link", "client-acme", "ClientFiles"],
        ["by-lost", "private", "PartUnread"],
        ["by-path", "client-acme", "ClientFiles"],
        ["by-settings", "client-acme", "ClientFiles"]
      ])
    })
  )

  it.effect(
    "takes a listed folder inside a repository before its remote, and a shared tool in a client's for nobody's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const path = yield* Path.Path
      const { root, plant, clone, placed } = yield* makePlaces()
      const at = (...parts: Array<string>) => path.join(root, "code", ...parts)
      yield* clone({ folder: "code/own", remote: "git@git.example:x/own.git" })
      yield* clone({ folder: "code/site", remote: "git@git.example:x/acme-site.git" })
      const ranIn = (cwd: string) => ({ type: "user", cwd })
      const ran = (command: string) => used({ name: "Bash", input: { command } })
      yield* plant({ file: "-a/in-client.jsonl", records: [ranIn(at("own/for-acme/src"))] })
      yield* plant({ file: "-a/in-private.jsonl", records: [ranIn(at("own/diary"))] })
      yield* plant({
        file: "-a/used-tool.jsonl",
        records: [ranIn(at("own")), ran(`node ${at("site/bin/search/a.ts")}`)]
      })
      yield* plant({ file: "-a/used-other.jsonl", records: [ranIn(at("own")), ran(`node ${at("site/bin/other.ts")}`)] })
      const owners = OwnerList.make({
        listed: [
          { owner: MineOwner.make({}), folders: [work], remotes: ["git.example/x/own"] },
          {
            owner: ClientOwner.make({ name: acme }),
            folders: [at("own/for-acme")],
            remotes: ["git.example/x/acme-site"]
          },
          { owner: PrivateOwner.make({}), folders: [at("own/diary")] }
        ],
        sharedTools: [at("site/bin/search")]
      })
      const found = yield* placed(owners)
      deepStrictEqual(found, [
        ["in-client", "client-acme", "ClientFiles"],
        ["in-private", "private", "ListedPrivate"],
        ["used-other", "client-acme", "ClientFiles"],
        ["used-tool", "mine", "OwnFolder"]
      ])
    })
  )

  it.effect(
    "knows a client's folder and repository behind a link",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, plant, clone, placed } = yield* makePlaces()
      const at = (...parts: Array<string>) => path.join(root, ...parts)
      yield* clone({ folder: "site", remote: "git@git.example:x/acme-site.git" })
      yield* fs.makeDirectory(at("own"))
      yield* fs.makeDirectory(at("acme"))
      yield* fs.symlink(at("acme"), at("own/listed"))
      yield* fs.symlink("../site", at("own/cloned"))
      yield* fs.symlink("round", at("own/round"))
      const ranIn = (cwd: string) => ({ type: "user", cwd })
      yield* plant({ file: "-a/listed.jsonl", records: [ranIn(at("own/listed/src"))] })
      yield* plant({ file: "-a/cloned.jsonl", records: [ranIn(at("own/cloned/src"))] })
      yield* plant({ file: "-a/round.jsonl", records: [ranIn(at("own/round/src"))] })
      const owners = OwnerList.make({
        listed: [
          { owner: MineOwner.make({}), folders: [at("own")] },
          {
            owner: ClientOwner.make({ name: acme }),
            folders: [at("acme")],
            remotes: ["git.example/x/acme-site"]
          }
        ]
      })
      const found = yield* placed(owners)
      deepStrictEqual(found, [
        ["cloned", "client-acme", "ClientFiles"],
        ["listed", "client-acme", "ClientFiles"],
        ["round", "mine", "OwnFolder"]
      ])
    })
  )

  it.effect(
    "takes a listed folder in a client's repository for its owner's, and one that is the repository's own",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const path = yield* Path.Path
      const { root, plant, clone, placed } = yield* makePlaces()
      const at = (...parts: Array<string>) => path.join(root, "code", ...parts)
      const site = "git@git.example:x/acme-site.git"
      yield* clone({ folder: "code/site", remote: site })
      yield* clone({ folder: "code/fork", remote: site })
      const ranIn = (cwd: string) => ({ type: "user", cwd })
      yield* plant({ file: "-a/inside.jsonl", records: [ranIn(at("site/mine/src"))] })
      yield* plant({ file: "-a/itself.jsonl", records: [ranIn(at("fork/src"))] })
      yield* plant({ file: "-a/beside.jsonl", records: [ranIn(at("site/src"))] })
      const owners = OwnerList.make({
        listed: [
          { owner: MineOwner.make({}), folders: [at("site/mine"), at("fork")] },
          { owner: ClientOwner.make({ name: acme }), remotes: ["git.example/x/acme-site"] }
        ]
      })
      const found = yield* placed(owners)
      deepStrictEqual(found, [
        ["beside", "client-acme", "ClientFiles"],
        ["inside", "mine", "OwnFolder"],
        ["itself", "mine", "OwnFolder"]
      ])
    })
  )

  it.effect(
    "knows a bare repository that a thread ran in, and the settings folder of another one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const path = yield* Path.Path
      const { root, plant, clone, git, placed } = yield* makePlaces()
      const site = "git@git.example:x/acme-site.git"
      yield* clone({ folder: "site", remote: site })
      yield* git("init", "--bare", "bare.git")
      yield* git("-C", "bare.git", "remote", "add", "origin", site)
      const ranIn = (cwd: string) => ({ type: "user", cwd: path.join(root, cwd) })
      yield* plant({ file: "-a/bare.jsonl", records: [ranIn("bare.git/hooks")] })
      yield* plant({ file: "-a/settings.jsonl", records: [ranIn("site/.git/hooks")] })
      const owners = OwnerList.make({
        listed: [
          { owner: MineOwner.make({}), folders: [root] },
          { owner: ClientOwner.make({ name: acme }), remotes: ["git.example/x/acme-site"] }
        ]
      })
      const found = yield* placed(owners)
      deepStrictEqual(found, [
        ["bare", "client-acme", "ClientFiles"],
        ["settings", "client-acme", "ClientFiles"]
      ])
    })
  )

  it.effect(
    "knows the place that a listed folder leads to by a link, and leaves a client's folder theirs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, plant, placed } = yield* makePlaces()
      const at = (...parts: Array<string>) => path.join(root, ...parts)
      yield* Effect.forEach(
        ["disk/acme", "disk/many/acme-1", "clients/beta/notes", "own"],
        (folder) => fs.makeDirectory(at(folder), { recursive: true }),
        { concurrency: 1, discard: true }
      )
      yield* fs.symlink(at("disk/acme"), at("own/acme"))
      yield* fs.symlink(at("disk/many"), at("own/many"))
      yield* fs.symlink(at("clients/beta/notes"), at("own/notes"))
      const ranIn = (cwd: string) => ({ type: "user", cwd })
      const opened = (command: string) => used({ name: "Bash", input: { command } })
      yield* plant({ file: "-a/real.jsonl", records: [ranIn(at("disk/acme/src"))] })
      yield* plant({ file: "-a/starred.jsonl", records: [ranIn(at("disk/many/acme-1"))] })
      yield* plant({ file: "-a/unclear.jsonl", records: [ranIn(at("own")), opened(`cat ${at("disk/ac*/a.md")}`)] })
      yield* plant({ file: "-a/theirs.jsonl", records: [ranIn(at("clients/beta/notes"))] })
      const owners = OwnerList.make({
        listed: [
          { owner: MineOwner.make({}), folders: [at("own"), at("own/notes")] },
          { owner: ClientOwner.make({ name: acme }), folders: [at("own/acme"), at("own/many/acme-*")] },
          { owner: ClientOwner.make({ name: ClientName.make("beta") }), folders: [at("clients/beta")] }
        ]
      })
      const found = yield* placed(owners)
      deepStrictEqual(found, [
        ["real", "client-acme", "ClientFiles"],
        ["starred", "client-acme", "ClientFiles"],
        ["theirs", "client-beta", "ClientFiles"],
        ["unclear", "private", "FolderUnclear"]
      ])
    })
  )

  it.effect(
    "knows each place on the way of a link, and a member of a starred folder that is one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, plant, placed } = yield* makePlaces()
      const at = (...parts: Array<string>) => path.join(root, ...parts)
      yield* Effect.forEach(
        ["disk/deep", "disk/one", "disk/two", "acme", "sites", "own"],
        (folder) => fs.makeDirectory(at(folder), { recursive: true }),
        { concurrency: 1, discard: true }
      )
      // The first link leads into the client's folder, and what stands there leads out of it again.
      yield* fs.symlink(at("disk/deep"), at("acme/deep"))
      yield* fs.symlink(at("acme/deep"), at("own/deep"))
      yield* fs.symlink(at("disk/one"), at("sites/acme-one"))
      yield* fs.symlink(at("disk/two"), at("sites/other"))
      const ranIn = (cwd: string) => ({ type: "user", cwd })
      yield* plant({ file: "-a/between.jsonl", records: [ranIn(at("own/deep/src"))] })
      yield* plant({ file: "-a/member.jsonl", records: [ranIn(at("disk/one/src"))] })
      yield* plant({ file: "-a/neighbour.jsonl", records: [ranIn(at("disk/two/src"))] })
      const owners = OwnerList.make({
        listed: [
          { owner: MineOwner.make({}), folders: [root] },
          { owner: ClientOwner.make({ name: acme }), folders: [at("acme"), at("sites/acme-*")] }
        ]
      })
      const found = yield* placed(owners)
      deepStrictEqual(found, [
        ["between", "client-acme", "ClientFiles"],
        ["member", "client-acme", "ClientFiles"],
        ["neighbour", "mine", "OwnFolder"]
      ])
    })
  )

  it.effect(
    "refuses a list where the links of two clients lead to one folder, and leaves a client's folder theirs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, plant, placed } = yield* makePlaces()
      const at = (...parts: Array<string>) => path.join(root, ...parts)
      const beta = ClientName.make("beta")
      yield* fs.makeDirectory(at("disk/site"), { recursive: true })
      yield* fs.makeDirectory(at("beta/notes"), { recursive: true })
      yield* Effect.forEach(["acme", "own", "zenith"], (name) => fs.symlink(at("disk/site"), at(name)), {
        concurrency: 1,
        discard: true
      })
      yield* fs.symlink(at("beta/notes"), at("acme-notes"))
      yield* plant({ file: "-a/notes.jsonl", records: [{ type: "user", cwd: at("beta/notes") }] })
      yield* plant({ file: "-a/site.jsonl", records: [{ type: "user", cwd: at("disk/site") }] })
      const own = OwnerList.make({
        listed: [
          // The person's own link to the client's place stands first and does not win.
          { owner: MineOwner.make({}), folders: [at("own")] },
          { owner: ClientOwner.make({ name: acme }), folders: [at("acme"), at("acme-notes")] },
          { owner: ClientOwner.make({ name: beta }), folders: [at("beta")] }
        ]
      })
      const found = yield* placed(own)
      deepStrictEqual(found, [
        ["notes", "client-beta", "ClientFiles"],
        ["site", "client-acme", "ClientFiles"]
      ])
      const zenith = ListedOwner.make({
        owner: ClientOwner.make({ name: ClientName.make("zenith") }),
        folders: [at("zenith")]
      })
      const refused = yield* placed(OwnerList.make({ listed: A.append(own.listed, zenith) })).pipe(
        Effect.as(""),
        Effect.catchTag("ViewStopped", ({ reason }) => Effect.succeed(reason))
      )
      deepStrictEqual(Str.startsWith("The links of two clients lead to ")(refused), true)
    })
  )

  it.effect(
    "knows a linked worktree by the repository that keeps it, and a repository by a client's around it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, plant, clone, git, placed } = yield* makePlaces()
      const at = (...parts: Array<string>) => path.join(root, ...parts)
      yield* git("init", "acme")
      yield* fs.makeDirectory(at("acme/.git/worktrees/lane"), { recursive: true })
      yield* fs.makeDirectory(at("lane"))
      yield* fs.writeFileString(at("lane/.git"), `gitdir: ${at("acme/.git/worktrees/lane")}\n`)
      yield* fs.writeFileString(at("acme/.git/worktrees/lane/commondir"), "../..\n")
      yield* fs.writeFileString(at("acme/.git/worktrees/lane/HEAD"), "ref: refs/heads/lane\n")
      yield* fs.writeFileString(at("acme/.git/worktrees/lane/gitdir"), `${at("lane/.git")}\n`)
      yield* clone({ folder: "site", remote: "git@git.example:x/acme-site.git" })
      yield* clone({ folder: "site/vendor/lib", remote: "git@git.example:someone/lib.git" })
      yield* clone({ folder: "own", remote: "git@git.example:x/own.git" })
      yield* clone({ folder: "own/vendor/lib", remote: "git@git.example:someone/lib.git" })
      const ranIn = (cwd: string) => ({ type: "user", cwd })
      yield* plant({ file: "-a/worktree.jsonl", records: [ranIn(at("lane/src"))] })
      yield* plant({ file: "-a/nested.jsonl", records: [ranIn(at("site/vendor/lib/src"))] })
      yield* plant({ file: "-a/own-nested.jsonl", records: [ranIn(at("own/vendor/lib/src"))] })
      const owners = OwnerList.make({
        listed: [
          { owner: MineOwner.make({}), folders: [root] },
          { owner: ClientOwner.make({ name: acme }), folders: [at("acme")], remotes: ["git.example/x/acme-site"] }
        ]
      })
      const found = yield* placed(owners)
      deepStrictEqual(found, [
        ["nested", "client-acme", "ClientFiles"],
        ["own-nested", "mine", "OwnFolder"],
        ["worktree", "client-acme", "ClientFiles"]
      ])
    })
  )

  it.effect(
    "is to sort when only a sub-agent's file is left, and joins a copy whose lines keep their session's name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { plant, placed } = yield* makePlaces()
      const opened = used({ name: "Read", input: { file_path: `${home}/clients/acme/a.md` } })
      yield* plant({
        file: "-a/lost/subagents/agent-1.jsonl",
        records: [typed({ says: "go", isSidechain: true, sessionId: "lost" })]
      })
      yield* plant({ file: "-a/source.jsonl", records: [typed({ says: "go", sessionId: "source" })] })
      yield* plant({
        file: "-a/source/subagents/agent-1.jsonl",
        records: [{ ...opened, isSidechain: true, sessionId: "source" }]
      })
      yield* plant({ file: "-b/copy.jsonl", records: [typed({ says: "go", sessionId: "source" })] })
      const found = yield* placed(list)
      deepStrictEqual(found, [
        ["copy+source", "client-acme", "ClientFiles"],
        ["lost", "private", "HalfMissing"]
      ])
    })
  )

  it.effect(
    "doubts a remote that only its host tells from a client's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const path = yield* Path.Path
      const { root, plant, clone, placed } = yield* makePlaces()
      const remotes = {
        alias: "git@acme-key:x/acme-site.git",
        account: "acme-key:acme/other.git",
        listed: "git@own.example:x/acme-site.git",
        other: "git@acme-key:x/own.git"
      }
      yield* Effect.forEach(
        R.toEntries(remotes),
        ([name, remote]) =>
          Effect.andThen(
            clone({ folder: name, remote }),
            plant({ file: `-a/${name}.jsonl`, records: [{ type: "user", cwd: path.join(root, name) }] })
          ),
        { concurrency: 1, discard: true }
      )
      const owners = OwnerList.make({
        listed: [
          { owner: MineOwner.make({}), folders: [root], remotes: ["own.example/x/*"] },
          { owner: ClientOwner.make({ name: acme }), remotes: ["git.example/x/acme-site", "git.example/acme/*"] }
        ]
      })
      const found = yield* placed(owners)
      deepStrictEqual(found, [
        ["account", "private", "PartUnread"],
        ["alias", "private", "PartUnread"],
        ["listed", "mine", "OwnFolder"],
        ["other", "mine", "OwnFolder"]
      ])
    })
  )

  it.effect(
    "doubts a path that a person typed when its repository or its link shows a client",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, plant, clone, placed } = yield* makePlaces()
      const at = (...parts: Array<string>) => path.join(root, ...parts)
      yield* clone({ folder: "site", remote: "git@git.example:x/acme-site.git" })
      yield* clone({ folder: "own", remote: "git@git.example:x/own.git" })
      yield* fs.makeDirectory(at("acme"))
      yield* fs.symlink(at("acme"), at("linked"))
      const says = (words: string) => ({ type: "user", cwd: at("own"), message: { content: words } })
      yield* plant({ file: "-a/by-remote.jsonl", records: [says(`Compare it with ${at("site/a.md")}.`)] })
      yield* plant({ file: "-a/by-link.jsonl", records: [says(`Compare it with ${at("linked/a.md")}.`)] })
      yield* plant({ file: "-a/own.jsonl", records: [says(`Compare it with ${at("own/a.md")}.`)] })
      const owners = OwnerList.make({
        listed: [
          { owner: MineOwner.make({}), folders: [root] },
          {
            owner: ClientOwner.make({ name: acme }),
            folders: [at("acme")],
            remotes: ["git.example/x/acme-site"]
          }
        ]
      })
      const found = yield* placed(owners)
      deepStrictEqual(found, [
        ["by-link", "private", "ClientNamed"],
        ["by-remote", "private", "ClientNamed"],
        ["own", "mine", "OwnFolder"]
      ])
    })
  )

  it.effect(
    "counts a folder that is shut once, however much of it a thread ran in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, projects, plant } = yield* makePlaces()
      const shut = path.join(root, "own/shut")
      yield* fs.makeDirectory(path.join(shut, "a/b"), { recursive: true })
      yield* plant({
        file: "-a/one.jsonl",
        records: A.map(["a", "a/b", "c"], (inner) => ({ type: "user", cwd: path.join(shut, inner) }))
      })
      const owners = OwnerList.make({ listed: [{ owner: MineOwner.make({}), folders: [root] }] })
      const { parts, unreadRepositories } = yield* Effect.acquireUseRelease(
        fs.chmod(shut, 0),
        () => readClaudeParts({ models: privateModels, projects: [projects], list: owners, home: root }),
        () => Effect.ignore(fs.chmod(shut, 0o700))
      )
      deepStrictEqual(
        A.map(placeThreads(parts), ({ placement }) => placement.rule),
        ["PartUnread"]
      )
      deepStrictEqual(unreadRepositories, 1)
    })
  )

  it.effect(
    "takes a folder that is shut inside a repository for that repository's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, projects, plant, clone } = yield* makePlaces()
      const shut = path.join(root, "own/data")
      yield* clone({ folder: "own", remote: "git@git.example:x/own.git" })
      yield* fs.makeDirectory(path.join(shut, "a"), { recursive: true })
      yield* plant({ file: "-a/one.jsonl", records: [{ type: "user", cwd: path.join(shut, "a") }] })
      const owners = OwnerList.make({ listed: [{ owner: MineOwner.make({}), remotes: ["git.example/x/own"] }] })
      const { parts, unreadRepositories } = yield* Effect.acquireUseRelease(
        fs.chmod(shut, 0),
        () => readClaudeParts({ models: privateModels, projects: [projects], list: owners, home: root }),
        () => Effect.ignore(fs.chmod(shut, 0o700))
      )
      deepStrictEqual(
        A.map(placeThreads(parts), ({ placement }) => placement.rule),
        ["OwnFolder"]
      )
      deepStrictEqual(unreadRepositories, 0)
    })
  )

  it.effect(
    "says where a session's transcripts stand and which repositories it ran in, its first folder first",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const path = yield* Path.Path
      const { root, projects, plant, clone, git } = yield* makePlaces()
      const at = (folder: string) => path.join(root, folder)
      yield* clone({ folder: "app", remote: "git@git.example:fork/app.git" })
      yield* git("-C", "app", "remote", "add", "a-second", "git@git.example:x/second.git")
      yield* clone({ folder: "lib", remote: "git@git.example:x/lib.git" })
      yield* plant({
        file: "-a/one.jsonl",
        records: [
          { type: "user", cwd: at("app") },
          { type: "user", cwd: at("lib") },
          { type: "user", cwd: at("lib") }
        ]
      })
      yield* plant({ file: "-a/one/subagents/agent-1.jsonl", records: [{ type: "user", cwd: at("lib") }] })
      const { sessions } = yield* readClaudeParts({ models: privateModels, projects: [projects], list, home })
      deepStrictEqual(
        A.map(sessions, ({ session, files, ran }) => ({
          session,
          files: A.sort(
            A.map(files, ({ projects: place, file }) => path.relative(place, file)),
            Str.Order
          ),
          ran
        })),
        [
          {
            session: "one",
            files: ["-a/one.jsonl", "-a/one/subagents/agent-1.jsonl"],
            ran: [
              { folder: at("app"), remotes: ["git@git.example:fork/app.git", "git@git.example:x/second.git"] },
              { folder: at("lib"), remotes: ["git@git.example:x/lib.git"] }
            ]
          }
        ]
      )
    })
  )

  it.effect(
    "reads the remotes of a worktree whose entry is gone from the repository that keeps it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, plant, clone, placed } = yield* makePlaces()
      yield* clone({ folder: "own", remote: "git@git.example:x/own.git" })
      yield* clone({ folder: "site", remote: "git@git.example:x/acme-site.git" })
      yield* Effect.forEach(
        ["own", "site", "gone"],
        Effect.fnUntraced(function* (keeper): Effect.fn.Return<void, Fails, Needs> {
          const left = path.join(root, `left-${keeper}`)
          yield* fs.makeDirectory(left)
          yield* fs.writeFileString(
            path.join(left, ".git"),
            `gitdir: ${path.join(root, keeper, ".git/worktrees/left")}`
          )
          yield* plant({ file: `-a/${keeper}.jsonl`, records: [{ type: "user", cwd: left }] })
        }),
        { concurrency: 1, discard: true }
      )
      const owners = OwnerList.make({
        listed: [
          { owner: MineOwner.make({}), folders: [root], remotes: ["git.example/x/own"] },
          { owner: ClientOwner.make({ name: acme }), remotes: ["git.example/x/acme-site"] }
        ]
      })
      const found = yield* placed(owners)
      deepStrictEqual(found, [
        ["gone", "private", "PartUnread"],
        ["own", "mine", "OwnFolder"],
        ["site", "client-acme", "ClientFiles"]
      ])
    })
  )

  it.effect(
    "counts a repository that git cannot read, though the folder around it is the person's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, projects, plant, clone, placed } = yield* makePlaces()
      yield* clone({ folder: "around", remote: "git@git.example:x/own.git" })
      yield* fs.makeDirectory(path.join(root, "around/broken/.git"), { recursive: true })
      yield* plant({ file: "-a/one.jsonl", records: [{ type: "user", cwd: path.join(root, "around/broken/src") }] })
      const owners = OwnerList.make({ listed: [{ owner: MineOwner.make({}), folders: [root] }] })
      const found = yield* placed(owners)
      deepStrictEqual(found, [["one", "private", "PartUnread"]])
      const { unreadRepositories } = yield* readClaudeParts({
        models: privateModels,
        projects: [projects],
        list: owners,
        home
      })
      deepStrictEqual(unreadRepositories, 1)
    })
  )

  it.effect(
    "takes no typed name from a sub-agent's file, and counts the lines of two copies once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { projects, plant, placed } = yield* makePlaces()
      const records = [
        { ...typed({ says: "go" }), uuid: "1" },
        { ...typed({ says: "go" }), uuid: "2" },
        // A folder of nobody that is there.
        { type: "user", cwd: projects, uuid: "3" }
      ]
      yield* plant({ file: "-a/twice.jsonl", records })
      yield* plant({ file: "-b/twice.jsonl", records })
      yield* plant({
        file: "-a/twice/subagents/agent-1.jsonl",
        records: [{ ...typed({ says: "Ask Acme Corp" }), uuid: "4" }]
      })
      const found = yield* placed(list)
      deepStrictEqual(found, [["twice", "mine", "OwnFolder"]])
      const { parts } = yield* readClaudeParts({ models: privateModels, projects: [projects], list, home })
      deepStrictEqual(
        A.map(parts, ({ signs }) => signs.ran),
        [{ mine: 3, listedPrivate: 0, elsewhere: 1 }]
      )
    })
  )

  it.effect(
    "judges a last line that has no newline, and doubts one that was cut off",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { write, placed, projects } = yield* makePlaces()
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
      // The half line can still be written to its end, so it is no line that stays unread.
      const { unreadLines } = yield* readClaudeParts({ models: privateModels, projects: [projects], list, home })
      deepStrictEqual(unreadLines, 0)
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
      // Where a thread went on does not tell where it came from.
      const later = { type: "continued-in", continuedInSessionId: "later" }
      yield* plant({ file: "-a/earlier.jsonl", records: [summary, later] })
      yield* plant({ file: "-a/later.jsonl", records: [typed({ says: "go" })] })
      // One session with a transcript in two folders, of which one holds the beginning.
      yield* plant({ file: "-a/twice.jsonl", records: [summary] })
      yield* plant({ file: "-b/twice.jsonl", records: [typed({ says: "go" }), summary] })
      const found = yield* placed(list)
      deepStrictEqual(found, [
        ["earlier+later", "private", "HalfMissing"],
        ["half", "private", "HalfMissing"],
        ["linked+source", "mine", "OwnFolder"],
        ["twice", "mine", "OwnFolder"]
      ])
    })
  )

  it.effect(
    "is half of a thread when the earliest of its transcripts begins at a compaction",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { plant, placed } = yield* makePlaces()
      const goAt = (hour: string) => typed({ says: "go", timestamp: `2031-01-01T0${hour}:00:00Z` })
      const markAt = (uuid: string) => (hour: string) => ({
        type: "system",
        subtype: "compact_boundary",
        cwd: work,
        uuid,
        timestamp: `2031-01-01T0${hour}:00:00Z`
      })
      yield* plant({ file: "-a/half.jsonl", records: [markAt("gone")("1"), goAt("1")] })
      yield* plant({ file: "-b/half.jsonl", records: [goAt("2")] })
      // The other one holds no message, so it shows no beginning.
      yield* plant({ file: "-a/hollow.jsonl", records: [markAt("away")("1"), goAt("1")] })
      yield* plant({ file: "-b/hollow.jsonl", records: [{ type: "file-history-snapshot" }] })
      yield* plant({ file: "-a/whole.jsonl", records: [markAt("lost")("2"), goAt("2")] })
      yield* plant({ file: "-b/whole.jsonl", records: [goAt("1")] })
      yield* plant({ file: "-a/base.jsonl", records: [goAt("0"), markAt("kept")("1")] })
      yield* plant({ file: "-a/next.jsonl", records: [markAt("kept")("1"), goAt("1")] })
      yield* plant({ file: "-b/next.jsonl", records: [goAt("2")] })
      const found = yield* placed(list)
      deepStrictEqual(found, [
        ["base+next", "mine", "OwnFolder"],
        ["half", "private", "HalfMissing"],
        ["hollow", "private", "HalfMissing"],
        ["whole", "mine", "OwnFolder"]
      ])
    })
  )

  it.effect(
    "goes with the session that holds the mark of the compaction it begins at",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { plant, placed } = yield* makePlaces()
      const go = typed({ says: "go" })
      const markOf = (uuid: string) => ({ type: "system", subtype: "compact_boundary", cwd: work, uuid })
      const opened = used({ name: "Read", input: { file_path: `${home}/clients/acme/a.md` } })
      yield* plant({ file: "-a/first.jsonl", records: [go, opened, markOf("one")] })
      yield* plant({ file: "-b/next.jsonl", records: [markOf("one"), go, markOf("two")] })
      yield* plant({ file: "-c/third.jsonl", records: [markOf("two"), go] })
      // Two later halves of a thread whose first half is gone.
      yield* plant({ file: "-a/left.jsonl", records: [markOf("gone"), go] })
      yield* plant({ file: "-a/right.jsonl", records: [markOf("gone"), go] })
      // What a tool answered is no mark.
      yield* plant({
        file: "-a/reader.jsonl",
        records: [go, typed({ says: [{ type: "tool_result", content: markOf("gone") }] })]
      })
      yield* plant({ file: "-a/unmarked.jsonl", records: [markOf(""), go] })
      // One session that begins at two marks, of which only one has its first half.
      yield* plant({ file: "-a/base.jsonl", records: [go, markOf("three")] })
      yield* plant({ file: "-a/two.jsonl", records: [markOf("three"), go] })
      yield* plant({ file: "-b/two.jsonl", records: [markOf("lost"), go] })
      // Its second transcript follows the first, so only the first needs what another session holds.
      yield* plant({ file: "-a/start.jsonl", records: [go, markOf("five")] })
      yield* plant({ file: "-a/went.jsonl", records: [markOf("five"), go, markOf("six")] })
      yield* plant({ file: "-b/went.jsonl", records: [markOf("six"), go] })
      // The marks of a sub-agent's file are its own.
      yield* plant({ file: "-a/aside.jsonl", records: [go] })
      yield* plant({ file: "-a/aside/subagents/agent-1.jsonl", records: [go, markOf("four")] })
      yield* plant({ file: "-a/alone.jsonl", records: [markOf("four"), go] })
      const found = yield* placed(list)
      deepStrictEqual(found, [
        ["alone", "private", "HalfMissing"],
        ["aside", "mine", "OwnFolder"],
        ["base+two", "private", "HalfMissing"],
        ["first+next+third", "client-acme", "ClientFiles"],
        ["left+right", "private", "HalfMissing"],
        ["reader", "mine", "OwnFolder"],
        ["start+went", "mine", "OwnFolder"],
        ["unmarked", "private", "HalfMissing"]
      ])
    })
  )

  it.effect(
    "follows the thread that asked T3 Code for it, and is to sort when nobody did",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { plant, placed } = yield* makePlaces()
      const task = "Read every page of the handbook and list what is out of date."
      const note = `[T3 Code: the agent in T3 thread "t-1" sent this message, not the user.]`
      const asked = {
        ...used({ name: "mcp__t3-code__delegate_task", input: { task } }),
        timestamp: "2031-01-01T00:00:00Z"
      }
      const opened = used({ name: "Read", input: { file_path: `${home}/clients/acme/a.md` } })
      const says = `${note}\n\n${task}`
      yield* plant({ file: "-a/lead.jsonl", records: [typed({ says: "go" }), opened] })
      yield* plant({ file: "-a/lead/subagents/agent-1.jsonl", records: [asked] })
      yield* plant({ file: "-b/child.jsonl", records: [typed({ says, timestamp: "2031-01-01T00:00:04Z" })] })
      // Nobody gave a tool its first message then, and T3 Code's name for the sender finds no starter.
      yield* plant({ file: "-b/late.jsonl", records: [typed({ says, timestamp: "2031-01-02T00:00:00Z" })] })
      yield* plant({ file: "-b/own.jsonl", records: [typed({ says: task, timestamp: "2031-01-02T00:00:00Z" })] })
      const found = yield* placed(list)
      deepStrictEqual(found, [
        ["child", "client-acme", "ClientFiles"],
        ["late", "private", "StarterUnknown"],
        ["lead", "client-acme", "ClientFiles"],
        ["own", "mine", "OwnFolder"]
      ])
    })
  )

  it.effect(
    "reads how a thread began in the earliest of a session's transcripts, and not where another went on",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { plant, placed } = yield* makePlaces()
      const sent = `[T3 Code: the agent in T3 thread "t-1" sent this message, not the user.] Look at the index`
      const at = (hour: string) => ({ timestamp: `2031-01-01T0${hour}:00:00Z` })
      yield* plant({ file: "-a/twice.jsonl", records: [typed({ says: sent, ...at("2") })] })
      yield* plant({ file: "-b/twice.jsonl", records: [typed({ says: "go", ...at("1") })] })
      const later = { type: "continued-in", continuedInSessionId: "next" }
      yield* plant({ file: "-a/begins.jsonl", records: [typed({ says: "go", ...at("1") }), later] })
      yield* plant({ file: "-a/next.jsonl", records: [typed({ says: sent, ...at("2") })] })
      const found = yield* placed(list)
      deepStrictEqual(found, [
        ["begins+next", "mine", "OwnFolder"],
        ["twice", "mine", "OwnFolder"]
      ])
    })
  )

  it.effect(
    "reads how a thread began in a transcript that holds a message, and is to sort when none shows it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { plant, placed } = yield* makePlaces()
      const sent = `[T3 Code: the agent in T3 thread "t-1" sent this message, not the user.] Look at the index`
      const at = (minute: string) => ({ timestamp: `2031-01-01T01:${minute}:00Z` })
      const notice = (minute: string) => ({ type: "system", subtype: "informational", cwd: work, ...at(minute) })
      const markOf = (uuid: string) => ({ type: "system", subtype: "compact_boundary", cwd: work, uuid, ...at("01") })
      // Only the later transcript holds the message that began the session.
      yield* plant({ file: "-a/noticed.jsonl", records: [notice("00")] })
      yield* plant({ file: "-b/noticed.jsonl", records: [typed({ says: sent, ...at("05") })] })
      // Its only message came after the half began, though a notice in the same file is older.
      yield* plant({ file: "-a/half.jsonl", records: [markOf("gone"), typed({ says: "go", ...at("02") })] })
      yield* plant({ file: "-b/half.jsonl", records: [notice("00"), typed({ says: "on", ...at("30") })] })
      // One that holds a mark and no message before it does not hold the first half.
      yield* plant({ file: "-a/cut.jsonl", records: [notice("00"), markOf("cut")] })
      yield* plant({ file: "-b/cut.jsonl", records: [markOf("cut"), typed({ says: "go", ...at("02") })] })
      // The session's own transcript holds no message, so only its sub-agent shows anything.
      yield* plant({ file: "-a/empty.jsonl", records: [{ type: "file-history-snapshot" }] })
      yield* plant({ file: "-a/empty/subagents/agent-1.jsonl", records: [typed({ says: "go" })] })
      // The same for a sub-agent's file beside such a transcript, and for a later half that names one as its source.
      yield* plant({ file: "-a/bare.jsonl", records: [{ type: "file-history-snapshot" }] })
      const aside = { ...typed({ says: "go" }), isSidechain: true, sessionId: "bare" }
      yield* plant({ file: "-a/agent-2.jsonl", records: [aside] })
      yield* plant({ file: "-a/first.jsonl", records: [{ type: "file-history-snapshot" }] })
      const goesOn = { ...typed({ says: "go", ...at("02") }), forkedFrom: { sessionId: "first" } }
      yield* plant({ file: "-b/second.jsonl", records: [markOf("lost"), goesOn] })
      const found = yield* placed(list)
      deepStrictEqual(found, [
        ["agent-2+bare", "private", "HalfMissing"],
        ["cut", "private", "HalfMissing"],
        ["empty", "private", "HalfMissing"],
        ["first+second", "private", "HalfMissing"],
        ["half", "private", "HalfMissing"],
        ["noticed", "private", "StarterUnknown"]
      ])
    })
  )

  it.effect(
    "is to sort when a session begins with several messages and one of them has no time",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { plant, placed } = yield* makePlaces()
      const sent = `[T3 Code: the agent in T3 thread "t-1" sent this message, not the user.] Look at the index`
      const timed = { timestamp: "2031-01-01T01:00:00Z" }
      const markOf = (uuid: string) => ({ type: "system", subtype: "compact_boundary", cwd: work, uuid })
      yield* plant({ file: "-a/mixed.jsonl", records: [typed({ says: "go", ...timed })] })
      yield* plant({ file: "-b/mixed.jsonl", records: [typed({ says: sent })] })
      yield* plant({ file: "-a/bare.jsonl", records: [typed({ says: "go" })] })
      yield* plant({ file: "-b/bare.jsonl", records: [typed({ says: sent })] })
      // A copy begins with the same message.
      yield* plant({ file: "-a/copied.jsonl", records: [typed({ says: "go", ...timed })] })
      yield* plant({ file: "-b/copied.jsonl", records: [typed({ says: "go" })] })
      // Nothing shows that the message is older than the half.
      yield* plant({
        file: "-a/half.jsonl",
        records: [{ ...markOf("one"), ...timed }, typed({ says: "go", ...timed })]
      })
      yield* plant({ file: "-b/half.jsonl", records: [typed({ says: sent })] })
      // Neither has a time, and then the message counts as the beginning.
      yield* plant({ file: "-a/untimed.jsonl", records: [markOf("other"), typed({ says: "go" })] })
      yield* plant({ file: "-b/untimed.jsonl", records: [typed({ says: sent })] })
      // The transcript with the message holds the mark that the half begins at, so the message is older.
      const held = { ...markOf("held"), ...timed }
      yield* plant({ file: "-a/followed.jsonl", records: [held, typed({ says: "go", ...timed })] })
      yield* plant({ file: "-b/followed.jsonl", records: [typed({ says: sent }), held] })
      // The first of these halves has no time. The one that follows it has, and the message is younger still.
      const second = { ...markOf("second"), ...timed }
      yield* plant({ file: "-a/younger.jsonl", records: [markOf("lost"), typed({ says: "go" }), second] })
      yield* plant({ file: "-b/younger.jsonl", records: [second, typed({ says: "go", ...timed })] })
      const on = typed({ says: "on", timestamp: "2031-01-01T05:00:00Z" })
      yield* plant({ file: "-c/younger.jsonl", records: [on] })
      // Each half follows the other, so neither shows how the session began.
      yield* plant({ file: "-a/ring.jsonl", records: [markOf("x"), typed({ says: "go" }), markOf("y")] })
      yield* plant({ file: "-b/ring.jsonl", records: [markOf("y"), typed({ says: "go" }), markOf("x")] })
      const found = yield* placed(list)
      deepStrictEqual(found, [
        ["bare", "private", "StarterUnknown"],
        ["copied", "mine", "OwnFolder"],
        ["followed", "private", "StarterUnknown"],
        ["half", "private", "HalfMissing"],
        ["mixed", "private", "StarterUnknown"],
        ["ring", "private", "HalfMissing"],
        ["untimed", "private", "StarterUnknown"],
        ["younger", "private", "HalfMissing"]
      ])
    })
  )

  it.effect(
    "finds the first message of a session behind a line too long to read with those before it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { plant, placed } = yield* makePlaces()
      const sent = `[T3 Code: the agent in T3 thread "t-1" sent this message, not the user.] Look at the index`
      const picture = Str.repeat(17 * 1024 * 1024)("x")
      yield* plant({
        file: "-a/long.jsonl",
        records: [{ type: "file-history-snapshot" }, { ...typed({ says: sent }), picture }]
      })
      const found = yield* placed(list)
      deepStrictEqual(found, [["long", "private", "StarterUnknown"]])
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

  it.effect(
    "counts the copies of a session in several places once, and what one of them alone shows",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, projects, write } = yield* makePlaces()
      const older = path.join(root, "older")
      const place = Effect.fnUntraced(function* (made: {
        readonly file: string
        readonly records: ReadonlyArray<unknown>
      }): Effect.fn.Return<void, Fails> {
        const target = path.join(older, made.file)
        yield* fs.makeDirectory(path.dirname(target), { recursive: true })
        yield* Effect.flatMap(linesOf(made.records), (lines) => fs.writeFileString(target, lines))
      })
      const opened = used({ name: "Read", input: { file_path: `${home}/clients/acme/a.md` } })
      const child = yield* linesOf([typed({ says: "go" }), typed({ says: "on" })])
      const main = yield* linesOf([typed({ says: "go" })])
      yield* write({ file: "-a/both.jsonl", lines: main })
      yield* write({ file: "-a/both/subagents/agent-1.jsonl", lines: child })
      yield* place({ file: "-a/both.jsonl", records: [typed({ says: "go" })] })
      // The older copy of the child stands beside the session's transcript in another project's folder, and is shorter.
      yield* place({ file: "-b/both.jsonl", records: [typed({ says: "go" })] })
      yield* place({ file: "-b/both/subagents/agent-1.jsonl", records: [typed({ says: "go" })] })
      // Only the older place still holds the child that opened a client's file, and one whole session.
      yield* write({ file: "-a/cleaned.jsonl", lines: main })
      yield* place({ file: "-a/cleaned/subagents/agent-1.jsonl", records: [opened] })
      yield* place({ file: "-a/kept.jsonl", records: [typed({ says: "go" })] })

      const { parts, places } = yield* readClaudeParts({
        models: privateModels,
        projects: [projects, older],
        list,
        home
      })
      const both = A.filter(parts, ({ session }) => session === "both")
      deepStrictEqual(
        A.map(both, ({ signs, size }) => [signs.ran.mine, size]),
        // The child's two lines count. The one of the transcript may be among them, and no other owner makes that matter.
        [[2, ByteSize.bytes(2 * Str.length(main) + Str.length(child))]]
      )
      const placed = A.map(placeThreads(parts), (thread) => [
        A.join(
          A.map(thread.parts, ({ session }) => session),
          "+"
        ),
        Owner.storeName(thread.placement.owner)
      ])
      deepStrictEqual(A.sort(placed, A.makeOrder(Str.Order)), [
        ["both", "mine"],
        ["cleaned", "client-acme"],
        ["kept", "mine"]
      ])
      deepStrictEqual(places, [
        { folder: projects, sessions: Result.succeed(2) },
        { folder: older, sessions: Result.succeed(3) }
      ])
    })
  )

  it.effect(
    "leaves out each session that holds what was said under a private model, wherever that one stands",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { projects, plant } = yield* makePlaces()
      const underPrivate = { type: "api-request", params: { model: "private/one" } }
      const markOf = (uuid: string) => ({ type: "system", subtype: "compact_boundary", cwd: work, uuid })
      const said = typed({ says: "go" })
      const copied = (sessionId: string) => ({ ...said, forkedFrom: { sessionId } })
      yield* plant({ file: "-a/hidden.jsonl", records: [said, underPrivate, markOf("one"), said] })
      yield* plant({ file: "-b/named.jsonl", records: [copied("hidden")] })
      yield* plant({ file: "-c/further.jsonl", records: [copied("named")] })
      yield* plant({ file: "-b/marked.jsonl", records: [markOf("one"), said] })
      yield* plant({ file: "-d/parent.jsonl", records: [said] })
      yield* plant({
        file: "-d/agent-1.jsonl",
        records: [{ ...said, isSidechain: true, sessionId: "parent" }, underPrivate]
      })
      yield* plant({ file: "-e/open.jsonl", records: [said, markOf("two"), said] })
      yield* plant({ file: "-e/after.jsonl", records: [markOf("two"), said] })
      const { parts, withheld } = yield* readClaudeParts({ models: privateModels, projects: [projects], list, home })
      const kept = A.sort(
        A.map(parts, ({ session }) => session),
        Str.Order
      )
      deepStrictEqual(kept, ["after", "open"])
      strictEqual(withheld, 6)
    })
  )

  it.effect(
    "leaves out each session that a private one says it goes on in, however far on, and counts a waiting one once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { projects, plant, write } = yield* makePlaces()
      const underPrivate = { type: "api-request", params: { model: "private/one" } }
      const said = typed({ says: "go" })
      const summary = { ...said, isCompactSummary: true }
      const goesOnIn = (session: string) => ({ type: "continued-in", continuedInSessionId: session })
      const unanswered = yield* UnknownValue.FromJson.encodeUnknownEffect(summary)
      yield* plant({ file: "-a/first.jsonl", records: [said, underPrivate, goesOnIn("second"), goesOnIn("nowhere")] })
      yield* plant({ file: "-b/second.jsonl", records: [summary, goesOnIn("third")] })
      yield* write({ file: "-a/third.jsonl", lines: `${unanswered}\n` })
      yield* plant({ file: "-a/early.jsonl", records: [said, goesOnIn("late")] })
      yield* plant({ file: "-a/late.jsonl", records: [summary] })
      const { parts, withheld, waiting } = yield* readClaudeParts({
        models: privateModels,
        projects: [projects],
        list,
        home
      })
      const kept = A.sort(
        A.map(parts, ({ session }) => session),
        Str.Order
      )
      deepStrictEqual(kept, ["early", "late"])
      deepStrictEqual([withheld, waiting], [3, 0])
    })
  )

  it.effect(
    "holds back and counts apart each session whose source is not here, however far back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { projects, plant, write } = yield* makePlaces()
      const underPrivate = { type: "api-request", params: { model: "private/one" } }
      const said = typed({ says: "go" })
      const copied = (sessionId: string) => ({ ...said, forkedFrom: { sessionId } })
      const from = (one: { readonly id: string | null; readonly via: string }) => ({
        type: "derived-from",
        sessions: [one]
      })
      const unanswered = yield* UnknownValue.FromJson.encodeUnknownEffect(copied("named"))
      yield* plant({ file: "-a/named.jsonl", records: [copied("gone")] })
      yield* plant({ file: "-a/unnamed.jsonl", records: [from({ id: null, via: "compact" }), said] })
      // It names no model yet, and the one after it does. Both wait for the source.
      yield* write({ file: "-b/between.jsonl", lines: `${unanswered}\n` })
      yield* plant({ file: "-c/further.jsonl", records: [copied("between")] })
      yield* plant({ file: "-d/hidden.jsonl", records: [said, underPrivate] })
      yield* plant({ file: "-d/both.jsonl", records: [copied("gone"), copied("hidden")] })
      yield* plant({ file: "-e/cleared.jsonl", records: [from({ id: "gone", via: "clear" }), said] })
      yield* plant({ file: "-e/started.jsonl", records: [from({ id: null, via: "launch" }), said] })
      const { parts, withheld, sourceGone, waiting, heldBack } = yield* readClaudeParts({
        models: privateModels,
        projects: [projects],
        list,
        home
      })
      const kept = A.sort(
        A.map(parts, ({ session }) => session),
        Str.Order
      )
      // One whose source is gone still counts for its thread, and only what was private counts for nothing.
      deepStrictEqual(kept, ["cleared", "further", "named", "started", "unnamed"])
      deepStrictEqual(heldBack, HashSet.make("between", "both", "further", "hidden", "named", "unnamed"))
      deepStrictEqual([withheld, sourceGone, waiting], [2, 4, 0])
    })
  )

  it.effect(
    "places a thread whose later half names no model yet, and doubts a session that may name one in an unread file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { projects, plant, write, placed } = yield* makePlaces()
      const goesOn = { type: "continued-in", continuedInSessionId: "later" }
      const unanswered = yield* UnknownValue.FromJson.encodeUnknownEffect(typed({ says: "go" }))
      yield* plant({ file: "-a/early.jsonl", records: [typed({ says: "go" }), goesOn] })
      yield* write({ file: "-a/later.jsonl", lines: `${unanswered}\n` })
      yield* write({ file: "-a/shut.jsonl", lines: `${unanswered}\n` })
      const children = path.join(projects, "-a/shut/subagents")
      yield* fs.makeDirectory(children, { recursive: true })
      yield* fs.symlink(path.join(children, "nowhere"), path.join(children, "agent-1.jsonl"))
      const found = yield* placed(list)
      deepStrictEqual(found, [
        ["early", "mine", "OwnFolder"],
        ["shut", "private", "PartUnread"]
      ])
      const { waiting } = yield* readClaudeParts({ models: privateModels, projects: [projects], list, home })
      strictEqual(waiting, 1)
    })
  )

  it.effect(
    "names a folder that cannot be listed and reads the others",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const { root, projects, plant } = yield* makePlaces()
      yield* plant({ file: "-a/one.jsonl", records: [typed({ says: "go" })] })
      const { parts, places } = yield* readClaudeParts({
        models: privateModels,
        projects: [`${root}/gone`, projects],
        list,
        home
      })
      deepStrictEqual(places, [
        { folder: `${root}/gone`, sessions: Result.fail("it could not be listed") },
        { folder: projects, sessions: Result.succeed(1) }
      ])
      // The folder that is gone may have shown a client in it.
      deepStrictEqual(
        A.map(parts, ({ signs }) => signs.doubts),
        [["PartUnread"]]
      )
    })
  )

  it.effect(
    "reads no folder that stands further out or further in than the projects do",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, projects, plant } = yield* makePlaces()
      yield* plant({ file: "-a/00000001-0000-4000-8000-000000000000.jsonl", records: [typed({ says: "go" })] })
      yield* plant({ file: "-b/one/subagents/agent-1.jsonl", records: [typed({ says: "go" })] })
      const inSession = path.join(projects, "-b", "one")
      const backup = path.join(root, "backup")
      yield* fs.makeDirectory(path.join(backup, "claude"), { recursive: true })
      yield* fs.copy(projects, path.join(backup, "claude", "projects"))
      const further = [backup, root, path.join(projects, "-a"), path.join(projects, "-b"), inSession]
      const { parts, places } = yield* readClaudeParts({ models: privateModels, projects: further, list, home })
      deepStrictEqual(parts, [])
      deepStrictEqual(
        places,
        A.map(further, (folder) => ({
          folder,
          sessions: Result.fail("it is not the folder right around the projects' own, so name that one")
        }))
      )
    })
  )

  it.effect(
    "names a link among the projects that leads nowhere, and keeps what may have gone on there to sort",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { projects, plant } = yield* makePlaces()
      yield* plant({ file: "-a/one.jsonl", records: [typed({ says: "go" })] })
      yield* fs.symlink("/nowhere/-b", path.join(projects, "-b"))
      const { parts, places } = yield* readClaudeParts({ models: privateModels, projects: [projects], list, home })
      deepStrictEqual(places, [
        { folder: projects, sessions: Result.succeed(1) },
        { folder: path.join(projects, "-b"), sessions: Result.fail("it leads nowhere") }
      ])
      deepStrictEqual(
        A.map(parts, ({ signs }) => signs.doubts),
        [["PartUnread"]]
      )
    })
  )

  it.effect(
    "counts a line that could not be read once for all the copies of its file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { root, projects, write } = yield* makePlaces()
      yield* write({ file: "-a/one.jsonl", lines: `{ cut off\n${modelLine()}` })
      yield* fs.copy(projects, path.join(root, "older"))
      const { unreadLines } = yield* readClaudeParts({
        models: privateModels,
        projects: [projects, path.join(root, "older")],
        list,
        home
      })
      deepStrictEqual(unreadLines, 1)
    })
  )
})
