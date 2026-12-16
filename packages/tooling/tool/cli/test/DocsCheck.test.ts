/**
 * `docs check` run whole, through the command line, as `beep docs check` runs: on a fixture tree that passes every
 * part, then with one document the corpus part refuses, one the OKF part refuses and two the types part refuses, so a
 * `docs check` that dropped any of the three, or ran it on a corpus it did not read, would fail a case here.
 *
 * The parts before them are satisfied by the tree as it is, not stubbed: no frozen logs listed, so no log is pinned; no
 * plan; a laws page with no list; a standard whose one rule ends with its `Check:` line; each kind's file to copy
 * written empty; and the commands page and the map page written by their own `--write` from the same tree the check
 * reads (each a document of the corpus too, with its own frontmatter), beside the two READMEs the map page links to
 * and the links from the commands page, with each folder's root `index.md`.
 * Only the forwarded CLIs' `help-tree` answer is a stand-in, since their packages are not in the tree. Each part
 * before the corpus is seen to say it held, so a `docs check` that dropped any part would fail here too.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import * as Layer from "effect/Layer"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"

import { stringify } from "yaml"

import { HelpTree } from "@beep/cli-help/HelpTree"
import { helpTreeOf } from "@beep/cli-help/Walk"

import { example } from "../src/Door.data.ts"
import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { docsCommand } from "../src/commands/Docs/Docs.command.ts"
import { glossaryPage } from "../src/commands/Docs/Glossary.rules.ts"
import { forwardTargets } from "../src/commands/Forward/Forward.data.ts"
import { kindGuides } from "../src/commands/Laws/KindGuides.data.ts"
import { lawsCommand } from "../src/commands/Laws/Laws.command.ts"
import { consoleMark, linesSince } from "./support/console.ts"
import { githubFixtureLayer, sessionFixtureLayer } from "./support/pr.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, onMain, repoRunLayer } from "./support/tree.ts"

/** The root the `docs` group hangs under here: the group and the laws, whose names the map page reads. */
const root = Command.make("beep").pipe(
  Command.withDescription("The repository's commands"),
  example({ words: "--help", does: "Lists the commands" }),
  Command.withSubcommands([docsCommand(() => tree), lawsCommand])
)

/** The tree as the `docs` group reads it when one of its commands runs. */
const tree: Command.Command.Any = root

const beep = Command.runWith(root, { version: "0.0.0" })

/** A forwarded CLI's help, whole, as its `help-tree` prints it: one root, described, with an example. */
const forwardedHelp = (name: string) =>
  HelpTree.FromJson.encodeEffect(
    helpTreeOf({
      root: Command.make(name).pipe(
        Command.withDescription(`The ${name} CLI`),
        example({ words: "--help", does: "Lists its commands" })
      ),
      door: `bun run beep ${name}`
    })
  )

/** Each kind's file to copy, written empty: the map part asks only that it is there and of its kind. */
const copies: Tree = R.fromEntries(
  A.map(
    A.filterMap(
      R.values(kindGuides),
      Filter.fromPredicateOption((guide) => guide.copy)
    ),
    (file) => [file, ""] as const
  )
)

/** A tree every part of `docs check` passes. */
const passing: Tree = {
  "README.md":
    "# Inventory\n\nReview an import.\n\n![Review](review.svg)\n\n## Run it\n\nOpen the site.\n\n## Find your workspace\n\nSee the manifest.\n\n## Verify a change\n\nRun `bun run docs:check`.\n\n## Help and security\n\nContact support.\n",
  "review.svg": "<svg/>",
  "docs/glossary.md": glossaryPage([]),
  ...copies,
  "package.json": json({
    name: "root",
    workspaces: ["packages/*"],
    scripts: { "docs:check": "bun run beep docs check" }
  }),
  "turbo.json": json({ tasks: {} }),
  "packages/tooling/tool/cli/package.json": json({ name: "@beep/repo-cli", scripts: {} }),
  "apps/inventory/package.json": json({ name: "inventory", scripts: {} }),
  "apps/model/package.json": json({ name: "model", scripts: {} }),
  "docs/index.md": '---\nokf_version: "0.3"\n---\n\n# Pages\n\n* [A](a.md) - a page\n',
  "docs/laws.md": "---\ntype: Standard\ntitle: Laws\ndescription: The laws.\n---\n\n# Laws\n\nNone listed.\n",
  "CLAUDE.md": "# How we work\n",
  "docs/local-development.md":
    "---\ntype: Guide\ntitle: Local development\ndescription: Run a checkout locally.\n---\n\n# Local development\n",
  "docs/releasing.md": "---\ntype: Guide\ntitle: Releasing\ndescription: How to release.\n---\n\n# Releasing\n",
  "docs/turbo-cache.md":
    "---\ntype: Guide\ntitle: Turbo cache\ndescription: The machine's cache.\n---\n\n# Turbo cache\n",
  "docs/a.md": "---\ntype: Note\ntitle: A\ndescription: A note.\n---\n\nSee [the laws](laws.md).\n",
  "docs/reference.md":
    "---\ntype: Reference\ntitle: R\ndescription: A reference.\n---\n\nThe commit to read the map at.\n",
  "docs/standards/index.md": "# Standards\n\n* [S](s.md) - a standard\n",
  "docs/standards/s.md":
    "---\ntype: Standard\ntitle: S\ndescription: One rule.\nreach: own\n---\n\n## SR-1. One\n\nWords.\n\nCheck: `bun run docs:check`\n",
  "goals/index.md": '---\nokf_version: "0.3"\n---\n\n# Goals\n\n* [Goals](README.md) - how a goal is laid out\n',
  "goals/README.md":
    "---\ntype: Index\ntitle: Goals\ndescription: The goals.\n---\n\nThe goals: `status` (`active`, `done` or `dropped`).\n",
  "explorations/index.md":
    '---\nokf_version: "0.3"\n---\n\n# Explorations\n\n* [Explorations](README.md) - how an exploration is laid out\n',
  "explorations/README.md":
    "---\ntype: Index\ntitle: Explorations\ndescription: The explorations.\n---\n\nThe explorations: `status` (`active`, `parked`, `graduated` or\n`dropped`), `stage` (`capture`, `research`, `shape` or `graduated`).\n",
  "goals/g/SPEC.md": "---\ntype: Goal\ntitle: G\ndescription: A goal.\nstatus: active\nfrom: explorations/e\n---\n",
  "explorations/e/README.md":
    "---\ntype: Exploration\ntitle: E\ndescription: A question.\nstatus: active\nstage: capture\nnext: Ask it.\n---\n",
  "decisions/index.md": '---\nokf_version: "0.3"\n---\n\n# Decisions\n\nOne file a decision.\n',
  "decisions/2026-12-03-a.md": "---\ntype: Decision\ntitle: A\ndate: 2026-12-03\nstate: answered\n---\n\nA.\n"
}

