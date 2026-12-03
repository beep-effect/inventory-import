/**
 * The type-assertion ban's lists: the configuration is the one profile, each listed file is held at its number of
 * assertions in a ledger that only falls against main's, the lists and the ledger name the same files, and no comment
 * turns the rule off.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import {
  UnsafeCall,
  assertions,
  assertionsConfig,
  assertionsSentence,
  castUses,
  countAssertions,
  holdsAssertion,
  holdsPath,
  unsafeAssertFile,
  unsafeAssertionsLedger,
  unsafeCalls
} from "../src/commands/Laws/Assertions.check.ts"
import { sweepLower, sweepSentence } from "../src/commands/Laws/Sweep.check.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

/** The test's own ledger, from the root. */
const ledgerPath = "packages/x/ledger.json"

/** A ledger holding each of `files` at one assertion. */
const ledgerOf = (files: ReadonlyArray<string>) => json(R.fromEntries(A.map(files, (file) => [file, 1] as const)))

/** The law, in a repository whose main holds what `inTree` wrote, with `after` written on the branch. */
const inRepository = Effect.fn("inRepository")(function* (
  after: Tree = {}
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  yield* onMain()
  yield* Effect.forEach(R.toEntries(after), ([file, text]) => repo.write(repo.join(repo.root, file), text), {
    concurrency: 1,
    discard: true
  })
  const found = yield* assertions(ledgerPath)
  return printed(render(assertionsSentence)(found))
})

/** A command run at the repository's root, given as its words: `ln`, `mkdir` or `git`. */
type Step = readonly [string, ...ReadonlyArray<string>]

/**
 * The law, as `inRepository` runs it, with `main` run at the root before main is committed and `then` run after
 * `after` is written: a link, a folder or a `git add` that a tree of texts cannot write.
 */
