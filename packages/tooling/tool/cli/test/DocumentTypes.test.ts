/**
 * Each document held to the schema of its type by `typesCheck`: a fixture tree with one document of each of the
 * sixteen types (two of Index, the two READMEs), every key the type allows given, that passes; and a fixture for each refusal, each built so the check
 * would pass it if the rule were missing: a type no schema declares, a key the type does not declare, a required key
 * missing, a value of the wrong shape, a value outside each literal set (a goal's and an exploration's `status`, an
 * exploration's `stage`, a page's `status`, a decision's `state`), and a README whose words differ from a schema's.
 * The sentences are tested exactly here and beside the other findings'.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { render } from "../src/Report.schema.ts"
import { CorpusLive } from "../src/commands/Docs/Corpus.service.ts"
import {
  DocumentFrontmatter,
  DocumentTypeName,
  ReferenceFrontmatter
} from "../src/commands/Docs/DocumentType.schema.ts"
import { TypeFinding, keysOf, typesCheck, wordsNamed } from "../src/commands/Docs/DocumentTypes.check.ts"
import { Generated, TextOrList } from "../src/commands/Docs/FrontmatterValue.schema.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, onMain, printed } from "./support/tree.ts"

const head = "title: T\ndescription: D.\n"

/** One document of each of the sixteen types, each with every key its type allows, and the two READMEs. */
const every: Tree = {
  "decisions/2026-12-03-a.md":
    '---\ntype: Decision\ntitle: A\ndate: 2026-12-03\nstate: answered\nchose: benjamin\nasked: dialog\noptions: [A, B]\nrecommended: A\nanswer: B\nconfirms: ["decisions/2026-12-03-b"]\nreversal: Undo it.\nsupersedes: 2026-12-01-b.md\ngoverns:\n  - src/a.ts\n  - src/b.ts#make\n---\n',
  "decisions/2026-12-03-b.md":
    '---\ntype: Decision\ntitle: B\ndate: 2026-12-03\nstate: superseded\nsupersedes:\n  - "decisions/2026-12-01-c#its second part"\nsuperseded_by: The registry clause of 2026-12-03-a.md\n---\n',
  "goals/g/history/2026-12-03-a.md": `---\ntype: History\n${head}date: 2026-12-03\n---\n`,
  "docs/reference.md": `---\ntype: Reference\n${head}tags: [a, b]\nabout: explorations/e\n---\n`,
  "explorations/e/research/01-a.md": `---\ntype: Research\n${head}tags: [a]\n---\n`,
  "goals/g/PLAN.md": `---\ntype: Plan\n${head}---\n`,
  "goals/g/SPEC.md": `---\ntype: Goal\n${head}status: active\nfrom: explorations/e\n---\n`,
  "docs/standards/s.md": `---\ntype: Standard\n${head}tags: [a]\nstatus: stable\nreach: own\n---\n`,
  "explorations/e/BRIEF.md": `---\ntype: Brief\n${head}---\n`,
  "explorations/e/README.md": `---\ntype: Exploration\n${head}status: graduated\nstage: graduated\nnext: Nothing.\n---\n`,
  "explorations/e/CAPTURE.md": `---\ntype: Capture\n${head}---\n`,
  "explorations/e/DECISIONS.md": `---\ntype: Decisions\n${head}---\n`,
  "goals/README.md": `---\ntype: Index\n${head}---\n\n- \`status\` (\`active\`, \`done\` or\n  \`dropped\`).\n`,
  "explorations/README.md": `---\ntype: Index\n${head}---\n\n- \`status\` (\`active\`, \`parked\`, \`graduated\` or \`dropped\`), \`stage\` (\`capture\`, \`research\`, \`shape\` or \`graduated\`).\n`,
  "docs/guide.md": `---\ntype: Guide\n${head}tags: [a]\nstatus: draft\ngenerated: { by: claude-code/a-model, at: 2026-11-18T18:30:00Z }\nreach: kit\n---\n`,
  "docs/note.md": `---\ntype: Note\n${head}tags: [a]\nabout: goals/g\n---\n`,
  "docs/terms/work.md": `---\ntype: Term\n${head}section: Work\naliases: [job]\nbroader: terms/task\nmistake: Example.\n---\n`,
  "docs/glossary.md": `---\ntype: Glossary\n${head}tags: [a]\n---\n`,
  "docs/index.md": '---\nokf_version: "0.3"\n---\n\n# Pages\n',
  "goals/g/log.md": "# Log\n\n## 2026-12-03\n"
}

