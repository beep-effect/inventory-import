import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { decisions, decisionsSentence } from "../src/commands/Decisions/Decisions.check.ts"
import { legacyValues } from "../src/commands/Decisions/Decisions.data.ts"
import {
  DecisionReference,
  DecisionReferenceFromString,
  DecisionsFinding,
  FreezeFinding,
  SupersedeFinding,
  Wanted
} from "../src/commands/Decisions/Decisions.schema.ts"
import { decisionAgainstMain, freeze, freezeSentence } from "../src/commands/Decisions/Freeze.check.ts"
import { supersedeDecisions, supersedeSentence } from "../src/commands/Decisions/Supersede.task.ts"
import { markedText, referencesOf, supersession, wantedMarks } from "../src/commands/Decisions/Supersession.rules.ts"
import { MainBase } from "../src/commands/Docs/AgainstMain.schema.ts"
import { againstMain } from "../src/commands/Docs/AgainstMain.task.ts"
import { CorpusFinding, corpusCheck } from "../src/commands/Docs/Corpus.check.ts"
import { CorpusLive } from "../src/commands/Docs/Corpus.service.ts"
import { PlanChangesFinding, planChanges } from "../src/commands/Docs/PlanChanges.check.ts"
import { inGitTree, inTree, mergedTwice, onMain, printed, queuedBehind } from "./support/tree.ts"

/** A decision file: its frontmatter's lines between the fences, then its body. */
const decision = (input: {
  readonly front?: ReadonlyArray<string>
  readonly body: string
  readonly date?: string
}): string =>
  A.join(
    [
      "---",
      "type: Decision",
      'title: "One thing"',
      `date: ${input.date ?? "2026-11-29"}`,
      ...(input.front ?? ["state: answered"]),
      "---",
      "",
      input.body
    ],
    "\n"
  )

const file = "explorations/a/decisions/2026-11-29-one-thing.md"
/** The commit main's text is read from, as the freeze names it. */
const base = "0123456789abcdef0123456789abcdef01234567"
const found = FreezeFinding.cases

/** What the freeze says of one decision, main's text against the branch's. */
const against: {
  (after: string): (before: string) => ReadonlyArray<FreezeFinding>
  (before: string, after: string): ReadonlyArray<FreezeFinding>
} = dual(2, (before: string, after: string): ReadonlyArray<FreezeFinding> =>
  decisionAgainstMain({ file, base, before, after })
)

/** The one finding the freeze must make of an edit: the body changed, at a line of the file as the branch has it. */
const refusedAt = (input: { readonly line: number; readonly text: string }) => [
  found.BodyChanged.make({ file, base, ...input })
]

describe("the freeze refuses each of the nine edits made to a decision on main after it landed", () => {
  // Each pair is small and made up, and does what one edit did: five "Confirmed" lines and four notes of supersession
  // or of a question answered elsewhere, found by git log --diff-filter=M over the three kinds of decisions folder.
  const reverse = "- Reverse: rename the file back and change its readers' import lines."
  const confirmed = "- Confirmed: Benjamin confirmed this by dialog with the orchestrator on 2026-12-02."

  it("1. merge-conflicts, ledgers per package (#306): the open question rewritten as answered elsewhere", () => {
    const before = decision({
      body: "Answer: one ledger a package.\n\nOpen for the goal's specification: where the root's counts are kept.\n"
    })
    const after = decision({
      body: "Answer: one ledger a package.\n\nWhere the root's counts are kept was left open here, and is answered in [the root's part](2026-11-29-root-ledger-part.md).\n"
    })
    expect(against(before, after)).toEqual(
      refusedAt({
        line: 10,
        text: "Where the root's counts are kept was left open here, and is answered in [the root's part](2026-11-29-root-ledger-part.md)."
      })
    )
  })

  it("2. merge-conflicts, tiers in the CLI (#324): a clause struck through and a supersession note put in the Answer", () => {
    const before = decision({ body: "Answer: the tier is declared in a registry of laws, one a line.\n" })
    const after = decision({
      body: "Answer: ~~the tier is declared in a registry of laws, one a line~~ (superseded by [no registry](2026-11-29-no-law-registry.md)).\n"
    })
    expect(against(before, after)).toEqual(
      refusedAt({
        line: 8,
        text: "Answer: ~~the tier is declared in a registry of laws, one a line~~ (superseded by [no registry](2026-11-29-no-law-registry.md))."
      })
    )
  })

  it("3. module-taxonomy, the UI layers' batch (#369): 'not asked yet' turned into 'answered on 2026-11-30' with a link", () => {
    const before = decision({ body: "- Found by the dry run and not asked yet: the app layer holds neither.\n" })
    const after = decision({
      body: "- Found by the dry run, and answered on 2026-11-30: the app layer held neither;\n  [it holds both](2026-11-30-the-app-layer-holds-value-and-hook.md).\n"
    })
    expect(against(before, after)).toEqual(
      refusedAt({ line: 8, text: "- Found by the dry run, and answered on 2026-11-30: the app layer held neither;" })
    )
  })

  it("4. module-taxonomy, an in-memory union sits in its rules file (#696): a Confirmed line appended", () => {
    const before = decision({ body: `- Answer: in the rules file.\n${reverse}\n` })
    expect(against(before, decision({ body: `- Answer: in the rules file.\n${reverse}\n${confirmed}\n` }))).toEqual(
      refusedAt({ line: 10, text: confirmed })
    )
  })

  it("5. module-taxonomy, the client's call runtime (#696): a Confirmed line appended", () => {
    const before = decision({ body: `- Answer: call runtime.\n${reverse}\n` })
    expect(against(before, decision({ body: `- Answer: call runtime.\n${reverse}\n${confirmed}\n` }))).toEqual(
      refusedAt({ line: 10, text: confirmed })
    )
  })

  it("6. module-taxonomy, the client's toasts (#696): a Confirmed line appended", () => {
    const before = decision({ body: `- Answer: Toast.browser.ts.\n${reverse}\n` })
    expect(against(before, decision({ body: `- Answer: Toast.browser.ts.\n${reverse}\n${confirmed}\n` }))).toEqual(
      refusedAt({ line: 10, text: confirmed })
    )
  })

  it("7. module-taxonomy, the review region's two write props (#696): a Confirmed line after an indented one", () => {
    const before = decision({ body: "- Reverse: rename both props,\n  `docs/review-table.md` too.\n" })
    const after = decision({ body: `- Reverse: rename both props,\n  \`docs/review-table.md\` too.\n${confirmed}\n` })
    expect(against(before, after)).toEqual(refusedAt({ line: 10, text: confirmed }))
  })

  it("8. module-taxonomy, access-web opens its value and browser files (#710): a Confirmed line appended", () => {
    const before = decision({ body: "- Reverse: move the functions back. Nothing stored or shown changes.\n" })
    const after = decision({
      body: `- Reverse: move the functions back. Nothing stored or shown changes.\n${confirmed}\n`
    })
    expect(against(before, after)).toEqual(refusedAt({ line: 9, text: confirmed }))
  })

  it("9. ideal-architecture, the reference point (#732): a 'Superseded in part' paragraph added at the end", () => {
    const before = decision({ body: "- Reverse: delete the ruleset.\n" })
    const after = decision({
      body: "- Reverse: delete the ruleset.\n\nSuperseded in part on 2026-12-03: the ruleset refuses only deletion\n([moves forward only](2026-12-03-the-reference-point-moves-forward-only.md)).\n"
    })
    expect(against(before, after)).toEqual(
      refusedAt({ line: 10, text: "Superseded in part on 2026-12-03: the ruleset refuses only deletion" })
    )
  })
})

