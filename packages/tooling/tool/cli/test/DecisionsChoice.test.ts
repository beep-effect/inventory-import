/**
 * Who chose, how it was asked, the options, the recommendation and the answer: the five fields a decision `main` does
 * not hold yet must carry, agreement computed from them, and the list of the decisions taken against the
 * recommendation.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFalse } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { answeredExample, choiceSentence, choices } from "../src/commands/Decisions/Choice.check.ts"
import { choiceFindings, choiceOf } from "../src/commands/Decisions/Choice.rules.ts"
import { decisions, decisionsSentence } from "../src/commands/Decisions/Decisions.check.ts"
import { decisionsListCommand } from "../src/commands/Decisions/Decisions.command.ts"
import { isDecisionFile } from "../src/commands/Decisions/Decisions.rules.ts"
import { ChoiceFinding, OfferedOptions, agreementOf } from "../src/commands/Decisions/Decisions.schema.ts"
import { listAgainst, listDecisions, listUnconfirmed } from "../src/commands/Decisions/Decisions.task.ts"
import { freeze, freezeSentence } from "../src/commands/Decisions/Freeze.check.ts"
import { supersedeDecisions } from "../src/commands/Decisions/Supersede.task.ts"
import { frontmatterOf } from "../src/commands/Docs/Corpus.rules.ts"
import { Frontmatter } from "../src/commands/Docs/Corpus.schema.ts"
import { consoleMark, printedSince } from "./support/console.ts"
import { inGitTree, inTree, onMain, printed } from "./support/tree.ts"

/** A decision file: its frontmatter's lines after `date:`, then its body. */
const decision = (input: { readonly front: ReadonlyArray<string>; readonly title?: string }): string =>
  A.join(
    [
      "---",
      "type: Decision",
      `title: "${input.title ?? "One thing"}"`,
      "date: 2026-12-04",
      ...input.front,
      "---",
      "",
      "Question: which?",
      ""
    ],
    "\n"
  )

const offered = ["options:", '  - "Fields"', '  - "A sentence"']
const five = (input: { readonly answer: string; readonly chose?: string; readonly asked?: string }) => [
  "state: answered",
  `chose: ${input.chose ?? "benjamin"}`,
  `asked: ${input.asked ?? "dialog"}`,
  ...offered,
  'recommended: "Fields"',
  `answer: "${input.answer}"`
]

const file = "explorations/a/decisions/2026-12-04-one-thing.md"
const old = "explorations/a/decisions/2026-11-29-old.md"
const oldText = A.join(
  ["---", "type: Decision", 'title: "Old"', "date: 2026-11-29", "state: answered", "---", "", "Answer: yes.", ""],
  "\n"
)
const found = ChoiceFinding.cases

/** What the rule says of one decision, its frontmatter read by the corpus reader as the check reads it. */
const of = (input: { readonly front: ReadonlyArray<string>; readonly fresh: boolean }) => {
  const frontmatter = frontmatterOf(decision({ front: input.front }))
  return Frontmatter.guards.Mapping(frontmatter)
    ? choiceFindings({ file, fields: frontmatter.fields, keys: frontmatter.keys, fresh: input.fresh })
    : [found.Uncompared.make({ problem: "the fixture's frontmatter is no mapping" })]
}

/** The two lines that close every refusal of a missing field: what each holds. */
const openExample = A.join(
  [
    "      options:",
    '        - "Fields, required on new decisions"',
    '        - "A sentence in the body"',
    '      recommended: "Fields, required on new decisions"'
  ],
  "\n"
)

const meaning =
  "    chose: is benjamin, or orchestrator when he left the choice to it; asked: is dialog (the ask tool), chat or\n" +
  "    delegated (with chose: orchestrator); options: lists the labels offered; recommended: is one of them; answer: is\n" +
  "    one of them, or Benjamin's own words when he answered outside the options."

describe("agreement, computed in one place", () => {
  it("is agree when the answer is the recommendation", () => {
    expect(agreementOf({ recommended: O.some("Fields"), answer: O.some("Fields") })).toBe("Agree")
  })
  it("is against when the answer is another option", () => {
    expect(agreementOf({ recommended: O.some("Fields"), answer: O.some("A sentence") })).toBe("Against")
  })
  it("is against when Benjamin answered outside the options, in his own words", () => {
    expect(agreementOf({ recommended: O.some("Fields"), answer: O.some("Neither: a table") })).toBe("Against")
  })
  it("is unknown when a decision carries neither field, or only one", () => {
    expect(agreementOf({ recommended: O.none(), answer: O.none() })).toBe("Unknown")
    expect(agreementOf({ recommended: O.some("Fields"), answer: O.none() })).toBe("Unknown")
    expect(agreementOf({ recommended: O.none(), answer: O.some("Fields") })).toBe("Unknown")
  })
})

