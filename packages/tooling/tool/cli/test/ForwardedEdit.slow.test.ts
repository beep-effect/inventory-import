/**
 * Two copies of the real CLI share one disposable Git record. The caller delivers the batch.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { readLines } from "../src/Text.schema.ts"
import { EditRecord } from "../src/commands/Hook/EditOnce.schema.ts"
import { CursorEditReply, cursorContextLimit } from "../src/commands/Hook/EditPayload.schema.ts"
import { committed, inGitTree, json } from "./support/tree.ts"

const cli = "packages/tooling/tool/cli"
const header = "/**\n * A module.\n *\n * @packageDocumentation\n */\n\n"
const refusal = header + "export const a = (x?: number, y?: number) => (x ?? 0) + (y ?? 0)\n"
const operation = `${header}import * as S from "effect/Schema"

class Wire extends S.Class<Wire>("Wire")({ value: S.String }) {}
export const read = S.decodeEffect(Wire)
`
const hints = A.makeBy(
  60,
  (i) => `export function choose${i}(x: number) { switch (x) { case 1: return true; default: return false } }`
)

const linkedCli = Effect.fn("linkedCli")(function* (): Effect.fn.Return<
  string,
  RepoError | PlatformError.PlatformError,
  Repo | FileSystem.FileSystem
> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const here = repo.resolve(import.meta.dirname, "../../../../..")
  const other = repo.join(repo.root, "linked")
  const added = yield* repo.run("git", ["worktree", "add", "--detach", other, "HEAD"])
  expect(added.code, added.stderr).toBe(0)
  for (const root of [repo.root, other]) {
    yield* fs.makeDirectory(repo.join(root, cli), { recursive: true })
    yield* fs.copy(repo.join(here, cli, "src"), repo.join(root, cli, "src"))
    yield* fs.symlink(repo.join(here, "node_modules"), repo.join(root, "node_modules"))
    yield* fs.symlink(repo.join(here, "ledgers"), repo.join(root, "ledgers"))
  }
  return other
})

