import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"

import { render } from "../src/Report.schema.ts"
import { cloneFindings, clonesSentence } from "../src/commands/Laws/Clones.check.ts"
import { json, printed } from "./support/tree.ts"

// What `fallow duplication --format json` writes, cut to the fields the law reads and a few it does not.
const duplication = (report: { readonly groups: ReadonlyArray<unknown>; readonly stats: Record<string, number> }) =>
  json({
    kind: "duplication",
    protocol_version: 1,
    findings: A.map(report.groups, (details) => ({ rule: "code-duplication", severity: "warn", actions: [], details })),
    summary: { by_rule: { "code-duplication": report.groups.length }, total_findings: report.groups.length },
    clone_families: [],
    stats: { total_files: 12, total_lines: 900, duplication_percentage: 0, ...report.stats }
  })

const copy = (place: { readonly file: string; readonly start: number; readonly end: number }) => ({
  file: place.file,
  start_line: place.start,
  end_line: place.end,
  start_col: 0,
  end_col: 4,
  fragment: "const x = 1"
})

const answered = (answer: { readonly stdout: string; readonly code?: number; readonly stderr?: string }) =>
  render(clonesSentence)(cloneFindings({ code: answer.code ?? 0, stdout: answer.stdout, stderr: answer.stderr ?? "" }))

describe("laws clones", () => {
  it("passes when fallow finds no clone group", () => {
    const report = answered({
      stdout: duplication({ groups: [], stats: { clone_groups: 0, clone_instances: 0, duplicated_lines: 0 } })
    })
    expect(report.failed).toBe(false)
    expect(printed(report)).toEqual(["out: clones:check OK  fallow duplication finds no clone group (12 files read)"])
  })

  it("names each group by its fingerprint and the places of its copies", () => {
    const report = answered({
      stdout: duplication({
        groups: [
          {
            fingerprint: "dup:aaaa0001aaaa0001",
            token_count: 60,
            instances: [copy({ file: "a.ts", start: 3, end: 9 }), copy({ file: "b.ts", start: 10, end: 16 })]
          },
          {
            fingerprint: "dup:bbbb0002bbbb0002",
            token_count: 40,
            instances: [
              copy({ file: "c.ts", start: 1, end: 4 }),
              copy({ file: "c.ts", start: 20, end: 23 }),
              copy({ file: "d.ts", start: 5, end: 8 })
            ]
          }
        ],
        stats: { clone_groups: 2, clone_instances: 5, duplicated_lines: 26 }
      })
    })
    expect(report.failed).toBe(true)
    expect(printed(report)).toEqual([
      'err: clones:check FAIL  fallow duplication finds 2 clone groups (5 copies, 26 duplicated lines). Consolidate each into one shared implementation; for one a trace shows must stay apart, add a reasoned "duplication.ignoredClones" entry to .fallowrc.jsonc:',
      "err:   dup:aaaa0001aaaa0001  a.ts:3-9, b.ts:10-16",
      "err:   dup:bbbb0002bbbb0002  c.ts:1-4, c.ts:20-23, d.ts:5-8"
    ])
  })

  it("fails with what fallow said when it ends with an error", () => {
    const report = answered({ stdout: "", code: 2, stderr: "error: invalid config\n" })
    expect(printed(report)).toEqual([
      "err: clones:check FAIL  fallow duplication ended with exit code 2: error: invalid config"
    ])
  })

  it("refuses a report whose totals count a group its findings do not list", () => {
    const report = answered({
      stdout: duplication({ groups: [], stats: { clone_groups: 1, clone_instances: 2, duplicated_lines: 14 } })
    })
    expect(report.failed).toBe(true)
  })

  it("does not read a report of an earlier fallow, which lists its groups elsewhere, as no clone group", () => {
    const stats = { total_files: 12, clone_groups: 0, clone_instances: 0, duplicated_lines: 0 }
    const report = answered({ stdout: json({ kind: "dupes", clone_groups: [], stats }) })
    expect(report.failed).toBe(true)
    expect(printed(report)[0]).toMatch(/printed a report this law cannot read: /)
  })

  it("fails when the report is not JSON, or lacks a field the law reads", () => {
    const notJson = answered({ stdout: "not json" })
    const noStats = answered({ stdout: json({ findings: [] }) })
    expect(notJson.failed).toBe(true)
    expect(noStats.failed).toBe(true)
    expect(printed(noStats)[0]).toMatch(
      /^err: clones:check FAIL {2}fallow duplication printed a report this law cannot read: /
    )
  })
})