describe("the who-chose fields of one decision", () => {
  it("are read each by its own schema", () => {
    const read = choiceOf({ chose: "benjamin", asked: "chat", options: ["a", "b"], recommended: "a", answer: "b" })
    expect(read.unread).toEqual([])
    expect(agreementOf(read.choice)).toBe("Against")
    assertFalse(OfferedOptions.is(["a", "a"]))
    expect(A.map(choiceOf({ chose: "agent", options: "a, b", answer: 3 }).unread, (one) => one.key)).toEqual([
      "chose",
      "options",
      "answer"
    ])
  })

  it("lets a new answered decision through with all five, an answer outside the options included", () => {
    expect(of({ front: five({ answer: "Fields" }), fresh: true })).toEqual([])
    expect(of({ front: five({ answer: "Neither: a table" }), fresh: true })).toEqual([])
  })

  it("refuses a new answered decision without them, at the line of state:", () => {
    expect(of({ front: ["state: answered"], fresh: true })).toEqual([
      found.Missing.make({
        file,
        line: 5,
        state: "answered",
        keys: ["chose", "asked", "options", "recommended", "answer"]
      })
    ])
    expect(of({ front: ["state: answered", "chose: benjamin"], fresh: true })).toEqual([
      found.Missing.make({ file, line: 5, state: "answered", keys: ["asked", "options", "recommended", "answer"] })
    ])
  })

  it("holds a new superseded decision as an answered one, since it was answered first", () => {
    expect(of({ front: ["state: superseded"], fresh: true })).toEqual([
      found.Missing.make({
        file,
        line: 5,
        state: "superseded",
        keys: ["chose", "asked", "options", "recommended", "answer"]
      })
    ])
  })

  it("asks of a new open decision options and recommended only, and refuses chose, asked and answer on it", () => {
    expect(of({ front: ["state: open", ...offered, 'recommended: "Fields"'], fresh: true })).toEqual([])
    expect(of({ front: ["state: open"], fresh: true })).toEqual([
      found.Missing.make({ file, line: 5, state: "open", keys: ["options", "recommended"] })
    ])
    expect(
      of({
        front: ["state: open", "chose: benjamin", "asked: dialog", ...offered, 'recommended: "Fields"', 'answer: "x"'],
        fresh: true
      })
    ).toEqual([
      found.OpenCarries.make({ file, line: 6, key: "chose" }),
      found.OpenCarries.make({ file, line: 7, key: "asked" }),
      found.OpenCarries.make({ file, line: 12, key: "answer" })
    ])
  })

  it("never refuses a decision main holds for lacking them, and holds what it carries to their shapes", () => {
    expect(of({ front: ["state: answered"], fresh: false })).toEqual([])
    expect(of({ front: ["state: answered", 'recommended: "Fields"'], fresh: false })).toEqual([])
    const bad = of({
      front: ["state: answered", "chose: agent", "options:", '  - "Fields"', '  - "Fields"', "answer: 3"],
      fresh: false
    })
    expect(bad).toEqual([
      found.Unread.make({ state: "answered", file, line: 6, key: "chose", said: "Expected benjamin or orchestrator" }),
      found.Unread.make({
        state: "answered",
        file,
        line: 7,
        key: "options",
        said: "Expected a YAML list of the labels offered, one a line, each different and not blank"
      }),
      found.Unread.make({
        state: "answered",
        file,
        line: 10,
        key: "answer",
        said: "Expected text, not empty and not only white space (quote a label YAML reads as a number)"
      })
    ])
    expect(A.map(bad, (finding) => choiceSentence(finding).text)[0]).toBe(
      `docs:check FAIL  ${file}:6: the value of chose: does not read. Expected benjamin or orchestrator. Write the fields as in this example:\n${answeredExample}\n${meaning}`
    )
  })

  it("refuses a recommendation that is none of the options, and an orchestrator's answer outside them", () => {
    const front = A.map(five({ answer: "Fields" }), (line) =>
      line === 'recommended: "Fields"' ? 'recommended: "Field"' : line
    )
    expect(of({ front, fresh: true })).toEqual([
      found.NotOffered.make({ state: "answered", file, line: 11, key: "recommended", value: "Field" })
    ])
    expect(
      of({ front: five({ answer: "Something else", chose: "orchestrator", asked: "delegated" }), fresh: true })
    ).toEqual([found.NotOffered.make({ state: "answered", file, line: 12, key: "answer", value: "Something else" })])
  })

  it("holds chose: orchestrator to asked: delegated, both ways", () => {
    expect(of({ front: five({ answer: "Fields", chose: "orchestrator", asked: "delegated" }), fresh: true })).toEqual(
      []
    )
    expect(of({ front: five({ answer: "Fields", chose: "orchestrator", asked: "dialog" }), fresh: true })).toEqual([
      found.Mismatched.make({ file, line: 6, chose: "orchestrator", asked: "dialog" })
    ])
    expect(of({ front: five({ answer: "Fields", chose: "benjamin", asked: "delegated" }), fresh: true })).toEqual([
      found.Mismatched.make({ file, line: 6, chose: "benjamin", asked: "delegated" })
    ])
  })
})