describe("the freeze lets through", () => {
  const body = "Question: which?\n\nAnswer: this, as [the report](../research/01-report.md) found.\n"

  it("a key main lacks, added", () => {
    const after = decision({ front: ["state: answered", "reversal: Write a new decision"], body })
    expect(against(decision({ body }), after)).toEqual([])
  })

  it("governs: changed, added or taken away, but not another value changed beside it", () => {
    const governs = (files: ReadonlyArray<string>) => [
      "state: answered",
      "governs:",
      ...A.map(files, (one) => `  - ${one}`)
    ]
    const cited = decision({ front: governs(["src/a.ts"]), body })
    expect(against(cited, decision({ front: governs(["src/b.ts", "src/c.ts#c"]), body }))).toEqual([])
    expect(against(decision({ body }), cited)).toEqual([])
    expect(against(cited, decision({ body }))).toEqual([])
    const retitled = Str.replace(
      'title: "One thing"',
      'title: "Another thing"'
    )(decision({ front: governs(["src/b.ts"]), body }))
    expect(against(cited, retitled)).toEqual([found.ValueChanged.make({ file, base, line: 3, key: "title" })])
    expect(against(cited, decision({ front: ["state: open", "governs:", "  - src/b.ts"], body }))).toEqual([
      found.ValueChanged.make({ file, base, line: 5, key: "state" })
    ])
  })

  it("governs: changed, but not supersedes:, date:, reversal: or type: changed beside it", () => {
    const front = (input: { readonly governed: string; readonly old: string; readonly reversal: string }) => [
      "state: answered",
      `reversal: ${input.reversal}`,
      "supersedes:",
      `  - ${input.old}`,
      "governs:",
      `  - ${input.governed}`
    ]
    const held = { governed: "src/a.ts", old: "explorations/a/decisions/2026-11-28-old", reversal: "rename it back" }
    const cited = decision({ front: front(held), body })
    const governed = { ...held, governed: "src/b.ts" }
    // Each finding by the key it names; a finding of another kind names none.
    const keysOf = (after: string) =>
      A.map(against(cited, after), (finding) =>
        FreezeFinding.guards.ValueChanged(finding) ? finding.key : "another finding"
      )
    expect(keysOf(decision({ front: front(governed), body }))).toEqual([])
    expect(
      keysOf(decision({ front: front({ ...governed, old: "explorations/a/decisions/2026-11-27-older" }), body }))
    ).toEqual(["supersedes"])
    expect(keysOf(decision({ front: front(governed), body, date: "2026-11-30" }))).toEqual(["date"])
    expect(keysOf(decision({ front: front({ ...governed, reversal: "leave it" }), body }))).toEqual(["reversal"])
    expect(keysOf(Str.replace("type: Decision", "type: Verdict")(decision({ front: front(governed), body })))).toEqual([
      "type"
    ])
  })

  it("a link's target repaired, as #799 repaired three, in an inline link and in a definition", () => {
    const before = decision({
      body: "See [ci-speed](../../goals/ci-speed/SPEC.md) and [plan].\n\n[plan]: ../../goals/a/PLAN.md\n"
    })
    const after = decision({
      body: "See [ci-speed](../../../goals/ci-speed/SPEC.md) and [plan].\n\n[plan]: ../../../goals/a/PLAN.md\n"
    })
    expect(against(before, after)).toEqual([])
  })

  it("but not a link's text changed, nor a link added beside a repaired one", () => {
    const before = decision({ body: "See [ci-speed](../../goals/ci-speed/SPEC.md).\n" })
    expect(against(before, decision({ body: "See [the ci goal](../../goals/ci-speed/SPEC.md).\n" }))).toEqual(
      refusedAt({ line: 8, text: "See [the ci goal](../../goals/ci-speed/SPEC.md)." })
    )
    expect(
      against(before, decision({ body: "See [ci-speed](../../../goals/ci-speed/SPEC.md) and [b](b.md).\n" }))
    ).toEqual(refusedAt({ line: 8, text: "See [ci-speed](../../../goals/ci-speed/SPEC.md) and [b](b.md)." }))
  })

  it("a link's target repaired where the same words come earlier in its line, or in its text", () => {
    expect(against(decision({ body: "See [a.md](a.md).\n" }), decision({ body: "See [a.md](../b/a.md).\n" }))).toEqual(
      []
    )
    expect(
      against(decision({ body: "x.md is it: [r](x.md).\n" }), decision({ body: "x.md is it: [r](../x.md).\n" }))
    ).toEqual([])
    expect(
      against(decision({ body: "See [r]( <a b.md> ).\n" }), decision({ body: "See [r]( <../a b.md> ).\n" }))
    ).toEqual([])
  })

  it("but not an autolink's address changed, since the address is the text a reader sees", () => {
    const before = decision({ body: "See <https://a.example/x> and <a@b.example>.\n" })
    expect(against(before, decision({ body: "See <https://evil.example/y> and <a@b.example>.\n" }))).toEqual(
      refusedAt({ line: 8, text: "See <https://evil.example/y> and <a@b.example>." })
    )
    expect(against(before, decision({ body: "See <https://a.example/x> and <z@y.example>.\n" }))).toEqual(
      refusedAt({ line: 8, text: "See <https://a.example/x> and <z@y.example>." })
    )
  })

  it("a final newline added or taken away, but not a blank line put inside the body", () => {
    expect(against(decision({ body: "Answer: a." }), decision({ body: "Answer: a.\n" }))).toEqual([])
    expect(against(decision({ body: "Answer: a.\n" }), decision({ body: "Answer: a.\n\n\n" }))).toEqual([])
    expect(against(decision({ body: "Answer: a.\n" }), decision({ body: "Answer: a." }))).toEqual([])
    const blank = against(decision({ body: "Answer: a.\nWhy: b.\n" }), decision({ body: "Answer: a.\n\nWhy: b.\n" }))
    expect(printed(render(freezeSentence)(blank))).toEqual([
      expect.stringContaining(
        "a new key declared by the Decision schema outside the five who-chose fields and confirms: may be added"
      )
    ])
    expect(blank).toEqual(refusedAt({ line: 9, text: "" }))
    expect(printed(render(freezeSentence)(blank))).toEqual([
      expect.stringContaining(
        `${file}:9 changes a decision main holds as answered: a blank line here was added or taken away.`
      )
    ])
  })

  it("but not a frontmatter that no longer reads, its closing fence taken away", () => {
    const after = Str.replace("---\n\n", "\n")(decision({ body }))
    expect(against(decision({ body }), after)).toEqual([found.FrontmatterLost.make({ file, base })])
  })

  it.effect(
    "the marks decisions supersede writes, in part and whole, and no mark written by hand",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError | SupersedeFinding> {
      const before = decision({ body })
      const newer = "explorations/a/decisions/2026-12-04-new"
      // The text a mark writes; the test fails with the finding, or with no change, when there is none.
      const written = (input: Parameters<typeof markedText>[0]) =>
        markedText(input).pipe(Effect.fromResult, Effect.flatMap(Effect.fromOption))
      const part = yield* written({
        file,
        text: before,
        entries: [`${newer}#the second clause`],
        whole: false
      })
      const whole = yield* written({ file, text: before, entries: [newer], whole: true })
      expect(part).toBe(
        decision({ front: ["state: answered", "superseded_by:", `  - "${newer}#the second clause"`], body })
      )
      expect(against(before, part)).toEqual([])
      expect(against(before, whole)).toEqual([])
      // A second mark added to the first is let through; one taken away is not.
      const both = yield* written({
        file,
        text: part,
        entries: ["explorations/a/decisions/2026-12-05-later"],
        whole: true
      })
      expect(both).toContain(
        `state: superseded\nsuperseded_by:\n  - "${newer}#the second clause"\n  - "explorations/a/decisions/2026-12-05-later"\n---`
      )
      expect(against(part, both)).toEqual([])
      expect(against(both, part)).toEqual([
        found.ValueChanged.make({ file, base, line: 5, key: "state" }),
        found.ValueChanged.make({ file, base, line: 6, key: "superseded_by" })
      ])
      // state: superseded by hand, with no mark naming the whole decision, is a value changed.
      expect(against(before, decision({ front: ["state: superseded"], body }))).toEqual([
        found.ValueChanged.make({ file, base, line: 5, key: "state" })
      ])
    })
  )

  it("the marks written into a decision whose lines end in CRLF, each new line ending so too", () => {
    const crlf = Str.replaceAll("\n", "\r\n")
    const newer = "explorations/a/decisions/2026-12-04-new"
    const before = crlf(decision({ body }))
    const marked = markedText({ file, text: before, entries: [newer], whole: true })
    const text = Result.isSuccess(marked) ? marked.success : O.none()
    expect(text).toEqual(
      O.some(crlf(decision({ front: ["state: superseded", "superseded_by:", `  - "${newer}"`], body })))
    )
    expect(O.map(text, (after) => against(before, after))).toEqual(O.some([]))
  })

  it("a decision main holds as open, then answered and reworded", () => {
    const before = decision({ front: ["state: open"], body: "Question: which?\n" })
    expect(against(before, decision({ body: "Question: which, now?\n\nAnswer: this.\n" }))).toEqual([])
  })

  it("but not a value main holds changed", () => {
    const after = Str.replace('title: "One thing"', 'title: "Another thing"')(decision({ body }))
    expect(against(decision({ body }), after)).toEqual([found.ValueChanged.make({ file, base, line: 3, key: "title" })])
  })
})

