/**
 * The part of `docs check` that holds the who-chose fields: a decision `main` does not hold yet carries `chose`,
 * `asked`, `options`, `recommended` and `answer` once answered, and `options` and `recommended` only while open; every
 * decision that carries any of them carries it in its shape.
 *
 * A decision is new if its visible path is absent from the merge base returned by `againstMain`. This also
 * checks Markdown-only branches. A missing main or shallow history fails the comparison. Outside Git, without
 * shared history, or with a resolvable main but no HEAD in a full checkout, only field shapes are checked.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { MainBase } from "../Docs/AgainstMain.schema.ts"
import { againstMain } from "../Docs/AgainstMain.task.ts"
import { frontmatterOf } from "../Docs/Corpus.rules.ts"
import { Frontmatter } from "../Docs/Corpus.schema.ts"
import { choiceFindings } from "./Choice.rules.ts"
import { inventory } from "./Decisions.check.ts"
import { isDecisionFile } from "./Decisions.rules.ts"
import { ChoiceFinding, ChoiceKey, DecisionState } from "./Decisions.schema.ts"

const fail = (text: string): Line => err(`docs:check FAIL  ${text}`)

/** Where the fields were decided, said with each refusal. */
const decided =
  "explorations/knowledge-format/decisions/2026-12-03-who-chose-is-fields-on-a-new-decision.md and 2026-12-03-the-who-chose-fields.md"

/**
 * The five fields as an answered decision writes them, under `state:`.
 *
 * @category rendering
 */
export const answeredExample: string = A.join(
  [
    "      chose: benjamin",
    "      asked: dialog",
    "      options:",
    '        - "Fields, required on new decisions"',
    '        - "A sentence in the body"',
    '      recommended: "Fields, required on new decisions"',
    '      answer: "Fields, required on new decisions"'
  ],
  "\n"
)

/**
 * The two fields as an open decision writes them, under `state: open`.
 *
 * @category rendering
 */
export const openExample: string = A.join(
  [
    "      options:",
    '        - "Fields, required on new decisions"',
    '        - "A sentence in the body"',
    '      recommended: "Fields, required on new decisions"'
  ],
  "\n"
)

/** What each field holds, said under the example. */
const meaning =
  "    chose: is benjamin, or orchestrator when he left the choice to it; asked: is dialog (the ask tool), chat or\n" +
  "    delegated (with chose: orchestrator); options: lists the labels offered; recommended: is one of them; answer: is\n" +
  "    one of them, or Benjamin's own words when he answered outside the options."

