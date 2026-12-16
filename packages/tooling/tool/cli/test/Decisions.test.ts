import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestClock from "effect/testing/TestClock"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { decisions, decisionsSentence, frozenPath } from "../src/commands/Decisions/Decisions.check.ts"
import { entriesOf, field, isDecisionFile, rowEntry, slugOf } from "../src/commands/Decisions/Decisions.rules.ts"
import { PacketFolder } from "../src/commands/Decisions/Decisions.schema.ts"
import { listDecisions, moveDecisions, moveSentence } from "../src/commands/Decisions/Decisions.task.ts"
import { verdictsOrigin } from "../src/commands/Docs/Origins.rules.ts"
import { inGitTree, inTree, json, onMain, printed } from "./support/tree.ts"

const log = "explorations/a/DECISIONS.md"
const logText = "---\ntype: Decisions\n---\n\n# Decisions\n\n### 1. An old one (2026-11-01)\n\nAnswer: yes.\n"
const decision = (state: string) =>
  `---\ntype: Decision\ntitle: "One thing"\ndate: 2026-11-29\nstate: ${state}\n---\n\nAnswer: yes.\n`

/** Writes the hash of each log named into `frozen.json`, as the freeze did. */
const freeze = Effect.fn("test.freeze")(function* (
  logs: ReadonlyArray<string>
): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const hashes = yield* Effect.forEach(
    logs,
    (file) => Effect.flatMap(repo.bytes(repo.join(repo.root, file)), repo.sha256),
    { concurrency: 1 }
  )
  yield* repo.write(repo.join(repo.root, frozenPath), json(R.fromEntries(A.zip(logs, hashes))))
})

const checked = Effect.map(decisions(), render(decisionsSentence))