describe("the who-chose fields in a repository, against main", () => {
  it.effect("keeps an answered decision without choice fields at its unique new path", () =>
    inTree(
      R.singleton(old, oldText),
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* onMain()
        yield* repo.remove(repo.join(repo.root, old))
        yield* repo.write(repo.join(repo.root, file), oldText)
        const findings = yield* choices()
        expect(findings).toEqual([found.Held.make({ fresh: 0, carrying: 0 })])
      })
    )
  )

  it.effect(
    "refuses a decision new on a branch of Markdown alone without the fields, with the file, the line and what to write",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        R.singleton(old, oldText),
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.write(repo.join(repo.root, file), decision({ front: ["state: answered"] }))
          return yield* Effect.map(choices(), render(choiceSentence))
        })
      )
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        `err: docs:check FAIL  ${file}:5: a decision main does not hold yet lacks chose:, asked:, options:, recommended: and answer:. A new decision says who chose, how it\n` +
          "    was asked, the options, the recommendation and the answer (explorations/knowledge-format/decisions/2026-12-03-who-chose-is-fields-on-a-new-decision.md and 2026-12-03-the-who-chose-fields.md).\n" +
          `    Write them under state: answered, for example:\n${answeredExample}\n${meaning}`
      ])
      expect(answeredExample).toBe(
        "      chose: benjamin\n      asked: dialog\n      options:\n" +
          '        - "Fields, required on new decisions"\n        - "A sentence in the body"\n' +
          '      recommended: "Fields, required on new decisions"\n      answer: "Fields, required on new decisions"'
      )
    })
  )

  it.effect(
    "refuses a new open decision without options and recommended, and passes one that carries them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const run = (front: ReadonlyArray<string>) =>
        inTree(
          R.singleton(old, oldText),
          Effect.gen(function* () {
            const repo = yield* Repo
            yield* onMain()
            yield* repo.write(repo.join(repo.root, file), decision({ front }))
            return yield* Effect.map(choices(), render(choiceSentence))
          })
        )
      const bare = yield* run(["state: open"])
      const carried = yield* run(["state: open", ...offered, 'recommended: "Fields"'])
      expect(printed(bare)).toEqual([
        `err: docs:check FAIL  ${file}:5: an open decision main does not hold yet lacks options: and recommended:. A new decision says what was\n` +
          "    offered and what was recommended (explorations/knowledge-format/decisions/2026-12-03-who-chose-is-fields-on-a-new-decision.md and 2026-12-03-the-who-chose-fields.md); an open one carries those two only, and the\n" +
          `    rest once it is answered. Write under state: open, for example:\n${openExample}\n${meaning}`
      ])
      expect(printed(carried)).toEqual([
        "out: docs:check OK  the 1 decisions main does not hold yet carry the who-chose fields; 1 decisions carry them, each in shape"
      ])
    })
  )

  it.effect(
    "passes a decision main holds without the fields, one the branch changes too, and a new one with all five",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        R.singleton(old, oldText),
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.write(repo.join(repo.root, old), `${oldText}\nA link repaired.\n`)
          yield* repo.write(repo.join(repo.root, file), decision({ front: five({ answer: "A sentence" }) }))
          return yield* Effect.map(choices(), render(choiceSentence))
        })
      )
      expect(printed(report)).toEqual([
        "out: docs:check OK  the 1 decisions main does not hold yet carry the who-chose fields; 1 decisions carry them, each in shape"
      ])
    })
  )

  it.effect(
    "holds a decision committed on the branch as new, and one main gained since as old",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        R.singleton(old, oldText),
        Effect.gen(function* () {
          const repo = yield* Repo
          const git = (args: ReadonlyArray<string>) =>
            repo.run("git", [
              "-c",
              "user.name=T",
              "-c",
              "user.email=t@example.test",
              "-c",
              "commit.gpgsign=false",
              ...args
            ])
          yield* onMain()
          yield* git(["checkout", "-q", "main"])
          yield* repo.write(repo.join(repo.root, "decisions/2026-12-04-main-gained.md"), oldText)
          yield* git(["add", "--all"])
          yield* git(["commit", "-q", "-m", "main"])
          yield* git(["checkout", "-q", "work"])
          yield* git(["merge", "-q", "main"])
          yield* repo.write(repo.join(repo.root, file), decision({ front: ["state: answered"] }))
          yield* git(["add", "--all"])
          yield* git(["commit", "-q", "-m", "work"])
          return yield* choices()
        })
      )
      // Only the branch's own decision is new: the one main gained and the branch merged is held by main.
      expect(report).toEqual([
        found.Missing.make({
          file,
          line: 5,
          state: "answered",
          keys: ["chose", "asked", "options", "recommended", "answer"]
        })
      ])
    })
  )

  it.effect(
    "fails where main cannot be compared, as the freeze does, and names the missing Git inventory outside a checkout",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const noMain = yield* inTree(
        R.singleton(file, decision({ front: ["state: answered"] })),
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.run("git", ["branch", "-q", "-D", "main"])
          return yield* Effect.map(choices(), render(choiceSentence))
        })
      )
      const outside = yield* inTree(
        R.singleton(file, decision({ front: ["state: answered"] })),
        Effect.match(choices(), { onFailure: (error) => error.path, onSuccess: () => "unexpected success" })
      )
      expect(printed(noMain)).toEqual([
        "err: docs:check FAIL  the who-chose fields could not be held against main, which says which decisions are new: neither origin/main nor main is here. Fetch it (git fetch origin main)."
      ])
      expect(outside).toBe("git ls-files")
    })
  )
})

