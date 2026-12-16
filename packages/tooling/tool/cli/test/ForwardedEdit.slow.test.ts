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
import * as Str from "effect/String"

import { Repo } from "../src/Repo.service.ts"
import { readLines } from "../src/Text.schema.ts"
import { EditRecord } from "../src/commands/Hook/EditOnce.schema.ts"
import { CursorEditReply, cursorContextLimit } from "../src/commands/Hook/EditPayload.schema.ts"
import { committed, inGitTree, json } from "./support/tree.ts"

const cli = "packages/tooling/tool/cli"
const header = "/**\n * A module.\n *\n * @packageDocumentation\n */\n\n"
const refusal = header + "export const a = (x?: number, y?: number) => (x ?? 0) + (y ?? 0)\n"
const hints = A.makeBy(
  60,
  (i) => `export function choose${i}(x: number) { switch (x) { case 1: return true; default: return false } }`
)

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
      const files = A.map(
        ["first", "hints", "last"],
        (name) => `*** Update File: ${repo.join(other, "packages/x/src", name + ".ts")}`
      )
      const reply = yield* repo.run("bun", [repo.join(repo.root, cli, "src/bin.main.ts"), "hook", "edit"], {
        stdin: json({ tool_input: { patch: A.join(files, "\n") } }),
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
        env: { BEEP_EDIT_HARNESS: "codex" }
      })
      expect(mixed.code).toBe(2)
      expect(mixed.stderr).toContain("dual:check")
      const after = yield* repo.text(repo.join(repo.root, ".git/beep/edit-hook.ndjson"))
      const updated = yield* readLines(after)
      expect(updated).toHaveLength(4)
      const last = yield* Effect.fromOption(A.last(updated))
      const forwarded = yield* EditRecord.FromJson.decodeEffect(last)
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
        stdin: json({ tool_input: { file_path: "packages/x/src/first.ts" } }),
        env: { BEEP_EDIT_HARNESS: "codex" }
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
      const selected = A.getSomes(A.map(records, (record) => record.hookDigest))
      expect(selected).toHaveLength(2)
      expect(A.head(selected)).toEqual(A.head(digests))
      expect(A.last(selected)).not.toEqual(A.head(digests))
    })
  )
)
