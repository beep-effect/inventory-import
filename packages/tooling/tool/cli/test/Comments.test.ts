/**
 * The four laws on comments: provenance, paths, the decision pointer with its `governs:` list, and the hazard form.
 * Each refuses its places at their lines and passes what it does not read (code in a fence, a string, a web address,
 * a module's path, a prose comment). None of the four keeps a ledger, so a ledger written by hand changes nothing.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import {
  LedgerWritten,
  commentPaths,
  commentPathsSentence,
  commentPathsSpec,
  decisionPointers,
  decisionPointersSentence,
  firstLedger,
  hazardsSentence,
  hazardsSpec,
  provenance,
  provenanceSentence,
  provenanceSpec
} from "../src/commands/Laws/Comments.check.ts"
import { GovernsLine, governsLines } from "../src/commands/Laws/Comments.schema.ts"
import { foundIn } from "../src/commands/Laws/internal/budget.ts"
import { readLedger, writeLedger } from "../src/commands/Laws/internal/ledger.ts"
import type { ListedSpec } from "../src/commands/Laws/internal/listed.ts"
import { listedLaw, listedLawOf, listedSentence, readListed } from "../src/commands/Laws/internal/listed.ts"
import type { Tree } from "./support/tree.ts"
import { inGitTree, inTree, json, onMain, printed } from "./support/tree.ts"

/** The lines of `source` that `spec` refuses, read as a source file of a package. */
const lines =
  (spec: ListedSpec) =>
  (source: string): ReadonlyArray<number> =>
    foundIn(readListed({ file: "packages/x/src/a.ts", source }, spec.offsets))

/** The provenance law with two goals there: one of two words, one of one. */
const withGoals = provenanceSpec(["ui-grammar", "forms"])

const provenanceSource = `// The rule came on 2026-11-29.
// Benjamin chose it.
// As goals/ui-grammar asked.
// The second pass (ui-grammar, part 2).
// Built in step 4 of the plan.
// Merged in #412.
// Merged in PR 12, and in pull request 13.
// Upstream answered in effect#3691.
// The forms goal wrote it.
/** A doc block, with the date 2026-12-01 in its text. */
export const a = 1
`

const provenanceClean = `// A date as data is in backticks: \`2026-11-29\` is read as the 29th.
// Step 1: read the header; then the rows.
// The ui-grammar laws read each screen.
// A form reads its fields.
// See https://example.test/2026-11-29/notes for the format.
// A list of #items, a hex value #fff.
// decision: a-choice-made-once
export const day = "2026-11-29 by Benjamin"
/**
 * An example, which is code:
 *
 * \`\`\`ts
 * const day = "2026-11-29" // goals/x, step 4
 * \`\`\`
 *
 * @example parse("2026-11-29") // step 2
 */
export const b = 2
`

const pathsSource = `// Read by internal/ledger.ts, beside it.
// The sibling ./Foo.rules.ts holds the rules.
// The app's folder is apps/inventory.
// The page is docs/laws.md, section 2.
// One of node_modules/effect/dist/Schema.js and src/server/Main.ts.
export const a = 1
`

const pathsClean = `// Imported from effect/Array and @beep/identity/Identity.
// See https://github.com/Effect-TS/effect/blob/main/packages/effect/src/Schema.ts for its source.
// The package's key ./internal/* closes its folder.
// Read or write, and/or both.
/// <reference path="./worker-configuration.d.ts" />
/**
 * \`\`\`ts
 * import { a } from "./a.ts"
 * \`\`\`
 */
export const b = "packages/x/src/a.ts"
`

const hazardsSource = `// hazard: at the top of a module there is no body.
/** hazard: a declaration's warning is its Gotchas. */
export const a = () => {
  // Hazard: spelt with a capital.
  // Warning: another word for it.
  /* hazard: a block, not a line. */
  // hazard:no blank after the colon.
  return 1
}
`