describe("decisions list --against", () => {
  const tree = {
    "explorations/a/decisions/2026-12-04-against.md": decision({
      front: five({ answer: "A sentence" }),
      title: "Against"
    }),
    "explorations/a/decisions/2026-12-04-outside.md": decision({
      front: five({ answer: "Neither: a table" }),
      title: "Outside"
    }),
    "explorations/a/decisions/2026-12-04-agree.md": decision({
      front: five({ answer: "Fields", chose: "orchestrator", asked: "delegated" }),
      title: "Agree"
    }),
    "explorations/a/decisions/2026-12-04-open.md": decision({
      front: ["state: open", ...offered, 'recommended: "Fields"']
    }),
    "explorations/a/decisions/2026-12-04-replaced.md": decision({ front: ["state: superseded"] }),
    [old]: oldText,
    "decisions/2026-11-29-product.md": oldText
  }

  it.effect(
    "prints those taken against, then those it cannot tell, then those that agree",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const lines = yield* inGitTree(tree, listAgainst(["explorations/a"]))
      expect(lines).toEqual([
        "explorations/a/decisions/: 5 answered decisions, 2 taken against the recommendation, 2 it cannot tell, 1 agree; 1 open, not answered yet, left out",
        "Taken against the recommendation (2):",
        "  explorations/a/decisions/2026-12-04-against.md  Against",
        '      recommended: "Fields"; answer: "A sentence"; chose: benjamin, asked: dialog',
        "  explorations/a/decisions/2026-12-04-outside.md  Outside",
        '      recommended: "Fields"; answer: "Neither: a table" (outside the options: Benjamin answered in his own words); chose: benjamin, asked: dialog',
        "Cannot tell, without the who-chose fields (2):",
        `  ${old}`,
        "  explorations/a/decisions/2026-12-04-replaced.md",
        "Agree with the recommendation (1):",
        "  explorations/a/decisions/2026-12-04-agree.md"
      ])
    })
  )

  it.effect(
    "reads the root's decisions as the packet decisions, and every folder when none is named",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const root = yield* inGitTree(tree, listAgainst(["decisions"]))
      const every = yield* inGitTree(tree, listAgainst([]))
      const plain = yield* inGitTree(tree, listDecisions(["decisions"]))
      expect(root[0]).toBe(
        "decisions/: 1 answered decisions, 0 taken against the recommendation, 1 it cannot tell, 0 agree; 0 open, not answered yet, left out"
      )
      expect(every[0]).toBe(
        "every decisions folder: 6 answered decisions, 2 taken against the recommendation, 3 it cannot tell, 1 agree; 1 open, not answered yet, left out"
      )
      expect(plain).toEqual(["No decision files."])
    })
  )
})

