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
import * as S from "effect/Schema"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { answeredExample, choiceSentence, choices, openExample } from "../src/commands/Decisions/Choice.check.ts"
import { choiceFindings, choiceOf } from "../src/commands/Decisions/Choice.rules.ts"
import { ChoiceFinding, OfferedOptions, agreementOf } from "../src/commands/Decisions/Decisions.schema.ts"
import { listAgainst, listDecisions } from "../src/commands/Decisions/Decisions.task.ts"
import { frontmatterOf } from "../src/commands/Docs/Corpus.rules.ts"
import { Frontmatter } from "../src/commands/Docs/Corpus.schema.ts"
import { inTree, onMain, printed } from "./support/tree.ts"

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
const meaning =
  "    chose: is benjamin, or orchestrator when he left the choice to it; asked: is dialog (the ask tool), chat or\n" +
  "    delegated (with chose: orchestrator); options: lists the labels offered; recommended: is one of them; answer: is\n" +
  "    one of them, or Benjamin's own words when he answered outside the options."

describe("agreement, computed in one place", () => {
  it("is agree when the answer is the recommendation", () => {
    expect(agreementOf({ recommended: O.some("Fields"), answer: O.some("Fields") })).toBe("agree")
  })
  it("is against when the answer is another option", () => {
    expect(agreementOf({ recommended: O.some("Fields"), answer: O.some("A sentence") })).toBe("against")
  })
  it("is against when Benjamin answered outside the options, in his own words", () => {
    expect(agreementOf({ recommended: O.some("Fields"), answer: O.some("Neither: a table") })).toBe("against")
  })
  it("is unknown when a decision carries neither field, or only one", () => {
    expect(agreementOf({ recommended: O.none(), answer: O.none() })).toBe("unknown")
    expect(agreementOf({ recommended: O.some("Fields"), answer: O.none() })).toBe("unknown")
    expect(agreementOf({ recommended: O.none(), answer: O.some("Fields") })).toBe("unknown")
  })
})

describe("the who-chose fields of one decision", () => {
  it("are read each by its own schema", () => {
    const read = choiceOf({ chose: "benjamin", asked: "chat", options: ["a", "b"], recommended: "a", answer: "b" })
    expect(read.unread).toEqual([])
    expect(agreementOf(read.choice)).toBe("against")
    assertFalse(S.is(OfferedOptions)(["a", "a"]))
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
      found.Unread.make({ file, line: 6, key: "chose", said: "Expected benjamin or orchestrator" }),
      found.Unread.make({
        file,
        line: 7,
        key: "options",
        said: "Expected a YAML list of the labels offered, one a line, each different and not blank"
      }),
      found.Unread.make({
        file,
        line: 10,
        key: "answer",
        said: "Expected text, not empty and not only white space (quote a label YAML reads as a number)"
      })
    ])
    expect(A.map(bad, (finding) => choiceSentence(finding).text)[0]).toBe(
      `docs:check FAIL  ${file}:6: the value of chose: does not read. Expected benjamin or orchestrator.\n${meaning}`
    )
  })

  it("refuses a recommendation that is none of the options, and an orchestrator's answer outside them", () => {
    const front = A.map(five({ answer: "Fields" }), (line) =>
      line === 'recommended: "Fields"' ? 'recommended: "Field"' : line
    )
    expect(of({ front, fresh: true })).toEqual([
      found.NotOffered.make({ file, line: 11, key: "recommended", value: "Field" })
    ])
    expect(
      of({ front: five({ answer: "Something else", chose: "orchestrator", asked: "delegated" }), fresh: true })
    ).toEqual([found.NotOffered.make({ file, line: 12, key: "answer", value: "Something else" })])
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
  it.effect(
    "refuses a decision new on a branch of Markdown alone without the fields, with the file, the line and what to write",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        { [old]: oldText },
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
          { [old]: oldText },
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
        { [old]: oldText },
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
        { [old]: oldText },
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
    "fails where main cannot be compared, as the freeze does, and holds nothing new outside a git checkout",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const noMain = yield* inTree(
        { [file]: decision({ front: ["state: answered"] }) },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.run("git", ["branch", "-q", "-D", "main"])
          return yield* Effect.map(choices(), render(choiceSentence))
        })
      )
      const outside = yield* inTree(
        { [file]: decision({ front: ["state: answered"] }) },
        Effect.map(choices(), render(choiceSentence))
      )
      expect(printed(noMain)).toEqual([
        "err: docs:check FAIL  the who-chose fields could not be held against main, which says which decisions are new: neither origin/main nor main is here. Fetch it (git fetch origin main)."
      ])
      expect(printed(outside)).toEqual([
        "out: docs:check OK  no decision is new against main (this folder is not a git checkout); the who-chose fields present are each in shape"
      ])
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
    [old]: oldText,
    "decisions/2026-11-29-product.md": oldText
  }

  it.effect(
    "prints those taken against, then those it cannot tell, then those that agree",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const lines = yield* inTree(tree, listAgainst(["explorations/a"]))
      expect(lines).toEqual([
        "explorations/a/decisions/: 4 answered decisions, 2 taken against the recommendation, 1 it cannot tell, 1 agree; 1 open, not answered yet, left out",
        "Taken against the recommendation (2):",
        "  explorations/a/decisions/2026-12-04-against.md  Against",
        '      recommended: "Fields"; answer: "A sentence"; chose: benjamin, asked: dialog',
        "  explorations/a/decisions/2026-12-04-outside.md  Outside",
        '      recommended: "Fields"; answer: "Neither: a table" (outside the options: Benjamin answered in his own words); chose: benjamin, asked: dialog',
        "Cannot tell, without the who-chose fields (1):",
        `  ${old}`,
        "Agree with the recommendation (1):",
        "  explorations/a/decisions/2026-12-04-agree.md"
      ])
    })
  )

  it.effect(
    "reads the root's decisions as the packet decisions, and every folder when none is named",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const root = yield* inTree(tree, listAgainst(["decisions"]))
      const every = yield* inTree(tree, listAgainst([]))
      const plain = yield* inTree(tree, listDecisions(["decisions"]))
      expect(root[0]).toBe(
        "decisions/: 1 answered decisions, 0 taken against the recommendation, 1 it cannot tell, 0 agree; 0 open, not answered yet, left out"
      )
      expect(every[0]).toBe(
        "every decisions folder: 5 answered decisions, 2 taken against the recommendation, 2 it cannot tell, 1 agree; 1 open, not answered yet, left out"
      )
      expect(plain).toEqual(["decisions/", "  2026-11-29  answered    Old  (2026-11-29-product.md)"])
    })
  )
})