describe("docs check, the decisions", () => {
  it.effect(
    "holds a frozen log that is as it was frozen, and a decision file that is whole",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inGitTree(
        { [log]: logText, "explorations/a/decisions/2026-11-29-one-thing.md": decision("answered") },
        Effect.andThen(freeze([log]), checked)
      )
      expect(printed(report)).toEqual([
        "out: docs:check OK  1 frozen logs are as they were frozen; 1 decision files are named, no two alike, and say their state; 0 entries of supersedes: are answered by superseded_by:"
      ])
    })
  )

  it.effect("accepts the two ruled verdicts hashes before the sweep and only the migrated bytes afterwards", () =>
    inGitTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        const file = verdictsOrigin.path
        // Exercise the historical digest transition without copying the private path from either historical blob.
        const old = "---\ntype: Decisions\nfrom: goals/example\n---\n"
        const migrated = Str.replace(/^from: /m, "about: ")(old)
        const historical = Repo.of({
          ...repo,
          sha256: Effect.fn("test.historicalVerdictDigest")((bytes: Uint8Array) => {
            const content = new TextDecoder().decode(bytes)
            if (content === old) return Effect.succeed(verdictsOrigin.before)
            if (content === migrated) return Effect.succeed(verdictsOrigin.after)
            return repo.sha256(bytes)
          })
        })
        const help = "---\ntype: History\ntitle: Origins\ndescription: Origins.\n---\n"
        yield* repo.write(
          repo.join(repo.root, "goals/documents-graph/history/2026-12-03-step-6-origin-command.md"),
          help
        )
        yield* repo.write(repo.join(repo.root, frozenPath), json(R.singleton(file, verdictsOrigin.after)))
        for (const closed of [false, true]) {
          if (closed)
            yield* repo.write(
              repo.join(repo.root, "goals/documents-graph/history/2026-12-03-step-6-origin-sweep.md"),
              help
            )
          for (const [text, failed] of [
            [old, closed],
            [migrated, false],
            [migrated + "!", true]
          ] as const) {
            yield* repo.write(repo.join(repo.root, file), text)
            const report = yield* checked.pipe(Effect.provideService(Repo, historical))
            expect(report.failed).toBe(failed)
          }
        }
      })
    )
  )
  it.effect(
    "refuses an entry added to a frozen log, and names the command that moves it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inGitTree(
        R.singleton(log, logText),
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* freeze([log])
          yield* repo.write(repo.join(repo.root, log), `${logText}\n### 2. A new one (2026-11-29)\n\nAnswer: no.\n`)
          return yield* checked
        })
      )
      expect(report.failed).toBe(true)
      expect(printed(report)[0]).toMatch(
        /^err: docs:check FAIL {2}explorations\/a\/DECISIONS\.md is frozen and was changed\./
      )
      expect(printed(report)[0]).toContain("bun run beep decisions move")
    })
  )

  it.effect(
    "refuses a frozen log that is gone, and a log nobody froze",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inGitTree(
        {
          [frozenPath]: json(R.singleton(log, "0")),
          "goals/b/VERDICTS.md": "# Verdicts\n",
          "DECISIONS.md": "# Decisions\n"
        },
        checked
      )
      expect(printed(report)).toEqual([
        "err: docs:check FAIL  explorations/a/DECISIONS.md is frozen and is gone: put it back as main has it.",
        expect.stringMatching(/^err: docs:check FAIL {2}DECISIONS\.md is a new log\. .* decisions\/<date>-<slug>\.md/),
        expect.stringMatching(/^err: docs:check FAIL {2}goals\/b\/VERDICTS\.md is a new log\. .* goals\/b\/decisions\//)
      ])
    })
  )

  it.effect(
    "refuses a decision file with a number for a name, a state nobody names, or a date that is not its name's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inGitTree(
        {
          "goals/b/decisions/36-a-number.md": decision("answered"),
          "goals/b/decisions/2026-11-29-decided.md": decision("decided"),
          "goals/b/decisions/2026-11-28-another-day.md": decision("open"),
          "goals/b/decisions/2026-11-29-bare.md": "Answer: yes.\n"
        },
        checked
      )
      expect(A.map(printed(report), (line) => Str.slice(0, 97)(line))).toEqual([
        "err: docs:check FAIL  goals/b/decisions/2026-11-28-another-day.md has no usable 'date' in its fro",
        "err: docs:check FAIL  goals/b/decisions/2026-11-29-bare.md has no usable 'type' in its frontmatte",
        "err: docs:check FAIL  goals/b/decisions/2026-11-29-bare.md has no usable 'title' in its frontmatt",
        "err: docs:check FAIL  goals/b/decisions/2026-11-29-bare.md has no usable 'date' in its frontmatte",
        "err: docs:check FAIL  goals/b/decisions/2026-11-29-bare.md has no usable 'state' in its frontmatt",
        "err: docs:check FAIL  goals/b/decisions/2026-11-29-decided.md has no usable 'state' in its frontm",
        "err: docs:check FAIL  goals/b/decisions/36-a-number.md is not named <date>-<slug>.md (2026-11-29-"
      ])
    })
  )

  it.effect(
    "holds decision files whose names differ in every folder, though their packets are alike",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inGitTree(
        {
          "explorations/a/decisions/2026-11-29-the-a-brief-matches.md": decision("answered"),
          "explorations/b/decisions/2026-11-29-the-b-brief-matches.md": decision("answered"),
          "decisions/2026-11-29-one-thing.md": decision("answered")
        },
        checked
      )
      expect(printed(report)).toEqual([
        "out: docs:check OK  0 frozen logs are as they were frozen; 3 decision files are named, no two alike, and say their state; 0 entries of supersedes: are answered by superseded_by:"
      ])
    })
  )

  it.effect(
    "refuses a file name two decisions/ folders share, naming each file, wherever the folders are",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inGitTree(
        {
          "explorations/a/decisions/2026-11-29-one-thing.md": decision("answered"),
          "explorations/b/decisions/2026-11-29-one-thing.md": decision("answered"),
          "goals/c/decisions/2026-11-29-one-thing.md": decision("answered"),
          "explorations/a/decisions/2026-11-29-another.md": decision("answered")
        },
        checked
      )
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        expect.stringMatching(
          /^err: docs:check FAIL {2}3 decision files have the slug one-thing: explorations\/a\/decisions\/2026-11-29-one-thing\.md, explorations\/b\/decisions\/2026-11-29-one-thing\.md, goals\/c\/decisions\/2026-11-29-one-thing\.md\. /
        )
      ])
      expect(printed(report)[0]).toContain("the packet's name to each slug")
    })
  )

  it.effect(
    "refuses one slug two decisions/ folders share on two days, since a pointer names the slug without its date",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inGitTree(
        {
          "explorations/a/decisions/2026-11-29-the-brief-matches.md": decision("answered"),
          "explorations/b/decisions/2026-12-03-the-brief-matches.md": Str.replace(
            "2026-11-29",
            "2026-12-03"
          )(decision("answered"))
        },
        checked
      )
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        expect.stringMatching(
          /^err: docs:check FAIL {2}2 decision files have the slug the-brief-matches: explorations\/a\/decisions\/2026-11-29-the-brief-matches\.md, explorations\/b\/decisions\/2026-12-03-the-brief-matches\.md\. /
        )
      ])
    })
  )

  it.effect(
    "reports a decision file whose frontmatter is never closed as unreadable, and reads no field from its body",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "goals/b/decisions/2026-11-29-unclosed.md"
      const report = yield* inGitTree(
        R.singleton(
          file,
          '---\ntype: Decision\ntitle: "One thing"\ndate: 2026-11-29\nstate: answered\n\nAnswer: yes.\n'
        ),
        checked
      )
      expect(printed(report)).toEqual(
        A.map(["type", "title", "date", "state"], (name) =>
          expect.stringContaining(`docs:check FAIL  ${file} has no usable '${name}' in its frontmatter.`)
        )
      )
    })
  )
})

