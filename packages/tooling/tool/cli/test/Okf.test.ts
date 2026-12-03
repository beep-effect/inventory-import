/**
 * The corpus held to Open Knowledge Format 0.3 by `okfCheck`: a fixture tree for each refusal, each built so the check
 * would pass it if the rule were missing (the rest of the tree holds), and one for what must pass: a reserved index.md
 * with no frontmatter, a bundle's root index.md declaring "0.3" with a key of our own, an unknown type, an unknown key,
 * a status outside OKF's three, a scalar `tags`, a log.md whose days run newest first, and a link to nothing (the
 * corpus part's refusal, not this one's). A goal's and an exploration's status is held to what its folder's README
 * names, and only theirs. The sentences themselves are tested beside the other findings'.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import type { Report } from "../src/Report.schema.ts"
import { render } from "../src/Report.schema.ts"
import { CorpusLive } from "../src/commands/Docs/Corpus.service.ts"
import { okfCheck, okfSentence } from "../src/commands/Docs/Okf.check.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, onMain, printed } from "./support/tree.ts"

/**
 * A tree every bundle of which holds: each folder's root declares 0.3, each document names its type, and the README of
 * the goals and of the explorations names the statuses their documents give.
 */
const whole: Tree = {
  "docs/index.md": '---\nokf_version: "0.3"\n---\n\n# Pages\n\n* [A](a.md) - a page\n',
  "docs/a.md": "---\ntype: Note\ntitle: A\n---\n\nText.\n",
  "goals/index.md": '---\nokf_version: "0.3"\n---\n\n# Goals\n',
  "goals/README.md":
    "---\ntype: Index\n---\n\n- `SPEC.md`: frontmatter `type: Goal`, `status` (`active`, `done` or\n  `dropped`).\n",
  "goals/g/SPEC.md": "---\ntype: Goal\nstatus: active\n---\n",
  "explorations/README.md":
    "---\ntype: Index\n---\n\n- `README.md`: `status` (`active`, `parked`, `graduated` or `dropped`).\n",
  "explorations/index.md": '---\nokf_version: "0.3"\n---\n\n# Packets\n',
  "explorations/e/README.md": "---\ntype: Exploration\nstatus: graduated\n---\n",
  "decisions/index.md": '---\nokf_version: "0.3"\n---\n\n# Decisions\n',
  "decisions/2026-12-03-a.md": "---\ntype: Decision\nstate: answered\n---\n"
}

/** `docs check`'s OKF part, run on a repository whose `main` holds `tree`. */
const checked = (tree: Tree) =>
  inTree(
    tree,
    Effect.gen(function* () {
      yield* onMain()
      const corpus = yield* Layer.build(CorpusLive)
      return yield* Effect.provideContext(Effect.map(okfCheck(), render(okfSentence)), corpus)
    })
  )

/** Where each refusal of a report points (its file, and its line when it has one), in the order printed. */
const refusedAt = (report: Report): ReadonlyArray<string> =>
  A.filterMap(printed(report), (line) =>
    Result.fromOption(
      O.flatMap(Str.match(/^err: docs:check FAIL {2}(\S+?)(?:,|\s)/)(line), (found) => A.get(found, 1)),
      () => line
    )
  )