/**
 * `docs commands --write` and `docs map --write`, then `docs check` after `then` wrote its files: whether the check
 * passed and what it printed.
 */
const runCommand =
  (request: string | ReadonlyArray<string> | { readonly command: string; readonly writeGlossary: true }) =>
  (
    then: R.ReadonlyRecord<string, string | ((page: string) => string)>,
    base: Tree = R.empty<string, string>(),
    unread: ReadonlyArray<string> = []
  ) =>
    inTree(
      { ...passing, ...base },
      Effect.gen(function* () {
        yield* onMain()
        const repo = yield* Repo
        const helpEntries = yield* Effect.forEach(
          R.toEntries(forwardTargets),
          ([name, target]) =>
            Effect.map(forwardedHelp(name), (help) => [repo.join(repo.root, target.folder), help] as const),
          { concurrency: 1 }
        )
        const helpByFolder = R.fromEntries(helpEntries)
        const runner = yield* Layer.build(
          repoRunLayer((command, args, options) =>
            A.contains(args, "help-tree")
              ? Effect.succeed(
                  toolAnswer({
                    bytes: new Uint8Array(),
                    stdout: helpByFolder[options?.cwd ?? ""] ?? "",
                    stderr: "",
                    code: 0
                  })
                )
              : repo.run(command, args, options)
          )
        )
        const prFixtures = yield* githubFixtureLayer.pipe(Layer.merge(sessionFixtureLayer), Layer.build)
        const cli = (words: ReadonlyArray<string>) =>
          beep(words).pipe(Effect.provideContext(runner), Effect.provideContext(prFixtures))
        yield* cli(["docs", "commands", "--write"])
        yield* cli(["docs", "map", "--write"])
        yield* Effect.forEach(
          R.toEntries(then),
          ([file, change]) => {
            const path = repo.join(repo.root, file)
            return typeof change === "string"
              ? repo.write(path, change)
              : repo.text(path).pipe(
                  Effect.map(change),
                  Effect.flatMap((text) => repo.write(path, text))
                )
          },
          { concurrency: 1, discard: true }
        )
        const fs = yield* FileSystem.FileSystem
        yield* Effect.forEach(unread, (path) => fs.symlink("missing-file", repo.join(repo.root, path)), {
          concurrency: 1,
          discard: true
        })
        const writeGlossary = typeof request !== "string" && "writeGlossary" in request
        const command = writeGlossary ? request.command : request
        if (writeGlossary) yield* cli(["docs", "glossary", "--write"])
        const glossary = writeGlossary ? yield* repo.text(repo.join(repo.root, "docs/glossary.md")) : ""
        const mark = yield* consoleMark
        const result = yield* Effect.result(cli(["docs", ...(typeof command === "string" ? [command] : command)]))
        const passed = Result.isSuccess(result)
        const failure = Result.isFailure(result) ? String(result.failure) : ""
        const [outs, errs] = yield* linesSince(mark)
        return { passed, failure, glossary, out: A.map(outs, String), err: A.map(errs, String) }
      })
    )

const runCommandOn =
  (initial: Tree) => (command: string) => (then: R.ReadonlyRecord<string, string | ((page: string) => string)>) =>
    runCommand(command)(then, initial)
const run = runCommand("check")

/** What a run can fail with: a schema's, the repository's or the command line's. */
type RunError = Effect.Error<ReturnType<typeof run>>