describe("the decisions' rules", () => {
  it("reads a frontmatter field with or without quotes, and none from a file with no frontmatter", () => {
    expect(field("title")('---\ntitle: "A \\"quoted\\" one"\n---\n')).toEqual(O.some('A "quoted" one'))
    expect(field("state")("---\nstate: open\n---\nstate: later\n")).toEqual(O.some("open"))
    expect(field("state")("state: open\n")).toEqual(O.none())
  })

  it("takes every Markdown file of a decisions folder as a decision but the folder's reserved index", () => {
    expect(isDecisionFile("decisions/2026-12-03-a.md")).toBe(true)
    expect(isDecisionFile("explorations/e/decisions/2026-12-03-a.md")).toBe(true)
    expect(isDecisionFile("decisions/index.md")).toBe(false)
    expect(isDecisionFile("explorations/e/decisions/index.md")).toBe(false)
    expect(isDecisionFile("decisions/an-index.md")).toBe(true)
  })

  it("makes a slug of sixty characters at most, cut at a word", () => {
    expect(slugOf("No `throw` statement, repository wide")).toBe("no-throw-statement-repository-wide")
    const long = slugOf("idiom rules, round three: the places step 6 left and what is done with each of them")
    expect(long).toBe("idiom-rules-round-three-the-places-step-6-left-and-what-is")
    expect(slugOf("—")).toBe("entry")
  })

  it("cuts added lines into entries at the first heading's depth, each with the day its heading names", () => {
    const added = entriesOf([
      "",
      "### 2026-11-29 — no `throw` statement",
      "",
      "Question: why?",
      "",
      "#### A part of it",
      "",
      "### 14. Another one (2026-11-28)",
      "Answer: yes.",
      "",
      "### No day here"
    ])
    expect(added.stray).toEqual(O.none())
    expect(added.entries).toEqual([
      { title: "no `throw` statement", date: O.some("2026-11-29"), body: ["Question: why?", "", "#### A part of it"] },
      { title: "Another one", date: O.some("2026-11-28"), body: ["Answer: yes."] },
      { title: "No day here", date: O.none(), body: [] }
    ])
    expect(entriesOf(["a line in an old entry", "### New"]).stray).toEqual(O.some("a line in an old entry"))
  })
})

describe("decisions list", () => {
  it("reads a row added to a table as an entry under its heading, and none where it is not one decision", () => {
    const table = A.join(
      [
        "| Decision | Options | Who decided |",
        "| --- | --- | --- |",
        "| Sure fixes | Applied; one click | same |",
        "| A \\| B (2026-11-28) |  | I chose |",
        "| Too | few |",
        "|  | no title | same |",
        "",
        "| Loose | row |"
      ],
      "\n"
    )
    expect(rowEntry(table)("| Sure fixes | Applied; one click | same |")).toEqual(
      O.some({
        title: "Sure fixes",
        date: O.none(),
        body: ["**Decision:** Sure fixes", "", "**Options:** Applied; one click", "", "**Who decided:** same"]
      })
    )
    expect(rowEntry(table)("| A \\| B (2026-11-28) |  | I chose |")).toEqual(
      O.some({
        title: "A | B (2026-11-28)",
        date: O.some("2026-11-28"),
        body: ["**Decision:** A | B (2026-11-28)", "", "**Who decided:** I chose"]
      })
    )
    expect(
      A.map(
        ["| Too | few |", "|  | no title | same |", "| Loose | row |", "| Decision | Options | Who decided |", "| x |"],
        (row) => O.isNone(rowEntry(table)(row))
      )
    ).toEqual([true, true, true, true, true])
    const added = entriesOf(["| Sure fixes | a | same |", "", "| --- | --- |", "### New"])
    expect(added.rows).toEqual(["| Sure fixes | a | same |"])
    expect(added.stray).toEqual(O.some("| --- | --- |"))
  })

  it.effect(
    "prints each folder's decisions with date, state and title, and only the packet named",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const tree = {
        "explorations/a/decisions/2026-11-29-one-thing.md": decision("answered"),
        "goals/b/decisions/2026-11-29-other.md": decision("open")
      }
      const all = yield* inGitTree(tree, listDecisions([]))
      // A packet named with a closing slash reads as the packet, as the command's argument decodes it.
      const named = yield* PacketFolder.decodeEffect("goals/b/")
      const one = yield* inGitTree(tree, listDecisions([named]))
      const none = yield* inGitTree(tree, listDecisions(["goals/none"]))
      expect(all).toEqual([
        "explorations/a/decisions/",
        "  2026-11-29  answered    One thing  (2026-11-29-one-thing.md)",
        "goals/b/decisions/",
        "  2026-11-29  open        One thing  (2026-11-29-other.md)"
      ])
      expect(one).toEqual(["goals/b/decisions/", "  2026-11-29  open        One thing  (2026-11-29-other.md)"])
      expect(none).toEqual(["No decision files."])
    })
  )
})

