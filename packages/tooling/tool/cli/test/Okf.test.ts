import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import type { RepoError } from "../src/Cli.errors.ts"
import { render } from "../src/Report.schema.ts"
import { okf, okfSentence } from "../src/commands/Docs/Okf.check.ts"
import { inTree, printed } from "./support/tree.ts"

const validatorPath = ".agents/skills/okf-open-knowledge-format/scripts/validate.sh"

// A stand-in for the vendored validator: it answers from a file in the bundle it is given.
const validator = '#!/usr/bin/env bash\ncat "$1/answer"\nexit "$(cat "$1/code")"\n'

type BundleOptions = { readonly code?: string }

const bundle: {
  (answer: string, options: BundleOptions): (name: string) => Readonly<Record<string, string>>
  (name: string, answer: string, options: BundleOptions): Readonly<Record<string, string>>
} = dual(3, (name: string, answer: string, { code = "0" }: BundleOptions): Readonly<Record<string, string>> => ({
  [`${name}/a.md`]: "",
  [`${name}/answer`]: answer,
  [`${name}/code`]: code
}))
const good = "W1: a warning\nFiles scanned: 1\nBundle is OKF v0.2 conformant\n"

describe("docs check", () => {
  it.effect(
    "prints each bundle's warnings and its one line when all three conform",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          [validatorPath]: validator,
          ...bundle("docs", good, {}),
          ...bundle("explorations", good, {}),
          ...bundle("goals", good, {})
        },
        Effect.map(okf(false), render(okfSentence))
      )
      expect(report.failed).toBe(false)
      expect(printed(report)).toEqual([
        "out: W1: a warning",
        "out: docs:check OK  all 1 markdown files in docs/ conform to OKF v0.2 (--verbose for the full report)",
        "out: W1: a warning",
        "out: docs:check OK  all 1 markdown files in explorations/ conform to OKF v0.2 (--verbose for the full report)",
        "out: W1: a warning",
        "out: docs:check OK  all 1 markdown files in goals/ conform to OKF v0.2 (--verbose for the full report)"
      ])
    })
  )

  it.effect(
    "stops at the first bundle the validator refuses, with its report",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          [validatorPath]: validator,
          ...bundle("docs", good, {}),
          ...bundle("explorations", "E1: no frontmatter\nFiles scanned: 1\n", { code: "1" }),
          ...bundle("goals", good, {})
        },
        Effect.map(okf(false), render(okfSentence))
      )
      expect(report.failed).toBe(true)
      const lines = printed(report)
      expect(lines[2]).toBe("out: E1: no frontmatter\nFiles scanned: 1")
      expect(lines[3]).toMatch(/^err: docs:check FAIL {2}explorations\/ is not a conformant OKF bundle\./)
      expect(lines).toHaveLength(4)
    })
  )

  it.effect(
    "refuses a validator that says conformant after scanning nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        { [validatorPath]: validator, ...bundle("docs", "Files scanned: 0\nBundle is OKF v0.2 conformant\n", {}) },
        Effect.map(okf(false), render(okfSentence))
      )
      expect(A.last(printed(report))).toEqual(
        O.some("err: docs:check FAIL  the validator scanned 0 files of the 1 in docs/, so it did not run properly.")
      )
    })
  )

  it.effect(
    "refuses a bundle with no markdown, and a repository without the validator",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const empty = yield* inTree(
        { [validatorPath]: validator, "docs/a.txt": "" },
        Effect.map(okf(false), render(okfSentence))
      )
      expect(printed(empty)).toEqual(["err: docs:check FAIL  there are no markdown files under docs/."])
      const none = yield* inTree({ "docs/a.md": "" }, Effect.map(okf(false), render(okfSentence)))
      expect(printed(none)[0]).toMatch(
        /^err: docs:check FAIL {2}the OKF validator is missing \(.*validate\.sh\): the okf-open-knowledge-format skill is not installed\.$/
      )
    })
  )

  // The validator knows the format's three statuses and warns of any other. A goal's and an exploration's are their
  // folder's own, named in its README: one named there is not warned about, one not named there is refused.
  it.effect(
    "takes a goal's and an exploration's status from the folder's README, and refuses one it does not name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const warned: {
        (status: string): (file: string) => string
        (file: string, status: string): string
      } = dual(
        2,
        (file: string, status: string) =>
          `\u001b[0;33mW: ${file} — unknown status value '${status}' (expected: draft|stable|deprecated)\u001b[0m\n`
      )
      const scanned = (files: number) => `Files scanned: ${files}\nBundle is OKF v0.2 conformant\n`
      const goals = (answer: string) => ({
        [validatorPath]: validator,
        ...bundle("docs", `${warned("a.md", "done")}${scanned(1)}`, {}),
        ...bundle("explorations", scanned(1), {}),
        ...bundle("goals", `${answer}${scanned(2)}`, {}),
        "goals/README.md":
          "- `SPEC.md`: frontmatter `type: Goal`, `status` (`active`, `done` or\n  `dropped`) and `from`.\n"
      })
      const own = yield* inTree(
        goals(`${warned("x/SPEC.md", "done")}W7: x/SPEC.md — content is STALE\n${warned("y/SPEC.md", "active")}`),
        Effect.map(okf(false), render(okfSentence))
      )
      expect(own.failed).toBe(false)
      // docs/ has no statuses of its own: the validator's warning stays there.
      expect(printed(own)).toEqual([
        expect.stringContaining("W: a.md — unknown status value 'done'"),
        "out: docs:check OK  all 1 markdown files in docs/ conform to OKF v0.2 (--verbose for the full report)",
        "out: docs:check OK  all 1 markdown files in explorations/ conform to OKF v0.2 (--verbose for the full report)",
        "out: W7: x/SPEC.md — content is STALE",
        "out: docs:check OK  all 2 markdown files in goals/ conform to OKF v0.2 (--verbose for the full report)"
      ])
      const other = yield* inTree(
        goals(`${warned("x/SPEC.md", "done")}${warned("y/SPEC.md", "finished")}`),
        Effect.map(okf(false), render(okfSentence))
      )
      expect(other.failed).toBe(true)
      expect(A.last(printed(other))).toEqual(
        O.some(
          "err: docs:check FAIL  goals/y/SPEC.md has the status 'finished', which goals/README.md does not name: it is one of active, done, dropped."
        )
      )
      // A README that names no status leaves nothing to hold a status to.
      const unnamed = yield* inTree(
        { ...goals(warned("x/SPEC.md", "done")), "goals/README.md": "# Goals\n" },
        Effect.map(okf(false), render(okfSentence))
      )
      expect(A.last(printed(unnamed))).toEqual(
        O.some(
          expect.stringMatching(
            /^err: docs:check FAIL {2}goals\/README\.md does not say which statuses a file here may have/
          )
        )
      )
    })
  )
})