describe("the freeze against main, in a repository", () => {
  const answered = decision({ body: "Question: which?\n\nAnswer: this.\n" })

  it.effect(
    "refuses an Answer changed on a branch of Markdown alone, with the file, the line and the way to supersede it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        R.singleton(file, answered),
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.write(repo.join(repo.root, file), decision({ body: "Question: which?\n\nAnswer: that.\n" }))
          return yield* Effect.map(freeze(), render(freezeSentence))
        })
      )
      expect(report.failed).toBe(true)
      const said = printed(report)[0] ?? ""
      expect(said).toContain(`docs:check FAIL  ${file}:10 changes a decision main holds as answered: 'Answer: that.'`)
      expect(said).toContain('- "explorations/a/decisions/2026-11-29-one-thing#<the part, in your words>"')
      expect(said).toContain("bun run beep decisions supersede <new file>")
      // The way back names the commit the decision was compared with, and says the marks are written again.
      expect(said).toMatch(new RegExp(`git restore --source [0-9a-f]{40} -- ${file}; then`))
      expect(said).toContain("`bun run beep decisions supersede` writes again the marks")
      expect(said).not.toContain("origin/main")
    })
  )

  it.effect(
    "refuses a decision main holds as answered that the branch removed, and holds a brand-new one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        R.singleton(file, answered),
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.remove(repo.join(repo.root, file))
          yield* repo.write(
            repo.join(repo.root, "decisions/2026-12-04-new.md"),
            decision({ body: "Another decision." })
          )
          return yield* Effect.map(freeze(), render(freezeSentence))
        })
      )
      expect(printed(report)).toEqual([expect.stringContaining(`err: docs:check FAIL  ${file} is gone`)])
    })
  )

  it.effect(
    "holds a new decision only, and says nothing was compared outside a git checkout",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const held = yield* inTree(
        R.singleton(file, answered),
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.write(repo.join(repo.root, "goals/b/decisions/2026-12-04-new.md"), answered)
          return yield* Effect.map(freeze(), render(freezeSentence))
        })
      )
      const outside = yield* inTree(R.singleton(file, answered), Effect.map(freeze(), render(freezeSentence)))
      expect(printed(held)).toEqual([expect.stringContaining("out: docs:check OK  the 0 decisions main holds")])
      expect(printed(outside)).toEqual([
        "out: docs:check OK  the decisions were not compared with main: this folder is not a git checkout"
      ])
    })
  )
})

/** What the check says of a supersedes: on line 6 whose value is no list: the schema's own words for the value. */
const unread = (input: { readonly file: string; readonly value: unknown }) =>
  DecisionsFinding.cases.LinkUnread.make({
    file: input.file,
    line: 6,
    key: "supersedes",
    said: Result.match(referencesOf({ fields: { supersedes: input.value }, key: "supersedes" }), {
      onFailure: (said) => said,
      onSuccess: () => "a list"
    })
  })