/** `docs check`'s types part, run on a repository whose `main` holds `tree`. */
const checked = (tree: Tree) =>
  inTree(
    tree,
    Effect.gen(function* () {
      yield* onMain()
      const corpus = yield* Layer.build(CorpusLive)
      return yield* typesCheck().pipe(Effect.map(render(TypeFinding.typeSentence)), Effect.provideContext(corpus))
    })
  )

/** The one refusal of a tree that is `every` with `change` written over it. */
const refusalOf = (change: Tree) =>
  Effect.map(checked({ ...every, ...change }), (report) => {
    expect(report.failed).toBe(true)
    return printed(report)
  })

/** A value for every possible key, including unknown keys. */
const frontmatterValues = (type: DocumentTypeName): Record<string, unknown> => {
  const stamp = { by: "reader", at: "2026-11-18T18:30:00Z" }
  return {
    type,
    title: "T",
    description: "D",
    date: "2026-12-03",
    state: "open",
    chose: "benjamin",
    asked: "dialog",
    options: ["A", "B"],
    recommended: "A",
    answer: "B",
    confirms: ["decisions/2026-12-03-b"],
    reversal: "undo",
    supersedes: ["a"],
    superseded_by: ["b"],
    governs: ["src/a.ts"],
    from: "explorations/e",
    about: "goals/g",
    carriedFrom: "goals/g",
    section: "How we work",
    aliases: ["task"],
    terms: ["terms/work"],
    mistake: "Example.",
    broader: "terms/work",
    vocabulary: "Member",
    status: type === "Goal" || type === "Exploration" ? "active" : "draft",
    reach: "kit",
    verified: stamp,
    generated: stamp,
    tags: ["a"],
    stage: "capture",
    next: "ask",
    goals: ["g"],
    unknown: "x"
  }
}

/** A vocabulary-backed term accepts vocabulary instead of its description, never both. */
const assertVocabulary = ({
  decode,
  minimal,
  value
}: {
  readonly decode: (value: unknown) => O.Option<{ readonly type: DocumentTypeName }>
  readonly minimal: Record<string, unknown>
  readonly value: unknown
}): void => {
  assertNone(decode({ ...minimal, vocabulary: value }))
  assertSome(
    O.map(decode({ ...R.remove(minimal, "description"), vocabulary: value }), (doc) => doc.type),
    "Term"
  )
}

/** Checks all required and optional keys of a member or union decoder. */
const assertDecodedKeys = ({
  decode,
  type,
  minimal,
  required,
  allowed,
  values
}: {
  readonly decode: (value: unknown) => O.Option<{ readonly type: DocumentTypeName }>
  readonly type: DocumentTypeName
  readonly minimal: Record<string, unknown>
  readonly required: ReadonlyArray<string>
  readonly allowed: ReadonlyArray<string>
  readonly values: Record<string, unknown>
}): void => {
  assertSome(
    O.map(decode(minimal), (value) => value.type),
    type
  )
  for (const key of required) assertNone(decode(R.remove(minimal, key)))
  for (const [key, value] of R.toEntries(values)) {
    if (type === "Term" && key === "vocabulary") {
      assertVocabulary({ decode, minimal, value })
      continue
    }
    const decoded = decode({ ...minimal, [key]: value })
    if (A.contains([...required, ...allowed], key))
      assertSome(
        O.map(decoded, (document) => document.type),
        type
      )
    else assertNone(decoded)
  }
}