const hazardsClean = `/**
 * What it makes.
 *
 * **Gotchas**
 *
 * A second call reads the cache.
 */
export const a = () => {
  // hazard: the cache is shared, so a write here is seen by every caller.
  return 1
}
export function b() {
  const c = () => {
    // hazard: inside a nested body too.
    return 2
  }
  return c()
}
// A prose comment that warns of nothing in particular stays.
`

describe("laws provenance", () => {
  it("refuses a date, a person's name, a goal's path or name, a plan step and a pull request number", () => {
    expect(lines(withGoals)(provenanceSource)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  })

  it("passes data in backticks, a step of the code, a law named like a goal, a web address, a string and code", () => {
    expect(lines(withGoals)(provenanceClean)).toEqual([])
  })

  it("refuses a goal's name on every line and in every file that writes it, however often it was found before", () => {
    const named = `// The ui-grammar pass, then ui-grammar again.
// As the goal forms asked.
// The forms goal, after ui-grammar.
`
    expect([lines(withGoals)(named), lines(withGoals)(named)]).toEqual([
      [1, 2, 3],
      [1, 2, 3]
    ])
    expect(lines(provenanceSpec(["forms"]))(named)).toEqual([2, 3])
  })

  it("reads a goal's name as it is written: a mark in it is no pattern, and its case counts", () => {
    const marked = provenanceSpec(["effect-4.0", "c++"])
    const named = `// The effect-4.0 pass.
// The effect-4x0 pass.
// The c++ goal.
// The Effect-4.0 pass.
`
    expect(lines(marked)(named)).toEqual([1, 3])
  })
})

/** Plan steps that open a line in another form than a step of the code, and a decision's file name in backticks. */
const provenanceOpening = `// Steps 2 to 5 of the plan moved this here.
// Step 11's terms are read here.
/**
 * The editor (as the forms pass asked,
 * step 6). More.
 */
// Rests on \`2026-11-29-the-law-has-named-exceptions.md\`.
export const a = 1
`

describe("laws provenance, the forms it does not pass", () => {
  it("refuses a plan step that opens a line unless it is Step <n>:, and a decision's file name in backticks", () => {
    expect(lines(withGoals)(provenanceOpening)).toEqual([1, 2, 5, 7])
  })
})

describe("laws comment-paths", () => {
  it("refuses each repository path, one place a path", () => {
    expect(lines(commentPathsSpec)(pathsSource)).toEqual([1, 2, 3, 4, 5, 5])
  })

  it("refuses a path into upstream code as one of ours, a module's file and a line in it", () => {
    const upstream =
      "// Read in node_modules/alchemy/src/TelemetryRelay.ts.\n// As effect/reactivity/Atom.ts:2532 does.\n"
    expect(lines(commentPathsSpec)(upstream)).toEqual([1, 2])
  })

  it("passes a module's path, a package's name, a web address, a key pattern, a directive, code and a string", () => {
    expect(lines(commentPathsSpec)(pathsClean)).toEqual([])
  })
})

describe("laws hazards", () => {
  it("refuses a mark outside a body, in a doc block, in a block comment or spelt another way", () => {
    expect(lines(hazardsSpec)(hazardsSource)).toEqual([1, 2, 4, 5, 6, 7])
  })

  it("passes // hazard: in a body, nested or not, Gotchas on a declaration, and prose", () => {
    expect(lines(hazardsSpec)(hazardsClean)).toEqual([])
  })
})

describe("a decision's governs list", () => {
  it("reads each entry under governs:, with its line, and decodes a file and a declaration", () => {
    const text = "---\ntype: Decision\ngoverns:\n  - src/a.ts#make\n  - src/b.ts\ntitle: x\n---\nbody\n"
    expect(governsLines(text)).toEqual([
      { line: 4, written: "src/a.ts#make" },
      { line: 5, written: "src/b.ts" }
    ])
    const read = (written: string) =>
      O.map(GovernsLine.decodeOption(written), (entry) => ({ file: entry.file, declaration: entry.declaration }))
    expect(read("src/a.ts#make")).toEqual(O.some({ file: "src/a.ts", declaration: O.some("make") }))
    expect(read("src/b.ts")).toEqual(O.some({ file: "src/b.ts", declaration: O.none() }))
    expect(governsLines("no frontmatter\ngoverns:\n  - a.ts\n")).toEqual([])
  })
})

/**
 * A law's printed lines, in a repository whose main holds what `inTree` wrote, its ledger, if it has one, empty unless
 * written.
 */
const inRepository = Effect.fn("inRepository")(function* (input: {
  readonly ledger: O.Option<string>
  readonly law: Effect.Effect<ReadonlyArray<string>, RepoError, Repo>
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  if (O.isSome(input.ledger) && !(yield* repo.exists(repo.join(repo.root, input.ledger.value)))) {
    yield* repo.write(repo.join(repo.root, input.ledger.value), json({}))
  }
  yield* onMain()
  return yield* input.law
})

const provenanceLaw = Effect.map(Effect.suspend(provenance), (found) => printed(render(provenanceSentence)(found)))

describe("each law over a tree", () => {
  it.effect(
    "provenance passes a clean tree, refuses each place, and reads the goals' folders for their names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const clean = yield* inTree(
        { "goals/ui-grammar/SPEC.md": "# x\n", "packages/x/src/a.ts": provenanceClean },
        inRepository({ ledger: O.none(), law: provenanceLaw })
      )
      expect(clean).toEqual([expect.stringContaining("out: provenance:check OK")])
      const refused = yield* inTree(
        {
          "goals/ui-grammar/SPEC.md": "# x\n",
          ".gitignore": "**/test/doc-examples/\n",
          "packages/x/test/doc-examples/Example.1.ts": "// As ui-grammar asked.",
          "packages/x/src/a.ts": "// As ui-grammar asked.\nexport const a = 1\n",
          "packages/x/test/a.test.ts": "// Benjamin's case.\nexport const b = 1\n"
        },
        inRepository({ ledger: O.none(), law: provenanceLaw })
      )
      expect(refused).toEqual([
        expect.stringContaining("err: provenance:check FAIL"),
        `err: packages/x/src/a.ts:1  ${provenanceSpec([]).instead}`,
        `err: packages/x/test/a.test.ts:1  ${provenanceSpec([]).instead}`
      ])
    })
  )

  it.effect(
    "provenance and comment-paths have no ledger: one written by hand, at the root or in a package, lets no place through",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const commentPathsLaw = Effect.map(commentPaths, (found) => printed(render(commentPathsSentence)(found)))
      const tree: Tree = {
        "packages/x/package.json": json({ name: "x" }),
        "packages/x/src/a.ts": "// Chosen on 2026-11-29 in packages/x/src/a.ts.\nexport const a = 1\n",
        "ledgers/provenance.json": json({ "packages/x/src/a.ts": 1 }),
        "packages/x/ledgers/provenance.json": json({ "packages/x/src/a.ts": 1 }),
        "ledgers/comment-paths.json": json({ "packages/x/src/a.ts": 1 }),
        "packages/x/ledgers/comment-paths.json": json({ "packages/x/src/a.ts": 1 })
      }
      const provenanceSaid = yield* inTree(tree, inRepository({ ledger: O.none(), law: provenanceLaw }))
      expect(provenanceSaid).toEqual([
        expect.stringContaining("err: provenance:check FAIL"),
        `err: packages/x/src/a.ts:1  ${provenanceSpec([]).instead}`
      ])
      const commentPathsSaid = yield* inTree(tree, inRepository({ ledger: O.none(), law: commentPathsLaw }))
      expect(commentPathsSaid).toEqual([
        expect.stringContaining("err: comment-paths:check FAIL"),
        `err: packages/x/src/a.ts:1  ${commentPathsSpec.instead}`
      ])
    })
  )

  it.effect(
    "comment-paths and hazards each pass a clean tree and refuse a dirty one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const run = ({ spec, source }: { readonly spec: ListedSpec; readonly source: string }) =>
        inTree(
          { "packages/x/src/a.ts": source },
          inRepository({
            ledger: spec.ledger,
            law: Effect.map(listedLaw(spec), (found) => printed(render(listedSentence(spec))(found)))
          })
        )
      const pathsPass = yield* run({ spec: commentPathsSpec, source: pathsClean })
      expect(pathsPass).toEqual([expect.stringContaining("out: comment-paths:check OK")])
      const pathsFail = yield* run({ spec: commentPathsSpec, source: pathsSource })
      expect(pathsFail).toContain(`err: packages/x/src/a.ts:1  ${commentPathsSpec.instead}`)
      const hazardsPass = yield* run({ spec: hazardsSpec, source: hazardsClean })
      expect(hazardsPass).toEqual([expect.stringContaining("out: hazards:check OK")])
      const hazardsFail = yield* run({ spec: hazardsSpec, source: hazardsSource })
      expect(hazardsFail).toContain(`err: packages/x/src/a.ts:1  ${hazardsSpec.instead}`)
    })
  )
})