describe("supersedes: and superseded_by:", () => {
  const old = "explorations/a/decisions/2026-11-29-old.md"
  const fresh = "explorations/a/decisions/2026-12-04-new.md"
  const research = "explorations/a/research/01-report.md"
  const text = (front: ReadonlyArray<string>) => decision({ front, body: "Answer: yes.\n" })
  const checked = (files: R.ReadonlyRecord<string, string>) =>
    supersession(A.map(R.toEntries(files), ([name, content]) => ({ file: name, text: content }))).findings

  it.effect(
    "reads an identifier and a part, writes each back as it was, and refuses a path with .md and an empty part",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(DecisionReferenceFromString)
      yield* asserts
        .decoding()
        .succeedEffect(
          "decisions/2026-11-29-a#the second clause",
          DecisionReference.make({ decision: "decisions/2026-11-29-a", part: O.some("the second clause") })
        )
      yield* asserts
        .decoding()
        .succeedEffect(
          "decisions/2026-11-29-a",
          DecisionReference.make({ decision: "decisions/2026-11-29-a", part: O.none() })
        )
      yield* asserts
        .encoding()
        .succeedEffect(
          DecisionReference.make({ decision: "decisions/2026-11-29-a", part: O.some("a part") }),
          "decisions/2026-11-29-a#a part"
        )
      yield* asserts
        .decoding()
        .failEffect("decisions/2026-11-29-a.md", 'Expected a decision\'s path without its .md\n  at ["decision"]')
      yield* asserts
        .decoding()
        .failEffect(
          "decisions/2026-11-29-a#",
          'Expected a part named in words, not empty and not only white space\n  at ["part"]["value"]'
        )
      yield* asserts
        .decoding()
        .failEffect(
          "decisions/2026-11-29-a#   ",
          'Expected a part named in words, not empty and not only white space\n  at ["part"]["value"]'
        )
      yield* asserts.verifyRoundTripEffect()
    })
  )

  it("says a supersedes: written as one line, not a list, in words", () => {
    expect(referencesOf({ fields: { supersedes: "decisions/2026-11-29-a" }, key: "supersedes" })).toEqual(
      Result.fail("Expected a YAML list of decisions, one a line, each its path from the root without .md")
    )
  })

  it("refuses a supersedes: that names a file that is not a decision, or no list", () => {
    const findings = checked({
      [old]: text(["state: answered"]),
      [fresh]: text(["state: answered", "supersedes:", '  - "explorations/a/research/01-report"']),
      "explorations/a/decisions/2026-12-05-scalar.md": text([
        "state: answered",
        'supersedes: "explorations/a/decisions/2026-11-29-old"'
      ])
    })
    expect(findings).toEqual([
      unread({
        file: "explorations/a/decisions/2026-12-05-scalar.md",
        value: "explorations/a/decisions/2026-11-29-old"
      }),
      DecisionsFinding.cases.NotADecision.make({ file: fresh, line: 6, named: "explorations/a/research/01-report" })
    ])
    expect(research).toContain("research")
  })

  it("accepts a part named once both ends say it, and the whole once state: says it", () => {
    const part = '  - "explorations/a/decisions/2026-11-29-old#the second clause"'
    expect(
      checked({
        [old]: text([
          "state: answered",
          "superseded_by:",
          '  - "explorations/a/decisions/2026-12-04-new#the second clause"'
        ]),
        [fresh]: text(["state: answered", "supersedes:", part])
      })
    ).toEqual([])
    expect(
      checked({
        [old]: text(["state: superseded", "superseded_by:", '  - "explorations/a/decisions/2026-12-04-new"']),
        [fresh]: text(["state: answered", "supersedes:", '  - "explorations/a/decisions/2026-11-29-old"'])
      })
    ).toEqual([])
  })

  it("refuses the pair when the two ends disagree, either way, and a state: that disagrees with the marks", () => {
    const claims = text(["state: answered", "supersedes:", '  - "explorations/a/decisions/2026-11-29-old"'])
    expect(checked({ [old]: text(["state: answered"]), [fresh]: claims })).toEqual([
      DecisionsFinding.cases.Unmarked.make({ file: old, by: fresh, entry: "explorations/a/decisions/2026-12-04-new" })
    ])
    expect(
      checked({
        [old]: text(["state: superseded", "superseded_by:", '  - "explorations/a/decisions/2026-12-04-new"']),
        [fresh]: text(["state: answered"])
      })
    ).toEqual([
      DecisionsFinding.cases.Unclaimed.make({ file: old, line: 6, entry: "explorations/a/decisions/2026-12-04-new" })
    ])
    expect(
      checked({
        [old]: text(["state: answered", "superseded_by:", '  - "explorations/a/decisions/2026-12-04-new"']),
        [fresh]: claims
      })
    ).toEqual([DecisionsFinding.cases.StateStale.make({ file: old, line: 5 })])
    expect(checked(R.singleton(old, text(["state: superseded"])))).toEqual([
      DecisionsFinding.cases.StateUnmarked.make({ file: old, line: 5 })
    ])
  })

  it("refuses the pair when both ends are written and name different parts, or a whole mark answers a part", () => {
    const claimsPart = text(["state: answered", "supersedes:", '  - "explorations/a/decisions/2026-11-29-old#part A"'])
    expect(
      checked({
        [old]: text(["state: answered", "superseded_by:", '  - "explorations/a/decisions/2026-12-04-new#part B"']),
        [fresh]: claimsPart
      })
    ).toEqual([
      DecisionsFinding.cases.Unmarked.make({
        file: old,
        by: fresh,
        entry: "explorations/a/decisions/2026-12-04-new#part A"
      }),
      DecisionsFinding.cases.Unclaimed.make({
        file: old,
        line: 6,
        entry: "explorations/a/decisions/2026-12-04-new#part B"
      })
    ])
    expect(
      checked({
        [old]: text(["state: superseded", "superseded_by:", '  - "explorations/a/decisions/2026-12-04-new"']),
        [fresh]: claimsPart
      })
    ).toEqual([
      DecisionsFinding.cases.Unmarked.make({
        file: old,
        by: fresh,
        entry: "explorations/a/decisions/2026-12-04-new#part A"
      }),
      DecisionsFinding.cases.Unclaimed.make({ file: old, line: 6, entry: "explorations/a/decisions/2026-12-04-new" })
    ])
  })

  it("refuses a decision that supersedes itself, and a ring of decisions each superseding the next whole", () => {
    const self = checked(
      R.singleton(
        old,
        text([
          "state: superseded",
          "supersedes:",
          '  - "explorations/a/decisions/2026-11-29-old"',
          "superseded_by:",
          '  - "explorations/a/decisions/2026-11-29-old"'
        ])
      )
    )
    expect(self).toEqual([
      DecisionsFinding.cases.SelfNamed.make({ file: old, line: 6 }),
      DecisionsFinding.cases.Unclaimed.make({ file: old, line: 8, entry: "explorations/a/decisions/2026-11-29-old" })
    ])
    const third = "explorations/a/decisions/2026-12-05-third.md"
    const ring = ({ supersedes, by }: { readonly supersedes: string; readonly by: string }) =>
      text(["state: superseded", "supersedes:", `  - "${supersedes}"`, "superseded_by:", `  - "${by}"`])
    expect(
      checked({
        [old]: ring({
          supersedes: "explorations/a/decisions/2026-12-04-new",
          by: "explorations/a/decisions/2026-12-05-third"
        }),
        [fresh]: ring({
          supersedes: "explorations/a/decisions/2026-12-05-third",
          by: "explorations/a/decisions/2026-11-29-old"
        }),
        [third]: ring({
          supersedes: "explorations/a/decisions/2026-11-29-old",
          by: "explorations/a/decisions/2026-12-04-new"
        })
      })
    ).toEqual([
      DecisionsFinding.cases.Circular.make({ file: old, line: 6, named: "explorations/a/decisions/2026-12-04-new" }),
      DecisionsFinding.cases.Circular.make({
        file: fresh,
        line: 6,
        named: "explorations/a/decisions/2026-12-05-third"
      }),
      DecisionsFinding.cases.Circular.make({ file: third, line: 6, named: "explorations/a/decisions/2026-11-29-old" })
    ])
    // Two decisions that each supersede a part of the other is no ring: each still stands in the rest.
    expect(
      checked({
        [old]: text([
          "state: answered",
          "supersedes:",
          '  - "explorations/a/decisions/2026-12-04-new#its first part"',
          "superseded_by:",
          '  - "explorations/a/decisions/2026-12-04-new#its second part"'
        ]),
        [fresh]: text([
          "state: answered",
          "supersedes:",
          '  - "explorations/a/decisions/2026-11-29-old#its second part"',
          "superseded_by:",
          '  - "explorations/a/decisions/2026-11-29-old#its first part"'
        ])
      })
    ).toEqual([])
  })

  it("refuses a supersedes: on an open decision at its line, takes it for no end, and the command marks nothing", () => {
    const opened = text(["state: open", "supersedes:", '  - "explorations/a/decisions/2026-11-29-old"'])
    const findings = checked({ [old]: text(["state: answered"]), [fresh]: opened })
    expect(findings).toEqual([DecisionsFinding.cases.OpenSupersedes.make({ file: fresh, line: 6 })])
    expect(printed(render(decisionsSentence)(findings))).toEqual([
      expect.stringContaining(`err: docs:check FAIL  ${fresh}:6: supersedes: on a decision whose state is open.`)
    ])
    // A mark written for it is a mark no supersedes: answers.
    expect(
      checked({
        [old]: text(["state: superseded", "superseded_by:", '  - "explorations/a/decisions/2026-12-04-new"']),
        [fresh]: opened
      })
    ).toEqual([
      DecisionsFinding.cases.OpenSupersedes.make({ file: fresh, line: 6 }),
      DecisionsFinding.cases.Unclaimed.make({ file: old, line: 6, entry: "explorations/a/decisions/2026-12-04-new" })
    ])
    const files = [
      { file: old, text: text(["state: answered"]) },
      { file: fresh, text: opened }
    ]
    const refused = Result.fail([
      SupersedeFinding.cases.Refused.make({
        file: fresh,
        line: 6,
        said: "this decision is open, and an open decision supersedes nothing until it is answered"
      })
    ])
    expect(wantedMarks({ files, from: [fresh] })).toEqual(refused)
    expect(wantedMarks({ files, from: [] })).toEqual(refused)
    // Another decision named marks nothing for the open one.
    expect(wantedMarks({ files, from: [old] })).toEqual(Result.succeed([]))
  })

  it.each([
    ["an empty list", "supersedes: []"],
    ["no value", "supersedes:"],
    ["a sentence", 'supersedes: "the registry clause"'],
    ["its own file", 'supersedes: ["explorations/a/decisions/2026-12-04-new"]'],
    ["a file that is no decision", 'supersedes: ["explorations/a/decisions/2026-12-09-nowhere"]']
  ])("says a supersedes: of %s on an open decision once, that the decision is open", (_, line) => {
    const opened = text(["state: open", line])
    expect(checked({ [old]: text(["state: answered"]), [fresh]: opened })).toEqual([
      DecisionsFinding.cases.OpenSupersedes.make({ file: fresh, line: 6 })
    ])
    expect(
      wantedMarks({
        files: [
          { file: old, text: text(["state: answered"]) },
          { file: fresh, text: opened }
        ],
        from: [fresh]
      })
    ).toEqual(
      Result.fail([
        SupersedeFinding.cases.Refused.make({
          file: fresh,
          line: 6,
          said: "this decision is open, and an open decision supersedes nothing until it is answered"
        })
      ])
    )
  })

  it("keeps the one value written before the freeze, by its file and value, and refuses it anywhere else", () => {
    expect(A.map(legacyValues, (value) => value.key)).toEqual(["supersedes"])
    const kept = A.map(legacyValues, (value) => ({
      file: value.file,
      text: text(["state: answered", `supersedes: "${value.value}"`])
    }))
    expect(supersession(kept).findings).toEqual([])
    // A state: superseded with no mark naming the whole is refused in every file, the ones once set by hand included.
    const byHand =
      "explorations/ideal-architecture/decisions/2026-11-30-plain-vite-runs-the-model-worker-beside-the-site.md"
    expect(checked(R.singleton(byHand, text(["state: superseded"])))).toEqual([
      DecisionsFinding.cases.StateUnmarked.make({ file: byHand, line: 5 })
    ])
    // The same values in a file the list does not name are refused.
    expect(
      checked({
        "explorations/b/decisions/2026-12-04-third.md": text(["state: superseded"]),
        "explorations/b/decisions/2026-12-04-fourth.md": text([
          "state: answered",
          'supersedes: "The registry clause of 2026-11-29-tiers-in-the-cli-rest-sorted.md"'
        ])
      })
    ).toEqual([
      unread({
        file: "explorations/b/decisions/2026-12-04-fourth.md",
        value: "The registry clause of 2026-11-29-tiers-in-the-cli-rest-sorted.md"
      }),
      DecisionsFinding.cases.StateUnmarked.make({ file: "explorations/b/decisions/2026-12-04-third.md", line: 5 })
    ])
    // A kept file's key given another value is checked as every value is.
    const registry = "explorations/merge-conflicts/decisions/2026-11-29-no-law-registry.md"
    expect(checked(R.singleton(registry, text(["state: answered", 'supersedes: "Another sentence"'])))).toEqual([
      unread({ file: registry, value: "Another sentence" })
    ])
  })
})