/** Each line's first line: a refusal's sentence goes on below it. */
const firstLines = (lines: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.map(lines, (line) => A.headNonEmpty(Str.split("\n")(line)))

describe("docs check, whole", () => {
  it.effect("rejects a stale root guide through the public check", () =>
    Effect.map(run({ "README.md": Str.replace("## Find your workspace", "## Packages") }), ({ passed, err }) => {
      expect(passed).toBe(false)
      expect(A.join(err, "\n")).toContain("README.md: include ## Find your workspace")
    })
  )

  it.effect("rejects an edited generated glossary through the public check", () =>
    Effect.map(run({ "docs/glossary.md": (page) => page + "Extra.\n" }), ({ passed, err }) => {
      expect(passed).toBe(false)
      expect(A.join(err, "\n")).toContain("docs/glossary.md is stale")
    })
  )

  it.effect(
    "renders a vocabulary definition and refuses an unknown name or a second definition",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunError> {
      const path = "docs/terms/sample.md"
      const term = (fields: string) => "---\ntype: Term\ntitle: Sample\nsection: Fixture\n" + fields + "---\n"
      const ontology = {
        "packages/ontology/src/bin.main.ts":
          'console.log(JSON.stringify({ Member: "Definition from the fixture vocabulary." }))'
      }
      const good = yield* runCommand({ command: "check", writeGlossary: true })(
        R.set(ontology, path, term("vocabulary: Member\n"))
      )
      expect(good.passed).toBe(true)
      expect(good.glossary).toContain("**[Sample](terms/sample.md)**: Definition from the fixture vocabulary.")
      const unknown = yield* run(R.set(ontology, path, term("vocabulary: member\n")))
      expect(unknown.passed).toBe(false)
      expect(unknown.failure).toContain(path + " names unknown vocabulary entry member")
      const duplicate = yield* run(
        R.set(ontology, path, term("description: Another definition.\nvocabulary: Member\n"))
      )
      expect(duplicate.passed).toBe(false)
      expect(A.join(duplicate.err, "\n")).toContain(
        path + ":6 must carry exactly one of `description` and `vocabulary`"
      )
    })
  )

  it.effect(
    "passes a tree every part holds, each part saying so, the corpus, OKF and the types last",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunError> {
      const { passed, out, err } = yield* run({})
      expect(err).toEqual([])
      expect(passed).toBe(true)
      const said = [
        "docs:check OK  0 frozen logs are as they were frozen; 1 decision files are named, no two alike, and say their state",
        "docs:check OK  the 0 decisions main holds as answered that this branch changes keep their words and values",
        "docs:check OK  the 0 decisions main does not hold yet carry the who-chose fields",
        "docs:check OK  the 0 status cells of 0 plans are each one word",
        "docs:check OK  the plans were not compared with main",
        "docs:check OK  docs/commands.md is what the CLIs' help",
        "docs:check OK  the help of 5 CLIs is whole",
        "docs:check OK  docs/glossary.md is current, 0 terms",
        "docs:check OK  docs/map.md is what the kinds",
        "docs:check OK  the 0 items of docs/laws.md's 0 lists",
        "docs:check OK  the 1 numbered rules of 1 standards"
      ]
      expect(
        A.zipWith(A.take(out, said.length), said, (line, start) => (Str.startsWith(start)(line) ? start : line))
      ).toEqual(said)
      const report = [
        "docs:check OK  the frontmatter of 20 documents is a YAML mapping or absent, and their 73 links into the repository each name a path that is there",
        "docs:check OK  20 documents held to OKF 0.3: 12 in docs/, 3 in goals/, 3 in explorations/, 2 in decisions/; 5 of them an index.md or a log.md, held to the format's rule for one",
        "field links  from: 1 value, 1 resolved",
        "field links  about: 0 values, 0 resolved",
        "field links  carriedFrom: 0 values, 0 resolved",
        "field links  supersedes: 0 values, 0 resolved",
        "field links  superseded_by: 0 values, 0 resolved",
        "field links  confirms: 0 values, 0 resolved",
        "field links  broader: 0 values, 0 resolved",
        "field links  decides: 0 values, 0 resolved",
        "field links  terms: 0 values, 0 resolved",
        "question  decides-targets: Every decides target exists and has an allowed kind (0 rows)",
        "question  active-goal-superseded: No active goal rests on a superseded decision (0 rows)",
        "docs:check OK  15 documents held to the schema of their type: 1 Decision, 0 History, 3 Reference, 0 Research, 0 Plan, 1 Goal, 2 Standard, 0 Brief, 1 Exploration, 0 Capture, 0 Decisions, 2 Index, 3 Guide, 1 Note, 1 Glossary, 0 Term"
      ]
      expect(A.takeRight(out, report.length)).toEqual(report)
    })
  )

  it.effect(
    "lists packet goals with current status and refuses hand-written inverse fields and tables",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunError> {
      const listed = yield* runCommand(["links", "explorations/e"])({})
      expect(listed.passed).toBe(true)
      expect(listed.out).toEqual(["goals/g/SPEC.md  active"])
      const incomplete = yield* runCommand(["links", "explorations/e"])({ "docs/broken.md": "---\ntype: [\n---\n" })
      expect(incomplete.passed).toBe(false)
      expect(A.join(incomplete.err, "\n")).toContain("docs/broken.md:")
      const missing = yield* runCommand(["links", "explorations/missing"])({})
      expect(missing.passed).toBe(false)
      const field = yield* run({
        "explorations/e/README.md": Str.replace("next: Ask it.", "next: Ask it.\ngoals: [g]")
      })
      expect(field.passed).toBe(false)
      expect(A.join(field.err, "\n")).toContain("the key `goals`")
      const table = yield* run({
        "explorations/e/README.md": (page) => page + "\n## Goals\n\nGoal | Status\n--- | ---\ng | active\n"
      })
      expect(table.passed).toBe(false)
      expect(A.join(table.err, "\n")).toContain("hand-written goals table")
    })
  )

  it.effect(
    "prints a packet by ownership, typed decisions and whole frozen logs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunError> {
      const decision = (target: string) =>
        "---\ntype: Decision\ntitle: Choice\ndate: 2026-12-03\nstate: answered\n" + target + "---\n"
      const extra = {
        "goals/g/SPEC.md": (text: string) =>
          text +
          "[log](../../DECISIONS.md#part)\n[log again](../../DECISIONS.md#another)\n[example](../../docs/sample/DECISIONS.md)\n",
        "goals/g/PLAN.md":
          "---\ntype: Plan\ntitle: Plan\ndescription: Steps.\n---\n| # | Status |\n| --- | --- |\n| 7 | todo |\n",
        "goals/g/history/a.md": "---\ntype: History\ntitle: A\ndescription: Built.\n---\n",
        "goals/g/decisions/local.md": decision(""),
        "DECISIONS.md": "Frozen rulings.\n",
        "packages/tooling/tool/cli/src/commands/Decisions/frozen.json": json({ "DECISIONS.md": "fixture" }),
        "docs/sample/DECISIONS.md": "---\ntype: Note\ntitle: Example\ndescription: A sample.\n---\n",
        "decisions/2026-12-03-g.md": decision("decides: goals/g\n"),
        "decisions/2026-12-03-other.md": decision("decides: explorations/e\n"),
        "explorations/e/decisions/2026-12-03-step.md": decision('decides: "goals/g#7"\n'),
        "decisions/2026-12-03-mention.md": decision("") + "[See goal](../goals/g/SPEC.md)\n"
      }
      const result = yield* runCommand(["packet", "goals/g"])(extra)
      expect(result.passed).toBe(true)
      expect(result.out).toEqual([
        "DECISIONS.md",
        "decisions/2026-12-03-g.md",
        "explorations/e/decisions/2026-12-03-step.md",
        "goals/g/PLAN.md",
        "goals/g/SPEC.md",
        "goals/g/decisions/local.md",
        "goals/g/history/a.md"
      ])
      const graph = yield* runCommand("graph")(extra)
      expect(graph.out).toContain("field links  decides: 3 values, 3 resolved")
      expect(graph.out).toContain("    decisions/2026-12-03-mention.md cites goals/g")
      expect(graph.out).not.toContain("    decisions/2026-12-03-g.md cites goals/g")
      const absent = yield* runCommand(["packet", "goals/absent"])(extra)
      expect(absent.passed).toBe(false)
      expect(absent.err).toContain("docs packet: goals/absent is not an existing goal identifier; use goals/<slug>")
    })
  )

  it.effect(
    "refuses to print a partial goal packet when an own file or a potential external decision is unreadable",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunError> {
      const result = yield* runCommand(["packet", "goals/g"])({}, {}, ["goals/g/missing.md", "decisions/unreadable.md"])
      expect(result.passed).toBe(false)
      expect(result.out).toEqual([])
      for (const path of ["goals/g/missing.md", "decisions/unreadable.md"])
        expect(A.some(result.err, Str.includes("docs packet incomplete: " + path + ":"))).toBe(true)
    })
  )

  it.effect(
    "reports a cited pinned log that is tracked but unreadable",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunError> {
      const pin = "explorations/e/DECISIONS.md"
      const result = yield* runCommand(["packet", "goals/g"])(
        {
          "goals/g/SPEC.md": (text) => text + "[log](../../explorations/e/DECISIONS.md)\n",
          "packages/tooling/tool/cli/src/commands/Decisions/frozen.json": json(R.singleton(pin, "fixture"))
        },
        {},
        [pin]
      )
      expect(result.out).toEqual([])
      expect(result.passed).toBe(false)
      expect(A.some(result.err, Str.includes(pin))).toBe(true)
    })
  )

  it.effect(
    "places a decision in its own packet once and distinguishes an explicit step",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunError> {
      const decision = (target: string) =>
        "---\ntype: Decision\ntitle: Own\ndate: 2026-12-03\nstate: answered\ndecides: " + target + "\n---\n"
      const reading = yield* runCommand("graph")({
        "goals/g/PLAN.md":
          "---\ntype: Plan\ntitle: Plan\ndescription: Steps.\n---\n| # | Status |\n| --- | --- |\n| 7 | done |\n",
        "goals/g/decisions/goal.md": decision("goals/g"),
        "goals/g/decisions/step.md": decision("goals/g#7"),
        "explorations/e/decisions/packet.md": decision("explorations/e")
      })
      expect(reading.out).toContain(
        "question  decides-targets: Every decides target exists and has an allowed kind (2 rows)"
      )
      expect(reading.out).toContain(
        "    goals/g/decisions/goal.md:6  decides: goals/g — its folder already places this decision in that packet"
      )
      expect(reading.out).toContain(
        "    explorations/e/decisions/packet.md:6  decides: explorations/e — its folder already places this decision in that packet"
      )
    })
  )

  it.effect(
    "refuses a packet whose external decision cannot be parsed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunError> {
      const result = yield* runCommand(["packet", "goals/g"])({
        "decisions/2026-12-03-a.md": "---\ntype: Decision\ndecides: [\n---\n"
      })
      expect(result.passed).toBe(false)
      expect(result.out).toEqual([])
      expect(result.err).toEqual(["docs packet incomplete: decisions/2026-12-03-a.md: cannot read decision metadata"])
    })
  )

  it.effect(
    "refuses missing, wrong-kind and multiple decides targets",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunError> {
      for (const [value, reason] of [
        ["goals/absent", "no such goal"],
        ["decisions/2026-12-03-a", "names a Decision"],
        ["[goals/g]", "expected one text identifier"]
      ] as const) {
        const result = yield* run({
          "decisions/2026-12-03-a.md": Str.replace("state: answered", "state: answered\ndecides: " + value)
        })
        expect(result.passed).toBe(false)
        expect(
          A.some(
            result.err,
            (line) =>
              Str.includes("decisions/2026-12-03-a.md:6")(line) &&
              Str.includes(reason)(line) &&
              Str.includes("takes Goal or Step or Exploration")(line)
          )
        ).toBe(true)
      }
    })
  )

  it.effect(
    "refuses a superseded decision supporting an active goal, and leaves a done goal or a history citation out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunError> {
      const old = "decisions/2026-12-03-a.md"
      const cite = "\n[old](../../" + old + ")\n"
      const base = {
        [old]:
          "---\ntype: Decision\ntitle: Old\ndate: 2026-12-03\nstate: superseded\ndecides: goals/g\nsuperseded_by: [decisions/2026-12-03-b]\n---\n",
        "decisions/2026-12-03-b.md":
          "---\ntype: Decision\ntitle: New\ndate: 2026-12-03\nstate: answered\nsupersedes: [decisions/2026-12-03-a]\n---\n",
        "goals/g/history/old.md":
          "---\ntype: History\ntitle: Old\ndescription: An old decision.\n---\n[old](../../../" + old + ")\n"
      }
      const active = yield* run(
        {
          "goals/g/SPEC.md": (text) => text + cite,
          "goals/g/PLAN.md": "---\ntype: Plan\ntitle: Steps\ndescription: A plan.\n---\n" + cite
        },
        base
      )
      expect(active.passed).toBe(false)
      expect(active.err).toContain("    goals/g/SPEC.md:9 cites superseded decision " + old)
      expect(active.err).toContain("    goals/g/PLAN.md:7 cites superseded decision " + old)
      const successor = yield* run(
        { "goals/g/SPEC.md": (text) => text + "\n[successor](../../decisions/2026-12-03-b.md)\n" },
        base
      )
      expect(successor.err).toEqual([])
      expect(successor.passed).toBe(true)
      const localOld = "goals/g/decisions/2026-12-03-local-predecessor.md"
      const localNew = "goals/g/decisions/2026-12-03-local-successor.md"
      const archived = yield* run(
        { "goals/g/SPEC.md": (text) => text + "\n[successor](decisions/2026-12-03-local-successor.md)\n" },
        {
          [localOld]:
            "---\ntype: Decision\ntitle: Old\ndate: 2026-12-03\nstate: superseded\nsuperseded_by: [goals/g/decisions/2026-12-03-local-successor]\n---\n",
          [localNew]:
            "---\ntype: Decision\ntitle: New\ndate: 2026-12-03\nstate: answered\nsupersedes: [goals/g/decisions/2026-12-03-local-predecessor]\n---\n"
        }
      )
      expect(archived.err).toEqual([])
      expect(archived.passed).toBe(true)

      expect(
        A.some(active.err, (line) => Str.includes("history/old.md")(line) && Str.includes("cites superseded")(line))
      ).toBe(false)
      const done = yield* run(
        {
          "goals/g/SPEC.md": (text: string) => Str.replace("status: active", "status: done")(text) + cite
        },
        base
      )
      expect(done.err).toEqual([])
      expect(done.passed).toBe(true)
      expect(done.out).toContain(
        "question  active-goal-superseded: No active goal rests on a superseded decision (0 rows)"
      )
    })
  )

  it.effect(
    "reports each written list entry through both document commands",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunError> {
      const fixture = {
        "decisions/2026-12-03-a.md": Str.replace(
          "state: answered",
          "state: answered\nsupersedes:\n  - decisions/2026-12-03-b#one clause\n  - decisions/gone\nsuperseded_by:\n  - decisions/absent\nconfirms:\n  - 'decisions/2026-12-03-b'\n  - 'decisions/absent'\n  - 'decisions/2026-12-03-b#one'"
        ),
        "decisions/2026-12-03-b.md": "---\ntype: Decision\ntitle: B\ndate: 2026-12-03\nstate: answered\n---\n",
        "explorations/merge-conflicts/decisions/2026-11-29-no-law-registry.md":
          "---\ntype: Decision\ntitle: Registry\ndate: 2026-11-29\nstate: answered\nsupersedes: The registry clause of 2026-11-29-tiers-in-the-cli-rest-sorted.md\n---\n"
      }
      for (const command of ["graph", "check"]) {
        const { passed, out, err } = yield* runCommand(command)(fixture)
        expect(passed).toBe(command === "graph")
        for (const count of [
          "supersedes: 3 values, 1 resolved",
          "superseded_by: 1 value, 0 resolved",
          "confirms: 3 values, 1 resolved"
        ])
          expect(out).toContain("field links  " + count)
        expect(out).toContain(
          "explorations/merge-conflicts/decisions/2026-11-29-no-law-registry.md:6  supersedes: The registry clause of 2026-11-29-tiers-in-the-cli-rest-sorted.md — frozen prose predates decision identifiers; takes Decision"
        )
        const findings = command === "graph" ? out : err
        for (const finding of [
          "decisions/2026-12-03-a.md:8  supersedes: decisions/gone — no such decision at decisions/gone.md; takes Decision",
          "decisions/2026-12-03-a.md:10  superseded_by: decisions/absent — no such decision at decisions/absent.md; takes Decision",
          ...(command === "graph"
            ? [
                "decisions/2026-12-03-a.md:13  confirms: decisions/absent — no such decision at decisions/absent.md; takes Decision",
                "decisions/2026-12-03-a.md:14  confirms: decisions/2026-12-03-b#one — expected a list of whole decision identifiers; takes Decision"
              ]
            : [])
        ])
          expect(findings).toContain(finding)
      }
    })
  )

  it.effect(
    "admits only the inherited origin while another change to its document is checked",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunError> {
      const path = "docs/old-note.md"
      const old = "---\ntype: Note\ntitle: Old\ndescription: A note.\nfrom: explorations/e\n---\n"
      const history = "---\ntype: History\ntitle: Origin migration\ndescription: Origin migration.\n---\n"
      const pending = "goals/documents-graph/history/2026-12-03-step-6-origin-command.md"
      const closed = "goals/documents-graph/history/2026-12-03-step-6-origin-sweep.md"
      const initial = { [path]: old, [pending]: history }
      for (const committed of [R.singleton(path, old), R.set(initial, closed, history)]) {
        const strict = yield* runCommandOn(committed)("check")({})
        expect(strict.passed).toBe(false)
        expect(A.some(strict.err, Str.includes(path + ":5 gives a Note the key `from`"))).toBe(true)
      }
      const same = yield* runCommandOn(initial)("check")(R.singleton(path, Str.replace("A note.", "An amended note.")))
      expect(same.passed).toBe(true)
      expect(same.out).toContain("docs check  1 inherited origin fields await docs migrate-origins --write")
      const changed = yield* runCommandOn(initial)("check")({
        [path]: Str.replace("explorations/e", "goals/g"),
        "docs/new.md": old
      })
      expect(changed.passed).toBe(false)
      for (const file of [path, "docs/new.md"])
        expect(A.some(changed.err, (line) => Str.includes(file + ":5 gives a Note the key `from`")(line))).toBe(true)
      const extra = yield* runCommandOn(initial)("check")(
        R.singleton(path, Str.replace("title: Old", "unexpected: true\ntitle: Old"))
      )
      expect(extra.passed).toBe(false)
      expect(A.some(extra.err, Str.includes("gives a Note the key `unexpected`"))).toBe(true)
    })
  )
  it.effect(
    "refuses a subject or predecessor of the wrong kind",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunError> {
      const report = yield* run({
        "goals/g/SPEC.md": Str.replace("from: explorations/e", "from: explorations/e\ncarriedFrom: explorations/e"),
        "docs/n.md": "---\ntype: Note\ntitle: N\ndescription: A note.\nabout: decisions/2026-12-03-a\n---\n"
      })
      expect(report.passed).toBe(false)
      expect(report.err).toContain("goals/g/SPEC.md:7  carriedFrom: explorations/e — names an Exploration; takes Goal")
      expect(report.err).toContain(
        "docs/n.md:5  about: decisions/2026-12-03-a — names a Decision; takes Goal or Exploration"
      )
    })
  )

  it.effect("refuses a project origin in the otherwise extensible bundle index", () =>
    Effect.map(
      run({ "goals/index.md": Str.replace('okf_version: "0.3"', 'okf_version: "0.3"\nfrom: explorations/e') }),
      ({ passed, err }) => {
        expect(passed).toBe(false)
        expect(A.some(err, Str.includes("goals/index.md:3  from:"))).toBe(true)
      }
    )
  )

  it.effect("checks term definitions and resolves each broader term through the public command", () => {
    const term = (fields: string) =>
      `---\ntype: Term\ntitle: Word\ndescription: A word.\nsection: Words\n${fields}---\n`
    return Effect.map(
      run({
        "docs/terms/goal.md": term(""),
        "docs/orphan.md": term(""),
        "docs/terms/Bad Name.md": term(""),
        "docs/terms/empty.md": Str.replace("A word.", '"   "')(term("")),
        "docs/terms/carried-goal.md": term("broader: terms/goal\n"),
        "docs/terms/many.md": term("broader:\n  - terms/goal\n  - terms/goal\n"),
        "docs/terms/absent.md": term("broader: terms/gone\n"),
        "docs/terms/wrong.md": term("broader: goals/g\n"),
        "docs/terms/unlabelled.md": "---\ntype: Term\nsection: Words\n---\n"
      }),
      ({ passed, out, err }) => {
        expect(passed).toBe(false)
        expect(out).toContain("field links  broader: 4 values, 1 resolved")
        expect(
          A.some(
            err,
            (line) =>
              Str.includes("docs/terms/many.md:6  broader:")(line) && Str.includes("expected one text identifier")(line)
          )
        ).toBe(true)
        for (const path of ["docs/orphan.md", "docs/terms/Bad Name.md"])
          expect(A.join(err, "\n")).toContain(path + ":2 declares a Term")
        expect(A.join(err, "\n")).toContain("docs/terms/empty.md:4 gives")
        expect(err).toContain(
          "docs/terms/absent.md:6  broader: terms/gone — no such term at docs/terms/gone.md; takes Term"
        )
        expect(err).toContain("docs/terms/wrong.md:6  broader: goals/g — names a Goal; takes Term")
        expect(A.join(err, "\n")).toContain("is a Term with no `title`")
        expect(A.join(err, "\n")).toContain("must carry exactly one of `description` and `vocabulary`")
      }
    )
  })

  describe("document term links", () => {
    const word = (title: string) => ({ type: "Term", title, description: "Meaning.", section: "Words" }) as const
    const entries = [
      { slug: "goal", term: word("Goal") },
      { slug: "carried-goal", term: { ...word("Carried goal"), broader: "terms/goal" } },
      { slug: "lane", term: word("Lane") }
    ]
    const termFile = (data: ReturnType<typeof word> & { readonly broader?: string }) =>
      "---\n" + stringify(data) + "---\n"
    const files = {
      ...R.fromEntries(A.map(entries, ({ slug, term }) => ["docs/terms/" + slug + ".md", termFile(term)] as const)),
      "docs/glossary.md": glossaryPage(A.map(entries, (entry) => ({ ...entry, description: entry.term.description }))),
      "docs/example.md":
        "---\ntype: Note\ntitle: Example\ndescription: Words.\nterms: [terms/goal, terms/goal]\n---\n[Lane](terms/lane.md)\n"
    }
    it.effect(
      "prints each incoming source once and skips a misplaced Term",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RunError> {
        const incoming = yield* runCommand(["links", "terms/goal"])(files)
        expect(incoming.passed).toBe(true)
        expect(incoming.out).toEqual(["docs/example.md", "docs/terms/carried-goal.md"])
        const misplaced = R.set(files, "docs/stray.md", termFile({ ...word("Stray"), broader: "terms/lane" }))
        const stray = yield* runCommand(["links", "terms/lane"])(misplaced)
        expect(stray.out).toEqual(["No document points at terms/lane."])
      })
    )
    it.effect(
      "refuses an incomplete inventory and an unknown term",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RunError> {
        const incomplete = yield* runCommand(["links", "terms/goal"])(
          R.set(files, "docs/malformed.md", "---\ntype: Note\nterms: [terms/goal]\nbroken: [\n---\n")
        )
        expect(incomplete.passed).toBe(false)
        expect(A.join(incomplete.err, "\n")).toContain("docs links incomplete: docs/malformed.md")
        expect(incomplete.out).toEqual([])
        const missing = yield* runCommand(["links", "terms/gone"])(files)
        expect(missing.passed).toBe(false)
      })
    )
    it.effect(
      "lists unused terms and lets the document check pass",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RunError> {
        const graph = yield* runCommand("graph")(files)
        expect(graph.out).toContain("question  unused-terms: Which terms have no incoming typed relation? (2 rows)")
        expect(graph.out).toContain("    docs/terms/carried-goal.md")
        expect(graph.out).toContain("    docs/terms/lane.md")
        expect(graph.out).not.toContain("    docs/terms/goal.md")
        const checked = yield* run(files)
        expect(checked.err).toEqual([])
        expect(checked.passed).toBe(true)
      })
    )
    it.effect(
      "refuses each malformed or missing reference at its source",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RunError> {
        const broken = yield* run({
          ...files,
          "docs/bad.md":
            "---\ntype: Note\ntitle: N\ndescription: D.\nterms:\n  - terms/gone\n  - goals/g\n  - 12\n---\n",
          "docs/scalar.md": "---\ntype: Note\ntitle: N\ndescription: D.\nterms: terms/goal\n---\n"
        })
        expect(broken.passed).toBe(false)
        expect(broken.err).toContain(
          "docs/bad.md:6  terms: terms/gone — no such term at docs/terms/gone.md; takes Term"
        )
        expect(broken.err).toContain("docs/bad.md:7  terms: goals/g — names a Goal; takes Term")
        expect(broken.err).toContain("docs/bad.md:8  terms: 12 — expected a text identifier; takes Term")
        expect(A.join(broken.err, "\n")).toContain("expected a list of term identifiers")
      })
    )
  })

  it.effect("refuses a goal pointing at a missing exploration", () =>
    Effect.map(run({ "goals/g/SPEC.md": Str.replace("explorations/e", "explorations/gone") }), ({ passed, err }) => {
      expect(passed).toBe(false)
      expect(err).toEqual([
        "goals/g/SPEC.md:6  from: explorations/gone — no such exploration at explorations/gone/README.md; takes Exploration"
      ])
    })
  )

  it.effect("refuses a goal pointing at a decision", () =>
    Effect.map(
      run({ "goals/g/SPEC.md": Str.replace("explorations/e", "decisions/2026-12-03-a") }),
      ({ passed, err }) => {
        expect(passed).toBe(false)
        expect(err).toEqual(["goals/g/SPEC.md:6  from: decisions/2026-12-03-a — names a Decision; takes Exploration"])
      }
    )
  )

  it.effect("prints both diagnostics for a type typo on the generated commands page", () =>
    Effect.map(run({ "docs/commands.md": Str.replace("type: Reference", "type: Ledger") }), ({ passed, err }) => {
      expect(passed).toBe(false)
      expect(A.join(err, "\n")).toContain("is not what the CLIs' help makes of it")
      expect(A.join(err, "\n")).toContain('docs/commands.md:2 gives `type` "Ledger"')
      expect(A.join(err, "\n")).toContain(
        "Decision, History, Reference, Research, Plan, Goal, Standard, Brief, Exploration, Capture, Decisions, Index, Guide, Note, Glossary or Term"
      )
    })
  )

  for (const target of ["decisions/2026-12-03-choice", "decisions/absent"]) {
    it.effect(`refuses a misplaced Decision confirming ${target}`, () => {
      const choice =
        "---\ntype: Decision\ntitle: Choice\ndate: 2026-12-03\nstate: answered\nchose: orchestrator\nasked: delegated\noptions: [A]\nrecommended: A\nanswer: A\n---\n"
      const file = "docs/2026-12-03-confirm.md"
      return Effect.map(
        run({
          "decisions/2026-12-03-choice.md": choice,
          [file]: Str.replace(
            "chose: orchestrator\nasked: delegated",
            `confirms: ["${target}"]\nchose: benjamin\nasked: chat`
          )(choice)
        }),
        ({ passed, err }) => {
          expect(passed).toBe(false)
          expect(err).toEqual([
            `docs:check FAIL  ${file}:2: move this Decision to a decisions folder under a dated name, for example decisions/2026-12-03-a-choice.md.`
          ])
        }
      )
    })
  }

  it.effect("prints one decision diagnostic for each malformed or unresolved confirmation", () => {
    const witness = (value: string) =>
      `---\ntype: Decision\ntitle: B\ndate: 2026-12-03\nstate: answered\nchose: benjamin\nasked: chat\noptions: [A]\nrecommended: A\nanswer: A\nconfirms: ${value}\n---\n`
    return Effect.map(
      run({
        "decisions/2026-12-03-b.md": witness("I confirm this."),
        "decisions/2026-12-03-c.md": witness('["decisions/2026-12-03-missing"]')
      }),
      ({ passed, err }) => {
        expect(passed).toBe(false)
        expect(err).toHaveLength(2)
        expect(err[0]).toContain("write a non-empty YAML list")
        expect(err[1]).toContain("decisions/2026-12-03-missing names no decision")
      }
    )
  })

  it.effect("reports each malformed choice once with the decision check's explanation", () =>
    Effect.map(
      run({
        "decisions/2026-12-03-b.md":
          "---\ntype: Decision\ntitle: B\ndate: 2026-12-03\nstate: answered\nchose: nobody\nasked: chat\noptions: [A]\nrecommended: B\nanswer: A\n---\n"
      }),
      ({ passed, err }) => {
        expect(passed).toBe(false)
        expect(err).toHaveLength(2)
        expect(err[0]).toContain("the value of chose: does not read")
        expect(err[1]).toContain('recommended: "B" is none of the options')
      }
    )
  )

  it.effect(
    "reports both schema locations when decisions fail their own check",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunError> {
      const { passed, err } = yield* run({
        "decisions/2026-12-03-b.md": "---\ntype: Ledger\ntitle: B\ndate: 2026-12-03\nstate: open\n---\n",
        "decisions/2026-12-03-c.md": "---\ntype: Decision\ntitle: C\ndate: yesterday\nstate: open\n---\n"
      })
      expect(passed).toBe(false)
      const output = A.join(err, "\n")
      expect(output).toContain('decisions/2026-12-03-b.md:2 gives `type` "Ledger"')
      expect(output).toContain(
        "Decision, History, Reference, Research, Plan, Goal, Standard, Brief, Exploration, Capture, Decisions, Index, Guide, Note, Glossary or Term"
      )
      expect(output).toContain('decisions/2026-12-03-c.md:4 gives `date` "yesterday"')
      expect(output).toContain("has no usable")
    })
  )

  it.effect(
    "refuses a link to nothing through its corpus part",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunError> {
      const { passed, err } = yield* run({
        "docs/b.md": "---\ntype: Note\ntitle: B\ndescription: A link.\n---\n\nSee [gone](gone.md).\n"
      })
      expect(passed).toBe(false)
      expect(firstLines(err)).toEqual([
        "docs:check FAIL  docs/b.md:7 links to gone.md, where git holds nothing (a file it ignores is nothing, as on CI). Point"
      ])
    })
  )

  it.effect(
    "refuses a document with no type through its OKF part, once the corpus part has passed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunError> {
      const { passed, out, err } = yield* run({ "goals/h/NOTES.md": "---\ntitle: A goal's notes\n---\n" })
      expect(passed).toBe(false)
      expect(A.some(out, Str.startsWith("docs:check OK  the frontmatter of 21 documents"))).toBe(true)
      expect(firstLines(err)).toEqual([
        "docs:check FAIL  goals/h/NOTES.md:1 has no `type`. Every document's frontmatter names its kind in words,"
      ])
    })
  )

  it.effect(
    "refuses a type no schema declares and a key its type does not declare through its types part, once OKF has passed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunError> {
      const { passed, out, err } = yield* run({
        "goals/h/NOTES.md": "---\ntype: Notes\ntitle: N\ndescription: Notes.\n---\n",
        "goals/g/SPEC.md":
          "---\ntype: Goal\ntitle: G\ndescription: A goal.\nstatus: active\nfrom: explorations/e\nowner: B\n---\n"
      })
      expect(passed).toBe(false)
      expect(A.some(out, Str.startsWith("docs:check OK  21 documents held to OKF 0.3"))).toBe(true)
      expect(firstLines(err)).toEqual([
        "docs:check FAIL  goals/g/SPEC.md:7 gives a Goal the key `owner`, which the type does not declare: a Goal carries",
        'docs:check FAIL  goals/h/NOTES.md:2 gives `type` "Notes", which no schema declares. A document\'s type is one of'
      ])
    })
  )
})
