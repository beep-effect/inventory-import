/**
 * `docs map` and its part of `docs check`: every kind's laws are laws of `bun run beep laws`; a guide's unknown law,
 * missing file and file of another kind each refused; every law of the registry carries a reach, and a law or a
 * standard with none refused; a standard's rules counted and its reach read; and the page refused when missing,
 * written, held, then refused again at a planted stale line, a new goal leaving it as it is.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { docsMap } from "../src/commands/Docs/Map.check.ts"
import { guideFindings, lawRows, reachFindings, standardRow } from "../src/commands/Docs/Map.rules.ts"
import { LawRow, MapFinding } from "../src/commands/Docs/Map.schema.ts"
import { kindGuides } from "../src/commands/Laws/KindGuides.data.ts"
import { KindGuide } from "../src/commands/Laws/KindGuides.schema.ts"
import { lawsCommand } from "../src/commands/Laws/Laws.command.ts"
import { inTree } from "./support/tree.ts"

const laws = lawRows(lawsCommand)
const lawNames = A.map(laws, (law) => law.name)

/** A finding's tag, with the kind and the law or file it names. */
const said = MapFinding.match({
  CopyMissing: ({ kind, file }) => `CopyMissing ${kind} ${file}`,
  CopyOtherKind: ({ kind, file, ending }) => `CopyOtherKind ${kind} ${file} ${ending}`,
  LawUnknown: ({ kind, law }) => `LawUnknown ${kind} ${law}`,
  LawReachMissing: ({ law }) => `LawReachMissing ${law}`,
  StandardReachMissing: ({ file }) => `StandardReachMissing ${file}`,
  Stale: ({ line }) => `Stale ${line}`,
  Written: () => "Written",
  Current: () => "Current"
})

describe("the kinds' guides", () => {
  it("name only laws of bun run beep laws", () => {
    const laws = HashSet.fromIterable(lawNames)
    const unknown = A.flatMap(R.toEntries(kindGuides), ([kind, guide]) =>
      A.map(
        A.filter(guide.laws, (law) => !HashSet.has(laws, law)),
        (law) => `${kind}: ${law}`
      )
    )
    expect(unknown).toEqual([])
  })

  it("refuses a law the laws do not have, a file that is not there and a file of another kind", () => {
    const laws = HashSet.make("block-files")
    const present = HashSet.make("packages/a/src/Thing.view.ts", "packages/a/src/Other.rules.ts")
    const findings = (guide: KindGuide) => A.map(guideFindings({ kind: "view", guide, laws, present }), said)
    expect(findings(KindGuide.make({ copy: O.some("packages/a/src/Thing.view.ts"), laws: ["block-files"] }))).toEqual(
      []
    )
    expect(findings(KindGuide.make({ laws: ["block-files", "no-such-law"] }))).toEqual(["LawUnknown view no-such-law"])
    expect(findings(KindGuide.make({ copy: O.some("packages/a/src/Gone.view.ts"), laws: ["block-files"] }))).toEqual([
      "CopyMissing view packages/a/src/Gone.view.ts"
    ])
    expect(findings(KindGuide.make({ copy: O.some("packages/a/src/Other.rules.ts"), laws: ["block-files"] }))).toEqual([
      "CopyOtherKind view packages/a/src/Other.rules.ts rules"
    ])
  })
})

describe("reach", () => {
  it("every law of the registry carries one", () => {
    expect(
      A.map(
        A.filter(laws, (law) => O.isNone(law.reach)),
        (law) => law.name
      )
    ).toEqual([])
    expect(A.length(laws)).toBeGreaterThan(0)
  })

  it("refuses a law and a standard that name none, laws first", () => {
    const standards = A.map(
      [
        ["kept", "reach: offered to the kit\n"],
        ["bare", ""],
        ["wrong", "reach: everywhere\n"]
      ] as const,
      ([name, reach]) =>
        standardRow({ file: `docs/standards/${name}.md`, text: `---\ntype: Standard\ntitle: ${name}\n${reach}---\n` })
    )
    const findings = reachFindings({
      laws: [
        LawRow.make({ name: "sorted", checks: "", reach: O.some("own") }),
        LawRow.make({ name: "unsorted", checks: "", reach: O.none() })
      ],
      standards
    })
    expect(A.map(findings, said)).toEqual([
      "LawReachMissing unsorted",
      "StandardReachMissing docs/standards/bare.md",
      "StandardReachMissing docs/standards/wrong.md"
    ])
    expect(A.map(standards, (standard) => standard.reach)).toEqual([O.some("offered to the kit"), O.none(), O.none()])
  })
})