describe("decisions supersede", () => {
  const old = "explorations/a/decisions/2026-11-29-old.md"
  const other = "decisions/2026-11-28-other.md"
  const fresh = "explorations/a/decisions/2026-12-04-new.md"
  const answered = decision({ body: "Answer: yes.\n" })
  const answeredOther = decision({ body: "Answer: yes.\n", date: "2026-11-28" })
  const claims = decision({
    front: [
      "state: answered",
      "supersedes:",
      '  - "explorations/a/decisions/2026-11-29-old#the second clause"',
      '  - "decisions/2026-11-28-other"'
    ],
    body: "Answer: no.\n",
    date: "2026-12-04"
  })

  it.effect(
    "marks each old decision, in part or whole, writes nothing twice, and passes the check and the freeze",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const answer = yield* inTree(
        { [old]: answered, [other]: answeredOther },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.write(repo.join(repo.root, fresh), claims)
          const before = yield* Effect.map(decisions(), render(decisionsSentence))
          const first = yield* Effect.map(supersedeDecisions([fresh]), render(supersedeSentence))
          const again = yield* Effect.map(supersedeDecisions([]), render(supersedeSentence))
          const partly = yield* repo.text(repo.join(repo.root, old))
          const wholly = yield* repo.text(repo.join(repo.root, other))
          const held = yield* Effect.map(decisions(), render(decisionsSentence))
          const frozen = yield* Effect.map(freeze(), render(freezeSentence))
          return { before, first, again, partly, wholly, held, frozen }
        })
      )
      expect(printed(answer.before)).toEqual([
        expect.stringContaining(`err: docs:check FAIL  ${old} is superseded by ${fresh}`),
        expect.stringContaining(`err: docs:check FAIL  ${other} is superseded by ${fresh}`)
      ])
      expect(printed(answer.first)).toEqual([
        `out: decisions supersede  ${old}: superseded_by: explorations/a/decisions/2026-12-04-new#the second clause; state: answered`,
        `out: decisions supersede  ${other}: superseded_by: explorations/a/decisions/2026-12-04-new; state: superseded`
      ])
      expect(printed(answer.again)).toEqual([
        "out: decisions supersede  every decision a supersedes: names is marked: nothing to write"
      ])
      expect(answer.partly).toBe(
        decision({
          front: [
            "state: answered",
            "superseded_by:",
            '  - "explorations/a/decisions/2026-12-04-new#the second clause"'
          ],
          body: "Answer: yes.\n"
        })
      )
      expect(answer.wholly).toContain(
        'state: superseded\nsuperseded_by:\n  - "explorations/a/decisions/2026-12-04-new"\n---'
      )
      expect(answer.held.failed).toBe(false)
      expect(printed(answer.held)[0]).toContain("2 entries of supersedes: are answered by superseded_by:")
      expect(printed(answer.frozen)).toEqual([
        expect.stringContaining("out: docs:check OK  the 2 decisions main holds")
      ])
    })
  )

  it("marks an old decision superseded when one new decision names it whole and another names a part", () => {
    const partly = decision({
      front: ["state: answered", "supersedes:", '  - "explorations/a/decisions/2026-11-29-old#a part"'],
      body: "Answer: no.\n",
      date: "2026-12-04"
    })
    const later = "explorations/a/decisions/2026-12-05-later.md"
    const wholly = decision({
      front: ["state: answered", "supersedes:", '  - "explorations/a/decisions/2026-11-29-old"'],
      body: "Answer: neither.\n",
      date: "2026-12-05"
    })
    expect(
      wantedMarks({
        files: [
          { file: old, text: answered },
          { file: fresh, text: partly },
          { file: later, text: wholly }
        ],
        from: []
      })
    ).toEqual(
      Result.succeed([
        Wanted.make({
          old,
          entries: ["explorations/a/decisions/2026-12-04-new#a part", "explorations/a/decisions/2026-12-05-later"],
          whole: true
        })
      ])
    )
  })

  it("writes a superseded_by: whose items stand at its key's column again whole, leaving none of the old lines", () => {
    const front = ["state: answered", "superseded_by:", '- "explorations/a/decisions/2026-12-04-new#a part"']
    const marked = markedText({
      file: old,
      text: decision({ front, body: "Answer: yes.\n" }),
      entries: ["explorations/a/decisions/2026-12-05-later#another part"],
      whole: false
    })
    expect(marked).toEqual(
      Result.succeed(
        O.some(
          decision({
            front: [
              "state: answered",
              "superseded_by:",
              '  - "explorations/a/decisions/2026-12-04-new#a part"',
              '  - "explorations/a/decisions/2026-12-05-later#another part"'
            ],
            body: "Answer: yes.\n"
          })
        )
      )
    )
  })

  it.effect(
    "marks the decision named though another decision's supersedes: is broken, and refuses one that names itself",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const broken = "explorations/b/decisions/2026-12-05-broken.md"
      const selfish = "explorations/b/decisions/2026-12-06-selfish.md"
      const answer = yield* inGitTree(
        {
          [old]: answered,
          [fresh]: decision({
            front: ["state: answered", "supersedes:", '  - "explorations/a/decisions/2026-11-29-old"'],
            body: "Answer: no.\n",
            date: "2026-12-04"
          }),
          [broken]: decision({
            front: ["state: answered", "supersedes:", '  - "goals/b/SPEC"'],
            body: "Answer: no.\n",
            date: "2026-12-05"
          }),
          [selfish]: decision({
            front: ["state: answered", "supersedes:", '  - "explorations/b/decisions/2026-12-06-selfish"'],
            body: "Answer: no.\n",
            date: "2026-12-06"
          })
        },
        Effect.gen(function* () {
          const named = yield* Effect.map(supersedeDecisions([fresh]), render(supersedeSentence))
          const self = yield* Effect.map(supersedeDecisions([selfish]), render(supersedeSentence))
          return { named, self }
        })
      )
      expect(printed(answer.named)).toEqual([
        `out: decisions supersede  ${old}: superseded_by: explorations/a/decisions/2026-12-04-new; state: superseded`
      ])
      expect(answer.self.failed).toBe(true)
      expect(printed(answer.self)[0]).toContain(`${selfish}:6: supersedes: it names this decision itself`)
    })
  )

  it.effect(
    "marks nothing for an open decision's supersedes:, and marks the old decision once it is answered",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const asked = (state: string) =>
        decision({
          front: [`state: ${state}`, "supersedes:", '  - "explorations/a/decisions/2026-11-29-old"'],
          body: "Question: still this?\n",
          date: "2026-12-04"
        })
      const answer = yield* inGitTree(
        { [old]: answered, [fresh]: asked("open") },
        Effect.gen(function* () {
          const repo = yield* Repo
          const named = yield* Effect.map(supersedeDecisions([fresh]), render(supersedeSentence))
          const all = yield* Effect.map(supersedeDecisions([]), render(supersedeSentence))
          const same = (yield* repo.text(repo.join(repo.root, old))) === answered
          const checkedOpen = yield* Effect.map(decisions(), render(decisionsSentence))
          yield* repo.write(repo.join(repo.root, fresh), asked("answered"))
          const later = yield* Effect.map(supersedeDecisions([fresh]), render(supersedeSentence))
          return { named, all, same, checkedOpen, later }
        })
      )
      expect(answer.named.failed).toBe(true)
      expect(printed(answer.named)[0]).toContain(
        `decisions supersede FAIL  ${fresh}:6: supersedes: this decision is open, and an open decision supersedes nothing`
      )
      expect(answer.all.failed).toBe(true)
      expect(answer.same).toBe(true)
      expect(answer.checkedOpen.failed).toBe(true)
      expect(printed(answer.checkedOpen)).toEqual([
        expect.stringContaining(`err: docs:check FAIL  ${fresh}:6: supersedes: on a decision whose state is open.`)
      ])
      expect(printed(answer.later)).toEqual([
        `out: decisions supersede  ${old}: superseded_by: explorations/a/decisions/2026-12-04-new; state: superseded`
      ])
    })
  )

  it.effect(
    "writes nothing when an entry names no decision",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const answer = yield* inGitTree(
        {
          [old]: answered,
          [fresh]: decision({
            front: [
              "state: answered",
              "supersedes:",
              '  - "explorations/a/decisions/2026-11-29-old"',
              '  - "goals/b/SPEC"'
            ],
            body: "Answer: no.\n",
            date: "2026-12-04"
          })
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          const report = yield* Effect.map(supersedeDecisions([fresh]), render(supersedeSentence))
          const after = yield* repo.text(repo.join(repo.root, old))
          return { report, same: after === answered }
        })
      )
      expect(answer.report.failed).toBe(true)
      expect(printed(answer.report)[0]).toContain(
        `decisions supersede FAIL  ${fresh}:6: supersedes: goals/b/SPEC names no decision file`
      )
      expect(answer.same).toBe(true)
    })
  )
})