describe("docs check, OKF 0.3", () => {
  it.effect(
    "passes what OKF 0.3 lets through and names each folder's count",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* checked({
        ...whole,
        "docs/index.md":
          '---\nokf_version: "0.3"\ntitle: Docs\nlicense: MIT\nx-inventory-owner: Benjamin\n---\n\n# Pages\n',
        "docs/standards/index.md": "# Standards\n\n* [S](s.md) - a standard\n",
        "docs/standards/s.md":
          "---\ntype: A Type Nobody Declared\ncolour: green\nstatus: whatever\ntags: one\n---\n\nSee [nowhere](gone.md).\n",
        "goals/g/log.md":
          "# Log\n\n## 2026-12-03\n\n* **Update**: a change.\n\n## 2026-12-01\n\n```md\n## not a date\n```\n"
      })
      expect(report.failed).toBe(false)
      expect(printed(report)).toEqual([
        "out: docs:check OK  13 documents held to OKF 0.3: 4 in docs/, 4 in goals/, 3 in explorations/, 2 in decisions/; 6 of them an index.md or a log.md, held to the format's rule for one"
      ])
    })
  )

  it.effect(
    "notes the bundles whose root declares no version, and refuses nothing for it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* checked({
        "docs/index.md": "# Pages\n",
        "docs/a.md": "---\ntype: Note\n---\n",
        "decisions/2026-12-03-a.md": "---\ntype: Decision\n---\n"
      })
      expect(report.failed).toBe(false)
      expect(printed(report)).toEqual([
        "out: docs:check  note: docs/ and decisions/ have no index.md at the root declaring okf_version, which OKF 0.3 asks of each bundle (a SHOULD, §8.1); not refused",
        "out: docs:check OK  3 documents held to OKF 0.3: 2 in docs/, 1 in decisions/; 1 of them an index.md or a log.md, held to the format's rule for one"
      ])
    })
  )

  it.effect(
    "refuses a document with no frontmatter, or one that names no type, at the type's line or the fence's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* checked({
        ...whole,
        "docs/plain.md": "# No frontmatter\n",
        "goals/g/README.md": "---\ntitle: A goal's readme\n---\n",
        "explorations/e/empty.md": "---\ntitle: E\ntype: ''\n---\n",
        "explorations/e/null.md": "---\ntype:\n---\n",
        "decisions/2026-12-03-list.md": "---\nstate: answered\ntype: [Decision]\n---\n"
      })
      expect(report.failed).toBe(true)
      expect(refusedAt(report)).toEqual([
        "decisions/2026-12-03-list.md:3",
        "docs/plain.md:1",
        "explorations/e/empty.md:3",
        "explorations/e/null.md:2",
        "goals/g/README.md:1"
      ])
      expect(A.filter(printed(report), Str.includes("`type` that is not text"))).toHaveLength(1)
      expect(A.filter(printed(report), Str.includes("`type` with nothing in it"))).toHaveLength(2)
    })
  )

  it.effect(
    "refuses frontmatter on an index.md below its bundle's root and on a log.md, and an index.md with no heading",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* checked({
        ...whole,
        "docs/sub/index.md": "---\ntype: Index\n---\n\n# Sub\n",
        "goals/g/log.md": "---\ntype: Log\n---\n\n## 2026-12-03\n",
        "explorations/e/index.md": "* [README](README.md) - the packet\n"
      })
      expect(report.failed).toBe(true)
      expect(refusedAt(report)).toEqual(["docs/sub/index.md:1", "explorations/e/index.md", "goals/g/log.md:1"])
    })
  )

  it.effect(
    "refuses a concept's key, a version other than 0.3 and a value that is not text on a bundle's root index.md",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* checked({
        ...whole,
        "docs/index.md": "---\nokf_version: 0.3\ntype: Index\ntitle: [Docs]\nstatus: stable\n---\n\n# Pages\n",
        "goals/index.md": '---\nokf_version: "0.2"\ndescription: Goals\n---\n\n# Goals\n'
      })
      expect(report.failed).toBe(true)
      expect(refusedAt(report)).toEqual([
        "docs/index.md:3",
        "docs/index.md:5",
        "docs/index.md:2",
        "docs/index.md:4",
        "goals/index.md:2"
      ])
      expect(A.filter(printed(report), Str.includes("okf_version 0.3 (a number, not text in quotes)"))).toHaveLength(1)
      expect(A.filter(printed(report), Str.includes('okf_version "0.2"'))).toHaveLength(1)
    })
  )

  it.effect(
    "refuses a bundle's root index.md with no heading, and a description or a license that is not text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* checked({
        ...whole,
        "docs/index.md": '---\nokf_version: "0.3"\n---\n\n* [A](a.md) - a page\n',
        "goals/index.md": '---\nokf_version: "0.3"\ndescription: [Goals]\nlicense: 3\n---\n\n# Goals\n'
      })
      expect(report.failed).toBe(true)
      expect(refusedAt(report)).toEqual(["docs/index.md", "goals/index.md:3", "goals/index.md:4"])
    })
  )

  it.effect(
    "reads a heading inside a list item as the item's: no group of a log.md, no section of an index.md",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const passing = yield* checked({
        ...whole,
        "goals/g/log.md": "* entry\n\n  ## 2026-05-01\n\n## 2026-06-01\n\n- item\n  Nested\n  ======\n"
      })
      expect(passing.failed).toBe(false)
      const refused = yield* checked({ ...whole, "docs/sub/index.md": "* [A](../a.md) - a page\n\n  # Nested\n" })
      expect(refusedAt(refused)).toEqual(["docs/sub/index.md"])
    })
  )

  it.effect(
    "refuses a log.md group headed by no day, and days not newest first",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* checked({
        ...whole,
        "docs/log.md":
          "# Log\n\n## 2026-12-01\n\n## 2026-12-03\n\n## 2026-12-03\n\n## May\n\n## 2026-02-30\n\n### 2026-13-01 is no group\n"
      })
      expect(report.failed).toBe(true)
      expect(refusedAt(report)).toEqual(["docs/log.md:5", "docs/log.md:7", "docs/log.md:9", "docs/log.md:11"])
    })
  )

  it.effect(
    "compares each day of a log.md with the last day before it, past a heading that is no day",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* checked({
        ...whole,
        "docs/log.md": "# Log\n\n## 2026-05-01\n\n## Notes\n\n## 2026-06-01\n"
      })
      expect(report.failed).toBe(true)
      expect(refusedAt(report)).toEqual(["docs/log.md:5", "docs/log.md:7"])
    })
  )

  it.effect(
    "reads a setext heading as a heading, in an index.md and a log.md",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const passing = yield* checked({
        ...whole,
        "docs/sub/index.md": "Standards\n=========\n\n* [A](../a.md) - a page\n",
        "goals/g/log.md": "Log\n===\n\n2026-12-03\n----------\n\n* a change\n\n2026-12-01\n----------\n"
      })
      expect(passing.failed).toBe(false)
      const refused = yield* checked({
        ...whole,
        "goals/g/log.md": "Log\n===\n\n2026-12-01\n----------\n\n2026-12-03\n---\n\nMay\n--\n"
      })
      expect(refusedAt(refused)).toEqual(["goals/g/log.md:7", "goals/g/log.md:10"])
    })
  )

  it.effect(
    "reads a heading inside a block quote as the quote's, not as the index.md's section",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* checked({ ...whole, "docs/sub/index.md": "> # Quoted\n\nText only.\n" })
      expect(report.failed).toBe(true)
      expect(refusedAt(report)).toEqual(["docs/sub/index.md"])
    })
  )

  it.effect(
    "takes a null okf_version or title on a root index.md as absent: no refusal, and the bundle is noted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* checked({
        ...whole,
        "docs/index.md": "---\nokf_version:\ntitle:\n---\n\n# Pages\n",
        "goals/index.md": "---\ntitle: Goals\n---\n\n# Goals\n"
      })
      expect(report.failed).toBe(false)
      expect(A.headNonEmpty(Str.split("\n")(A.join(printed(report), "\n")))).toBe(
        "out: docs:check  note: docs/ and goals/ have no index.md at the root declaring okf_version, which OKF 0.3 asks of each bundle (a SHOULD, §8.1); not refused"
      )
    })
  )

  it.effect(
    "still notes the bundles that declare no version when it refuses a document",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* checked({ ...whole, "decisions/index.md": "# Decisions\n", "docs/plain.md": "# Plain\n" })
      expect(report.failed).toBe(true)
      expect(refusedAt(report)).toEqual(["docs/plain.md:1"])
      expect(A.lastNonEmpty(Str.split("\n")(A.join(printed(report), "\n")))).toBe(
        "out: docs:check  note: decisions/ has no index.md at the root declaring okf_version, which OKF 0.3 asks of each bundle (a SHOULD, §8.1); not refused"
      )
    })
  )

  it.effect(
    "holds a goal's and an exploration's status to the statuses its folder's README names, and no other folder's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const named = yield* checked({
        ...whole,
        "goals/g/PLAN.md": "---\ntype: Plan\nstatus: done\n---\n",
        "goals/h/SPEC.md": "---\ntype: Goal\ntitle: H\n---\n",
        "docs/a.md": "---\ntype: Note\nstatus: activ\n---\n",
        "decisions/2026-12-03-a.md": "---\ntype: Decision\nstate: answered\nstatus: whatever\n---\n"
      })
      expect(named.failed).toBe(false)
      const misspelt = yield* checked({
        ...whole,
        "goals/g/SPEC.md": "---\ntype: Goal\ntitle: G\nstatus: activ\n---\n",
        "explorations/e/README.md": "---\ntype: Exploration\nstatus: [active]\n---\n"
      })
      expect(misspelt.failed).toBe(true)
      expect(refusedAt(misspelt)).toEqual(["explorations/e/README.md:3", "goals/g/SPEC.md:4"])
      expect(A.head(A.filter(printed(misspelt), Str.includes("goals/g/SPEC.md")))).toEqual(
        O.some(
          'err: docs:check FAIL  goals/g/SPEC.md:4 gives `status` "activ", which goals/README.md does not name: a document of goals/\n    is active, done or dropped (docs/laws.md).'
        )
      )
    })
  )

  it.effect(
    "refuses a goal's `status` key with no value, empty text or null, as a status its folder's README does not name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const blank = yield* checked({
        ...whole,
        "goals/g/SPEC.md": "---\ntype: Goal\nstatus:\n---\n",
        "goals/g/PLAN.md": '---\ntype: Plan\nstatus: ""\n---\n',
        "explorations/e/README.md": "---\ntype: Exploration\nstatus: ~\n---\n"
      })
      expect(blank.failed).toBe(true)
      expect(refusedAt(blank)).toEqual(["explorations/e/README.md:3", "goals/g/PLAN.md:3", "goals/g/SPEC.md:3"])
      expect(A.head(A.filter(printed(blank), Str.includes("goals/g/SPEC.md")))).toEqual(
        O.some(
          "err: docs:check FAIL  goals/g/SPEC.md:3 gives `status` nothing, which goals/README.md does not name: a document of goals/\n    is active, done or dropped (docs/laws.md)."
        )
      )
    })
  )

  it.effect(
    "refuses a README of the goals or the explorations that names no status once a document there gives one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const unnamed = yield* checked({
        ...R.remove(whole, "explorations/README.md"),
        "goals/README.md": "---\ntype: Index\n---\n\n# Goals\n\nEach has a `status`.\n"
      })
      expect(unnamed.failed).toBe(true)
      expect(refusedAt(unnamed)).toEqual(["goals/README.md", "explorations/README.md"])
      const nothingGiven = yield* checked({
        ...whole,
        "goals/README.md": "---\ntype: Index\n---\n\n# Goals\n",
        "goals/g/SPEC.md": "---\ntype: Goal\n---\n",
        "goals/g/log.md": "# Log\n\n## 2026-12-03\n"
      })
      expect(nothingGiven.failed).toBe(false)
    })
  )

  it.effect(
    "refuses a corpus it read nothing of",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* checked({ "README.md": "# Not in the corpus\n" })
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        "err: docs:check FAIL  no document of docs/, goals/, explorations/ or decisions/ was read, so nothing was held to OKF 0.3: run it\n    in the repository, where git lists them."
      ])
    })
  )
})