describe("a standard's row", () => {
  it("counts its numbered rules by how each ends", () => {
    const text = A.join(
      [
        "---",
        "type: Standard",
        "title: Shapes",
        "description: Each shape its own.",
        "---",
        "",
        "## SH-1. One",
        "",
        "Words.",
        "",
        "Check: `bun run beep laws shapes`",
        "",
        "## SH-2. Two",
        "",
        "Judged: the reviewer",
        "",
        "## SH-3. Three",
        "",
        "Words, with no closing line.",
        ""
      ],
      "\n"
    )
    const row = standardRow({ file: "docs/standards/shapes.md", text })
    expect([row.document.title, row.rules, row.checked, row.judged]).toEqual(["Shapes", 3, 1, 1])
  })
})

/** A repository with one standard, one goal done and one exploration active. */
const repository = {
  "docs/standards/index.md": "---\ntype: Index\ntitle: Standards\n---\n",
  "docs/standards/tables.md":
    "---\ntype: Standard\ntitle: Tables\ndescription: Every table on tablecn.\nreach: own\n---\n",
  "goals/old/SPEC.md": "---\ntype: Goal\ntitle: Old\ndescription: Done work.\nstatus: done\n---\n",
  "explorations/open/README.md": "---\ntype: Exploration\ntitle: Open\ndescription: A question.\nstatus: active\n---\n"
}

describe("docs map", () => {
  it.effect(
    "refuses a missing page, writes it, holds it, then refuses a planted stale line at its line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const run = Effect.fnUntraced(function* (): Effect.fn.Return<
        {
          readonly runs: ReadonlyArray<ReadonlyArray<string>>
          readonly missing: number
          readonly planted: number
          readonly page: string
        },
        RepoError,
        Repo
      > {
        const repo = yield* Repo
        const check = (write: boolean) => docsMap({ laws, write })
        const pageOnly = (findings: ReadonlyArray<MapFinding>) =>
          A.filter(findings, (finding) => !MapFinding.guards.CopyMissing(finding))
        const absent = yield* check(false)
        const written = yield* check(true)
        const current = yield* check(false)
        // A new goal packet: the map names no goal, so it stays current.
        yield* repo.write(
          repo.join(repo.root, "goals/new/SPEC.md"),
          "---\ntype: Goal\ntitle: New\ndescription: New work.\nstatus: active\n---\n"
        )
        const afterGoal = yield* check(false)
        const file = repo.join(repo.root, "docs/map.md")
        const page = yield* repo.text(file)
        const lines = Str.split(page, "\n")
        const at = O.getOrElse(
          A.findFirstIndex(lines, (line) => Str.startsWith("| [Tables]")(line)),
          () => 0
        )
        yield* repo.write(
          file,
          A.join(
            A.map(lines, (line, index) => (index === at ? "| [Tables](standards/tables.md) | Planted. |" : line)),
            "\n"
          )
        )
        const planted = yield* check(false)
        return {
          runs: A.map([absent, written, current, afterGoal, planted], (findings) => A.map(pageOnly(findings), said)),
          missing: A.length(A.filter(absent, MapFinding.guards.CopyMissing)),
          planted: at + 1,
          page
        }
      })
      const { runs, missing, planted, page } = yield* inTree(repository, run())
      expect(runs).toEqual([["Stale 1"], ["Written"], ["Current"], ["Current"], [`Stale ${planted}`]])
      // The temporary repository holds none of the files to copy: each kind that names one is refused.
      expect(missing).toBe(
        A.length(
          A.filterMap(
            R.values(kindGuides),
            Filter.fromPredicateOption((guide) => guide.copy)
          )
        )
      )
      expect(page).toContain("| [Tables](standards/tables.md) | Every table on tablecn. | none numbered yet | own |")
      expect(page).toContain("| `format` |")
      expect(page).not.toContain("[Standards](standards/index.md)")
      expect(page).not.toContain("goals/old/")
      expect(page).toContain("[Goals](../goals/README.md)")
      expect(page).toContain("[Explorations](../explorations/README.md)")
      expect(page).toContain("| `.sealed.ts` | one Domain.Sealed value | domain | none yet |")
    })
  )
})