/** Commits everything in the repository, as Test, unsigned. */
const commitAll = Effect.fn("commitAll")(function* (message: string): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  yield* repo.run("git", ["add", "--all"])
  yield* repo.run("git", [
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.test",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-q",
    "--allow-empty",
    "-m",
    message
  ])
})

describe("the comparison with main the plan law and the freeze share", () => {
  const answered = decision({ body: "Question: which?\n\nAnswer: this.\n" })
  const said = MainBase.match({
    Found: ({ base }) => `Found: ${base}`,
    NotCompared: ({ why }) => `NotCompared: ${why}`,
    Uncompared: ({ problem }) => `Uncompared: ${problem}`
  })

  it.effect(
    "refuses a checkout with no main, in the freeze and in the plan law",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const answer = yield* inTree(
        R.singleton(file, answered),
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* repo.run("git", ["init", "-q", "-b", "work"])
          yield* commitAll("work")
          const frozen = yield* Effect.map(freeze(), render(freezeSentence))
          const plans = yield* Effect.map(planChanges(), render(PlanChangesFinding.planChangesSentence))
          return { frozen, plans }
        })
      )
      expect(answer.frozen.failed).toBe(true)
      expect(printed(answer.frozen)).toEqual([
        "err: docs:check FAIL  the decisions could not be compared with main: neither origin/main nor main is here. Fetch it (git fetch origin main)."
      ])
      expect(printed(answer.plans)).toEqual([
        "err: docs:check FAIL  the plans could not be compared with main: neither origin/main nor main is here. Fetch it (git fetch origin main)."
      ])
    })
  )

  it.effect(
    "refuses a shallow clone, where main's history may be missing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        R.singleton(file, answered),
        Effect.gen(function* () {
          const upstream = yield* Repo
          yield* onMain()
          return yield* inTree(
            {},
            Effect.gen(function* () {
              const repo = yield* Repo
              yield* repo.run("git", ["init", "-q", "-b", "work"])
              yield* repo.run("git", [
                "fetch",
                "-q",
                "--depth",
                "1",
                `file://${upstream.root}`,
                "main:refs/remotes/origin/main"
              ])
              return yield* Effect.map(freeze(), render(freezeSentence))
            })
          )
        })
      )
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        expect.stringContaining(
          "err: docs:check FAIL  the decisions could not be compared with main: the checkout is shallow"
        )
      ])
    })
  )

  it.effect(
    "compares nothing before a first commit, or on a branch that shares no history with main",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const answer = yield* inTree(
        R.singleton(file, answered),
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.run("git", ["checkout", "-q", "--orphan", "fresh"])
          const unborn = yield* againstMain()
          yield* commitAll("fresh")
          const apart = yield* againstMain()
          const frozen = yield* Effect.map(freeze(), render(freezeSentence))
          return { unborn, apart, frozen }
        })
      )
      expect(said(answer.unborn)).toBe("NotCompared: this checkout has no commit yet")
      expect(said(answer.apart)).toBe("NotCompared: HEAD shares no history with main")
      expect(printed(answer.frozen)).toEqual([
        "out: docs:check OK  the decisions were not compared with main: HEAD shares no history with main"
      ])
    })
  )

  const moved = "decisions/2026-11-29-one-thing-moved.md"
  const copy = "decisions/2026-11-29-another-copy.md"

  const renames: ReadonlyArray<{
    readonly name: string
    readonly files: R.ReadonlyRecord<string, string>
    readonly refusal: string
  }> = [
    { name: "pure rename", files: R.singleton(moved, answered), refusal: "" },
    {
      name: "permitted new key",
      files: R.singleton(
        moved,
        Str.replace("state: answered", "state: answered\nreversal: Write a new decision")(answered)
      ),
      refusal: ""
    },
    {
      name: "choice field added",
      files: R.singleton(moved, Str.replace("state: answered", "state: answered\nasked: dialog")(answered)),
      refusal: "a rename may not change the decision"
    },
    {
      name: "changed word",
      files: R.singleton(moved, Str.replace("this.", "that.")(answered)),
      refusal: "a rename may not change the decision"
    },
    { name: "two candidates", files: { [moved]: answered, [copy]: answered }, refusal: "ambiguous" }
  ]
  it.effect.each(renames)(
    "compares a missing decision with its new paths: $name",
    Effect.fnUntraced(function* ({ files, refusal }): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        R.singleton(file, answered),
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.remove(repo.join(repo.root, file))
          for (const [path, text] of R.toEntries(files)) yield* repo.write(repo.join(repo.root, path), text)
          return yield* Effect.map(freeze(), render(freezeSentence))
        })
      )
      expect(report.failed).toBe(Str.isNonEmpty(refusal))
      expect(printed(report)[0]).toContain(refusal || "1 decisions main holds")
    })
  )

  it.effect(
    "refuses a link to the old path until it points to the renamed decision",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const source = "docs/guide.md"
      const link = (target: string) => `[The decision](/${target})\n`
      const check = CorpusLive.pipe(
        Layer.build,
        Effect.flatMap((context) =>
          corpusCheck().pipe(Effect.provideContext(context), Effect.map(render(CorpusFinding.corpusSentence)))
        )
      )
      const reports = yield* inTree(
        { [file]: answered, [source]: link(file) },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.remove(repo.join(repo.root, file))
          yield* repo.write(repo.join(repo.root, moved), answered)
          const stale = yield* check
          yield* repo.write(repo.join(repo.root, source), link(moved))
          return { stale, repaired: yield* check }
        })
      )
      expect(printed(reports.stale)).toEqual([expect.stringContaining(`${source}:1 links to /${file}`)])
      expect(reports.repaired.failed).toBe(false)
    })
  )
})