describe("decision review cases", () => {
  it("refuses blank text in each label and negative counts or impossible finding keys", () => {
    expect(A.map(choiceOf({ options: [" "], recommended: " ", answer: " " }).unread, (one) => one.key)).toEqual([
      "options",
      "recommended",
      "answer"
    ])
    const held = found.Held.make({ fresh: 0, carrying: 0 })
    const missingLabel = found.NotOffered.make({ state: "answered", file, line: 5, key: "recommended", value: "x" })
    const forbidden = found.OpenCarries.make({ file, line: 5, key: "answer" })
    for (const invalid of [
      { ...held, fresh: -1 },
      { ...held, carrying: -1 },
      { ...missingLabel, key: "chose" },
      { ...forbidden, key: "options" }
    ])
      assertFalse(ChoiceFinding.is(invalid))
  })

  it("gives the appropriate example for each field repair, including an old open decision", () => {
    const repairs = (front: ReadonlyArray<string>) =>
      A.map(of({ front, fresh: false }), (finding) => choiceSentence(finding).text)
    expect(repairs(["state: open", "answer: X"])).toEqual([
      `docs:check FAIL  ${file}:6: answer: on a decision whose state is open. An open decision carries options: and recommended:\n    only: who chose, how and the answer are written when it is answered. Take the key out, or answer the decision.\n${openExample}`
    ])
    expect(repairs(["state: open", "options: [X]", "recommended: Y"])).toEqual([
      `docs:check FAIL  ${file}:7: recommended: "Y" is none of the options. Write the recommendation as one of the labels\n    under options:, word for word.\n${openExample}`
    ])
    expect(repairs(["state: open", "options: [X, X]"])[0]).toContain(
      `each different and not blank. Write the fields as in this example:\n${openExample}`
    )
    expect(repairs(["state: answered", "chose: orchestrator", "asked: dialog"])[0]).toContain(answeredExample)
    expect(repairs(["state: answered", "chose: orchestrator", "options: [X]", "answer: Y"])[0]).toContain(
      answeredExample
    )
  })

  it.effect("holds answered and superseded fields frozen while an open decision can be answered", () =>
    inTree(
      R.singleton(old, oldText),
      Effect.gen(function* () {
        const repo = yield* Repo
        const superseded = "decisions/2026-12-04-replaced.md"
        yield* repo.write(repo.join(repo.root, superseded), decision({ front: ["state: superseded"] }))
        yield* repo.write(repo.join(repo.root, file), decision({ front: ["state: open"] }))
        yield* onMain()
        yield* repo.write(
          repo.join(repo.root, old),
          Str.replace("state: answered", A.join(five({ answer: "Fields" }), "\n"))(oldText)
        )
        yield* repo.write(
          repo.join(repo.root, superseded),
          decision({ front: ["state: superseded", "recommended: Fields"] })
        )
        yield* repo.write(repo.join(repo.root, file), decision({ front: five({ answer: "Fields" }) }))
        const findings = yield* Effect.map(freeze(), A.map(freezeSentence))
        expect(findings).toHaveLength(6)
        expect(
          A.every(findings, (line) =>
            Str.includes("no old decision is given the who-chose fields; it reads unknown")(line.text)
          )
        ).toBe(true)
        expect(A.some(findings, (line) => Str.includes(`${superseded}:6: remove recommended:`)(line.text))).toBe(true)
        expect(A.some(findings, (line) => Str.includes(file)(line.text))).toBe(false)
        const checked = yield* choices()
        expect(checked).toEqual([found.Held.make({ fresh: 0, carrying: 3 })])
      })
    )
  )

  it.effect("refuses an unborn checkout with no resolvable main", () =>
    inTree(
      R.singleton(file, oldText),
      Effect.gen(function* () {
        const repo = yield* Repo
        const initialized = yield* repo.run("git", ["init", "-b", "main"])
        expect(initialized.code).toBe(0)
        const findings = yield* choices()
        expect(findings).toEqual([
          found.Uncompared.make({ problem: "neither origin/main nor main is here. Fetch it (git fetch origin main)." })
        ])
      })
    )
  )

  for (const baseline of ["main", "branch"]) {
    for (const [path, target] of [
      ["goals/linked/decisions/2026-12-04-one.md", "../../../source/decisions/2026-12-04-one.md"],
      ["goals/linked/decisions", "../../source/decisions"],
      ["goals/linked", "../source"],
      ["decisions", "source/decisions"],
      ["decisions/2026-12-04-one.md", "../source/decisions/2026-12-04-one.md"]
    ] as const) {
      it.effect(`refuses and skips ${path} linked on ${baseline}`, () =>
        inTree(
          { "source/decisions/2026-12-04-one.md": oldText, "goals/README.md": "" },
          Effect.gen(function* () {
            const repo = yield* Repo
            yield* repo.write(repo.join(repo.root, repo.dirname(path), ".keep"), "")
            if (baseline === "branch") yield* onMain()
            expect((yield* repo.run("ln", ["-s", target, path])).code).toBe(0)
            if (baseline === "main") yield* onMain()
            if (isDecisionFile(path))
              yield* repo.write(
                repo.join(repo.root, "source/decisions/2026-12-04-one.md"),
                decision({ front: five({ answer: "A sentence" }) })
              )
            const refused = path === "goals/linked" ? "goals/linked/decisions" : path
            const sentence = `${refused}: a decision must be a regular file in a real folder. Put the file itself there and replace any symbolic link in its path.`
            const report = yield* Effect.map(decisions(), render(decisionsSentence))
            expect(printed(report)).toEqual([`err: docs:check FAIL  ${sentence}`])
            const checked = yield* choices()
            expect(checked).toEqual([found.Held.make({ fresh: 0, carrying: 0 })])
            for (const packets of [[], [Str.startsWith("decisions")(path) ? "decisions" : "goals/linked"]]) {
              const rows = yield* listAgainst(packets)
              expect(rows[0]).toContain("0 answered decisions, 0 taken against the recommendation, 0 it cannot tell")
              expect(rows).toContain(`Skipped ${sentence}`)
              const plain = yield* listDecisions(packets)
              expect(plain).toEqual([`Skipped ${sentence}`, "No decision files."])
            }
          })
        )
      )
    }
  }

  it.effect("reads only the requested packet, including a packet named decisions", () =>
    inGitTree(
      { "goals/decisions/decisions/2026-12-04-one.md": oldText, [old]: oldText },
      Effect.gen(function* () {
        const repo = yield* Repo
        expect((yield* repo.run("ln", ["-s", "absent", "explorations/a/decisions/2026-12-04-broken.md"])).code).toBe(0)
        const named = yield* listAgainst(["goals/decisions"])
        expect(named).toContain("  goals/decisions/decisions/2026-12-04-one.md")
        const rootRows = yield* listAgainst(["decisions"])
        expect(rootRows).toContain("Taken against the recommendation (0):")
      })
    )
  )

  it.effect("prints decoded titles and separates unreadable states and unknown attribution", () =>
    inGitTree(
      {
        [old]: Str.replace(
          '"One thing"',
          ">-\n  This title spans\n  two lines"
        )(decision({ front: ["state: answered", "recommended: A", "answer: B", "chose: orchestrator"] })),
        [file]: Str.replace(
          '"One thing"',
          '"Choose a plan" # context'
        )(decision({ front: ["state: answered", "options: [A]", "recommended: A", "answer: B"] })),
        "decisions/2026-12-04-invalid.md": decision({ front: ["state: pending"] })
      },
      Effect.gen(function* () {
        const lines = yield* listAgainst([])
        expect(lines[0]).toContain("2 answered decisions, 2 taken against")
        expect(lines[0]).toContain("0 open")
        expect(lines).toContain(
          "  decisions/2026-12-04-invalid.md: unreadable state; write open, answered or superseded. Left out of the counts."
        )
        expect(lines).toContain(`  ${old}  This title spans two lines`)
        expect(lines).toContain(`  ${file}  Choose a plan`)
        expect(lines).toContain('      recommended: "A"; answer: "B" (offered options unknown); chose: orchestrator')
        expect(lines).toContain('      recommended: "A"; answer: "B" (outside the options); chose: (not said)')
      })
    )
  )

  it.effect("routes the actual list flag independently of plain packet arguments", () =>
    inGitTree(
      { "decisions/2026-11-29-product.md": oldText },
      Effect.gen(function* () {
        const list = Command.runWith(decisionsListCommand, { version: "0.0.0" })
        const plain = yield* consoleMark
        yield* list(["decisions"])
        const plainOutput = yield* printedSince(plain)
        expect(plainOutput).toBe("No decision files.")
        const flagged = yield* consoleMark
        yield* list(["--against", "decisions"])
        const flaggedOutput = yield* printedSince(flagged)
        expect(flaggedOutput).toContain("Cannot tell, without the who-chose fields (1):")
      })
    )
  )
})