describe("docs check, the schemas of the document types", () => {
  const common = ["type", "title", "description"]
  const matrix: Record<DocumentTypeName, readonly [ReadonlyArray<string>, ReadonlyArray<string>]> = {
    Decision: [
      ["type", "title", "date", "state"],
      [
        "confirms",
        "decides",
        "reversal",
        "supersedes",
        "superseded_by",
        "governs",
        "chose",
        "asked",
        "options",
        "recommended",
        "answer"
      ]
    ],
    History: [common, ["date"]],
    Reference: [common, ["tags", "about"]],
    Research: [common, ["tags"]],
    Plan: [common, []],
    Goal: [[...common, "from", "status"], ["carriedFrom"]],
    Standard: [common, ["status", "reach", "tags", "verified"]],
    Brief: [common, []],
    Exploration: [[...common, "stage", "next", "status"], []],
    Capture: [common, []],
    Decisions: [common, []],
    Index: [common, []],
    Guide: [common, ["tags", "status", "reach", "generated", "verified"]],
    Note: [common, ["tags", "about"]],
    Glossary: [[...common, "tags"], []],
    Term: [
      [...common, "section"],
      ["aliases", "mistake", "broader", "vocabulary"]
    ]
  }

  it("holds the required and allowed keys independently for every member and the union", () => {
    for (const type of DocumentTypeName.literals) {
      const [required, specific] = matrix[type]
      const allowed = type === "Term" ? specific : [...specific, "terms"]
      const values = frontmatterValues(type)
      const minimal = R.fromEntries(A.map(required, (key) => [key, values[key]] as const))
      const member = DocumentFrontmatter.cases[type]
      expect(A.sort(R.keys<string, S.Top>(member.fields), Order.String)).toEqual(
        A.sort([...required, ...allowed], Order.String)
      )
      for (const decode of [S.decodeUnknownOption(member), DocumentFrontmatter.decodeUnknownOption]) {
        assertDecodedKeys({ decode, type, minimal, required, allowed, values })
      }
      expect(S.resolveAnnotationsKey(member.fields.type)?.description).toBeDefined()
    }
    for (const alternative of TextOrList.members)
      expect(S.resolveAnnotationsKey(alternative)?.description).toBeDefined()
    expect(ReferenceFrontmatter.make({ type: "Reference", title: "T", description: "D" }).about).toEqual(O.none())
  })

  it("rejects blank stamp names and undeclared stamp keys", () => {
    for (const key of ["generated", "verified"]) {
      for (const stamp of [
        { by: "  \t ", at: "2026-12-03T18:00:00Z" },
        { by: "Reader", at: "2026-12-03T18:00:00Z", typo: "x" }
      ]) {
        assertNone(DocumentFrontmatter.decodeOption({ type: "Guide", title: "T", description: "D", [key]: stamp }))
      }
    }
  })

  it.effect("lists the allowed keys when a Guide carries chose", () =>
    Effect.map(refusalOf({ "docs/guide.md": `---\ntype: Guide\n${head}chose: benjamin\n---\n` }), (lines) => {
      expect(lines).toEqual([
        "err: docs:check FAIL  docs/guide.md:5 gives a Guide the key `chose`, which the type does not declare: a Guide carries\n    `type`, `title` and `description` and may carry `tags`, `status`, `verified`, `generated`, `reach` or `terms`; take `chose` out, or spell it as one of those (docs/laws.md)."
      ])
    })
  )

  it.effect("names the absent README of a populated lifecycle", () =>
    Effect.map(checked(R.remove(every, "goals/README.md")), (report) => {
      expect(report.failed).toBe(true)
      expect(printed(report)[0]).toContain("goals/README.md")
    })
  )

  it("requires an ISO time on a real calendar day for writer and reviewer stamps", () => {
    const values = ["December 3, 2026", "12/03/2026", "42", "2026-12-03", "2026-02-31T00:00:00Z"]
    for (const at of values) {
      const stamp = { by: "reader", at }
      assertNone(Generated.decodeOption(stamp))
      for (const type of ["Guide", "Standard"]) {
        assertNone(DocumentFrontmatter.decodeUnknownOption({ type, title: "T", description: "D", verified: stamp }))
      }
    }
  })

  it.effect(
    "names an empty YAML key and an excluded reviewer stamp with their allowed keys",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const lines = yield* refusalOf({
        "docs/guide.md": `---\ntype: Guide\n${head}'': x\n---\n`,
        "docs/note.md": `---\ntype: Note\n${head}verified: {by: reader, at: 2026-11-18T18:30:00Z}\n---\n`
      })
      expect(lines).toEqual([
        'err: docs:check FAIL  docs/guide.md:5 gives a Guide the key `""`, which the type does not declare: a Guide carries\n    `type`, `title` and `description` and may carry `tags`, `status`, `verified`, `generated`, `reach` or `terms`; take `""` out, or spell it as one of those (docs/laws.md).',
        "err: docs:check FAIL  docs/note.md:5 gives a Note the key `verified`, which the type does not declare: a Note carries\n    `type`, `title` and `description` and may carry `tags`, `about` or `terms`; take `verified` out, or spell it as one of those (docs/laws.md)."
      ])
    })
  )

  it.effect(
    "passes a document of each of the sixteen types with every key its type allows, and counts each type",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* checked(every)
      expect(report.failed).toBe(false)
      expect(printed(report)).toEqual([
        "out: docs:check OK  18 documents held to the schema of their type: 2 Decision, 1 History, 1 Reference, 1 Research, 1 Plan, 1 Goal, 1 Standard, 1 Brief, 1 Exploration, 1 Capture, 1 Decisions, 2 Index, 1 Guide, 1 Note, 1 Glossary, 1 Term"
      ])
    })
  )

  it.effect(
    "passes the fewest keys each type requires, and does not hold a reserved file or a document with no type",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* checked({
        ...every,
        "decisions/2026-12-03-a.md": "---\ntype: Decision\ntitle: A\ndate: 2026-12-03\nstate: open\n---\n",
        "goals/g/history/2026-12-03-a.md": `---\ntype: History\n${head}---\n`,
        "docs/guide.md": `---\ntype: Guide\n${head}---\n`,
        "explorations/e/README.md": `---\ntype: Exploration\n${head}status: active\nstage: capture\nnext: A question.\n---\n`,
        "docs/sub/index.md": "# Sub\n",
        "docs/untyped.md": "---\ntitle: No type, the OKF part's to refuse\n---\n"
      })
      expect(report.failed).toBe(false)
    })
  )

  it.effect(
    "refuses a type no schema declares, at its line, listing the sixteen",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const lines = yield* refusalOf({ "docs/a.md": `---\n${head}type: Tooling Guide\n---\n` })
      expect(lines).toEqual([
        'err: docs:check FAIL  docs/a.md:4 gives `type` "Tooling Guide", which no schema declares. A document\'s type is one of\n' +
          "    Decision, History, Reference, Research, Plan, Goal, Standard, Brief, Exploration, Capture, Decisions, Index, Guide, Note, Glossary or Term; a new one needs its schema and the owner's word (docs/laws.md)."
      ])
    })
  )

  it.effect(
    "refuses a key its type does not declare, at its line, listing what the type carries and may carry",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const lines = yield* refusalOf({
        "goals/g/PLAN.md": `---\ntype: Plan\n${head}status: doing\n---\n`,
        "explorations/e/BRIEF.md": `---\ntype: Brief\nauthor: B\n${head}---\n`
      })
      expect(lines).toEqual([
        "err: docs:check FAIL  explorations/e/BRIEF.md:3 gives a Brief the key `author`, which the type does not declare: a Brief carries\n" +
          "    `type`, `title` and `description` and may carry `terms`; take `author` out, or spell it as one of those (docs/laws.md).",
        "err: docs:check FAIL  goals/g/PLAN.md:5 gives a Plan the key `status`, which the type does not declare: a Plan carries\n" +
          "    `type`, `title` and `description` and may carry `terms`; take `status` out, or spell it as one of those (docs/laws.md)."
      ])
    })
  )

  it.effect(
    "refuses a required key missing, at the line of the type, saying what it takes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const lines = yield* refusalOf({
        "goals/g/SPEC.md": "---\ntitle: G\ntype: Goal\ndescription: D.\nfrom: explorations/e\n---\n",
        "decisions/2026-12-03-a.md": "---\ntype: Decision\ntitle: A\nstate: answered\n---\n",
        "docs/note.md": "---\ntype: Note\ntitle: N\n---\n",
        "docs/terms/work.md": `---\ntype: Term\n${head}section: Work\naliases: [job]\nbroader: terms/task\nmistake: Example.\n---\n`,
        "docs/glossary.md": `---\ntype: Glossary\n${head}---\n`
      })
      expect(lines).toEqual([
        "err: docs:check FAIL  decisions/2026-12-03-a.md:2 is a Decision with no `date`, which every Decision carries: give it, a day written YYYY-MM-DD\n" +
          "    (docs/laws.md).",
        "err: docs:check FAIL  docs/glossary.md:2 is a Glossary with no `tags`, which every Glossary carries: give it, a list of words, as [a, b]\n" +
          "    (docs/laws.md).",
        "err: docs:check FAIL  docs/note.md:2 is a Note with no `description`, which every Note carries: give it, text\n    (docs/laws.md).",
        "err: docs:check FAIL  goals/g/SPEC.md:3 is a Goal with no `status`, which every Goal carries: give it, active, done or dropped\n" +
          "    (docs/laws.md)."
      ])
    })
  )

  it.effect(
    "refuses a value of the wrong shape, at the line of its key, saying what the key takes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const lines = yield* refusalOf({
        "docs/reference.md": "---\ntype: Reference\ntitle: [T]\ndescription: ''\ntags: one\nabout: 3\n---\n",
        "decisions/2026-12-03-a.md":
          "---\ntype: Decision\ntitle: A\ndate: 3 December\nstate: answered\ngoverns: src/a.ts\n---\n",
        "decisions/2026-12-03-b.md":
          "---\ntype: Decision\ntitle: B\ndate: 2026-12-03\nstate: superseded\nsupersedes: { file: a }\nsuperseded_by: []\n---\n",
        "docs/guide.md": `---\ntype: Guide\n${head}generated: { by: someone }\n---\n`
      })
      expect(lines).toEqual([
        'err: docs:check FAIL  decisions/2026-12-03-a.md:4 gives `date` "3 December", which a Decision does not take: its `date` is\n    a day written YYYY-MM-DD (docs/laws.md).',
        'err: docs:check FAIL  decisions/2026-12-03-a.md:6 gives `governs` "src/a.ts", which a Decision does not take: its `governs` is\n    a list of files from the repository\'s root, each maybe with #declaration (docs/laws.md).',
        "err: docs:check FAIL  decisions/2026-12-03-b.md:6 gives `supersedes` a mapping, which a Decision does not take: its `supersedes` is\n    text, or a list of texts, one a line (docs/laws.md).",
        "err: docs:check FAIL  decisions/2026-12-03-b.md:7 gives `superseded_by` a list, which a Decision does not take: its `superseded_by` is\n    text, or a list of texts, one a line (docs/laws.md).",
        "err: docs:check FAIL  docs/guide.md:5 gives `generated` a mapping, which a Guide does not take: its `generated` is\n    a mapping of by (the writer) and at (an ISO 8601 time), as { by: <writer>, at: <time> } (docs/laws.md).",
        "err: docs:check FAIL  docs/reference.md:3 gives `title` a list, which a Reference does not take: its `title` is\n    text (docs/laws.md).",
        "err: docs:check FAIL  docs/reference.md:4 gives `description` nothing, which a Reference does not take: its `description` is\n    text (docs/laws.md).",
        'err: docs:check FAIL  docs/reference.md:5 gives `tags` "one", which a Reference does not take: its `tags` is\n    a list of words, as [a, b] (docs/laws.md).',
        "err: docs:check FAIL  docs/reference.md:6 gives `about` 3 (a number), which a Reference does not take: its `about` is\n    a path from the repository's root, as text (docs/laws.md)."
      ])
    })
  )

  it.effect(
    "takes each word of each literal set, and refuses a word outside it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const sets: ReadonlyArray<{
        readonly folder: string
        readonly frontmatter: (word: string) => string
        readonly words: ReadonlyArray<string>
        readonly wrong: string
      }> = [
        {
          folder: "goals/status",
          frontmatter: (word) => `type: Goal\n${head}status: ${word}\nfrom: explorations/e`,
          words: ["active", "done", "dropped"],
          wrong: "activ"
        },
        {
          folder: "explorations/status",
          frontmatter: (word) => `type: Exploration\n${head}status: ${word}\nstage: shape\nnext: N.`,
          words: ["active", "parked", "graduated", "dropped"],
          wrong: "done"
        },
        {
          folder: "explorations/stage",
          frontmatter: (word) => `type: Exploration\n${head}status: active\nstage: ${word}\nnext: N.`,
          words: ["capture", "research", "shape", "graduated"],
          wrong: "active"
        },
        {
          folder: "docs/standard",
          frontmatter: (word) => `type: Standard\n${head}status: ${word}`,
          words: ["draft", "stable", "deprecated"],
          wrong: "final"
        },
        {
          folder: "docs/guide",
          frontmatter: (word) => `type: Guide\n${head}status: ${word}`,
          words: ["draft", "stable", "deprecated"],
          wrong: "review"
        },
        {
          folder: "decisions/state",
          frontmatter: (word) => `type: Decision\ntitle: A\ndate: 2026-12-03\nstate: ${word}`,
          words: ["open", "answered", "superseded"],
          wrong: "closed"
        }
      ]
      const taken = yield* checked({
        ...every,
        ...R.fromEntries(
          A.flatMap(sets, ({ folder, frontmatter, words }) =>
            A.map(words, (word) => [`${folder}/${word}.md`, `---\n${frontmatter(word)}\n---\n`] as const)
          )
        )
      })
      expect(taken.failed).toBe(false)
      const refused = yield* refusalOf(
        R.fromEntries(
          A.map(
            sets,
            ({ folder, frontmatter, wrong }) => [`${folder}/wrong.md`, `---\n${frontmatter(wrong)}\n---\n`] as const
          )
        )
      )
      expect(A.map(refused, (line) => A.headNonEmpty(Str.split("\n")(line)))).toEqual([
        'err: docs:check FAIL  decisions/state/wrong.md:5 gives `state` "closed", which a Decision does not take: its `state` is',
        'err: docs:check FAIL  docs/guide/wrong.md:5 gives `status` "review", which a Guide does not take: its `status` is',
        'err: docs:check FAIL  docs/standard/wrong.md:5 gives `status` "final", which a Standard does not take: its `status` is',
        'err: docs:check FAIL  explorations/stage/wrong.md:6 gives `stage` "active", which an Exploration does not take: its `stage` is',
        'err: docs:check FAIL  explorations/status/wrong.md:5 gives `status` "done", which an Exploration does not take: its `status` is',
        'err: docs:check FAIL  goals/status/wrong.md:5 gives `status` "activ", which a Goal does not take: its `status` is'
      ])
      expect(A.map(refused, (line) => A.lastNonEmpty(Str.split("\n")(line)))).toEqual([
        "    open, answered or superseded (docs/laws.md).",
        "    draft, stable or deprecated (docs/laws.md).",
        "    draft, stable or deprecated (docs/laws.md).",
        "    capture, research, shape or graduated (docs/laws.md).",
        "    active, parked, graduated or dropped (docs/laws.md).",
        "    active, done or dropped (docs/laws.md)."
      ])
    })
  )

  it.effect(
    "refuses a README whose words for a key differ from the schema's, and one that names none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const lines = yield* refusalOf({
        "goals/README.md": `---\ntype: Index\n${head}---\n\n- \`status\` (\`active\` or \`done\`).\n`,
        "explorations/README.md": `---\ntype: Index\n${head}---\n\n- \`status\` (\`active\`, \`parked\`, \`graduated\` or \`dropped\`).\n`
      })
      expect(lines).toEqual([
        "err: docs:check FAIL  goals/README.md names active or done for `status`, and the schema of a Goal\n" +
          "    declares active, done or dropped: the schema is the one source, so write its words in backticks after\n" +
          '    `status`, as "`status` (`active`, `done` or `dropped`)" (docs/laws.md).',
        "err: docs:check FAIL  explorations/README.md names no word for `stage`, and the schema of an Exploration\n" +
          "    declares capture, research, shape or graduated: the schema is the one source, so write its words in backticks after\n" +
          '    `stage`, as "`stage` (`capture`, `research`, `shape` or `graduated`)" (docs/laws.md).'
      ])
    })
  )

  it("reads the words a README names for a key, over the lines they take", () => {
    expect(wordsNamed({ readme: "`status` (`active`, `done` or\n  `dropped`), `stage` (`a`)", key: "status" })).toEqual(
      ["active", "done", "dropped"]
    )
    expect(wordsNamed({ readme: "`status` (`active`, `done` or\n  `dropped`), `stage` (`a`)", key: "stage" })).toEqual([
      "a"
    ])
    expect(wordsNamed({ readme: "No words.", key: "status" })).toEqual([])
  })

  it("says what every key of every type takes, from the schema's own expected words", () => {
    const unsaid = A.flatMap(DocumentTypeName.literals, (type) =>
      A.filterMap(keysOf(type), ({ key, expected }) =>
        expected === "as its schema says" ? Result.succeed(`${type}.${key}`) : Result.failVoid
      )
    )
    expect(unsaid).toEqual([])
  })
})