describe("laws decision-pointers", () => {
  const decision = (governs: ReadonlyArray<string>) =>
    `---\ntype: Decision\ntitle: "a choice"\ndate: 2026-01-01\nstate: answered\ngoverns:\n${A.join(
      A.map(governs, (entry) => `  - ${entry}\n`),
      ""
    )}---\n\nThe choice.\n`
  const code = `/**
 * Makes it once.
 *
 * decision: a-choice
 */
export const make = () => 1

export const other = () => 2
`
  const pointersLaw = Effect.map(Effect.suspend(decisionPointers), (found) =>
    printed(render(decisionPointersSentence)(found))
  )
  const run = (tree: Tree) => inTree(tree, inRepository({ ledger: O.none(), law: pointersLaw }))
  const instead = (place: string) =>
    expect.stringMatching(new RegExp(`^err: ${place}  a decision pointer that does not hold`))

  it.effect(
    "passes a pointer whose decision governs its file or its declaration",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      for (const { governs, subject } of [
        { governs: ["packages/x/src/a.ts"], subject: code },
        {
          governs: ["packages/x/src/a.ts#make"],
          subject: Str.replace("decision: a-choice", "decision: 2026-01-01-a-choice")(code)
        }
      ]) {
        const said = yield* run({
          "decisions/2026-01-01-a-choice.md": decision(governs),
          "packages/x/src/a.ts": subject
        })
        expect(said).toEqual([expect.stringContaining("out: decision-pointers:check OK")])
      }
    })
  )

  it.effect(
    "accepts a folder containing an untracked file that Git would commit and its declaration",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(
        { "decisions/2026-01-01-a-choice.md": decision(["src", "src/new.ts#make"]) },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.write(repo.join(repo.root, "src/new.ts"), code)
          return yield* pointersLaw
        })
      )
      expect(said).toEqual([expect.stringContaining("out: decision-pointers:check OK")])
    })
  )

  it.effect(
    "refuses an ignored generated file and a folder containing only that file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "packages/x/test/doc-examples/Example.ts"
      const said = yield* run({
        ".gitignore": "**/test/doc-examples/\n",
        "decisions/2026-01-01-a-choice.md": decision([file, "packages/x/test/doc-examples/"]),
        [file]: "export const example = 1"
      })
      expect(said).toEqual([
        expect.stringContaining("err: decision-pointers:check FAIL"),
        expect.stringContaining(`governs ${file}, which is not there`),
        expect.stringContaining("governs packages/x/test/doc-examples/, which is not there")
      ])
    })
  )

  it.effect(
    "refuses a pointer to no decision, one its decision does not govern, a pointer inside a sentence, and a governs entry that does not resolve",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const unknown = yield* run({ "packages/x/src/a.ts": code })
      expect(unknown).toEqual([
        expect.stringContaining("err: decision-pointers:check FAIL"),
        instead("packages/x/src/a.ts:4")
      ])
      const elsewhere = yield* run({
        "decisions/2026-01-01-a-choice.md": decision(["packages/x/src/a.ts#other"]),
        "packages/x/src/a.ts": code
      })
      expect(elsewhere).toEqual([
        expect.stringContaining("err: decision-pointers:check FAIL"),
        instead("packages/x/src/a.ts:4")
      ])
      const inline = yield* run({
        "decisions/2026-01-01-a-choice.md": decision(["packages/x/src/a.ts"]),
        "packages/x/src/a.ts": `${code}// As the decision: a-choice says.\n`
      })
      expect(inline).toEqual([
        expect.stringContaining("err: decision-pointers:check FAIL"),
        instead("packages/x/src/a.ts:9")
      ])
      const stale = yield* run({
        "decisions/2026-01-01-a-choice.md": decision([
          "packages/x/src/a.ts",
          "packages/x/src/gone.ts",
          "packages/x/src/a.ts#gone"
        ]),
        "packages/x/src/a.ts": code
      })
      expect(stale).toEqual([
        expect.stringContaining("err: decision-pointers:check FAIL"),
        "err: decisions/2026-01-01-a-choice.md:8  governs packages/x/src/gone.ts, which is not there: name the file it governs now, from the root",
        "err: decisions/2026-01-01-a-choice.md:9  governs packages/x/src/a.ts#gone, which that file does not declare: name what it declares now"
      ])
    })
  )
})