it.effect("times only the forwarded refusal that reached Cursor and keeps one record per file", () =>
  inGitTree(
    {
      ".gitignore": "/linked/\n/node_modules\n/ledgers\n",
      "packages/x/src/first.ts": refusal,
      "packages/x/src/hints.ts": header + A.join(hints, "\n"),
      "packages/x/src/last.ts": refusal
    },
    Effect.gen(function* () {
      const repo = yield* Repo
      const other = yield* linkedCli()
      const files = A.map(
        ["first", "hints", "last"],
        (name) => `*** Update File: ${repo.join(other, "packages/x/src", name + ".ts")}`
      )
      const reply = yield* repo.run("bun", [repo.join(repo.root, cli, "src/bin.main.ts"), "hook", "edit"], {
        stdin: json({
          session_id: null,
          sessionId: 42,
          conversation_id: "private-cursor-id",
          tool_input: { patch: A.join(files, "\n") }
        }),
        env: { BEEP_EDIT_HARNESS: "cursor" }
      })
      expect(reply.code, reply.stderr).toBe(0)
      const context = yield* Effect.fromOption(CursorEditReply.FromJson.decodeOption(reply.stdout))
      expect(context.additional_context).toContain("dual:check")
      expect(Str.length(context.additional_context)).toBe(cursorContextLimit)
      const text = yield* repo.text(repo.join(repo.root, ".git/beep/edit-hook.ndjson"))
      expect(text).not.toContain(other)
      const lines = yield* readLines(text)
      const entries = yield* Effect.forEach(lines, (line) => EditRecord.FromJson.decodeEffect(line), { concurrency: 1 })
      expect(A.map(entries, (entry) => [entry.outcome, entry.harness, O.isSome(entry.diagnostic)])).toEqual([
        ["Refused", O.some("cursor"), true],
        ["Passed", O.some("cursor"), false],
        ["Refused", O.some("cursor"), false]
      ])
      expect(text).not.toContain("private-cursor-id")
      const sessions = A.getSomes(A.map(entries, (entry) => entry.sessionHash))
      expect(sessions).toHaveLength(3)
      expect(A.dedupe(sessions)).toHaveLength(1)
      expect(A.map(entries, (entry) => entry.hookRoute)).toEqual(A.makeBy(3, () => O.some("Relayed")))
      const digests = A.getSomes(A.map(entries, (entry) => entry.hookDigest))
      expect(digests).toHaveLength(3)
      expect(A.dedupe(digests)).toHaveLength(1)
      const first = A.getSomes(A.map(entries, (entry) => O.flatMap(entry.diagnostic, (timing) => timing.first)))
      expect(first).toHaveLength(1)
      expect(A.map(entries, (entry) => A.some(entry.laws, (law) => law.refusedLines > 0))).toEqual([true, false, true])

      const stage = repo.join(other, cli, "src/commands/Hook/EditStage.data.ts")
      const before = yield* repo.text(stage)
      yield* repo.write(stage, before + "\n// A different checkout revision.\n")
      const mixed = yield* repo.run("bun", [repo.join(repo.root, cli, "src/bin.main.ts"), "hook", "edit"], {
        stdin: json({ tool_input: { file_path: repo.join(other, "packages/x/src/first.ts") } }),
        env: { BEEP_EDIT_HARNESS: "codex", CODEX_THREAD_ID: "private-codex-thread" }
      })
      expect(mixed.code).toBe(2)
      expect(mixed.stderr).toContain("dual:check")
      const after = yield* repo.text(repo.join(repo.root, ".git/beep/edit-hook.ndjson"))
      const updated = yield* readLines(after)
      expect(updated).toHaveLength(4)
      const last = yield* Effect.fromOption(A.last(updated))
      const forwarded = yield* EditRecord.FromJson.decodeEffect(last)
      expect(after).not.toContain("private-codex-thread")
      const codexHash = yield* Effect.fromOption(forwarded.sessionHash)
      expect(forwarded.hookDigest).toEqual(O.none())
      expect(O.flatMap(forwarded.diagnostic, (timing) => timing.first)).toEqual(A.head(first))

      // Publish the original copy as main. The linked checkout has a different stage and launches the next edit.
      const git = (args: ReadonlyArray<string>) => repo.run("git", args)
      const primaryFile = repo.join(repo.root, "packages/x/src/first.ts")
      const clean = header + "export const a = 1\n"
      yield* repo.write(primaryFile, clean)
      yield* committed("publish the edit program")
      yield* git(["update-ref", "refs/remotes/origin/main", "HEAD"])
      yield* git(["config", "--local", "beep.editHookRoot", repo.root])
      const editFromBranch = repo.run("bun", [repo.join(other, cli, "src/bin.main.ts"), "hook", "edit"], {
        cwd: other,
        stdin: json({ sessionId: "private-agent-id", tool_input: { file_path: "packages/x/src/first.ts" } }),
        env: { BEEP_EDIT_HARNESS: "antigravity" }
      })
      const shared = yield* editFromBranch
      expect(shared.code, shared.stderr).toBe(2)
      expect(shared.stderr).toContain("dual:check")
      const untouched = yield* repo.text(primaryFile)
      expect(untouched).toBe(clean)
      const primaryStage = repo.join(repo.root, cli, "src/commands/Hook/EditStage.data.ts")
      yield* repo.write(primaryStage, before + "\n// Unpublished changes.\n")
      const local = yield* editFromBranch
      expect(local.code, local.stderr).toBe(2)
      const finalText = yield* repo.text(repo.join(repo.root, ".git/beep/edit-hook.ndjson"))
      const finalLines = yield* readLines(finalText)
      expect(finalLines).toHaveLength(6)
      const records = yield* Effect.forEach(
        A.takeRight(finalLines, 2),
        (line) => EditRecord.FromJson.decodeEffect(line),
        { concurrency: 1 }
      )
      expect(A.map(records, (record) => record.harness)).toEqual([O.some("antigravity"), O.some("antigravity")])
      expect(finalText).not.toContain("private-agent-id")
      expect(A.map(records, (record) => record.hookRoute)).toEqual([O.some("Shared"), O.some("Local")])
      const revisions = A.getSomes(A.map(records, (record) => record.hookRevision))
      expect(A.dedupe(revisions)).toHaveLength(2)
      const hashes = A.getSomes(A.map(records, (record) => record.sessionHash))
      expect(hashes).toHaveLength(2)
      expect(A.dedupe(hashes)).toHaveLength(1)
      const selected = A.getSomes(A.map(records, (record) => record.hookDigest))
      expect(selected).toHaveLength(2)
      expect(A.head(selected)).toEqual(A.head(digests))
      expect(A.last(selected)).not.toEqual(A.head(digests))

      yield* repo.write(primaryStage, before)
      // A clean shared checkout with the report but only the old entry point must stay unused.
      const program = repo.join(repo.root, cli, "src/commands/Hook/EditOnce.task.ts")
      const current = yield* repo.text(program)
      yield* repo.write(program, Str.replace("export const editHookWithSession", "const editHookWithSession")(current))
      yield* committed("simulate the older session decoder")
      yield* git(["update-ref", "refs/remotes/origin/main", "HEAD"])
      const fallback = yield* repo.run("bun", [repo.join(other, cli, "src/bin.main.ts"), "hook", "edit"], {
        cwd: other,
        stdin: json({ tool_input: { file_path: "packages/x/src/first.ts" } }),
        env: { BEEP_EDIT_HARNESS: "claude-code", CLAUDE_CODE_SESSION_ID: "private-claude-session" }
      })
      expect(fallback.code, fallback.stderr).toBe(2)
      const log = yield* repo.text(repo.join(repo.root, ".git/beep/edit-hook.ndjson"))
      expect(log).not.toContain("private-claude-session")
      const observed = yield* readLines(log)
      expect(observed).toHaveLength(7)
      const latest = yield* Effect.fromOption(A.last(observed))
      const attributed = yield* EditRecord.FromJson.decodeEffect(latest)
      expect(attributed.harness).toEqual(O.some("claude-code"))
      expect(attributed.hookRoute).toEqual(O.some("Local"))
      const claudeHash = yield* Effect.fromOption(attributed.sessionHash)
      expect(claudeHash).not.toBe(codexHash)
    })
  )
)