describe("confirming a delegated choice", () => {
  const witness = "decisions/2026-12-04-witness.md"
  const named = "explorations/a/decisions/2026-12-04-one-thing"
  const delegated = five({ answer: "Fields", chose: "orchestrator", asked: "delegated" })
  const byOwner = five({ answer: "Fields" })
  const shape = "write a non-empty YAML list of different quoted whole decision paths without .md or #part."
  const example = ' Example: confirms: ["decisions/2026-12-01-a-choice"].'
  for (const [description, value, front, target, reason] of [
    [
      "missing target",
      '["decisions/missing"]',
      byOwner,
      delegated,
      "decisions/missing names no decision. Write the path of an existing delegated choice."
    ],
    [
      "no chooser",
      `["${named}"]`,
      ["state: answered"],
      delegated,
      "only Benjamin can confirm a delegated choice. Record his answer in a new decision with chose: benjamin."
    ],
    ["sentence", "I confirm it", byOwner, delegated, shape],
    ["part", `["${named}#one"]`, byOwner, delegated, shape],
    ["extension", `["${named}.md"]`, byOwner, delegated, shape],
    ["unquoted path", `[${named}]`, byOwner, delegated, shape],
    ["empty list", "[]", byOwner, delegated, shape],
    ["repeated target", `["${named}", "${named}"]`, byOwner, delegated, shape],
    [
      "orchestrator confirming",
      `["${named}"]`,
      delegated,
      delegated,
      "only Benjamin can confirm a delegated choice. Record his answer in a new decision with chose: benjamin."
    ],
    [
      "open confirmation",
      `["${named}"]`,
      ["state: open"],
      delegated,
      "only an answered decision can confirm a choice. Remove confirms: until the confirmation says state: answered."
    ],
    [
      "self confirmation",
      '["decisions/2026-12-04-witness"]',
      byOwner,
      delegated,
      "a decision cannot confirm itself. Name the earlier delegated choice."
    ],
    [
      "owner's choice",
      `["${named}"]`,
      byOwner,
      byOwner,
      `${named} is not an orchestrator choice. Name a delegated choice or remove confirms:.`
    ]
  ] as const) {
    it.effect(
      `refuses ${description}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        yield* inTree(
          R.singleton(file, decision({ front: target })),
          Effect.gen(function* () {
            const repo = yield* Repo
            yield* onMain()
            yield* repo.write(repo.join(repo.root, witness), decision({ front: [...front, `confirms: ${value}`] }))
            const report = yield* Effect.map(decisions(), render(decisionsSentence))
            expect(printed(report)).toEqual([
              `err: docs:check FAIL  ${witness}:${front.length + 5}: confirms: ${reason}${example}`
            ])
          })
        )
      })
    )
  }

  for (const ignored of [file, witness]) {
    it.effect(`excludes the ignored confirmation endpoint ${ignored}`, () =>
      inGitTree(
        { ".gitignore": ignored },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* repo.write(repo.join(repo.root, file), decision({ front: delegated }))
          yield* repo.write(repo.join(repo.root, witness), decision({ front: [...byOwner, `confirms: ["${named}"]`] }))
          const report = yield* Effect.map(decisions(), render(decisionsSentence))
          expect(report.failed).toBe(ignored === file)
          if (ignored === file)
            expect(printed(report)).toEqual([
              `err: docs:check FAIL  ${witness}:${byOwner.length + 5}: confirms: ${named} names no decision. Write the path of an existing delegated choice.${example}`
            ])
          const lines = yield* listUnconfirmed([])
          expect(lines).toContain(`Unconfirmed delegated choices (${ignored === witness ? 1 : 0}):`)
          expect(lines).toContain("Confirmed delegated choices (0):")
        })
      )
    )
  }

  it.effect("prints both active witnesses and counts the confirmed choice once", () =>
    inGitTree(
      R.singleton(file, decision({ front: delegated })),
      Effect.gen(function* () {
        const repo = yield* Repo
        const other = "decisions/2026-12-04-second.md"
        for (const path of [witness, other])
          yield* repo.write(repo.join(repo.root, path), decision({ front: [...byOwner, `confirms: ["${named}"]`] }))
        const lines = yield* listUnconfirmed([])
        expect(lines).toContain("Confirmed delegated choices (1):")
        expect(lines).toContain(`  ${file}  One thing  2026-12-04  answer: Fields  confirmed by ${other}, ${witness}`)
      })
    )
  )
  for (const part of ["", "#first clause"]) {
    it.effect(`tracks a confirmation after supersession of ${part || "the whole decision"}`, () =>
      inTree(
        {
          [file]: decision({ front: delegated }),
          [witness]: decision({ front: [...byOwner, `confirms: ["${named}"]`] })
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          const reversal = "decisions/2026-12-04-reversal.md"
          yield* repo.write(
            repo.join(repo.root, reversal),
            decision({ front: [...byOwner, `supersedes: ["decisions/2026-12-04-witness${part}"]`] })
          )
          yield* supersedeDecisions([reversal])
          expect((yield* Effect.map(decisions(), render(decisionsSentence))).failed).toBe(false)
          expect((yield* Effect.map(freeze(), render(freezeSentence))).failed).toBe(false)
          const lines = yield* listUnconfirmed([])
          expect(lines).toContain(`Unconfirmed delegated choices (${Str.isNonEmpty(part) ? 0 : 1}):`)
          expect(lines).toContain(
            `  ${file}  One thing  2026-12-04  answer: Fields  ${Str.isNonEmpty(part) ? "confirmed by" : "formerly confirmed by superseded decision"} ${witness}`
          )
          if (Str.isEmpty(part)) {
            yield* repo.write(repo.join(repo.root, file), "")
            const report = yield* Effect.map(decisions(), render(decisionsSentence))
            expect(printed(report)).toContain(
              `err: docs:check FAIL  ${witness}:${byOwner.length + 5}: confirms: ${named} names no decision. Write the path of an existing delegated choice.${example}`
            )
          }
        })
      )
    )
  }

  it.effect("keeps an unrelated frozen edit out of the skipped confirmations", () =>
    inTree(
      {
        [file]: decision({ front: delegated }),
        [witness]: decision({ front: [...byOwner, `confirms: ["${named}"]`] })
      },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* onMain()
        yield* repo.write(repo.join(repo.root, file), decision({ front: delegated, title: "Changed title" }))
        const lines = yield* listUnconfirmed([])
        expect(A.join(lines, "\n")).not.toContain("Skipped confirmation:")
        expect(lines).toContain("Confirmed delegated choices (1):")
      })
    )
  )

  for (const state of ["open", "superseded"]) {
    it.effect(`refuses adding confirms to an existing ${state} file`, () =>
      inTree(
        { [file]: decision({ front: delegated }), [witness]: decision({ front: [`state: ${state}`] }) },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.write(repo.join(repo.root, witness), decision({ front: [...byOwner, `confirms: ["${named}"]`] }))
          const lines = yield* listUnconfirmed([])
          expect(lines).toContain("Unconfirmed delegated choices (1):")
          expect(lines).toContain("Confirmed delegated choices (0):")
          expect(A.join(lines, "\n")).toContain(`Skipped confirmation: docs:check FAIL  ${witness}:`)
          const frozen = yield* Effect.map(freeze(), render(freezeSentence))
          expect(printed(frozen)).toContain(
            `err: docs:check FAIL  ${witness}:${byOwner.length + 5}: write confirms: in a new answered decision, for example confirms: ["decisions/2026-12-01-a-choice"]. Restore this frozen file.`
          )
        })
      )
    )
  }

  it.effect("routes the packet report and recognizes each historical spelling", () =>
    inGitTree(
      {
        [file]: decision({ front: ["state: answered", "chose: orchestrator", "answer: [broken]"] }),
        [witness]: oldText + "Benjamin delegated this decision to the orchestrator.",
        ...R.fromEntries(
          A.map(
            [
              "Benjamin delegated this decision to the orchestrator",
              "Benjamin delegated these decisions to the orchestrator",
              "Benjamin delegated the night's decisions to the orchestrator",
              "He had delegated that night's decisions to the orchestrator",
              "The orchestrator session reported that Benjamin had delegated decisions to it",
              'A search counted "the orchestrator chose".'
            ],
            (phrase, i) =>
              [
                `explorations/a/decisions/2026-12-01-phrase-${i}.md`,
                oldText + Str.replace(" to ", "\n to ")(phrase)
              ] as const
          )
        )
      },
      Effect.gen(function* () {
        const list = Command.runWith(decisionsListCommand, { version: "0.0.0" })
        const start = yield* consoleMark
        yield* list(["--unconfirmed", "explorations/a"])
        const output = yield* printedSince(start)
        expect(output).toContain(`${file}  One thing  2026-12-04  answer: (not said)`)
        expect(output).toContain("legacy evidence of delegation (5):")
        expect(output).not.toContain("phrase-5.md")
        expect(output).not.toContain(witness)
        const failure = yield* Effect.flip(list(["--unconfirmed", "--against"]))
        expect(failure.message).toContain(
          "Use beep decisions list --against [packet...] or beep decisions list --unconfirmed [packet...]."
        )
      })
    )
  )

  it.effect(
    "lists a choice until another packet confirms it and keeps the frozen targets intact",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const legacy = oldText
      yield* inTree(
        { [file]: decision({ front: delegated }), [old]: legacy },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          const before = yield* listUnconfirmed(["explorations/a"])
          expect(before).toContain("Unconfirmed delegated choices (1):")
          expect(before).toContain(`  ${file}  One thing  2026-12-04  answer: Fields`)
          yield* repo.write(
            repo.join(repo.root, witness),
            decision({
              front: [...byOwner, "confirms:", `  - "${named}"`, '  - "explorations/a/decisions/2026-11-29-old"']
            })
          )
          expect((yield* Effect.map(decisions(), render(decisionsSentence))).failed).toBe(false)
          expect((yield* Effect.map(choices(), render(choiceSentence))).failed).toBe(false)
          expect((yield* Effect.map(freeze(), render(freezeSentence))).failed).toBe(false)
          const oldAfter = yield* repo.text(repo.join(repo.root, old))
          expect(oldAfter).toBe(legacy)
          const delegatedAfter = yield* repo.text(repo.join(repo.root, file))
          expect(delegatedAfter).toBe(decision({ front: delegated }))
          const after = yield* listUnconfirmed(["explorations/a"])
          expect(after).toEqual([
            "Unconfirmed delegated choices (0):",
            "Confirmed delegated choices (1):",
            `  ${file}  One thing  2026-12-04  answer: Fields  confirmed by ${witness}`,
            "Confirmed choices without who-chose fields (1):",
            `  ${old}  confirmed by ${witness}`,
            "Cannot tell who chose from fields; legacy evidence of delegation (0):"
          ])
          yield* repo.write(
            repo.join(repo.root, old),
            Str.replace("state: answered", `state: answered\nconfirms: ["${named}"]`)(legacy)
          )
          const changed = yield* Effect.map(freeze(), render(freezeSentence))
          expect(printed(changed)).toContain(
            `err: docs:check FAIL  ${old}:6: write confirms: in a new answered decision, for example confirms: ["decisions/2026-12-01-a-choice"]. Restore this frozen file.`
          )
        })
      )
    })
  )
})
