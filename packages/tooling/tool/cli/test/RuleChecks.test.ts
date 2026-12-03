import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"

import { CommandHelp, HelpTree } from "@beep/cli-help/HelpTree"

import type { RepoError } from "../src/Cli.errors.ts"
import { render } from "../src/Report.schema.ts"
import { ruleChecks } from "../src/commands/Docs/RuleChecks.check.ts"
import {
  closingOf,
  isKnownCommand,
  numberedRules,
  ruleChecksOf,
  ruleChecksSentence
} from "../src/commands/Docs/RuleChecks.rules.ts"
import { KnownCommands, RuleChecksFinding, RuleClosing } from "../src/commands/Docs/RuleChecks.schema.ts"
import { inTree, json, printed } from "./support/tree.ts"

const known = KnownCommands.make({
  scripts: HashSet.make("beep", "check", "lint"),
  beep: HashSet.make("", "laws", "laws dual", "laws imports")
})

const standard = (rules: ReadonlyArray<string>) =>
  A.join(["---", "type: Standard", "---", "", "An opening paragraph. Check: not a rule's.", "", ...rules], "\n")

const file = "docs/standards/x.md"

const findings = (rules: ReadonlyArray<string>) => ruleChecksOf({ standards: [{ file, text: standard(rules) }], known })

describe("docs check, every numbered rule ends with its check or who judges it", () => {
  it("passes a rule that ends with a Check: and one that ends with a Judged:", () => {
    expect(
      findings([
        "## AB-1. One",
        "",
        "Prose.",
        "",
        "Check: `bun run beep laws dual`",
        "",
        "## AB-2. Two",
        "",
        "Prose.",
        "",
        "Judged: the reviewer (`.claude/agents/reviewer.md`)",
        "",
        "## The check",
        "",
        "Not a rule, so it needs no closing line."
      ])
    ).toEqual([RuleChecksFinding.cases.Held.make({ standards: 1, checked: 1, judged: 1 })])
  })

  it("reads a Check: of several commands, and a Judged: of who", () => {
    expect(closingOf("Check: `bun run beep laws dual`, `bun run lint`")).toEqual(
      O.some(RuleClosing.cases.Check.make({ commands: ["bun run beep laws dual", "bun run lint"] }))
    )
    expect(closingOf("Judged: Benjamin")).toEqual(O.some(RuleClosing.cases.Judged.make({ by: "Benjamin" })))
    expect(A.map(["Check: built. `x` refuses it.", "Check:", "Judged:", "Check: bun run lint"], closingOf)).toEqual(
      A.replicate(O.none(), 4)
    )
  })

  it("refuses a rule with neither line, naming its id and line", () => {
    const refused = findings(["## AB-1. One", "", "Prose with no closing line."])
    expect(refused).toEqual([RuleChecksFinding.cases.Missing.make({ file, line: 7, rule: "AB-1" })])
    expect(printed(render(ruleChecksSentence)(refused))[0]).toContain(
      "docs:check FAIL  docs/standards/x.md:7, AB-1, ends with no closing line"
    )
  })

  it("refuses a rule with two closing lines, a Check: and a Judged: among them", () => {
    expect(findings(["### AB-1. One", "", "Check: `bun run beep laws dual`", "", "Judged: the reviewer"])).toEqual([
      RuleChecksFinding.cases.Several.make({ file, line: 7, rule: "AB-1", lines: [9, 11] })
    ])
  })

  it("refuses a stale closing line: prose written under it, one of neither form, a command there is not", () => {
    expect(findings(["## AB-1. One", "", "Check: `bun run beep laws dual`", "", "A paragraph added later."])).toEqual([
      RuleChecksFinding.cases.NotLast.make({ file, line: 9, rule: "AB-1" })
    ])
    expect(findings(["## AB-1. One", "", "Check: not built yet: step 5 builds it."])).toEqual([
      RuleChecksFinding.cases.Malformed.make({
        file,
        line: 9,
        rule: "AB-1",
        text: "Check: not built yet: step 5 builds it."
      })
    ])
    expect(findings(["## AB-1. One", "", "Check: `bun run beep laws gone`, `bun run lint`"])).toEqual([
      RuleChecksFinding.cases.UnknownCommand.make({ file, line: 9, rule: "AB-1", command: "bun run beep laws gone" })
    ])
  })

  it("ends a rule at the next heading of its level or above, and reads no line in a code block", () => {
    const rules = numberedRules(
      A.join(
        [
          "## AB-1. One",
          "```md",
          "## AB-9. Not a rule",
          "Check: `bun run lint`",
          "```",
          "### A part of AB-1",
          "Judged: Benjamin",
          "## AB-2. Two",
          "Judged: the reviewer"
        ],
        "\n"
      )
    )
    expect(A.map(rules, (rule) => [rule.id, rule.line, A.map(rule.closings, (closing) => closing.line)])).toEqual([
      ["AB-1", 1, [7]],
      ["AB-2", 8, [9]]
    ])
  })

  it("knows a root script and, after bun run beep, a command of its help up to its first argument", () => {
    expect(
      A.map(
        [
          "bun run lint",
          "bun run beep laws dual",
          "bun run beep laws imports --write",
          "bun run beep -- laws dual src/A.ts",
          "bun run beep laws gone",
          "bun run format",
          "bunx vitest run",
          "bun run --cwd apps/inventory test"
        ],
        (command) => isKnownCommand({ command, known })
      )
    ).toEqual([true, true, true, true, false, false, false, false])
  })

  it.effect(
    "reads every standard of docs/standards with the root's scripts and beep's help, and fails on a rule with neither",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const tree = HelpTree.make({
        door: "bun run beep",
        commands: [
          CommandHelp.make({ path: ["beep"], flags: [], arguments: [], examples: [] }),
          CommandHelp.make({ path: ["beep", "laws", "dual"], flags: [], arguments: [], examples: [] })
        ]
      })
      const manifest = json({ name: "root", workspaces: ["packages/*"], scripts: { beep: "bun x.ts --" } })
      const held = yield* inTree(
        {
          "package.json": manifest,
          "docs/standards/a.md": standard(["## AB-1. One", "", "Check: `bun run beep laws dual`"]),
          "docs/standards/b.md": standard(["## No rule here", "", "Prose."])
        },
        Effect.map(ruleChecks({ tree }), render(ruleChecksSentence))
      )
      expect(printed(held)).toEqual([
        "out: docs:check OK  the 1 numbered rules of 1 standards each end with one closing line: 1 name the command that holds them (Check:), 0 who judges them (Judged:)"
      ])
      const refused = yield* inTree(
        {
          "package.json": manifest,
          "docs/standards/a.md": standard(["## AB-1. One", "", "Check: `bun run beep laws dual`", "## AB-2. Two"])
        },
        Effect.map(ruleChecks({ tree }), render(ruleChecksSentence))
      )
      expect(refused.failed).toBe(true)
      expect(printed(refused)[0]).toContain("docs/standards/a.md:10, AB-2, ends with no closing line")
    })
  )
})
