/**
 * The commands-only law: each of the three kinds of place is refused at its file and line, the exceptions pass, no
 * ledger lets a file through, the allowed package.json lines pass, and the edit hook refuses a new script file.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Result from "effect/Result"
import * as Runtime from "effect/Runtime"
import * as Sink from "effect/Sink"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { HookRefused } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { Report } from "../src/Report.schema.ts"
import { render } from "../src/Report.schema.ts"
import type { ScriptsException } from "../src/commands/Laws/Scripts.check.ts"
import {
  scripts,
  scriptsExceptions,
  scriptsHook,
  scriptsHookMain,
  scriptsSentence
} from "../src/commands/Laws/Scripts.check.ts"
import { lineRuns, workflowPlaces } from "../src/commands/Laws/internal/scriptsCode.ts"
import { KeptScript } from "../src/commands/RootScripts/RootScripts.schema.ts"
import { consoleLines } from "./support/console.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

// git answers "every file git would commit": main holds what `inTree` wrote, and `after` is the branch's change.
const inRepositoryWith = Effect.fn("inRepositoryWith")(function* (change: {
  readonly after: Tree
  readonly exceptions: ReadonlyArray<ScriptsException>
}): Effect.fn.Return<Report, RepoError, Repo> {
  const { after, exceptions } = change
  const repo = yield* Repo
  const here = (path: string) => repo.join(repo.root, path)
  yield* onMain()
  yield* Effect.forEach(R.toEntries(after), ([file, text]) => repo.write(here(file), text), {
    concurrency: 1,
    discard: true
  })
  const found = yield* scripts(exceptions)
  return render(scriptsSentence(exceptions))(found)
})

const inRepositoryAfter = (after: Tree) => inRepositoryWith({ after, exceptions: [] })

const inRepository = inRepositoryAfter({})

/** Each printed line up to its place: the stream and the file, with its line where there is one. */
const places = (report: Report) =>
  A.map(printed(report), (line) => O.getOrElse(A.head(Str.split("  ")(line)), () => line))

const refused = "err: scripts:check FAIL"

const workflow = A.join(
  [
    "name: ci",
    "on: push",
    "jobs:",
    "  build:",
    "    runs-on: ubuntu-latest",
    "    steps:",
    "      - uses: actions/github-script@v7",
    "        with:",
    "          script: |",
    "            run: not a key, the script's text",
    "      - name: Inline",
    "        run: node -e 'console.log(1)'",
    "      - name: Five lines",
    "        run: |",
    "          one",
    "          two",
    "          # a comment is not counted",
    "",
    "          three",
    "          four",
    "          five",
    "      - name: Six lines",
    "        run: |",
    "          one",
    "          two",
    "          three",
    "          four",
    "          five",
    "          six",
    "      - run: bun install --frozen-lockfile",
    ""
  ],
  "\n"
)