const inRepositoryWith = Effect.fn("inRepositoryWith")(function* ({
  after = {},
  main = [],
  then = []
}: {
  readonly main?: ReadonlyArray<Step>
  readonly after?: Tree
  readonly then?: ReadonlyArray<Step>
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const runAll = (steps: ReadonlyArray<Step>) =>
    Effect.forEach(steps, (step) => repo.run(step[0], A.drop(step, 1), { cwd: repo.root }), {
      concurrency: 1,
      discard: true
    })
  yield* runAll(main)
  yield* onMain()
  yield* Effect.forEach(R.toEntries(after), ([file, text]) => repo.write(repo.join(repo.root, file), text), {
    concurrency: 1,
    discard: true
  })
  yield* runAll(then)
  const found = yield* assertions(ledgerPath)
  return printed(render(assertionsSentence)(found))
})

const ignored = [
  ".agents/**",
  ".codex/**",
  "scratchpad/**",
  "vendor/**",
  "**/node_modules/**",
  "**/dist/**",
  "**/.wrangler/**",
  "**/.turbo/**",
  ".claude/**"
]

type ConfigOptions = { readonly change?: Readonly<Record<string, unknown>> }

/** The profile, its three lists naming `lists`, with `change` made to it. */
const config: {
  (options: ConfigOptions): (lists: ReadonlyArray<ReadonlyArray<string>>) => string
  (lists: ReadonlyArray<ReadonlyArray<string>>, options: ConfigOptions): string
} = dual(
  2,
  (lists: ReadonlyArray<ReadonlyArray<string>>, { change = {} }: ConfigOptions): string =>
    `// the ban\n${json({
      plugins: ["typescript"],
      categories: { correctness: "off" },
      rules: {
        "typescript/consistent-type-assertions": ["error", { assertionStyle: "never" }],
        "typescript/no-non-null-assertion": "error"
      },
      ignorePatterns: ignored,
      overrides: A.map(lists, (files, at) => ({
        files,
        rules:
          at === 0
            ? { "typescript/consistent-type-assertions": "off", "typescript/no-non-null-assertion": "off" }
            : { "typescript/consistent-type-assertions": "off" }
      })),
      ...change
    })}`
)

const asserting = "export const a = ({} as { n: number })\n"

/** Three lists of three files each, every file holding an assertion. */
const listOf = (list: number) => A.makeBy(3, (i) => `l${list}/f${i}.ts`)
const [first, second] = [listOf(0), listOf(1)]
const lists = [first, second, [unsafeAssertFile]]
const files: Tree = {
  ...R.fromEntries(A.map(A.flatten(lists), (file) => [file, asserting] as const)),
  [unsafeAssertionsLedger]: json({}),
  [ledgerPath]: ledgerOf(A.flatten([first, second])),
  [assertionsConfig]: config(lists, {})
}

/** One call of the unsafe helper with the reason `gap`. */
const call = 'unsafeAssert<number>(1, "gap");'

/** What the law prints when every list and the ledger hold. */
const ok = "out: assertions:check OK  the type-assertion ban's lists name 7 files, each still holding one"

/** The line a refused approval is told to write. */
const write = (count: number) =>
  `A new or raised approval comes in only with Benjamin's answered decision: write it as { "count": ${count}, "decision": "<that decision file, from the root>" }`

/** What every refusal about a decision's content adds: the law reads the file as git's index holds it. */
const asStaged = "; the law reads the file as staged, so git add it after an edit"

/** What a refusal for a missing reason adds on how the text is read. */
const spacing = "(a line break or an indent there counts as one space, and an HTML comment is not read)"

/** What a refusal for a missing path alone adds on how the text is read. */
const unseen = "(an HTML comment is not read)"

/** A decision file's text, its frontmatter giving `type` and `state`, its body `body`. */
const decisionText = ({
  body = "The answer.",
  state,
  type
}: {
  readonly type: string
  readonly state: string
  readonly body?: string
}) => `---\ntype: ${type}\ntitle: "an unsafeAssert approval"\ndate: 2026-12-03\nstate: ${state}\n---\n\n${body}\n`

/** The files the shared answered decision approves the reason `gap` in. */
const approvedFiles = ["a.ts", "b.ts", "new.ts", "packages/b/test/b.test.ts", "packages/x/src/moved.ts"]

/** An answered decision's body that approves the reason `gap` in each of `paths`. */
const approving = (paths: ReadonlyArray<string>) =>
  `- Answer: approved, the reason "gap" in ${A.join(
    A.map(paths, (path) => `\`${path}\``),
    ", "
  )}.`

/** The text of an answered decision that approves the reason `gap` in each of `approvedFiles`. */
const answeredText = decisionText({ type: "Decision", state: "answered", body: approving(approvedFiles) })

const answeredDecision = "explorations/x/decisions/2026-12-03-answered.md"
const openDecision = "decisions/2026-12-03-open.md"
const supersededDecision = "decisions/2026-12-03-superseded.md"
const outsideDecision = "explorations/x/notes/2026-12-03-answered.md"
const noteDecision = "decisions/2026-12-03-note.md"
const untitledDecision = "decisions/2026-12-03-untitled.md"
const undatedDecision = "decisions/2026-12-03-undated.md"

/** A decision of each standing an approval may name. */
const decisionFiles: Tree = {
  [answeredDecision]: answeredText,
  [openDecision]: decisionText({ type: "Decision", state: "open" }),
  [supersededDecision]: decisionText({ type: "Decision", state: "superseded" }),
  [outsideDecision]: answeredText,
  [noteDecision]: decisionText({ type: "Note", state: "answered" }),
  [untitledDecision]: `---\ntype: Decision\ndate: 2026-12-03\nstate: answered\n---\n\n${approving(approvedFiles)}\n`,
  [undatedDecision]: `---\ntype: Decision\ntitle: "an unsafeAssert approval"\nstate: answered\n---\n\n${approving(approvedFiles)}\n`
}

/** An entry the binding tests cite decisions for: its file and its reason, longer than a wrapped line's share. */
const bound = "packages/x/src/gap.ts"
const boundReason = "a library typing gap: the platform's own type names no such field on the event it hands us"
const boundCall = `unsafeAssert<number>(1, ${json(boundReason)});`
const boundHead = `${bound} unsafeAssert reason ${boundReason} is a new approval against base and names`
const neitherDecision = "decisions/2026-12-03-neither.md"
const pathDecision = "decisions/2026-12-03-path.md"
const reasonDecision = "decisions/2026-12-03-reason.md"
const bothDecision = "decisions/2026-12-03-both.md"

/** Main, with `a.ts` approved, before the bound entry comes in. */
const boundBaseline: Tree = { ...files, "a.ts": call, [unsafeAssertionsLedger]: json({ "a.ts": { gap: 1 } }) }

/** The change that brings the bound entry in, citing `decision`. */
const citing = (decision: string): Tree => ({
  [bound]: boundCall,
  [unsafeAssertionsLedger]: json({ "a.ts": { gap: 1 }, [bound]: { [boundReason]: { count: 1, decision } } })
})

describe("laws assertions", () => {
  it("reads unsafe calls with literal reasons, including import aliases and namespace access", () => {
    expect(
      unsafeCalls({
        file: "a.ts",
        source: 'import { unsafeAssert as trust } from "@beep/unsafe-assert"; trust<number>(1, "library gap");'
      })
    ).toEqual([UnsafeCall.Literal({ reason: "library gap" })])
    expect(
      unsafeCalls({
        file: "a.ts",
        source: 'import * as Unsafe from "@beep/unsafe-assert"; Unsafe.unsafeAssert(1, reason);'
      })
    ).toEqual([UnsafeCall.Indirect()])
  })

  it("tracks aliases imported directly from helper source, including compiled extension spellings", () => {
    for (const path of [
      "../../foundation/typing/unsafe-assert/src/unsafeAssert.ts",
      "../../foundation/typing/unsafe-assert/src/unsafeAssert.js",
      "@beep/unsafe-assert/src/unsafeAssert"
    ]) {
      expect(
        unsafeCalls({ file: "a.ts", source: `import { unsafeAssert as trust } from "${path}"; trust(1, "gap")` })
      ).toEqual([UnsafeCall.Literal({ reason: "gap" })])
      expect(
        A.some(
          unsafeCalls({ file: "a.ts", source: `export { unsafeAssert as trust } from "${path}"` }),
          UnsafeCall.$is("Indirect")
        )
      ).toBe(true)
    }
  })

  it("refuses indirect helper values, computed unknown access, templates and re-exports but ignores type references", () => {
    const named = 'import { unsafeAssert as trust } from "@beep/unsafe-assert"; '
    const namespace = 'import * as Unsafe from "@beep/unsafe-assert"; '
    for (const source of [
      `${named}const alias = trust; alias(1, "gap")`,
      `${named}invoke(trust)`,
      `${named}export { trust }`,
      `${named}trust(1, \`gap\`)`,
      `${namespace}const { unsafeAssert } = Unsafe`,
      `${namespace}Unsafe[key](1, "gap")`,
      'const { unsafeAssert: trust } = require("@beep/unsafe-assert"); trust(1, "gap")',
      'import("@beep/unsafe-assert").then(({ unsafeAssert: trust }) => trust(1, "gap"))',
      'export * from "@beep/unsafe-assert"',
      'export { unsafeAssert as trust } from "@beep/unsafe-assert"'
    ])
      expect(A.some(unsafeCalls({ file: "a.ts", source }), UnsafeCall.$is("Indirect"))).toBe(true)
    expect(unsafeCalls({ file: "a.ts", source: `${named}type Helper = typeof trust` })).toEqual([])
    expect(unsafeCalls({ file: "a.ts", source: `${namespace}Unsafe["unsafeAssert"](1, "gap")` })).toEqual([
      UnsafeCall.Literal({ reason: "gap" })
    ])
  })

  it.effect(
    "refuses unlisted, nonliteral and stale unsafe reasons, and a same-change approval that names no decision",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "packages/x/src/unsafe.ts"
      const call =
        'import { unsafeAssert } from "@beep/unsafe-assert"; export const n = unsafeAssert<number>(1, "library gap")'
      const baseline = { ...files, [file]: call, [unsafeAssertionsLedger]: json({ [file]: { "library gap": 1 } }) }
      const clean = yield* inTree(baseline, inRepository())
      expect(clean).toEqual([
        "out: assertions:check OK  the type-assertion ban's lists name 7 files, each still holding one"
      ])
      for (const changed of [
        { [file]: Str.replace('"library gap"', "reason")(call) },
        { [unsafeAssertionsLedger]: json({}) },
        { [file]: "export const n = 1" },
        {
          [file]: Str.replace('"library gap"', '"new gap"')(call),
          [unsafeAssertionsLedger]: json({ [file]: { "new gap": 1 } })
        }
      ]) {
        const said = yield* inTree(baseline, inRepository(changed))
        expect(A.some(said, (line) => Str.startsWith("err:")(line))).toBe(true)
      }
    })
  )

  it.effect(
    "counts prototype-shaped literal reasons as own keys, so they cannot escape approval",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "a.ts"
      const said = yield* inTree(files, inRepository({ [file]: 'unsafeAssert(1, "__proto__")' }))
      expect(A.some(said, Str.includes("__proto__: source has 1, ledger has 0"))).toBe(true)
    })
  )

  it.effect(
    "refuses a helper override at another path and more than one compiler claim",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const more = yield* inTree(files, inRepository({ [unsafeAssertFile]: `${asserting}${asserting}` }))
      expect(A.some(more, Str.includes("exactly its one compiler claim"))).toBe(true)
      const moved = yield* inTree(
        files,
        inRepository({ [assertionsConfig]: config([first, second, ["other.ts"]], {}) })
      )
      expect(A.some(moved, Str.includes("not the profile this law holds"))).toBe(true)
    })
  )

  it.effect(
    "retires legacy own assertion entries only after every assertion is gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "retired.ts"
      const baseline = { ...files, [file]: "export const n = 1", [ledgerPath]: ledgerOf([...first, ...second, file]) }
      const clean = yield* inTree(baseline, inRepository())
      expect(A.some(clean, Str.startsWith("err:"))).toBe(false)
      const returned = yield* inTree(baseline, inRepository({ [file]: asserting }))
      expect(A.some(returned, Str.includes("retired.ts"))).toBe(true)
    })
  )

  it.effect(
    "refuses a raised count and a new file written as a count alone, and fifteen calls",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "a.ts"
      const baseline = { ...files, [file]: call, [unsafeAssertionsLedger]: json({ [file]: { gap: 1 } }) }
      const raised = yield* inTree(
        baseline,
        inRepository({ [file]: `${call}${call}`, [unsafeAssertionsLedger]: json({ [file]: { gap: 2 } }) })
      )
      expect(raised).toContain(
        `err:   a.ts unsafeAssert reason gap raises its approval from 1 to 2 against base and names no decision. ${write(2)}`
      )
      const added = yield* inTree(
        baseline,
        inRepository({ "new.ts": call, [unsafeAssertionsLedger]: json({ [file]: { gap: 1 }, "new.ts": { gap: 1 } }) })
      )
      expect(added).toContain(
        `err:   new.ts unsafeAssert reason gap is a new approval against base and names no decision. ${write(1)}`
      )
      const many = yield* inTree(
        baseline,
        inRepository({
          [file]: A.join(A.replicate(call, 15), ""),
          [unsafeAssertionsLedger]: json({ [file]: { gap: 15 } })
        })
      )
      expect(many).toContain("err:   unsafeAssert has 15 calls: fewer than 15 are allowed")
    })
  )

  it.effect(
    "refuses a new approval whose decision is missing, open, superseded, outside a decisions folder or no decision, each in its sentence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const baseline = {
        ...files,
        ...decisionFiles,
        "a.ts": call,
        [unsafeAssertionsLedger]: json({ "a.ts": { gap: 1 } })
      }
      const head = "err:   new.ts unsafeAssert reason gap is a new approval against base and names"
      for (const [decision, why] of [
        ["decisions/2026-12-03-missing.md", "which is not in the tree"],
        [openDecision, `whose state is open, not answered${asStaged}`],
        [supersededDecision, `whose state is superseded, not answered${asStaged}`],
        [
          outsideDecision,
          "which is not in a decisions folder (decisions/, explorations/<packet>/decisions/ or goals/<goal>/decisions/)"
        ],
        [
          noteDecision,
          `whose frontmatter is not a decision's (type: Decision, a title, a date and a state)${asStaged}`
        ],
        [
          untitledDecision,
          `whose frontmatter is not a decision's (type: Decision, a title, a date and a state)${asStaged}`
        ],
        [
          undatedDecision,
          `whose frontmatter is not a decision's (type: Decision, a title, a date and a state)${asStaged}`
        ],
        [
          `./${answeredDecision}`,
          "which is not in a decisions folder (decisions/, explorations/<packet>/decisions/ or goals/<goal>/decisions/): write it from the repository's root, with no ./ or leading /"
        ],
        [
          `/${answeredDecision}`,
          "which is not in a decisions folder (decisions/, explorations/<packet>/decisions/ or goals/<goal>/decisions/): write it from the repository's root, with no ./ or leading /"
        ]
      ] as const) {
        const said = yield* inTree(
          baseline,
          inRepository({
            "new.ts": call,
            [unsafeAssertionsLedger]: json({ "a.ts": { gap: 1 }, "new.ts": { gap: { count: 1, decision } } })
          })
        )
        expect(said).toContain(`${head} ${decision}, ${why}. ${write(1)}`)
      }
      const answered = yield* inTree(
        baseline,
        inRepository({
          "new.ts": call,
          [unsafeAssertionsLedger]: json({
            "a.ts": { gap: 1 },
            "new.ts": { gap: { count: 1, decision: answeredDecision } }
          })
        })
      )
      expect(answered).toEqual([ok])
    })
  )

  it.effect(
    "refuses a decision git does not hold as a file: a link, one ignored, one never added and a folder, each in its sentence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const answered = answeredText
      const baseline = {
        ...files,
        "notes/x.md": answered,
        "a.ts": call,
        [unsafeAssertionsLedger]: json({ "a.ts": { gap: 1 } })
      }
      const naming = (decision: string): Tree => ({
        "new.ts": call,
        [unsafeAssertionsLedger]: json({ "a.ts": { gap: 1 }, "new.ts": { gap: { count: 1, decision } } })
      })
      const head = "err:   new.ts unsafeAssert reason gap is a new approval against base and names"
      const linked = "which git holds as a link, not a file"
      const untracked = "which is not a file git tracks (a decision comes in committed: git add it)"
      for (const [decision, steps, why] of [
        // A link into the repository, at a note outside any decisions folder, committed on main.
        [
          "decisions/link.md",
          {
            main: [
              ["mkdir", "-p", "decisions"],
              ["ln", "-s", "../notes/x.md", "decisions/link.md"]
            ]
          },
          linked
        ],
        // A link out of the repository, committed on main.
        [
          "decisions/out.md",
          {
            main: [
              ["mkdir", "-p", "decisions"],
              ["ln", "-s", "../../out.md", "decisions/out.md"]
            ]
          },
          linked
        ],
        // A link added in the change.
        [
          "decisions/new-link.md",
          {
            then: [
              ["mkdir", "-p", "decisions"],
              ["ln", "-s", "../notes/x.md", "decisions/new-link.md"],
              ["git", "add", "--all"]
            ]
          },
          linked
        ],
        // An answered decision that git ignores and never committed.
        [
          "decisions/ign.md",
          { after: { ".gitignore": "decisions/ign.md\n", "decisions/ign.md": answered } },
          untracked
        ],
        // An answered decision written in the change and never added.
        ["decisions/2026-12-03-unadded.md", { after: { "decisions/2026-12-03-unadded.md": answered } }, untracked],
        // A folder named like a decision, empty or holding a decision added in the change.
        ["decisions/dir.md", { then: [["mkdir", "-p", "decisions/dir.md"]] }, untracked],
        [
          "decisions/held.md",
          { after: { "decisions/held.md/x.md": answered }, then: [["git", "add", "--all"]] },
          untracked
        ]
      ] as const) {
        const said = yield* inTree(
          baseline,
          inRepositoryWith({
            main: "main" in steps ? steps.main : [],
            after: { ...naming(decision), ...("after" in steps ? steps.after : {}) },
            then: "then" in steps ? steps.then : []
          })
        )
        expect(said).toContain(`${head} ${decision}, ${why}. ${write(1)}`)
      }
      // A decision written in the change and added passes, as an answer is written the moment it is given.
      const added = yield* inTree(
        baseline,
        inRepositoryWith({
          after: { ...naming("decisions/2026-12-03-added.md"), "decisions/2026-12-03-added.md": answered },
          then: [["git", "add", "decisions/2026-12-03-added.md"]]
        })
      )
      expect(added).toEqual([ok])
    })
  )

  it.effect(
    "lets an answered decision of a goal's log in, and refuses one whose frontmatter is never closed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const goalDecision = "goals/g/decisions/2026-12-03-a.md"
      const unclosed = "decisions/2026-12-03-unclosed.md"
      const baseline = {
        ...files,
        [goalDecision]: answeredText,
        [unclosed]: '---\ntype: Decision\ntitle: "t"\ndate: 2026-12-03\n\nThe body.\nstate: answered\n',
        "a.ts": call,
        [unsafeAssertionsLedger]: json({ "a.ts": { gap: 1 } })
      }
      const naming = (decision: string) =>
        inRepository({
          "new.ts": call,
          [unsafeAssertionsLedger]: json({ "a.ts": { gap: 1 }, "new.ts": { gap: { count: 1, decision } } })
        })
      const ofGoal = yield* inTree(baseline, naming(goalDecision))
      expect(ofGoal).toEqual([ok])
      const neverClosed = yield* inTree(baseline, naming(unclosed))
      expect(neverClosed).toContain(
        `err:   new.ts unsafeAssert reason gap is a new approval against base and names ${unclosed}, whose frontmatter is not a decision's (type: Decision, a title, a date and a state)${asStaged}. ${write(1)}`
      )
    })
  )

  it.effect(
    "judges every approval against an empty base when the base holds no part of the ledger",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const baseline = { ...R.remove(files, unsafeAssertionsLedger), ...decisionFiles }
      const bare = yield* inTree(
        baseline,
        inRepository({ "a.ts": call, [unsafeAssertionsLedger]: json({ "a.ts": { gap: 1 } }) })
      )
      expect(bare).toContain(
        `err:   a.ts unsafeAssert reason gap is a new approval against base and names no decision. ${write(1)}`
      )
      const named = yield* inTree(
        baseline,
        inRepository({
          "a.ts": call,
          [unsafeAssertionsLedger]: json({ "a.ts": { gap: { count: 1, decision: answeredDecision } } })
        })
      )
      expect(named).toEqual([ok])
    })
  )

  it.effect(
    "lets a raised count in only with an answered decision",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const baseline = {
        ...files,
        ...decisionFiles,
        "a.ts": call,
        [unsafeAssertionsLedger]: json({ "a.ts": { gap: 1 } })
      }
      const raisedTo = (decision: string) =>
        inRepository({
          "a.ts": `${call}${call}`,
          [unsafeAssertionsLedger]: json({ "a.ts": { gap: { count: 2, decision } } })
        })
      const open = yield* inTree(baseline, raisedTo(openDecision))
      expect(open).toContain(
        `err:   a.ts unsafeAssert reason gap raises its approval from 1 to 2 against base and names ${openDecision}, whose state is open, not answered${asStaged}. ${write(2)}`
      )
      const answered = yield* inTree(baseline, raisedTo(answeredDecision))
      expect(answered).toEqual([ok])
    })
  )

  it.effect(
    "lets an answered decision in only when its text holds the entry's path and its exact reason, each lack in its sentence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const decisions: Tree = {
        [neitherDecision]: decisionText({ type: "Decision", state: "answered", body: "Approved: another claim." }),
        [pathDecision]: decisionText({ type: "Decision", state: "answered", body: `Approved for \`${bound}\`.` }),
        [reasonDecision]: decisionText({ type: "Decision", state: "answered", body: `Approved: "${boundReason}".` }),
        [bothDecision]: decisionText({
          type: "Decision",
          state: "answered",
          body: `- Answer: approved for \`${bound}\`, the reason "${boundReason}".`
        })
      }
      for (const [decision, sentence] of [
        [
          neitherDecision,
          `${boundHead} ${neitherDecision}, answered, whose text holds neither the path ${bound} nor the reason. Add to ${neitherDecision}: the path ${bound} and the reason, word for word ${spacing}${asStaged}`
        ],
        [
          pathDecision,
          `${boundHead} ${pathDecision}, answered, whose text does not hold the reason word for word. Add to ${pathDecision}: the reason, word for word ${spacing}${asStaged}`
        ],
        [
          reasonDecision,
          `${boundHead} ${reasonDecision}, answered, whose text does not hold the path ${bound}. Add to ${reasonDecision}: the path ${bound} ${unseen}${asStaged}`
        ]
      ] as const) {
        const said = yield* inTree({ ...boundBaseline, ...decisions }, inRepository(citing(decision)))
        expect(said).toEqual([
          `err: assertions:check FAIL  the type-assertion ban's lists (${assertionsConfig}) do not hold:`,
          `err:   ${sentence}`
        ])
      }
      const both = yield* inTree({ ...boundBaseline, ...decisions }, inRepository(citing(bothDecision)))
      expect(both).toEqual([ok])
    })
  )

  it.effect(
    "reads a reason wrapped over two or three lines of the decision as the same words",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const words = Str.split(" ")(boundReason)
      for (const body of [
        `- Answer: approved for \`${bound}\`, the reason "${A.join(A.take(words, 6), " ")}\n  ${A.join(A.drop(words, 6), " ")}".`,
        `- Answer: approved for \`${bound}\`, the reason "${A.join(A.take(words, 3), " ")}\n  ${A.join(A.take(A.drop(words, 3), 4), " ")}\n\t${A.join(A.drop(words, 7), "  ")}".`
      ]) {
        const said = yield* inTree(
          { ...boundBaseline, [bothDecision]: decisionText({ type: "Decision", state: "answered", body }) },
          inRepository(citing(bothDecision))
        )
        expect(said).toEqual([ok])
      }
    })
  )

  it.effect(
    "refuses a decision whose reason differs by one word or by case",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      for (const reason of [
        Str.replace("names no such", "has no such")(boundReason),
        Str.replace("a library", "a Library")(boundReason)
      ]) {
        const said = yield* inTree(
          {
            ...boundBaseline,
            [bothDecision]: decisionText({
              type: "Decision",
              state: "answered",
              body: `- Answer: approved for \`${bound}\`, the reason "${reason}".`
            })
          },
          inRepository(citing(bothDecision))
        )
        expect(said).toContain(
          `err:   ${boundHead} ${bothDecision}, answered, whose text does not hold the reason word for word. Add to ${bothDecision}: the reason, word for word ${spacing}${asStaged}`
        )
      }
    })
  )

  it.effect(
    "takes the path only where it stands whole: a longer name or a longer path around it is not it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const answered = (body: string) => decisionText({ type: "Decision", state: "answered", body })
      for (const body of [
        `- Answer: approved for \`${bound}x\`, the reason "${boundReason}".`,
        `- Answer: approved for \`packages/x/src/gap.tsx\`, the reason "${boundReason}".`,
        `- Answer: approved for \`other/${bound}\`, the reason "${boundReason}".`,
        `- Answer: approved for \`${bound}/more\` and \`${bound}.bak\`, the reason "${boundReason}".`
      ]) {
        const said = yield* inTree(
          { ...boundBaseline, [bothDecision]: answered(body) },
          inRepository(citing(bothDecision))
        )
        expect(said).toEqual([
          `err: assertions:check FAIL  the type-assertion ban's lists (${assertionsConfig}) do not hold:`,
          `err:   ${boundHead} ${bothDecision}, answered, whose text does not hold the path ${bound}. Add to ${bothDecision}: the path ${bound} ${unseen}${asStaged}`
        ])
      }
      for (const text of [
        answered(`- Answer: approved for \`${bound}\`, the reason "${boundReason}".`),
        answered(`- Answer: approved for "${bound}", the reason "${boundReason}".`),
        answered(`- Answer: approved for '${bound}', the reason "${boundReason}".`),
        answered(`- Answer: approved for ${bound}, the reason "${boundReason}".`),
        answered(`- Answer: approved for ${bound}: the reason "${boundReason}".`),
        answered(`- Answer: the reason "${boundReason}" is approved in ${bound}.`),
        answered(`- Answer: approved for packages/x/src/gap.tsx, the reason "${boundReason}", and later ${bound}.`),
        Str.trimEnd(answered(`- Answer: the reason "${boundReason}" is approved in ${bound}`))
      ]) {
        const said = yield* inTree({ ...boundBaseline, [bothDecision]: text }, inRepository(citing(bothDecision)))
        expect(said).toEqual([ok])
      }
    })
  )

  it("finds a path at the very start and the very end of a text, and never as part of a longer one", () => {
    expect(holdsPath(`${bound} is approved`, bound)).toBe(true)
    expect(holdsPath(`approved: ${bound}`, bound)).toBe(true)
    expect(holdsPath(bound, bound)).toBe(true)
    expect(holdsPath(`${bound}x ${bound}`, bound)).toBe(true)
    expect(holdsPath(`${bound}x`, bound)).toBe(false)
    expect(holdsPath(`a${bound}`, bound)).toBe(false)
    expect(holdsPath(`${bound}.`, bound)).toBe(true)
    expect(holdsPath(`${bound}.tsx`, bound)).toBe(false)
    expect(holdsPath(bound)(`-${bound} `)).toBe(false)
  })

  it.effect(
    "reads nothing a reader of the page never sees: a path and reason inside an HTML comment are not there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const hidden = yield* inTree(
        {
          ...boundBaseline,
          [bothDecision]: decisionText({
            type: "Decision",
            state: "answered",
            body: `Approved: another claim.\n<!-- approved for \`${bound}\`, the reason "${boundReason}" -->`
          })
        },
        inRepository(citing(bothDecision))
      )
      expect(hidden).toEqual([
        `err: assertions:check FAIL  the type-assertion ban's lists (${assertionsConfig}) do not hold:`,
        `err:   ${boundHead} ${bothDecision}, answered, whose text holds neither the path ${bound} nor the reason. Add to ${bothDecision}: the path ${bound} and the reason, word for word ${spacing}${asStaged}`
      ])
      const honest = yield* inTree(
        {
          ...boundBaseline,
          [bothDecision]: decisionText({
            type: "Decision",
            state: "answered",
            body: `<!-- a note -->\n- Answer: approved for \`${bound}\`, the reason "${boundReason}".\n<!--\n  another\n-->`
          })
        },
        inRepository(citing(bothDecision))
      )
      expect(honest).toEqual([ok])
    })
  )

  it.effect(
    "reads any whitespace as one space and accents in either Unicode form, and eases nothing else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const decided = ({ reason, written }: { readonly reason: string; readonly written: string }) =>
        inTree(
          {
            ...boundBaseline,
            [bothDecision]: decisionText({
              type: "Decision",
              state: "answered",
              body: `- Answer: approved for \`${bound}\`, the reason "${written}".`
            })
          },
          inRepository({
            [bound]: `unsafeAssert<number>(1, ${json(reason)});`,
            [unsafeAssertionsLedger]: json({
              "a.ts": { gap: 1 },
              [bound]: { [reason]: { count: 1, decision: bothDecision } }
            })
          })
        )
      const refusal = (reason: string) =>
        `err:   ${bound} unsafeAssert reason ${reason} is a new approval against base and names ${bothDecision}, answered, whose text does not hold the reason word for word. Add to ${bothDecision}: the reason, word for word ${spacing}${asStaged}`
      // A non-breaking space, a line separator and a byte-order mark, each where the reason has a space.
      for (const space of ["\u00A0", "\u2028", "\uFEFF"]) {
        const spaced = yield* decided({
          reason: boundReason,
          written: Str.replace("typing gap", `typing${space}gap`)(boundReason)
        })
        expect(spaced).toEqual([ok])
      }
      const composed = "a gap the caf\u00E9 type leaves"
      const decomposed = "a gap the cafe\u0301 type leaves"
      const composedInSource = yield* decided({ reason: composed, written: decomposed })
      expect(composedInSource).toEqual([ok])
      const decomposedInSource = yield* decided({ reason: decomposed, written: composed })
      expect(decomposedInSource).toEqual([ok])
      const typographic = yield* decided({
        reason: boundReason,
        written: Str.replace("platform's", "platform\u2019s")(boundReason)
      })
      expect(typographic).toContain(refusal(boundReason))
      const joined = yield* decided({
        reason: boundReason,
        written: Str.replace("typing gap", "typinggap")(boundReason)
      })
      expect(joined).toContain(refusal(boundReason))
      const apart = yield* decided({ reason: "a b", written: "ab" })
      expect(apart).toContain(refusal("a b"))
      // A zero-width space is no whitespace, and stays in the decision's words.
      const invisible = yield* decided({
        reason: boundReason,
        written: Str.replace("typing gap", "typing \u200Bgap")(boundReason)
      })
      expect(invisible).toContain(refusal(boundReason))
    })
  )

  it.effect(
    "refuses the branch's own decision, answered and real, cited for an entry it does not name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const own = "explorations/ideal-architecture/decisions/2026-12-03-an-unsafe-assert-approval-names-its-decision.md"
      // The decision as this repository holds it, read from its root.
      const text = yield* inTree(
        {},
        Effect.gen(function* () {
          const repo = yield* Repo
          return yield* repo.text(repo.resolve(import.meta.dirname, "../../../../..", own))
        })
      )
      expect(text).toContain("state: answered")
      const said = yield* inTree({ ...boundBaseline, [own]: text }, inRepository(citing(own)))
      expect(said).toContain(
        `err:   ${boundHead} ${own}, answered, whose text holds neither the path ${bound} nor the reason. Add to ${own}: the path ${bound} and the reason, word for word ${spacing}${asStaged}`
      )
    })
  )

  it.effect(
    "takes one decision for several entries, each by its own path and reason",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const several = "decisions/2026-12-03-several.md"
      const baseline = {
        ...files,
        [several]: decisionText({ type: "Decision", state: "answered", body: approving(["new.ts", "b.ts"]) }),
        "a.ts": call,
        [unsafeAssertionsLedger]: json({ "a.ts": { gap: 1 } })
      }
      const named = (paths: ReadonlyArray<string>) =>
        inRepository({
          ...R.fromEntries(A.map(paths, (path) => [path, call] as const)),
          [unsafeAssertionsLedger]: json({
            "a.ts": { gap: 1 },
            ...R.fromEntries(A.map(paths, (path) => [path, { gap: { count: 1, decision: several } }] as const))
          })
        })
      const both = yield* inTree(baseline, named(["new.ts", "b.ts"]))
      expect(both).toEqual([ok])
      const third = yield* inTree(baseline, named(["new.ts", "b.ts", "c.ts"]))
      expect(third).toEqual([
        `err: assertions:check FAIL  the type-assertion ban's lists (${assertionsConfig}) do not hold:`,
        `err:   c.ts unsafeAssert reason gap is a new approval against base and names ${several}, answered, whose text does not hold the path c.ts. Add to ${several}: the path c.ts ${unseen}${asStaged}`
      ])
    })
  )

  it.effect(
    "does not judge an entry that only moved with a rename git sees, and holds a raised one to its path now",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const old = "packages/x/src/old.ts"
      const moved = "packages/x/src/renamed.ts"
      const onlyOld = "decisions/2026-12-03-old.md"
      // A file long enough that git reads it moved, with or without one more call.
      const source = `${A.join(
        A.makeBy(20, (i) => `export const n${i} = ${i}`),
        "\n"
      )}\n${call}\n`
      const baseline = {
        ...files,
        [onlyOld]: decisionText({ type: "Decision", state: "answered", body: approving([old]) }),
        [old]: source,
        [unsafeAssertionsLedger]: json({ [old]: { gap: { count: 1, decision: onlyOld } } })
      }
      const movedTo = (after: Tree) =>
        inRepositoryWith({
          after,
          then: [
            ["git", "add", "--all"],
            ["git", "mv", old, moved]
          ]
        })
      const unchanged = yield* inTree(
        baseline,
        movedTo({ [unsafeAssertionsLedger]: json({ [moved]: { gap: { count: 1, decision: onlyOld } } }) })
      )
      expect(unchanged).toEqual([ok])
      const raised = yield* inTree(
        baseline,
        movedTo({
          [old]: `${source}${call}\n`,
          [unsafeAssertionsLedger]: json({ [moved]: { gap: { count: 2, decision: onlyOld } } })
        })
      )
      expect(raised).toContain(
        `err:   ${moved} unsafeAssert reason gap raises its approval from 1 to 2 against base and names ${onlyOld}, answered, whose text does not hold the path ${moved}. Add to ${onlyOld}: the path ${moved} ${unseen}${asStaged}`
      )
    })
  )

  it.effect(
    "passes a lowered or unchanged approval in either form, and does not read its decision",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const twice = `${call}${call}`
      const counted = {
        ...files,
        ...decisionFiles,
        "a.ts": twice,
        [unsafeAssertionsLedger]: json({ "a.ts": { gap: 2 } })
      }
      const decided = {
        ...counted,
        [unsafeAssertionsLedger]: json({ "a.ts": { gap: { count: 2, decision: answeredDecision } } })
      }
      for (const [baseline, after] of [
        [counted, { "a.ts": call, [unsafeAssertionsLedger]: json({ "a.ts": { gap: 1 } }) }],
        [
          counted,
          {
            "a.ts": call,
            [unsafeAssertionsLedger]: json({
              "a.ts": { gap: { count: 1, decision: "decisions/2026-12-03-missing.md" } }
            })
          }
        ],
        [counted, { [unsafeAssertionsLedger]: json({ "a.ts": { gap: { count: 2, decision: openDecision } } }) }],
        [decided, {}],
        [decided, { [unsafeAssertionsLedger]: json({ "a.ts": { gap: 2 } }) }],
        [
          decided,
          {
            "a.ts": call,
            [unsafeAssertionsLedger]: json({ "a.ts": { gap: { count: 1, decision: answeredDecision } } })
          }
        ],
        // Main lists it with its decision, and the decision is later superseded: the line stays without a word.
        [decided, { [answeredDecision]: decisionText({ type: "Decision", state: "superseded" }) }]
      ] as const) {
        const said = yield* inTree(baseline, inRepository(after))
        expect(said).toEqual([ok])
      }
    })
  )

  it.effect(
    "judges a package's first ledger part entry by entry while other packages' parts are on main",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const own = "packages/a/src/a.ts"
      const fresh = "packages/b/test/b.test.ts"
      const freshPart = `packages/b/${unsafeAssertionsLedger}`
      const baseline = {
        ...files,
        ...decisionFiles,
        "packages/a/package.json": json({ name: "a" }),
        "packages/b/package.json": json({ name: "b" }),
        [own]: call,
        [`packages/a/${unsafeAssertionsLedger}`]: json({ [own]: { gap: 1 } })
      }
      const bare = yield* inTree(baseline, inRepository({ [fresh]: call, [freshPart]: json({ [fresh]: { gap: 1 } }) }))
      expect(bare).toContain(
        `err:   ${fresh} unsafeAssert reason gap is a new approval against base and names no decision. ${write(1)}`
      )
      const named = yield* inTree(
        baseline,
        inRepository({
          [fresh]: call,
          [freshPart]: json({ [fresh]: { gap: { count: 1, decision: answeredDecision } } })
        })
      )
      expect(named).toEqual([ok])
    })
  )

  it.effect(
    "counts both forms toward the cap, and refuses a line that is neither form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const baseline = {
        ...files,
        ...decisionFiles,
        "a.ts": call,
        [unsafeAssertionsLedger]: json({ "a.ts": { gap: 1 } })
      }
      const many = yield* inTree(
        baseline,
        inRepository({
          "a.ts": A.join(A.replicate(call, 8), ""),
          "b.ts": A.join(A.replicate(call, 7), ""),
          [unsafeAssertionsLedger]: json({
            "a.ts": { gap: { count: 8, decision: answeredDecision } },
            "b.ts": { gap: { count: 7, decision: answeredDecision } }
          })
        })
      )
      expect(many).toEqual([
        `err: assertions:check FAIL  the type-assertion ban's lists (${assertionsConfig}) do not hold:`,
        "err:   unsafeAssert has 15 calls: fewer than 15 are allowed"
      ])
      for (const line of [
        { count: 1, decision: answeredDecision, by: "me" },
        { count: 0, decision: answeredDecision },
        { count: 1 }
      ]) {
        const said = yield* inTree(
          baseline,
          inRepository({ [unsafeAssertionsLedger]: json({ "a.ts": { gap: line } }) })
        )
        expect(said).toContain(
          `err:   ${unsafeAssertionsLedger} is not a ledger: file -> string-literal reason -> positive count, or { "count": n, "decision": "<an answered decision file, from the root>" }`
        )
      }
    })
  )

  it.effect(
    "leaves an approval's decision as written when `laws lower` rewrites the ledgers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const part = json({ "a.ts": { gap: { count: 1, decision: answeredDecision } } })
      const said = yield* inTree(
        { ...files, ...decisionFiles, "a.ts": call, [unsafeAssertionsLedger]: part },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          const lowered = yield* sweepLower()
          return {
            lowered: printed(render(sweepSentence)(lowered)),
            part: yield* repo.text(repo.join(repo.root, unsafeAssertionsLedger))
          }
        })
      )
      expect(said.lowered).toEqual(["out: 0 files lowered in 0 ledgers"])
      expect(said.part).toBe(part)
    })
  )

  it.effect(
    "takes each HTML comment out with nothing in its place, ends one where HTML does, and hides what an unclosed one opens",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const decided = (body: string) =>
        inTree(
          { ...boundBaseline, [bothDecision]: decisionText({ type: "Decision", state: "answered", body }) },
          inRepository(citing(bothDecision))
        )
      const failed = `err: assertions:check FAIL  the type-assertion ban's lists (${assertionsConfig}) do not hold:`
      const noPath = `err:   ${boundHead} ${bothDecision}, answered, whose text does not hold the path ${bound}. Add to ${bothDecision}: the path ${bound} ${unseen}${asStaged}`
      const noReason = `err:   ${boundHead} ${bothDecision}, answered, whose text does not hold the reason word for word. Add to ${bothDecision}: the reason, word for word ${spacing}${asStaged}`
      // The page shows a longer name where the comment was, so the path does not stand whole there.
      for (const body of [
        `- Answer: approved for x<!-- -->${bound}, the reason "${boundReason}".`,
        `- Answer: approved for ${bound}<!-- -->x, the reason "${boundReason}".`,
        `- Answer: the reason "${boundReason}". <!-- never closed, and then ${bound}`
      ]) {
        const said = yield* decided(body)
        expect(said).toEqual([failed, noPath])
      }
      const joined = yield* decided(
        `- Answer: approved for \`${bound}\`, the reason "${Str.replace("typing gap", "typing<!---->gap")(boundReason)}".`
      )
      expect(joined).toEqual([failed, noReason])
      // A comment on a line of its own leaves the line breaks around it, so the words on either side stay apart; a
      // comment ends at `--!>` too, and `<!-->` and `<!--->` are empty, as HTML reads them.
      for (const body of [
        `- Answer: approved for \`${bound}\`, the reason "${Str.replace("typing gap", "typing\n<!-- a note -->\ngap")(boundReason)}".`,
        `<!-- a note --!>\n- Answer: approved for \`${bound}\`, the reason "${boundReason}".`,
        `<!-->\n- Answer: approved for \`${bound}\`, the reason "${boundReason}".`,
        `<!--->\n- Answer: approved for \`${bound}\`, the reason "${boundReason}".`
      ]) {
        const said = yield* decided(body)
        expect(said).toEqual([ok])
      }
    })
  )

  it.effect(
    "puts a mark that names nothing where a comment inside code was, since the page shows the comment there, so it never joins a path or a reason",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const decided = (body: string) =>
        inTree(
          { ...boundBaseline, [bothDecision]: decisionText({ type: "Decision", state: "answered", body }) },
          inRepository(citing(bothDecision))
        )
      const failed = `err: assertions:check FAIL  the type-assertion ban's lists (${assertionsConfig}) do not hold:`
      const noPath = `err:   ${boundHead} ${bothDecision}, answered, whose text does not hold the path ${bound}. Add to ${bothDecision}: the path ${bound} ${unseen}${asStaged}`
      const noReason = `err:   ${boundHead} ${bothDecision}, answered, whose text does not hold the reason word for word. Add to ${bothDecision}: the reason, word for word ${spacing}${asStaged}`
      const splitPath = Str.replace(".ts", "<!-- -->.ts")(bound)
      const reason = `the reason "${boundReason}".`
      // The page shows `gap<!-- -->.ts` in each, never `gap.ts`: a code span, one of a longer run, one over two lines,
      // one after an escaped backtick, one after a comment that holds a backtick, a fenced block and an indented one.
      for (const body of [
        `- Answer: approved for \`${splitPath}\`, ${reason}`,
        `- Answer: approved for \`\` ${splitPath} \`\`, ${reason}`,
        `- Answer: approved for \`see\n${splitPath}\`, ${reason}`,
        `- Answer: approved for \\\` and \`${splitPath}\`, ${reason}`,
        `- Answer: <!-- a \` --> approved for \`${splitPath}\`, ${reason}`,
        `Answer: ${reason}\n\n\`\`\`text\n${splitPath}\n\`\`\``,
        `Answer: ${reason}\n\n    ${splitPath}`
      ]) {
        const said = yield* decided(body)
        expect(said).toEqual([failed, noPath])
      }
      // The page shows `typing<!-- --> gap` in the reason's code span, never `typing gap`.
      const splitReason = yield* decided(
        `- Answer: approved for \`${bound}\`, the reason \`${Str.replace("typing gap", "typing<!-- --> gap")(boundReason)}\`.`
      )
      expect(splitReason).toEqual([failed, noReason])
      // A comment in prose beside a code span, or holding a backtick, is still taken out with nothing in its place.
      for (const body of [
        `- Answer: approved for \`${bound}\`<!-- a note -->, ${reason}`,
        `- Answer: <!-- a \` --> approved for \`${bound}\`, ${reason}`,
        `- Answer: approved for \`${bound}\`, the reason "${Str.replace("typing gap", "typing<!-- a note --> gap")(boundReason)}".`
      ]) {
        const said = yield* decided(body)
        expect(said).toEqual([ok])
      }
    })
  )

  it("counts a path as a link's target only where the target is written from the root, as the ledger's key is", () => {
    expect(holdsPath(`[the gap](${bound})`, bound)).toBe(true)
    expect(holdsPath(`[the gap](${bound}#L3)`, bound)).toBe(true)
    expect(holdsPath(`[the gap](../../../${bound})`, bound)).toBe(false)
    expect(holdsPath(`[the gap](./${bound})`, bound)).toBe(false)
    expect(holdsPath(`[${bound}](../../../${bound})`, bound)).toBe(true)
  })

  it("takes a letter, mark or digit of any script, or an invisible format character, beside the path as carrying it on", () => {
    for (const text of [
      `é${bound}`,
      `${bound}é`,
      `${bound}漢`,
      `́${bound}`,
      `٣${bound}`,
      `${bound}٣`,
      `​${bound}`,
      `­${bound}`,
      `${bound}​`,
      `${bound}.é`,
      `${bound}.​x`
    ])
      expect(holdsPath(text, bound)).toBe(false)
    for (const text of [`«${bound}»`, `“${bound}”`, `${bound}。`, `${bound}.`, `${bound}. Next`])
      expect(holdsPath(text, bound)).toBe(true)
  })

  it("reads the path as literal text, tries places that overlap, and names nothing with an empty path", () => {
    const odd = "packages/x/src/[1](x)+.ts"
    expect(holdsPath(`see ${odd}.`, odd)).toBe(true)
    expect(holdsPath("see packages/x/src/1x.ts and packages/x/src/1xx.ts", odd)).toBe(false)
    expect(holdsPath("za a a", "a a")).toBe(true)
    expect(holdsPath("a text", "")).toBe(false)
    expect(holdsPath("", "")).toBe(false)
  })

  it.live(
    "answers for 50,000 places that do not stand whole in time that grows with the text, not with its square",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const text = Str.repeat(50_000)(`a${bound} `)
      const started = yield* Clock.currentTimeMillis
      expect(holdsPath(text, bound)).toBe(false)
      const ended = yield* Clock.currentTimeMillis
      // Read once, it takes milliseconds; the bound is far above that, so a loaded machine passes.
      expect(ended - started).toBeLessThan(2_000)
    })
  )

  it.effect(
    "refuses a decision git holds unmerged, and reads one whose name holds a tab by its whole name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const binding = `- Answer: approved for \`${bound}\`, the reason "${boundReason}".`
      const commit = (message: string): Step => [
        "git",
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.test",
        "-c",
        "commit.gpgsign=false",
        "commit",
        "-q",
        "-m",
        message
      ]
      const conflicted = "decisions/2026-12-03-conflicted.md"
      // Main holds it answered and binding; the branch opens it again, another branch deletes it, and merging the two
      // stops on it, so the index holds it at stages 1 and 3 and at no stage 0.
      const unmerged = yield* inTree(
        { ...boundBaseline, [conflicted]: decisionText({ type: "Decision", state: "answered", body: binding }) },
        inRepositoryWith({
          after: {
            ...citing(conflicted),
            [conflicted]: decisionText({ type: "Decision", state: "open", body: binding })
          },
          then: [
            ["git", "add", "--all"],
            commit("work"),
            ["git", "checkout", "-q", "-b", "gone", "main"],
            ["git", "rm", "-q", conflicted],
            commit("gone"),
            ["git", "merge", "-q", "work"]
          ]
        })
      )
      expect(unmerged).toContain(
        `err:   ${boundHead} ${conflicted}, which git holds unmerged, a conflict not yet settled: settle it and git add it. ${write(1)}`
      )
      const tabbed = "decisions/2026-12-03-a\tb.md"
      const answered = yield* inTree(
        { ...boundBaseline, [tabbed]: decisionText({ type: "Decision", state: "answered", body: binding }) },
        inRepository(citing(tabbed))
      )
      expect(answered).toEqual([ok])
      const open = yield* inTree(
        { ...boundBaseline, [tabbed]: decisionText({ type: "Decision", state: "open", body: binding }) },
        inRepository(citing(tabbed))
      )
      expect(open).toContain(`err:   ${boundHead} ${tabbed}, whose state is open, not answered${asStaged}. ${write(1)}`)
    })
  )

  it.effect(
    "reads the decision as git's index holds it, not as the working file says",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const binding = `- Answer: approved for \`${bound}\`, the reason "${boundReason}".`
      const staged = "decisions/2026-12-03-staged.md"
      // Main holds it open; the working file is answered and binding, and was never added.
      const unadded = yield* inTree(
        { ...boundBaseline, [staged]: decisionText({ type: "Decision", state: "open", body: binding }) },
        inRepository({
          ...citing(staged),
          [staged]: decisionText({ type: "Decision", state: "answered", body: binding })
        })
      )
      expect(unadded).toEqual([
        `err: assertions:check FAIL  the type-assertion ban's lists (${assertionsConfig}) do not hold:`,
        `err:   ${boundHead} ${staged}, whose state is open, not answered${asStaged}. ${write(1)}`
      ])
      // Main holds it answered and binding; the working file is open and binds nothing, and was never added.
      const kept = yield* inTree(
        { ...boundBaseline, [staged]: decisionText({ type: "Decision", state: "answered", body: binding }) },
        inRepository({ ...citing(staged), [staged]: decisionText({ type: "Decision", state: "open" }) })
      )
      expect(kept).toEqual([ok])
    })
  )

  it("reads `cast` of effect/Function under an alias, a namespace, a re-export or a destructuring", () => {
    const uses = (source: string) => castUses({ file: "a.ts", source })
    expect(uses('import { cast } from "effect/Function"')).toEqual([1])
    expect(uses('import { dual,\n  cast as trust } from "effect/Function"')).toEqual([2])
    expect(uses('import * as F from "effect/Function"; F.cast(1)')).toEqual([1])
    expect(uses('import * as F from "effect/Function"\nconst f = F["cast"]')).toEqual([2])
    expect(uses('import * as F from "effect/Function"\nconst { cast } = F')).toEqual([2])
    expect(uses('export { cast } from "effect/Function"')).toEqual([1])
    expect(uses('export * from "effect/Function"')).toEqual([1])
    expect(uses('import { pipe } from "effect/Function"; const cast = 1; pipe(cast)')).toEqual([])
    expect(uses('import * as F from "effect/Function"; F.pipe(1)')).toEqual([])
    expect(uses('import { cast } from "./cast.ts"')).toEqual([])
  })

  it.effect(
    "refuses `cast` in a file of ours",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(
        files,
        inRepository({
          "packages/x/src/c.ts": 'import { cast } from "effect/Function"\nexport const n: number = cast("1")\n'
        })
      )
      expect(said).toContain(
        `err:   packages/x/src/c.ts:1  reaches \`cast\` of effect/Function, a type assertion no rule sees: decode, narrow, or use unsafeAssert with a reason in ${unsafeAssertionsLedger}`
      )
    })
  )

  it("reads an assertion, and not `as const`", () => {
    expect(holdsAssertion({ file: "a.ts", source: asserting })).toBe(true)
    expect(holdsAssertion({ file: "a.ts", source: "export const a = <number>(1)\n" })).toBe(true)
    expect(
      holdsAssertion({ file: "a.ts", source: "export const a = [1] as const\nexport const b = 1 satisfies number\n" })
    ).toBe(false)
    expect(countAssertions({ file: "a.ts", source: "export const a = ({} as { n: number }).n as number\n" })).toBe(2)
  })

  it.effect(
    "passes the profile whose lists are the ones held, each file holding an assertion",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree({ [assertionsConfig]: config(lists, {}), ...files }, inRepository())
      expect(said).toEqual([
        "out: assertions:check OK  the type-assertion ban's lists name 7 files, each still holding one"
      ])
    })
  )

  it.effect(
    "refuses a profile that leaves more out, turns the rule another way, or has a fourth list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      for (const change of [
        { ignorePatterns: [...ignored, "packages/catalog/**"] },
        { rules: { "typescript/consistent-type-assertions": ["error", { assertionStyle: "as" }] } },
        { rules: { "typescript/consistent-type-assertions": "off" } },
        { extends: ["./other.json"] },
        {
          overrides: A.map([...lists, ["l3/f0.ts"]], (files) => ({
            files,
            rules: { "typescript/consistent-type-assertions": "off" }
          }))
        }
      ]) {
        const said = yield* inTree({ ...files, [assertionsConfig]: config(lists, { change }) }, inRepository())
        expect(said[1]).toContain(`${assertionsConfig} is not the profile this law holds`)
      }
    })
  )

  it.effect(
    "holds each listed file at its number, and the lists and the ledger at the same files",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const disable = Str.trim(`oxlint-disable-next-line typescript/consistent-type-assertions`)
      // A file put in a list with no number held, a clean one, and a number held for a file no list names.
      const moved = yield* inTree(
        files,
        inRepository({
          [assertionsConfig]: config([[...first, "l0/extra.ts"], A.drop(second, 1), [unsafeAssertFile]], {}),
          "l0/extra.ts": asserting,
          "l0/f0.ts": "export const a = 1\n",
          "packages/x/src/b.ts": `// ${disable}\nexport const b = 1\n`
        })
      )
      expect(moved).toEqual([
        `err: assertions:check FAIL  the type-assertion ban's lists (${assertionsConfig}) do not hold:`,
        `err:   l0/f0.ts  is listed in ${ledgerPath} but breaks the rule no more: take its line off`,
        `err:   l0/extra.ts  is in one of the lists of ${assertionsConfig} or in its ledger but not both: the two name the same files`,
        `err:   l1/f0.ts  is in one of the lists of ${assertionsConfig} or in its ledger but not both: the two name the same files`,
        "err:   packages/x/src/b.ts:1  a comment that turns the type-assertion rule off (oxlint-disable-next-line): no comment does. Remove it"
      ])
      // One more assertion in a listed file, then its number raised with it in the same commit.
      const twice = `${asserting}export const b = ({} as { m: number })\n`
      const more = yield* inTree(files, inRepository({ "l0/f0.ts": twice }))
      expect(more).toContain(
        `err:   l0/f0.ts  breaks the rule in 2 places, more than the 1 ${ledgerPath} holds it to: a listed file may only lose places. Fix the new ones`
      )
      const raised = yield* inTree(
        files,
        inRepository({
          "l0/f0.ts": twice,
          [ledgerPath]: json({
            ...R.fromEntries(A.map(A.flatten([first, second]), (file) => [file, 1] as const)),
            "l0/f0.ts": 2
          })
        })
      )
      expect(raised).toContain(
        `err:   l0/f0.ts  is held at 2 in ${ledgerPath}, above the 1 main holds it to: a number only falls`
      )
    })
  )
})
