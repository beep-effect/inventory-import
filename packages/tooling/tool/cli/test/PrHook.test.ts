import { describe, expect, it, layer } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Repo } from "../src/Repo.service.ts"
import { CheckedOut } from "../src/commands/Pr/CheckedOut.service.ts"
import { refusalFor } from "../src/commands/Pr/PrHook.rules.ts"
import { prHookMain, prHookOutput } from "../src/commands/Pr/PrHook.task.ts"
/**
 * The PreToolUse hook that refuses a pull request body written past the provenance footer: which commands it refuses
 * and which it lets through, the line it says to write instead, the program reading Claude Code's payload, and the
 * shell script itself, started as Claude Code starts it.
 *
 * @packageDocumentation
 */
import { HookIO } from "./support/hookIO.ts"
import { claudeSettingsSource, prHookSource } from "./support/rootSources.ts"
import { inTree, json } from "./support/tree.ts"

const refused = (command: string) => O.isSome(refusalFor(command))

/** The suggested line of a refusal: the one after "Write instead:". */
const suggestion = (command: string): string =>
  O.getOrThrow(O.flatMap(refusalFor(command), (refusal) => A.get(Str.split("\n")(refusal), 2)).pipe(O.map(Str.trim)))

describe("what the hook refuses", () => {
  it.each([
    "gh pr create",
    "gh pr create --fill",
    'gh pr create --title "feat: x" --body "the body"',
    "gh pr create --title x --body-file body.md --base main",
    "gh pr create -t x -F body.md",
    "/usr/bin/gh pr create --fill",
    "GH_TOKEN=1 gh pr create --fill",
    "env GH_TOKEN=1 gh pr create --fill",
    "cd packages/x && gh pr create --fill",
    "git push -u origin feat/x; gh pr create --fill",
    "bun run check || gh pr create --fill",
    "true | gh pr create --fill",
    "echo $(gh pr create --fill)",
    "gh --repo kriegcloud/x pr create --fill",
    "gh pr -R kriegcloud/x create --fill",
    "gh pr edit -R kriegcloud/x 12 --body-file new.md",
    "gh pr edit 12 --body x",
    "gh pr edit 12 --body=x",
    "gh pr edit 12 --body-file new.md",
    "gh pr edit 12 --body-file=new.md",
    "gh pr edit 12 -b x",
    "gh pr edit 12 -F new.md",
    "gh pr edit --title t --body-file new.md"
  ])("refuses %s", (command) => {
    expect(refused(command)).toBe(true)
  })

  it.each([
    "gh pr view 12",
    "gh pr view 12 --json body",
    "gh pr list --head feat/x",
    "gh pr merge 12 --merge --auto",
    "gh pr checks 12",
    "gh pr edit 12 --title 'fix: better'",
    "gh pr edit 12 --add-label ready",
    "gh pr edit 12 --add-reviewer someone",
    "echo 'gh pr create --fill'",
    'git commit -m "docs: never run gh pr create by hand"',
    "rg 'gh pr edit 12 --body' docs",
    "bun run beep pr open --title x --body-file body.md",
    "bun run beep pr body 12 --body-file new.md",
    "gh issue create --title x --body y",
    "ghx pr create",
    "gh pr -R create view 1"
  ])("lets %s through", (command) => {
    assertNone(refusalFor(command))
  })
})

describe("what the hook says to write", () => {
  it("names pr open with the title, body file, base and draft the command gave", () => {
    expect(suggestion("gh pr create --title 'feat: the demo' --body-file body.md --base release/0.7 --draft")).toBe(
      "bun run beep pr open --title 'feat: the demo' --body-file body.md --base release/0.7 --draft"
    )
  })

  it("leaves a placeholder for what the command did not give, and asks for a file for an inline body", () => {
    const refusal = O.getOrThrow(refusalFor('gh pr create --body "inline text"'))
    expect(suggestion('gh pr create --body "inline text"')).toBe(
      "bun run beep pr open --title '<title>' --body-file <file.md>"
    )
    expect(Str.includes("Write the body to a Markdown file first; --body-file takes the file.")(refusal)).toBe(true)
    expect(Str.includes("push the branch first (`git push -u origin <branch>`)")(refusal)).toBe(true)
  })

  it("names pr body with the number and the file of an edit", () => {
    expect(suggestion("gh pr edit 12 --body-file new.md")).toBe("bun run beep pr body 12 --body-file new.md")
    expect(suggestion("gh pr edit -b x")).toBe("bun run beep pr body <number> --body-file <file.md>")
  })

  it("quotes a title the shell would split", () => {
    expect(suggestion(`gh pr create --title "it's done" --body-file b.md`)).toBe(
      `bun run beep pr open --title 'it'\\''s done' --body-file b.md`
    )
  })
})