describe("laws scripts", () => {
  it.effect(
    "passes a tree of commands only",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "packages/x/package.json": json({ name: "x", scripts: { check: "tsrs -p tsconfig.json" } }),
          "packages/x/src/a.ts": "export const a = 1\n",
          ".github/workflows/ci.yml": "jobs:\n  a:\n    steps:\n      - run: bun run check\n"
        },
        inRepository
      )
      expect(report.failed).toBe(false)
      expect(places(report)).toEqual(["out: scripts:check OK"])
    })
  )

  it.effect(
    "holds the root's closed list: its named scripts pass, and an extra script is refused at its line, naming the decision it needs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const kept = R.fromIterableWith(KeptScript.literals, (name) => [name, "bun run beep --help"])
      const closed = yield* inTree(
        { "package.json": json({ name: "root", workspaces: ["packages/*"], scripts: kept }) },
        inRepository
      )
      expect(closed.failed).toBe(false)
      const extra = yield* inTree(
        {
          "package.json": json({
            name: "root",
            workspaces: ["packages/*"],
            scripts: { ...kept, "docs:check": "bun run beep docs check" }
          })
        },
        inRepository
      )
      expect(extra.failed).toBe(true)
      expect(places(extra)).toEqual([refused, "err: package.json:1"])
      expect(A.join(printed(extra), "\n")).toContain(
        'err: package.json:1  "docs:check": the root package.json keeps only the 18 names of its closed list'
      )
      expect(A.join(printed(extra), "\n")).toContain(
        "A new root name needs a decision of Benjamin's first, as explorations/ideal-architecture/decisions/2026-12-03-the-roots-script-list-is-closed-by-a-law.md says"
      )
      const inPackage = yield* inTree(
        { "packages/x/package.json": json({ name: "x", scripts: { "docs:check": "bun run beep docs check" } }) },
        inRepository
      )
      expect(inPackage.failed).toBe(false)
    })
  )

  it.effect(
    "refuses a script file by its name and a file in a scripts folder, each at its path",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ".gitignore": "**/test/doc-examples/\n",
          "packages/x/test/doc-examples/scripts/Example.1.ts": "export const w = 1",
          "tools/run.sh": "echo hi\n",
          "tools/a.mjs": "export {}\n",
          "tools/b.py": "print(1)\n",
          "tools/c.d.mts": "export {}\n",
          "packages/x/scripts/write.ts": "export const w = 1\n",
          "packages/x/scripts/tsconfig.json": "{}\n",
          "packages/x/src/fine.ts": "export const f = 1\n"
        },
        inRepository
      )
      expect(report.failed).toBe(true)
      expect(places(report)).toEqual([
        refused,
        "err: packages/x/scripts/tsconfig.json",
        "err: packages/x/scripts/write.ts",
        "err: tools/a.mjs",
        "err: tools/b.py",
        "err: tools/c.d.mts",
        "err: tools/run.sh"
      ])
      expect(printed(report)).toContain(
        "err: tools/run.sh  a script file: write a command: a *.command.ts on the owning CLI's bin.main.ts (apps/inventory/cli for the app, packages/tooling/tool/cli for the repository, the package's own src/bin.main.ts otherwise); see docs/standards/commands-only.md"
      )
    })
  )

  it.effect(
    "refuses a package.json line that runs a file or inline code through an interpreter, at its line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const manifest = `{
"name": "x",
"scripts": {
  "build": "vite build",
  "migrate": "node scripts-not/migrate.mjs",
  "reset": "rm -rf .state && node -e \\"1\\"",
  "eval": "bun -e 1",
  "file": "bun src/write.ts",
  "set": "ALCHEMY=1 python3 tool.py",
  "shell": "bash do.sh"
}
}
`
      const report = yield* inTree({ "packages/x/package.json": manifest }, inRepository)
      expect(places(report)).toEqual([
        refused,
        "err: packages/x/package.json:5",
        "err: packages/x/package.json:6",
        "err: packages/x/package.json:7",
        "err: packages/x/package.json:8",
        "err: packages/x/package.json:9",
        "err: packages/x/package.json:10"
      ])
      expect(A.filter(printed(report), Str.includes('"file" runs bun on src/write.ts'))).toHaveLength(1)
    })
  )

  it.effect(
    "passes the allowed package.json lines: a CLI's entry, another line, a tool's own binary",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "packages/x/package.json": json({
            name: "x",
            scripts: {
              entry: "bun x/bin.main.ts laws keys",
              root: "bun packages/tooling/tool/cli/src/bin.main.ts laws scripts",
              run: "bun run --cwd apps/inventory dev",
              named: "bun run build",
              vite: "vite build",
              setting: "BUNDLE_REPORT=1 vite build && turbo run check",
              tools: "tsrs -p tsconfig.json && oxlint --quiet src | tee lint.txt",
              install: "bun install --frozen-lockfile"
            }
          })
        },
        inRepository
      )
      expect(places(report)).toEqual(["out: scripts:check OK"])
    })
  )

  it.effect(
    "refuses a workflow's github-script step, an inline program and a run block of six lines",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree({ ".github/workflows/ci.yml": workflow }, inRepository)
      expect(places(report)).toEqual([
        refused,
        "err: .github/workflows/ci.yml:7",
        "err: .github/workflows/ci.yml:12",
        "err: .github/workflows/ci.yml:23"
      ])
      const said = printed(report)
      expect(A.some(said, Str.includes("ci.yml:7  a step that uses actions/github-script"))).toBe(true)
      expect(A.some(said, Str.includes("ci.yml:12  a run: with inline code"))).toBe(true)
      expect(A.some(said, Str.includes("ci.yml:23  a run: block of more than 5 lines"))).toBe(true)
    })
  )

  it("reads a run block of five lines as glue and one of six as a script", () => {
    expect(workflowPlaces(workflow)).toEqual([
      { line: 7, kind: "GitHubScript" },
      { line: 12, kind: "InlineEval" },
      { line: 23, kind: "LongRun" }
    ])
    expect(lineRuns("vite build && node scripts/check.mjs")).toEqual(O.some("node"))
    expect(lineRuns("bun run --cwd apps/inventory dev")).toEqual(O.none())
  })

  it.effect(
    "passes the exceptions, and refuses one that names no file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const kept = yield* inTree(
        {
          ".agents/skills/okf/scripts/validate.py": "print(1)\n",
          ".agents/skills/okf/run.sh": "echo hi\n",
          "apps/inventory/public/theme-init.js": "document.documentElement.dataset.theme = 'dark'\n"
        },
        inRepositoryWith({ after: {}, exceptions: scriptsExceptions })
      )
      expect(places(kept)).toEqual(["out: scripts:check OK"])
      const stale = yield* inTree(
        { ".agents/skills/okf/run.sh": "echo hi\n" },
        inRepositoryWith({ after: {}, exceptions: scriptsExceptions })
      )
      expect(places(stale)).toEqual([refused, "err: apps/inventory/public/theme-init.js"])
      expect(stale.failed).toBe(true)
    })
  )

  describe("no ledger", () => {
    const manifest = (lines: R.ReadonlyRecord<string, string>) => json({ name: "x", scripts: lines })
    // A ledger as the law kept one until it was emptied: the root's part and a package's.
    const leftOver: Tree = {
      "ledgers/scripts.json": json({ "tools/old.sh": 1 }),
      "packages/x/ledgers/scripts.json": json({ "packages/x/package.json": 1 }),
      "packages/x/package.json": manifest({ a: "node a.mjs", b: "vite build" }),
      "tools/old.sh": "echo old\n"
    }

    it.effect(
      "refuses every place, the files a ledger left behind would have listed too",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(leftOver, inRepository)
        expect(report.failed).toBe(true)
        expect(places(report)).toEqual([refused, "err: packages/x/package.json:1", "err: tools/old.sh"])
        expect(A.some(printed(report), Str.includes("ledgers/scripts.json"))).toBe(false)
      })
    )

    it.effect(
      "refuses a new file at its first place",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree({}, inRepositoryAfter({ "tools/new.mjs": "export {}\n" }))
        expect(places(report)).toEqual([refused, "err: tools/new.mjs"])
      })
    )
  })
})

describe("laws scripts-hook", () => {
  /** What the hook says for a Write of `file` (from the root) in a fresh checkout. */
  const hookFor = Effect.fn("hookFor")(function* (
    file: string
  ): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
    const repo = yield* Repo
    yield* repo.run("git", ["init", "-q"])
    const stdin = json({ tool_name: "Write", tool_input: { file_path: repo.join(repo.root, file), content: "" } })
    const found = yield* scriptsHook({ stdin, exceptions: scriptsExceptions })
    return printed(render(scriptsSentence(scriptsExceptions))(found))
  })

  it.effect(
    "refuses a new .mjs file before it exists, in a folder not made yet",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree({}, hookFor("apps/inventory/tools/foo.mjs"))
      expect(said).toEqual([
        "err: scripts:check  apps/inventory/tools/foo.mjs would be a script file: write a command: a *.command.ts on the owning CLI's bin.main.ts (apps/inventory/cli for the app, packages/tooling/tool/cli for the repository, the package's own src/bin.main.ts otherwise); see docs/standards/commands-only.md. If it must stay a script, ask Benjamin; an agent adds no exception"
      ])
    })
  )

  it.effect(
    "refuses a file a ledger left behind still names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree({ "ledgers/scripts.json": json({ "tools/listed.sh": 1 }) }, hookFor("tools/listed.sh"))
      expect(A.map(said, (line) => O.getOrElse(A.head(Str.split(" would be")(line)), () => line))).toEqual([
        "err: scripts:check  tools/listed.sh"
      ])
    })
  )

  it.effect(
    "says nothing for a .ts file, an exception, an ignored file or a payload it cannot read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const ts = yield* inTree({}, hookFor("apps/inventory/src/foo.ts"))
      const skill = yield* inTree({}, hookFor(".agents/skills/okf/run.sh"))
      const ignored = yield* inTree({ ".gitignore": ".scratch/\n" }, hookFor(".scratch/try.mjs"))
      const unread = yield* inTree({}, scriptsHook({ stdin: "not json", exceptions: scriptsExceptions }))
      expect([ts, skill, ignored, unread]).toEqual([[], [], [], []])
    })
  )

  it("ends the process with exit code 2 when it refuses", () => {
    expect(Runtime.getErrorExitCode(HookRefused.make({}))).toBe(2)
  })

  /**
   * The hook's program on a Write of `file` (from the root), its payload on standard input: how it ended, and the
   * lines the rule renders for the same payload, which are what it should print.
   */
  const mainFor = Effect.fn("mainFor")(function* (
    file: string
  ): Effect.fn.Return<
    { readonly result: Result.Result<void, HookRefused>; readonly rendered: ReadonlyArray<string> },
    RepoError,
    Repo
  > {
    const repo = yield* Repo
    yield* repo.run("git", ["init", "-q"])
    const stdin = json({ tool_name: "Write", tool_input: { file_path: repo.join(repo.root, file), content: "" } })
    const stdio = Stdio.make({
      args: Effect.succeed([]),
      stdin: Stream.make(new TextEncoder().encode(stdin)),
      stdout: () => Sink.drain,
      stderr: () => Sink.drain
    })
    const result = yield* scriptsHookMain(scriptsExceptions).pipe(
      Effect.provideService(Stdio.Stdio, stdio),
      Effect.result
    )
    const found = yield* scriptsHook({ stdin, exceptions: scriptsExceptions })
    const rendered = A.map(render(scriptsSentence(scriptsExceptions))(found).lines, (line) => line.text)
    return { result, rendered }
  })

  // What Claude Code shows the agent is what the program printed on standard error before it failed.
  it.effect(
    "prints the refusal on standard error and fails with HookRefused, as Claude Code reads it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { result, rendered } = yield* inTree({}, mainFor("tools/new.mjs"))
      assertFailure(result, HookRefused.make({}))
      const [logs, errors] = yield* consoleLines
      expect(rendered).toHaveLength(1)
      expect(String(rendered[0])).toMatch(/^scripts:check {2}tools\/new\.mjs would be a script file/)
      expect([logs, errors]).toEqual([[], rendered])
    })
  )

  it.effect(
    "prints nothing and passes for a .ts file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { result } = yield* inTree({}, mainFor("tools/new.ts"))
      assertSuccess(result, undefined)
      const [logs, errors] = yield* consoleLines
      expect([logs, errors]).toEqual([[], []])
    })
  )
})