/** The keys as a sentence lists them: `chose:, asked: and options:`. */
const listed = (keys: ReadonlyArray<ChoiceKey>): string => {
  const named = A.map(keys, (key) => `${key}:`)
  return pipe(
    A.last(named),
    O.match({
      onNone: () => "",
      onSome: (last) => (A.length(named) === 1 ? last : `${A.join(A.dropRight(named, 1), ", ")} and ${last}`)
    })
  )
}

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const choiceSentence: (finding: ChoiceFinding) => Line = ChoiceFinding.match({
  Missing: ({ file, line, state, keys }) =>
    DecisionState.is.open(state)
      ? fail(
          `${file}:${line}: an open decision main does not hold yet lacks ${listed(keys)}. A new decision says what was\n` +
            `    offered and what was recommended (${decided}); an open one carries those two only, and the\n` +
            `    rest once it is answered. Write under state: open, for example:\n${openExample}\n${meaning}`
        )
      : fail(
          `${file}:${line}: a decision main does not hold yet lacks ${listed(keys)}. A new decision says who chose, how it\n` +
            `    was asked, the options, the recommendation and the answer (${decided}).\n` +
            `    Write them under state: ${state}, for example:\n${answeredExample}\n${meaning}`
        ),
  Unread: ({ file, line, key, said, state }) =>
    fail(
      `${file}:${line}: the value of ${key}: does not read. ${said}. Write the fields as in this example:\n${DecisionState.is.open(state) ? openExample : answeredExample}\n${meaning}`
    ),
  NotOffered: ({ file, line, key, value, state }) =>
    ChoiceKey.is.recommended(key)
      ? fail(
          `${file}:${line}: recommended: "${value}" is none of the options. Write the recommendation as one of the labels\n` +
            `    under options:, word for word.\n${DecisionState.is.open(state) ? openExample : answeredExample}`
        )
      : fail(
          `${file}:${line}: answer: "${value}" is none of the options, and the orchestrator chose. Only Benjamin answers\n` +
            "    outside the options, in his own words; the orchestrator's answer is one of the labels under options:, word for word.\n" +
            answeredExample
        ),
  OpenCarries: ({ file, line, key }) =>
    fail(
      `${file}:${line}: ${key}: on a decision whose state is open. An open decision carries options: and recommended:\n` +
        "    only: who chose, how and the answer are written when it is answered. Take the key out, or answer the decision.\n" +
        openExample
    ),
  Mismatched: ({ file, line, chose, asked }) =>
    fail(
      `${file}:${line}: chose: ${chose} with asked: ${asked}. The orchestrator chooses only when Benjamin delegated the\n` +
        "    choice: chose: orchestrator goes with asked: delegated, and chose: benjamin with asked: dialog or chat.\n" +
        answeredExample
    ),
  Uncompared: ({ problem }) =>
    fail(`the who-chose fields could not be held against main, which says which decisions are new: ${problem}`),
  NotCompared: ({ why }) =>
    out(`docs:check OK  no decision is new against main (${why}); the who-chose fields present are each in shape`),
  Held: ({ fresh, carrying }) =>
    out(
      `docs:check OK  the ${fresh} decisions main does not hold yet carry the who-chose fields; ${carrying} decisions carry them, each in shape`
    )
})

/**
 * Every decision file's who-chose fields: each new one complete, every one in shape.
 *
 * @category rules
 */
export const choices = Effect.fn("Decisions.choices")(function* (
  members?: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<ChoiceFinding>, RepoError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const found = yield* againstMain()
  const everyFile = (yield* inventory({ members })).files
  const files = A.filter(everyFile, isDecisionFile)
  const main = MainBase.guards.Found(found)
    ? yield* Effect.asSome(repo.run("git", ["ls-tree", "-r", "--name-only", "-z", found.base]))
    : O.none()
  if (O.isSome(main) && main.value.code !== 0)
    return [ChoiceFinding.cases.Uncompared.make({ problem: main.value.stderr })]
  const heldPaths = O.map(main, (tree) => HashSet.fromIterable(Str.split(tree.stdout, "\0")))
  const read = yield* Effect.forEach(
    files,
    (file) =>
      Effect.map(repo.text(repo.join(repo.root, file)), (text) => {
        const frontmatter = frontmatterOf(text)
        const fresh = O.exists(heldPaths, (paths) => !HashSet.has(paths, file))
        return Frontmatter.guards.Mapping(frontmatter)
          ? O.some({
              file,
              fresh,
              carries: A.some(ChoiceKey.literals, (key) => R.has(frontmatter.fields, key)),
              findings: choiceFindings({
                file,
                fields: frontmatter.fields,
                keys: frontmatter.keys,
                fresh
              })
            })
          : O.none()
      }),
    { concurrency: 1 }
  )
  const held = A.getSomes(read)
  const findings = A.flatMap(held, (one) => one.findings)
  const uncompared = MainBase.guards.Uncompared(found)
    ? [ChoiceFinding.cases.Uncompared.make({ problem: found.problem })]
    : A.empty<ChoiceFinding>()
  const refused = A.appendAll(uncompared, findings)
  if (A.isReadonlyArrayNonEmpty(refused)) return refused
  if (MainBase.guards.NotCompared(found)) return [ChoiceFinding.cases.NotCompared.make({ why: found.why })]
  return [
    ChoiceFinding.cases.Held.make({
      fresh: A.length(A.filter(held, (one) => one.fresh)),
      carrying: A.length(A.filter(held, (one) => one.carries))
    })
  ]
})