describe("a comment law's ledger", () => {
  const hazardsLaw = Effect.map(listedLawOf({ spec: hazardsSpec, only: [] }), (found) =>
    printed(render(hazardsSentence)(found))
  )
  const hazard = "// Warning: this export is fragile.\nexport const probe = 1\n"

  it.effect(
    "hazards has no ledger: one written by hand, at the root or in a package, lets no place through",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(
        {
          "packages/x/package.json": json({ name: "x" }),
          "packages/x/src/a.ts": hazard,
          "ledgers/hazards.json": json({ "packages/x/src/a.ts": 1 }),
          "packages/x/ledgers/hazards.json": json({ "packages/x/src/a.ts": 1 })
        },
        Effect.gen(function* () {
          yield* onMain()
          return yield* hazardsLaw
        })
      )
      expect(said).toEqual([
        expect.stringContaining("err: hazards:check FAIL"),
        `err: packages/x/src/a.ts:1  ${hazardsSpec.instead}`
      ])
    })
  )

  it.effect(
    "the first ledger counts files with findings separately from the total places and retains their paths",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const clean = { "src/clean.ts": provenanceClean }
      const withLedger: ListedSpec = { ...withGoals, ledger: O.some("ledgers/readonly.json") }
      const target = { check: withLedger.check, ledger: "ledgers/readonly.json" }
      const empty = yield* inGitTree(clean, firstLedger(withLedger))
      expect(empty).toEqual(LedgerWritten.cases.Wrote.make({ ...target, files: 0, places: 0 }))
      const populated = yield* inGitTree(
        {
          ...clean,
          "src/a.ts": "// As ui-grammar asked.\n// Benjamin's case.\nexport const a = 1\n",
          "src/b.ts": "// Built in step 4 of the plan.\nexport const b = 1\n"
        },
        Effect.gen(function* () {
          const report = yield* firstLedger(withLedger)
          const content = yield* readLedger(target.ledger)
          return { report, content }
        })
      )
      expect(populated.report).toEqual(LedgerWritten.cases.Wrote.make({ ...target, files: 2, places: 3 }))
      assertSuccess(populated.content, { "src/a.ts": 2, "src/b.ts": 1 })
    })
  )

  it.effect(
    "keeps a ledger worked down to nothing as its root part, {}, so main goes on holding it at nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(
        {
          "packages/x/package.json": json({ name: "x" }),
          "packages/x/ledgers/readonly.json": json({ "packages/x/src/a.ts": 1 })
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          const changed = yield* writeLedger({ shard: "ledgers/readonly.json", ledger: {} })
          return {
            changed,
            root: yield* repo.text(repo.join(repo.root, "ledgers/readonly.json")),
            part: yield* repo.exists(repo.join(repo.root, "packages/x/ledgers/readonly.json"))
          }
        })
      )
      expect(said).toEqual({
        changed: ["ledgers/readonly.json", "packages/x/ledgers/readonly.json"],
        root: "{}\n",
        part: false
      })
    })
  )
})
