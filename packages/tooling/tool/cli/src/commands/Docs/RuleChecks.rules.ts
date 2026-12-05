/**
 * The pure rules of the rule-checks part of `docs check`: a standard's numbered rules read from its text, each rule's
 * one closing line read as a `Check:` or a `Judged:`, the commands a `Check:` names held to the commands there are, and
 * the sentence each finding prints. A rule and its check cannot part, because the check is the rule's last line.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { CommandHelp } from "@beep/cli-help/HelpTree"

import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { KnownCommands, NumberedRule, RuleChecksFinding, RuleClosing, StandardLine } from "./RuleChecks.schema.ts"

/** The decision the check holds, named in every refusal. */
const decision =
  "explorations/ideal-architecture/decisions/2026-12-03-every-numbered-rule-ends-with-its-check-or-who-judges-it.md"

/** The two forms of a closing line, as a refusal writes them. */
const forms = "Check: `<command>` (several: `<a>`, `<b>`), or Judged: <who, or which review page>"

/** A heading, at any level: its hashes caught. */
const heading = /^(#{1,6}) /

/** A numbered rule's heading, at any level: its hashes and its id caught (`## SF-1.`, `### TB-12 `). */
const ruleHeading = /^(#{1,6}) ([A-Z]{2,}-\d+)(?:[.\s]|$)/

/** A line that opens or closes a code block. */
const fence = /^\s*(?:```|~~~)/

/** A line that is a closing line, of either form or of neither. */
const closingStart = /^(?:Check|Judged):/

/** A `Check:` of one command or more, each between backticks, the commands caught as one run. */
const checkForm = /^Check: (`[^`]+`(?:, `[^`]+`)*)$/

/** A `Judged:` with who judges, caught. */
const judgedForm = /^Judged: (\S.*)$/

/** A word of a command's path: `laws`, `empty-checks`. */
const pathWord = /^[a-z][a-z0-9-]*$/

/** One line of a text, with whether it sits in a code block (a fence line counts as in one). */
interface Marked {
  readonly at: StandardLine
  readonly code: boolean
}

/** The lines of a text, numbered from 1, each marked in or out of a code block. */
const markedLines = (text: string): ReadonlyArray<Marked> =>
  A.reduce(Str.split("\n")(text), { lines: A.empty<Marked>(), open: false }, ({ lines, open }, text, index) => {
    const at = StandardLine.make({ line: index + 1, text })
    return fence.test(text)
      ? { lines: A.append(lines, { at, code: true }), open: !open }
      : { lines: A.append(lines, { at, code: open }), open }
  }).lines

/** The level of a heading outside a code block: its number of hashes; none for any other line. */
const levelOf = (marked: Marked): O.Option<number> =>
  marked.code
    ? O.none()
    : pipe(
        O.fromNullishOr(heading.exec(marked.at.text)),
        O.flatMap((found) => A.get(found, 1)),
        O.map((hashes) => hashes.length)
      )

/** The id and level of a numbered rule's heading outside a code block; none for any other line. */
const ruleOf = (marked: Marked): O.Option<{ readonly id: string; readonly level: number }> =>
  marked.code
    ? O.none()
    : pipe(
        O.fromNullishOr(ruleHeading.exec(marked.at.text)),
        O.flatMap((found) => O.all({ hashes: A.get(found, 1), id: A.get(found, 2) })),
        O.map(({ hashes, id }) => ({ id, level: hashes.length }))
      )

/**
 * A standard's numbered rules: each heading `XX-N` at any level, outside a code block, with the lines under it up to
 * the next heading of its level or above. Of those lines it keeps each that starts `Check:` or `Judged:` outside a code
 * block, and the last that is not blank.
 *
 * **Details**
 *
 * `text` — The standard's text.
 *
 * Returns its numbered rules, in the order they are written.
 *
 *
 * @category getters
 */
export const numberedRules = (text: string): ReadonlyArray<NumberedRule> => {
  const lines = markedLines(text)
  return A.flatMap(lines, (marked, index) =>
    O.match(ruleOf(marked), {
      onNone: () => A.empty<NumberedRule>(),
      onSome: ({ id, level }) => {
        const body = A.takeWhile(A.drop(lines, index + 1), (under) =>
          O.match(levelOf(under), { onNone: () => true, onSome: (found) => found > level })
        )
        return A.of(
          NumberedRule.make({
            id,
            line: marked.at.line,
            closings: A.map(
              A.filter(body, (under) => !under.code && closingStart.test(under.at.text)),
              (under) => under.at
            ),
            last: O.map(
              A.findLast(body, (under) => Str.isNonEmpty(Str.trim(under.at.text))),
              (under) => under.at
            )
          })
        )
      }
    })
  )
}

/**
 * A closing line read: a `Check:` naming each command between backticks, separated by `, `, or a `Judged:` naming
 * who; none when the line is of neither form.
 *
 * **Details**
 *
 * `text` — The line.
 *
 * Returns what it says, or none.
 *
 *
 * @category getters
 */
export const closingOf = (text: string): O.Option<RuleClosing> =>
  pipe(
    O.fromNullishOr(checkForm.exec(text)),
    O.flatMap((found) => A.get(found, 1)),
    O.flatMap((run) =>
      A.match(Str.split("`, `")(Str.slice(1, -1)(run)), {
        onEmpty: () => O.none(),
        onNonEmpty: (commands) => O.some<RuleClosing>(RuleClosing.cases.Check.make({ commands }))
      })
    ),
    O.orElse(() =>
      pipe(
        O.fromNullishOr(judgedForm.exec(text)),
        O.flatMap((found) => A.get(found, 1)),
        O.map((by): RuleClosing => RuleClosing.cases.Judged.make({ by: Str.trim(by) }))
      )
    )
  )

/**
 * The commands a `Check:` may name: the root's scripts, and the path after the root of each command of `beep`'s help.
 *
 * **Details**
 *
 * `options.scripts` — The root's scripts, by name.
 *
 * `options.commands` — The commands of `beep`'s help, the root first.
 *
 * Returns the commands.
 *
 *
 * @category getters
 */
export const knownCommandsOf = (options: {
  readonly scripts: R.ReadonlyRecord<string, string>
  readonly commands: ReadonlyArray<CommandHelp>
}): KnownCommands =>
  KnownCommands.make({
    scripts: HashSet.fromIterable(R.keys(options.scripts)),
    beep: HashSet.fromIterable(A.map(options.commands, (command) => A.join(A.drop(command.path, 1), " ")))
  })

/**
 * Whether a command is one there is: `bun run <script>` with a script of the root's `package.json`, and, for
 * `bun run beep`, the words that follow up to the first that is no command's word (a flag, a file, an argument) are
 * the path of a command of `beep`'s help.
 *
 * **Details**
 *
 * `options.command` — The command, as the `Check:` writes it.
 *
 * `options.known` — The root's scripts and `beep`'s commands.
 *
 * Returns whether it is one there is.
 *
 *
 * @category predicates
 */
export const isKnownCommand = (options: { readonly command: string; readonly known: KnownCommands }): boolean => {
  const words = A.filter(Str.split(" ")(Str.trim(options.command)), Str.isNonEmpty)
  if (!O.contains(A.get(words, 0), "bun") || !O.contains(A.get(words, 1), "run")) return false
  return O.match(A.get(words, 2), {
    onNone: () => false,
    onSome: (script) => {
      if (!HashSet.has(options.known.scripts, script)) return false
      if (script !== "beep") return true
      const path = A.takeWhile(
        A.filter(A.drop(words, 3), (word) => word !== "--"),
        (word) => pathWord.test(word)
      )
      return A.isReadonlyArrayEmpty(path) || HashSet.has(options.known.beep, A.join(path, " "))
    }
  })
}

/**
 * A rule's one closing line, read: refused when the rule has none, has more than one, has one that is not its last
 * line, or has one of neither form.
 *
 * **Details**
 *
 * `options.file` — The standard, from the root.
 *
 * `options.rule` — The rule.
 *
 * Returns what the closing line says, with its line, or the refusal.
 *
 *
 * @category getters
 */
export const closingOfRule = (options: {
  readonly file: string
  readonly rule: NumberedRule
}): Result.Result<{ readonly line: number; readonly closing: RuleClosing }, RuleChecksFinding> => {
  const { file, rule } = options
  return A.match(rule.closings, {
    onEmpty: () => Result.fail(RuleChecksFinding.cases.Missing.make({ file, line: rule.line, rule: rule.id })),
    onNonEmpty: (closings) => {
      if (A.isReadonlyArrayNonEmpty(A.drop(closings, 1)))
        return Result.fail(
          RuleChecksFinding.cases.Several.make({
            file,
            line: rule.line,
            rule: rule.id,
            lines: A.map(closings, (closing) => closing.line)
          })
        )
      const closing = A.headNonEmpty(closings)
      if (!O.exists(rule.last, (last) => last.line === closing.line))
        return Result.fail(RuleChecksFinding.cases.NotLast.make({ file, line: closing.line, rule: rule.id }))
      return O.match(closingOf(closing.text), {
        onNone: () =>
          Result.fail(
            RuleChecksFinding.cases.Malformed.make({ file, line: closing.line, rule: rule.id, text: closing.text })
          ),
        onSome: (read) => Result.succeed({ line: closing.line, closing: read })
      })
    }
  })
}

/**
 * Every numbered rule of the standards against its closing line: each refusal, or, with none, how many standards hold
 * numbered rules and how many rules end with a `Check:` and with a `Judged:`.
 *
 * **Details**
 *
 * `options.standards` — Each standard, from the root, with its text.
 *
 * `options.known` — The commands a `Check:` may name.
 *
 * Returns the findings.
 *
 *
 * @category getters
 */
export const ruleChecksOf = (options: {
  readonly standards: ReadonlyArray<{ readonly file: string; readonly text: string }>
  readonly known: KnownCommands
}): ReadonlyArray<RuleChecksFinding> => {
  const read = A.map(options.standards, ({ file, text }) => ({ file, rules: numberedRules(text) }))
  const closings = A.flatMap(read, ({ file, rules }) =>
    A.map(rules, (rule) => Result.map(closingOfRule({ file, rule }), (closed) => ({ file, rule: rule.id, ...closed })))
  )
  const unknown = A.flatMap(A.getSuccesses(closings), ({ file, rule, line, closing }) =>
    RuleClosing.match(closing, {
      Check: ({ commands }) =>
        A.map(
          A.filter(commands, (command) => !isKnownCommand({ command, known: options.known })),
          (command) => RuleChecksFinding.cases.UnknownCommand.make({ file, line, rule, command })
        ),
      Judged: () => A.empty<RuleChecksFinding>()
    })
  )
  const refused = A.appendAll(A.getFailures(closings), unknown)
  if (A.isReadonlyArrayNonEmpty(refused)) return refused
  const held = A.map(A.getSuccesses(closings), ({ closing }) => closing)
  return A.of<RuleChecksFinding>(
    RuleChecksFinding.cases.Held.make({
      standards: A.length(A.filter(read, ({ rules }) => A.isReadonlyArrayNonEmpty(rules))),
      checked: A.length(A.filter(held, RuleClosing.guards.Check)),
      judged: A.length(A.filter(held, RuleClosing.guards.Judged))
    })
  )
}

/**
 * The line each finding prints.
 *
 * @category formatting
 */
export const ruleChecksSentence: (finding: RuleChecksFinding) => Line = RuleChecksFinding.match({
  Missing: ({ file, line, rule }) =>
    err(
      `docs:check FAIL  ${file}:${line}, ${rule}, ends with no closing line. A numbered rule ends with one line that\n` +
        `    names the command that holds it or who judges it: ${forms}\n` +
        `    (${decision}).`
    ),
  Several: ({ file, line, rule, lines }) =>
    err(
      `docs:check FAIL  ${file}:${line}, ${rule}, has ${A.length(lines)} closing lines (lines ${A.join(A.map(lines, String), ", ")}).\n` +
        "    Keep one, the rule's last line, naming every command that holds it or who judges it; write the others as\n" +
        `    prose that does not start Check: or Judged: (${decision}).`
    ),
  NotLast: ({ file, line, rule }) =>
    err(
      `docs:check FAIL  ${file}:${line}, ${rule}'s closing line, is not the rule's last line. Move it below what follows\n` +
        `    it, so the rule ends with it (${decision}).`
    ),
  Malformed: ({ file, line, rule, text }) =>
    err(
      `docs:check FAIL  ${file}:${line}, ${rule}'s closing line, reads '${text}'.\n` +
        `    Write ${forms}, and put what else it says\n` +
        `    in the prose above it (${decision}).`
    ),
  UnknownCommand: ({ file, line, rule, command }) =>
    err(
      `docs:check FAIL  ${file}:${line}, ${rule}'s Check: names \`${command}\`, which is no command. A Check: names\n` +
        "    `bun run <script>` with a script of the root's package.json, and after `bun run beep` a command of its help\n" +
        `    (\`bun run beep --help\`): name the command that holds the rule now, or write Judged: (${decision}).`
    ),
  Held: ({ standards, checked, judged }) =>
    out(
      `docs:check OK  the ${checked + judged} numbered rules of ${standards} standards each end with one closing line: ${checked} name the command that holds them (Check:), ${judged} who judges them (Judged:)`
    )
})