describe("the freeze in a pull request's run, once main has merged the branch too", () => {
  const answered = decision({ body: "Question: which?\n\nAnswer: this.\n" })
  const other = "goals/b/decisions/2026-11-29-other-thing.md"

  it.effect.each([
    { listed: "the branch's base first", branchOlder: false },
    { listed: "main's base first", branchOlder: true }
  ])(
    "compares with the main the merge was made on, so main's own change to a decision is not the branch's, git listing $listed",
    Effect.fnUntraced(function* ({ branchOlder }): Effect.fn.Return<void, RepoError> {
      const answer = yield* inTree(
        { [file]: answered, [other]: answered },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* mergedTwice({
            // Main changes a decision it holds as answered, as main did before the freeze.
            mainMovesOn: repo.write(
              repo.join(repo.root, file),
              decision({ body: "Question: which?\n\nAnswer: that.\n" })
            ),
            // The branch adds a key main lacks to another answered decision.
            branchWrites: repo.write(
              repo.join(repo.root, other),
              decision({
                front: ["state: answered", "reversal: Write a new decision"],
                body: "Question: which?\n\nAnswer: this.\n"
              })
            ),
            branchOlder
          })
          const bases = yield* repo.run("git", ["merge-base", "--all", "HEAD", "main"])
          // The main the pull request's merge was made on: main's first parent once it has merged the branch.
          const mains = yield* repo.run("git", ["rev-parse", "main^1"])
          const listed = A.filter(A.map(Str.split("\n")(bases.stdout), Str.trim), Str.isNonEmpty)
          const frozen = yield* Effect.map(freeze(), render(freezeSentence))
          return { listed, mains: Str.trim(mains.stdout), frozen }
        })
      )
      expect(A.length(answer.listed)).toBe(2)
      // Main's base is listed first exactly when the branch's commit is the older.
      expect(O.map(A.head(answer.listed), (first) => first === answer.mains)).toEqual(O.some(branchOlder))
      expect(answer.frozen.failed).toBe(false)
      expect(printed(answer.frozen)).toEqual([
        expect.stringContaining("out: docs:check OK  the 1 decisions main holds")
      ])
    })
  )
})