it.effect("a launcher in the nominated checkout judges a linked file once without starting its CLI", () =>
  inGitTree(
    {
      ".gitignore": "/linked/\n/node_modules\n/ledgers\n",
      "packages/x/src/first.ts": refusal
    },
    Effect.gen(function* () {
      const repo = yield* Repo
      const other = yield* linkedCli()
      yield* committed("publish the launcher")
      yield* repo.run("git", ["update-ref", "refs/remotes/origin/main", "HEAD"])
      yield* repo.run("git", ["config", "--local", "beep.editHookRoot", repo.root])
      yield* repo.write(repo.join(other, cli, "src/bin.main.ts"), "throw new Error('unexpected relay')\n")
      const file = repo.join(other, "packages/x/src/first.ts")
      const response = yield* repo.run("bun", [repo.join(repo.root, cli, "src/bin.main.ts"), "hook", "edit"], {
        stdin: json({ tool_input: { file_path: file } }),
        env: { BEEP_EDIT_HARNESS: "codex" }
      })
      expect(response.code, response.stderr).toBe(2)
      expect(response.stderr).toContain("dual:check")
      const log = yield* repo.text(repo.join(repo.root, ".git/beep/edit-hook.ndjson"))
      const lines = yield* readLines(log)
      expect(lines).toHaveLength(1)
      const line = yield* Effect.fromOption(A.head(lines))
      const record = yield* EditRecord.FromJson.decodeEffect(line)
      expect(record.hookRoute).toEqual(O.some("Shared"))
      expect(record.outcome).toBe("Refused")
    })
  )
)