const payload = (command: string) => json({ tool_name: "Bash", tool_input: { command }, session_id: "s" })

const runHook = prHookMain.pipe(
  Effect.provideService(
    CheckedOut,
    CheckedOut.of({
      branchIn: Effect.fn("CheckedOut.branchIn")(() => Effect.succeedNone)
    })
  )
)

layer(HookIO.layer, { buildPerTest: true })("the hook program", (it) => {
  it("reads Claude Code's payload and gives the refusal for its command", () => {
    expect(O.isSome(prHookOutput(payload("gh pr create --fill")))).toBe(true)
    assertNone(prHookOutput(payload("gh pr view 1")))
  })

  it("says nothing for a payload it cannot read, or one for another tool", () => {
    assertNone(prHookOutput("not json"))
    assertNone(prHookOutput(json({ tool_name: "Write", tool_input: { command: "gh pr create" } })))
    assertNone(prHookOutput(json({ tool_name: "Bash", tool_input: {} })))
  })

  it.effect("prints the refusal on standard output, and nothing for a command it lets through", () =>
    Effect.gen(function* () {
      const fixture = yield* HookIO
      yield* fixture.reset({ stdin: payload("gh pr create --fill") })
      yield* runHook
      const refusal = yield* fixture.output
      yield* fixture.reset({ stdin: payload("gh pr view 1") })
      yield* runHook
      const quiet = yield* fixture.output
      expect(Str.startsWith("Refused: a pull request's body is written with the repository's command")(refusal)).toBe(
        true
      )
      expect(Str.endsWith("\n")(refusal)).toBe(true)
      expect(quiet).toBe("")
    })
  )
})

const SCRIPT = new URL(`../../../../../${prHookSource}`, import.meta.url).pathname
const SETTINGS = new URL(`../../../../../${claudeSettingsSource}`, import.meta.url).pathname

/** The part of the project's Claude Code settings that registers hooks before a tool runs. */
const decodeSettings = S.decodeUnknownEffect(
  S.fromJsonString(
    S.Struct({
      hooks: S.Struct({
        PreToolUse: S.Array(S.Struct({ matcher: S.String, hooks: S.Array(S.Struct({ command: S.String })) }))
      })
    })
  )
)

describe("the hook script, as Claude Code starts it", () => {
  it.effect(
    "exits 2 with the refusal on standard error; exits 0 and says nothing otherwise",
    () =>
      inTree(
        {},
        Effect.gen(function* () {
          const repo = yield* Repo
          const create = yield* repo.run("sh", [SCRIPT], { stdin: payload("gh pr create --fill") })
          const view = yield* repo.run("sh", [SCRIPT], { stdin: payload("gh pr view 1") })
          const other = yield* repo.run("sh", [SCRIPT], { stdin: payload("ls -la") })
          const unreadable = yield* repo.run("sh", [SCRIPT], { stdin: "gh pr create, not json" })
          expect(create.code).toBe(2)
          expect(create.stdout).toBe("")
          expect(Str.includes("bun run beep pr open --title '<title>' --body-file <file.md>")(create.stderr)).toBe(true)
          expect([view.code, view.stdout, view.stderr]).toEqual([0, "", ""])
          expect([other.code, other.stdout, other.stderr]).toEqual([0, "", ""])
          expect([unreadable.code, unreadable.stderr]).toEqual([0, ""])
        })
      ),
    { timeout: 30_000 }
  )

  it.effect("is registered for Bash before a tool runs, in the project's settings", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        const text = yield* repo.text(SETTINGS)
        const settings = yield* decodeSettings(text)
        const bash = A.filter(settings.hooks.PreToolUse, (entry) => entry.matcher === "Bash")
        expect(A.flatMap(bash, (entry) => A.map(entry.hooks, (hook) => hook.command))).toContain(
          '"$CLAUDE_PROJECT_DIR"/.claude/hooks/bash-guard.sh'
        )
      })
    )
  )
})
