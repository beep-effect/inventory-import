/**
 * `docs check` run whole, through the command line (goals/documents-graph, step 3, as the step-2 reviewers asked): on
 * a fixture tree that passes every part, then with one document the corpus part refuses and one the OKF part refuses,
 * so a `docs check` that dropped either part, or ran it on a corpus it did not read, would fail a case here.
 *
 * The parts before them are satisfied by the tree as it is, not stubbed: no `frozen.json`, so no log is pinned; no
 * plan; a `docs/laws.md` with no list; `docs/commands.md` written by `docs commands --write` from the same help the
 * check reads (it is a document of the corpus too, with its own frontmatter). Only the two forwarded CLIs' `help-tree` answer is a stand-in, since their packages are not in the tree.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"

import { HelpTree } from "@beep/cli-help/HelpTree"
import { helpTreeOf } from "@beep/cli-help/Walk"

import type { RepoError } from "../src/Cli.errors.ts"
import { example } from "../src/Door.data.ts"
import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { docsCommand } from "../src/commands/Docs/Docs.command.ts"
import { consoleMark, linesSince } from "./support/console.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, onMain, repoRunLayer } from "./support/tree.ts"

/** The root the `docs` group hangs under here: the group alone, described, with an example. */
const root: Command.Command.Any = Command.make("beep").pipe(
  Command.withDescription("The repository's commands"),
  example({ words: "--help", does: "Lists the commands" }),
  Command.withSubcommands([docsCommand(() => root)])
)

const beep = Command.runWith(root, { version: "0.0.0" })

/** A forwarded CLI's help, whole: one root, described, with an example. */
const forwardedHelp = (name: string): string =>
  S.encodeSync(S.fromJsonString(HelpTree))(
    helpTreeOf({
      root: Command.make(name).pipe(
        Command.withDescription(`The ${name} CLI`),
        example({ words: "--help", does: "Lists its commands" })
      ),
      door: `bun run beep ${name}`
    })
  )

/** A tree every part of `docs check` passes. */
const passing: Tree = {
  "package.json": json({ name: "root", workspaces: ["packages/*"], scripts: {} }),
  "turbo.json": json({ tasks: {} }),
  "packages/tooling/tool/cli/package.json": json({ name: "@beep/repo-cli", scripts: {} }),
  "apps/inventory/package.json": json({ name: "inventory", scripts: {} }),
  "apps/model/package.json": json({ name: "model", scripts: {} }),
  "docs/index.md": '---\nokf_version: "0.3"\n---\n\n# Pages\n\n* [A](a.md) - a page\n',
  "docs/laws.md": "---\ntype: Guide\n---\n\n# Laws\n\nNone listed.\n",
  "docs/a.md": "---\ntype: Note\n---\n\nSee [the laws](laws.md).\n",
  "decisions/2026-12-03-a.md": "---\ntype: Decision\ntitle: A\ndate: 2026-12-03\nstate: answered\n---\n\nA.\n"
}

/** `docs commands --write`, then `docs check` after `then` wrote its files: how the check ended and what it printed. */
const run = (then: Tree) =>
  inTree(
    passing,
    Effect.gen(function* () {
      yield* onMain()
      const repo = yield* Repo
      // The two forwarded CLIs answer with their help; every other process runs.
      const runner = yield* Layer.build(
        repoRunLayer((command, args, options) =>
          A.contains(args, "help-tree")
            ? Effect.succeed(
                toolAnswer({
                  bytes: new Uint8Array(),
                  stdout: forwardedHelp(Str.includes("ontology")(options?.cwd ?? "") ? "ontology" : "app"),
                  stderr: "",
                  code: 0
                })
              )
            : repo.run(command, args, options)
        )
      )
      const cli = (words: ReadonlyArray<string>) => beep(words).pipe(Effect.provideContext(runner), Effect.result)
      const written = yield* cli(["docs", "commands", "--write"])
      expect(Result.isSuccess(written)).toBe(true)
      yield* Effect.forEach(Object.entries(then), ([file, text]) => repo.write(repo.join(repo.root, file), text), {
        discard: true
      })
      const mark = yield* consoleMark
      const ended = yield* cli(["docs", "check"])
      const [outs, errs] = yield* linesSince(mark)
      return { passed: Result.isSuccess(ended), out: A.map(outs, String), err: A.map(errs, String) }
    })
  )

describe("docs check, whole", () => {
  it.effect(
    "passes a tree every part holds, each part saying so, the corpus and OKF last",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { passed, out, err } = yield* run({})
      expect(err).toEqual([])
      expect(passed).toBe(true)
      expect(A.takeRight(out, 3)).toEqual([
        "docs:check OK  the frontmatter of 5 documents is a YAML mapping or absent, and their 2 links into the repository each name a path that is there",
        "docs:check  note: decisions/ has no index.md at the root declaring okf_version, which OKF 0.3 asks of each bundle (a SHOULD, §8.1); not refused",
        "docs:check OK  5 documents held to OKF 0.3: 4 in docs/, 1 in decisions/; 1 of them an index.md or a log.md, held to the format's rule for one"
      ])
    })
  )

  it.effect(
    "refuses a link to nothing through its corpus part",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { passed, err } = yield* run({ "docs/b.md": "---\ntype: Note\n---\n\nSee [gone](gone.md).\n" })
      expect(passed).toBe(false)
      expect(A.map(err, (line) => A.headNonEmpty(Str.split("\n")(line)))).toEqual([
        "docs:check FAIL  docs/b.md:5 links to gone.md, where git holds nothing (a file it ignores is nothing, as on CI). Point"
      ])
    })
  )

  it.effect(
    "refuses a document with no type through its OKF part, once the corpus part has passed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { passed, out, err } = yield* run({ "goals/g/SPEC.md": "---\ntitle: A goal\n---\n" })
      expect(passed).toBe(false)
      expect(A.some(out, Str.startsWith("docs:check OK  the frontmatter of 6 documents"))).toBe(true)
      expect(A.map(err, (line) => A.headNonEmpty(Str.split("\n")(line)))).toEqual([
        "docs:check FAIL  goals/g/SPEC.md:1 has no `type`. Every document's frontmatter names its kind in words,"
      ])
    })
  )
})