it.effect("advises on every file of a linked checkout's patch from the shared hook", () =>
  inGitTree(
    {
      ".gitignore": "/linked/\n/node_modules\n/ledgers\n",
      "packages/x/src/first.ts": operation,
      "packages/x/src/second.ts": operation
    },
    Effect.gen(function* () {
      const repo = yield* Repo
      const other = yield* linkedCli()
      yield* committed("publish the launcher")
      yield* repo.run("git", ["update-ref", "refs/remotes/origin/main", "HEAD"])
      yield* repo.run("git", ["config", "--local", "beep.editHookRoot", repo.root])
      const files = A.map(
        ["first.ts", "second.ts"],
        (name) => `*** Update File: ${repo.join(other, "packages/x/src", name)}`
      )
      const response = yield* repo.run("bun", [repo.join(repo.root, cli, "src/bin.main.ts"), "hook", "edit"], {
        stdin: json({ tool_input: { patch: A.join(files, "\n") } }),
        env: { BEEP_EDIT_HARNESS: "codex" }
      })
      const said = response.stdout + response.stderr
      expect(said).toMatch(/first\.ts:\d+  Use Wire\.decodeEffect[\s\S]*second\.ts:\d+  Use Wire\.decodeEffect/)
      const log = yield* repo.text(repo.join(repo.root, ".git/beep/edit-hook.ndjson"))
      const lines = yield* readLines(log)
      const records = yield* Effect.forEach(lines, (line) => EditRecord.FromJson.decodeEffect(line), { concurrency: 1 })
      expect(A.map(records, (record) => [record.hookRoute, record.programBuilt])).toEqual([
        [O.some("Shared"), O.some(true)],
        [O.some("Shared"), O.some(true)]
      ])
    })
  )
)

it.effect("uses merged commands with the caller's stdin and temporary index, falling back only before launch", () =>
  inGitTree(
    {
      ".gitignore": "/linked/\n/node_modules\n/ledgers\n",
      "docs/example.md": "before\n"
    },
    Effect.gen(function* () {
      const repo = yield* Repo
      const other = yield* linkedCli()
      const source = repo.join(repo.root, cli, "src/Groups.command.ts")
      const entry = repo.join(other, cli, "src/bin.main.ts")
      yield* committed("publish the shared commands")
      yield* repo.run("git", ["update-ref", "refs/remotes/origin/main", "HEAD"])
      yield* repo.run("git", ["config", "--local", "beep.editHookRoot", repo.root])
      // A local command that announces itself makes a retry after a refusal observable.
      yield* repo.write(
        repo.join(other, cli, "src/Groups.command.ts"),
        'import * as Console from "effect/Console"\nexport const run = () => Console.log("local")\n'
      )
      const ask = repo.run("bun", [entry, "hook", "ask"], {
        cwd: other,
        env: { CLAUDE_PROJECT_DIR: other },
        stdin: json({
          tool_name: "AskUserQuestion",
          tool_input: { questions: [{ question: "Which?", options: [{ label: "First" }, { label: "Second" }] }] }
        })
      })
      const refused = yield* ask
      expect(refused.code, refused.stderr).toBe(2)
      expect(refused.stderr).toContain("Which?")
      expect(refused.stdout).not.toContain("local")

      const index = repo.join(other, "alternate-index")
      const tools = yield* repo.run("git", ["--exec-path"])
      const metadata = yield* repo.run("git", ["rev-parse", "--absolute-git-dir"], { cwd: other })
      const env = {
        GIT_EXEC_PATH: Str.trim(tools.stdout),
        GIT_DIR: Str.trim(metadata.stdout),
        GIT_WORK_TREE: other,
        GIT_INDEX_FILE: index
      }
      const staged = { cwd: other, env }
      const copy = yield* repo.run("git", ["read-tree", "HEAD"], staged)
      expect(copy.code, copy.stderr).toBe(0)
      yield* repo.write(repo.join(other, "docs/example.md"), "after\n")
      const add = yield* repo.run("git", ["add", "docs/example.md"], staged)
      expect(add.code, add.stderr).toBe(0)
      const message = repo.join(other, "message")
      yield* repo.write(message, "docs: example\n")
      const prepared = yield* repo.run("bun", [entry, "commits", "prepare", "message"], staged)
      expect(prepared.code, prepared.stderr).toBe(0)
      const contents = yield* repo.text(message)
      expect(contents).toContain("Change-Class: docs")
      const ordinary = yield* repo.run("git", ["diff", "--cached", "--name-only"], { cwd: other })
      expect(ordinary.stdout).toBe("")

      const original = yield* repo.text(source)
      yield* repo.write(source, original + "\n// Unpublished.\n")
      const fallback = yield* ask
      expect(fallback.code, fallback.stderr).toBe(0)
      expect(fallback.stdout).toBe("local\n")
    })
  )
)