describe("the freeze in a merge group's run", () => {
  const answered = decision({ body: "Question: which?\n\nAnswer: this.\n" })
  const added = "goals/b/decisions/2026-11-29-added-thing.md"

  it.effect.each([
    { branch: "a merge group's", grouped: true },
    { branch: "an ordinary", grouped: false }
  ])(
    "holds a decision the group queued ahead added as one the base holds, on $branch branch",
    Effect.fnUntraced(function* ({ grouped }): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        { [file]: answered, "src/a.ts": "export const a = 1\n" },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* queuedBehind({
            // The group queued ahead lands code and a new answered decision, which main does not hold yet.
            earlier: Effect.andThen(
              repo.write(repo.join(repo.root, "src/a.ts"), "export const a = 2\n"),
              repo.write(repo.join(repo.root, added), answered)
            ),
            // This pull request changes that decision's Answer.
            ours: repo.write(repo.join(repo.root, added), decision({ body: "Question: which?\n\nAnswer: that.\n" })),
            branch: (earlier) => (grouped ? `gh-readonly-queue/main/pr-7-${earlier}` : "queued-work")
          })
          return yield* Effect.map(freeze(), render(freezeSentence))
        })
      )
      expect(report.failed).toBe(grouped)
      expect(printed(report)[0]).toContain(
        // On an ordinary branch the decision is new against main, so no decision main holds is compared.
        grouped
          ? `${added}:10 changes a decision main holds as answered`
          : "out: docs:check OK  the 0 decisions main holds"
      )
    })
  )
})

describe("decisions supersede, named from anywhere", () => {
  const old = "explorations/a/decisions/2026-11-29-old.md"
  const fresh = "explorations/a/decisions/2026-12-04-new.md"
  const tree = {
    [old]: decision({ body: "Answer: yes.\n" }),
    [fresh]: decision({
      front: ["state: answered", "supersedes:", '  - "explorations/a/decisions/2026-11-29-old"'],
      body: "Answer: no.\n",
      date: "2026-12-04"
    }),
    "explorations/a/research/01-report.md": "# A report\n"
  }
  const marked = `out: decisions supersede  ${old}: superseded_by: explorations/a/decisions/2026-12-04-new; state: superseded`

  it.effect(
    "reads a file named absolutely, and one named from the folder it was started in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const absolute = yield* inGitTree(
        tree,
        Effect.gen(function* () {
          const repo = yield* Repo
          return yield* Effect.map(supersedeDecisions([repo.join(repo.root, fresh)]), render(supersedeSentence))
        })
      )
      const below = yield* inGitTree(
        tree,
        Effect.map(supersedeDecisions(["a/decisions/2026-12-04-new.md"]), render(supersedeSentence)),
        "explorations"
      )
      expect(printed(absolute)).toEqual([marked])
      expect(printed(below)).toEqual([marked])
    })
  )

  it.effect(
    "says a file that is no decision file is none, and writes nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inGitTree(
        tree,
        Effect.map(supersedeDecisions(["explorations/a/research/01-report.md"]), render(supersedeSentence))
      )
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        "err: decisions supersede FAIL  explorations/a/research/01-report.md (explorations/a/research/01-report.md from the root) is not a decision file under decisions/,\n" +
          "    explorations/*/decisions/ or goals/*/decisions/. Name the new decision, as a path from the root or from here.\n" +
          "    Nothing was written."
      ])
    })
  )
})
