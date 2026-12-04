/**
 * The four laws on comments: provenance, paths, the decision pointer with its `governs:` list, and the hazard form.
 * Each refuses its places at their lines and passes what it does not read (code in a fence, a string, a web address,
 * a module's path, a prose comment), and each holds its ledger, which only falls.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import {
  commentLedgers,
  commentPathsSpec,
  decisionPointers,
  decisionPointersSentence,
  hazardsSentence,
  hazardsSpec,
  ledgerWrittenSentence,
  provenance,
  provenanceSentence,
  provenanceSpec
} from "../src/commands/Laws/Comments.check.ts"
import { GovernsLine, governsLines } from "../src/commands/Laws/Comments.schema.ts"
import { foundIn } from "../src/commands/Laws/internal/budget.ts"
import { writeLedger } from "../src/commands/Laws/internal/ledger.ts"
import type { ListedSpec } from "../src/commands/Laws/internal/listed.ts"
import { listedLaw, listedLawOf, listedSentence, readListed } from "../src/commands/Laws/internal/listed.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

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
      O.map(S.decodeOption(GovernsLine)(written), (entry) => ({ file: entry.file, declaration: entry.declaration }))
    expect(read("src/a.ts#make")).toEqual(O.some({ file: "src/a.ts", declaration: O.some("make") }))
    expect(read("src/b.ts")).toEqual(O.some({ file: "src/b.ts", declaration: O.none() }))
    expect(governsLines("no frontmatter\ngoverns:\n  - a.ts\n")).toEqual([])
  })
})

/** A law's printed lines, in a repository whose main holds what `inTree` wrote, its ledger empty unless written. */
const inRepository = Effect.fn("inRepository")(function* (input: {
  readonly ledger: string
  readonly law: Effect.Effect<ReadonlyArray<string>, RepoError, Repo>
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  if (!(yield* repo.exists(repo.join(repo.root, input.ledger)))) {
    yield* repo.write(repo.join(repo.root, input.ledger), json({}))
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
        inRepository({ ledger: "ledgers/provenance.json", law: provenanceLaw })
      )
      expect(clean).toEqual([expect.stringContaining("out: provenance:check OK")])
      const refused = yield* inTree(
        {
          "goals/ui-grammar/SPEC.md": "# x\n",
          "packages/x/src/a.ts": "// As ui-grammar asked.\nexport const a = 1\n",
          "packages/x/test/a.test.ts": "// Benjamin's case.\nexport const b = 1\n"
        },
        inRepository({ ledger: "ledgers/provenance.json", law: provenanceLaw })
      )
      expect(refused).toEqual([
        expect.stringContaining("err: provenance:check FAIL"),
        `err: packages/x/src/a.ts:1  ${provenanceSpec([]).instead}`,
        `err: packages/x/test/a.test.ts:1  ${provenanceSpec([]).instead}`
      ])
    })
  )

  it.effect(
    "provenance holds a listed file at its number, refuses a file that gained one, and asks for a number lowered",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const listed = "packages/x/src/a.ts"
      const ledger = "packages/x/ledgers/provenance.json"
      const marked = (count: number) =>
        A.join(
          A.makeBy(count, (i) => `// Chosen on 2026-11-2${i}.\nexport const a${i} = 1\n`),
          ""
        )
      const at = (count: number) =>
        inTree(
          { "packages/x/package.json": json({ name: "x" }), [ledger]: json({ [listed]: 2 }), [listed]: marked(count) },
          inRepository({ ledger, law: provenanceLaw })
        )
      const held = yield* at(2)
      expect(held).toEqual([expect.stringContaining("out: provenance:check OK")])
      const grew = yield* at(3)
      expect(grew).toContain(
        `err: ${listed}  breaks the rule in 3 places, more than the 2 ledgers/provenance.json holds it to: a listed file may only lose places. Fix the new ones`
      )
      const fell = yield* at(1)
      expect(fell).toContain(
        `err: ${listed}  breaks the rule in 1 places, fewer than the 2 ledgers/provenance.json holds it to: lower its number to 1`
      )
    })
  )

  it.effect(
    "comment-paths and hazards each pass a clean tree and refuse a dirty one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const run = ({ spec, source }: { readonly spec: ListedSpec; readonly source: string }) =>
        inTree(
          { "packages/x/src/a.ts": source },
          inRepository({
            ledger: O.getOrElse(spec.ledger, () => ""),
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
  const run = (tree: Tree) => inTree(tree, inRepository({ ledger: "ledgers/decision-pointers.json", law: pointersLaw }))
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

describe("laws comment-ledgers", () => {
  const written = Effect.map(Effect.suspend(commentLedgers), (found) => printed(render(ledgerWrittenSentence)(found)))
  const hazardsLaw = Effect.map(listedLawOf({ spec: hazardsSpec, only: [] }), (found) =>
    printed(render(hazardsSentence)(found))
  )
  const hazard = "// Warning: this export is fragile.\nexport const probe = 1\n"

  it.effect(
    "writes a law with no place as its root part, {}, and a law with places in each package",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(
        { "packages/x/package.json": json({ name: "x" }), "packages/x/src/a.ts": hazard },
        Effect.gen(function* () {
          yield* onMain()
          const lines = yield* written
          const repo = yield* Repo
          const text = (file: string) => repo.text(repo.join(repo.root, file))
          return {
            lines,
            hazards: yield* text("packages/x/ledgers/hazards.json"),
            pointers: yield* text("ledgers/decision-pointers.json")
          }
        })
      )
      expect(said.lines).toContain(
        "out: hazards:check  wrote ledgers/hazards.json in each package: 1 places in 1 files, which may only fall now"
      )
      expect(said.hazards).toBe('{\n  "packages/x/src/a.ts": 1\n}\n')
      expect(said.pointers).toBe("{}\n")
    })
  )

  it.effect(
    "leaves a ledger main holds at nothing as it is, so a new place is refused, and refuses one written by hand",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(
        { "packages/x/package.json": json({ name: "x" }), "ledgers/hazards.json": "{}\n" },
        Effect.gen(function* () {
          yield* onMain()
          const repo = yield* Repo
          yield* repo.write(repo.join(repo.root, "packages/x/src/a.ts"), hazard)
          const again = yield* written
          const refused = yield* hazardsLaw
          yield* repo.write(repo.join(repo.root, "packages/x/ledgers/hazards.json"), json({ "packages/x/src/a.ts": 1 }))
          const byHand = yield* hazardsLaw
          return { again, refused, byHand }
        })
      )
      expect(said.again).toContain(
        "out: hazards:check  ledgers/hazards.json is on main already, and only falls: lower a number by hand to what its file holds"
      )
      expect(said.refused).toEqual([
        expect.stringContaining("err: hazards:check FAIL"),
        `err: packages/x/src/a.ts:1  ${hazardsSpec.instead}`
      ])
      expect(said.byHand).toContain(
        'err: packages/x/src/a.ts  is in packages/x/ledgers/hazards.json but not on main: a ledger only loses files. Fix the file instead, or, if its places came from files main lists (a split, or a move git does not see), write its line as { "places": 1, "from": [those files] }'
      )
    })
  )

  it.effect(
    "writes a ledger main does not hold again from the tree, so a branch that merges main takes its new places in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(
        {
          "packages/x/package.json": json({ name: "x" }),
          "packages/x/src/a.ts": hazard,
          "packages/x/src/moved.ts": hazard
        },
        Effect.gen(function* () {
          yield* onMain()
          const repo = yield* Repo
          const text = (file: string) => repo.text(repo.join(repo.root, file))
          yield* written
          const first = yield* text("packages/x/ledgers/hazards.json")
          // What a merge of main brings: a new place in a listed file, a new file, and a file moved to another folder.
          yield* repo.write(repo.join(repo.root, "packages/x/src/a.ts"), `${hazard}${hazard}`)
          yield* repo.write(repo.join(repo.root, "packages/x/src/b.ts"), hazard)
          yield* repo.remove(repo.join(repo.root, "packages/x/src/moved.ts"))
          yield* repo.write(repo.join(repo.root, "packages/x/test/moved.ts"), hazard)
          const again = yield* written
          return { first, again, second: yield* text("packages/x/ledgers/hazards.json"), law: yield* hazardsLaw }
        })
      )
      expect(said.first).toBe('{\n  "packages/x/src/a.ts": 1,\n  "packages/x/src/moved.ts": 1\n}\n')
      expect(said.again).toContain(
        "out: hazards:check  wrote ledgers/hazards.json in each package: 4 places in 3 files, which may only fall now"
      )
      expect(said.second).toBe(
        '{\n  "packages/x/src/a.ts": 2,\n  "packages/x/src/b.ts": 1,\n  "packages/x/test/moved.ts": 1\n}\n'
      )
      expect(said.law).toEqual([expect.stringContaining("hazards:check OK")])
    })
  )

  it.effect(
    "keeps a ledger worked down to nothing as its root part, {}, so main goes on holding it at nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(
        {
          "packages/x/package.json": json({ name: "x" }),
          "packages/x/ledgers/provenance.json": json({ "packages/x/src/a.ts": 1 })
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          const changed = yield* writeLedger({ shard: "ledgers/provenance.json", ledger: {} })
          return {
            changed,
            root: yield* repo.text(repo.join(repo.root, "ledgers/provenance.json")),
            part: yield* repo.exists(repo.join(repo.root, "packages/x/ledgers/provenance.json"))
          }
        })
      )
      expect(said).toEqual({
        changed: ["ledgers/provenance.json", "packages/x/ledgers/provenance.json"],
        root: "{}\n",
        part: false
      })
    })
  )
})