describe("decisions move", () => {
  it.effect(
    "moves the entries a branch added into files, word for word, and puts the log back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const answer = yield* inTree(
        R.singleton(log, logText),
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* freeze([log])
          yield* onMain()
          yield* repo.write(
            repo.join(repo.root, log),
            `${logText}\n### 2. A new one (2026-11-29)\n\nAnswer: no, "never".\n\n### 3. A new one (2026-11-29)\n\nSecond.\n`
          )
          const report = yield* Effect.map(moveDecisions("main"), render(moveSentence))
          const first = yield* repo.text(repo.join(repo.root, "explorations/a/decisions/2026-11-29-a-new-one.md"))
          const second = yield* repo.text(repo.join(repo.root, "explorations/a/decisions/2026-11-29-a-new-one-2.md"))
          const after = yield* repo.text(repo.join(repo.root, log))
          const held = yield* checked
          return { report, first, second, after, held }
        })
      )
      expect(printed(answer.report)).toEqual([
        "out: decisions move  explorations/a/DECISIONS.md: an entry is now explorations/a/decisions/2026-11-29-a-new-one.md",
        "out: decisions move  explorations/a/DECISIONS.md: an entry is now explorations/a/decisions/2026-11-29-a-new-one-2.md",
        "out: decisions move  explorations/a/DECISIONS.md is as its base has it"
      ])
      expect(answer.first).toBe(
        '---\ntype: Decision\ntitle: "A new one"\ndate: 2026-11-29\nstate: answered\n---\n\nAnswer: no, "never".\n'
      )
      expect(answer.second).toContain("\n\nSecond.\n")
      expect(answer.after).toBe(logText)
      expect(answer.held.failed).toBe(false)
    })
  )

  it.effect(
    "names an entry whose heading has no day with the day it is moved on, read from the clock",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const answer = yield* inTree(
        R.singleton(log, logText),
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* freeze([log])
          yield* onMain()
          yield* repo.write(repo.join(repo.root, log), `${logText}\n### 2. A new one\n\nAnswer: no.\n`)
          yield* DateTime.makeUnsafe("2026-11-27T12:00:00Z").pipe(DateTime.toEpochMillis, TestClock.setTime)
          const report = yield* Effect.map(moveDecisions("main"), render(moveSentence))
          // Read only when it is there, so a wrong day fails on the report's line, which names the day written.
          const moved = repo.join(repo.root, "explorations/a/decisions/2026-11-27-a-new-one.md")
          const file = (yield* repo.exists(moved)) ? yield* repo.text(moved) : ""
          const after = yield* repo.text(repo.join(repo.root, log))
          const held = yield* checked
          return { report, file, after, held }
        })
      )
      expect(printed(answer.report)).toEqual([
        "out: decisions move  explorations/a/DECISIONS.md: an entry is now explorations/a/decisions/2026-11-27-a-new-one.md",
        "out: decisions move  explorations/a/DECISIONS.md is as its base has it"
      ])
      expect(answer.file).toBe(
        '---\ntype: Decision\ntitle: "A new one"\ndate: 2026-11-27\nstate: answered\n---\n\nAnswer: no.\n'
      )
      expect(answer.after).toBe(logText)
      expect(answer.held.failed).toBe(false)
    })
  )

  it.effect(
    "moves a row a branch added to a table of the root log into a file, and puts the log back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const root = "DECISIONS.md"
      const head = "# Decisions\n\n## What I chose\n\n| Decision | Options | Who decided |\n| --- | --- | --- |\n"
      const old = `${head}| The plan | Ambitious; Safe | same |\n\n## With another hour\n\nSearch.\n`
      const answer = yield* inTree(
        R.singleton(root, old),
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* freeze([root])
          yield* onMain()
          yield* repo.write(
            repo.join(repo.root, root),
            `${head}| The plan | Ambitious; Safe | same |\n| Edit again | The row; the form | I chose "the row" (2026-11-28) |\n\n## With another hour\n\nSearch.\n`
          )
          const report = yield* Effect.map(moveDecisions("main"), render(moveSentence))
          const file = yield* repo.text(repo.join(repo.root, "decisions/2026-11-28-edit-again.md"))
          const after = yield* repo.text(repo.join(repo.root, root))
          const held = yield* checked
          return { report, file, after, held }
        })
      )
      expect(printed(answer.report)).toEqual([
        "out: decisions move  DECISIONS.md: an entry is now decisions/2026-11-28-edit-again.md",
        "out: decisions move  DECISIONS.md is as its base has it"
      ])
      expect(answer.file).toBe(
        '---\ntype: Decision\ntitle: "Edit again"\ndate: 2026-11-28\nstate: answered\n---\n\n**Decision:** Edit again\n\n**Options:** The row; the form\n\n**Who decided:** I chose "the row" (2026-11-28)\n'
      )
      expect(answer.after).toBe(old)
      expect(answer.held.failed).toBe(false)
    })
  )

  it.effect(
    "leaves a log whose added row has fewer cells than its table, writes nothing, and says so",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const root = "DECISIONS.md"
      const old =
        "# Decisions\n\n| Decision | Options | Who decided |\n| --- | --- | --- |\n| The plan | Safe | same |\n"
      const answer = yield* inTree(
        R.singleton(root, old),
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* freeze([root])
          yield* onMain()
          yield* repo.write(repo.join(repo.root, root), `${old}| Edit again | the row |\n`)
          const report = yield* Effect.map(moveDecisions("main"), render(moveSentence))
          const written = yield* repo.exists(repo.join(repo.root, "decisions"))
          return { report, written }
        })
      )
      expect(answer.report.failed).toBe(true)
      expect(printed(answer.report)[0]).toContain('at "| Edit again | the row |"')
      expect(answer.written).toBe(false)
    })
  )

  it.effect(
    "moves an entry added after a last line that had no line break",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const bare = Str.replace(/\n$/, "")(logText)
      const answer = yield* inTree(
        R.singleton(log, bare),
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* freeze([log])
          yield* onMain()
          yield* repo.write(repo.join(repo.root, log), `${bare}\n\n### 2. A new one (2026-11-29)\n\nAnswer: no.\n`)
          const report = yield* Effect.map(moveDecisions("main"), render(moveSentence))
          const after = yield* repo.text(repo.join(repo.root, log))
          return { report, same: after === bare }
        })
      )
      expect(answer.report.failed).toBe(false)
      expect(printed(answer.report)).toHaveLength(2)
      expect(answer.same).toBe(true)
    })
  )

  it.effect(
    "leaves a log whose old entry was edited, writes nothing, and says so",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const answer = yield* inTree(
        R.singleton(log, logText),
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* freeze([log])
          yield* onMain()
          const edited = `${Str.replace("Answer: yes.", "Answer: no.")(logText)}\n### 2. A new one (2026-11-29)\n`
          yield* repo.write(repo.join(repo.root, log), edited)
          const report = yield* Effect.map(moveDecisions("main"), render(moveSentence))
          const after = yield* repo.text(repo.join(repo.root, log))
          const written = yield* repo.exists(repo.join(repo.root, "explorations/a/decisions"))
          return { report, same: after === edited, written }
        })
      )
      expect(answer.report.failed).toBe(true)
      expect(printed(answer.report)[0]).toMatch(
        /^err: decisions move FAIL {2}explorations\/a\/DECISIONS\.md: .* at "Answer: yes\."/
      )
      expect(answer.same).toBe(true)
      expect(answer.written).toBe(false)
    })
  )

  it.effect(
    "says so when no frozen log differs from its base",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        R.singleton(log, logText),
        Effect.gen(function* () {
          yield* freeze([log])
          yield* onMain()
          return yield* Effect.map(moveDecisions("main"), render(moveSentence))
        })
      )
      expect(printed(report)).toEqual(["out: decisions move  no frozen log differs from its base: nothing to move"])
    })
  )
})
