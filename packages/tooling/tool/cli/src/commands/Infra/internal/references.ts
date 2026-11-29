// The lines of the two files of `op://` references and of a dotenv file, read as text: whether a name is given as a
// reference, a line written in, the lines that are neither, and what stops a run before its first step.
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import { has, type ReferenceState, type SetupSize } from "../InfraSetup.task.ts"
import {
  localEnvFile,
  opEnvFile,
  previewAccessName,
  previewAccountIdName,
  previewTokenName,
  signUpName
} from "./names.ts"

export const linesOf = (text: string) => A.map(Str.split("\n")(text), Str.trim)

// A vault's or an item's name may hold spaces; the line is then quoted.
const isReference = (value: string) =>
  /^op:\/\/[^\s<>"/]+\/[^\s<>"/]+\/[^\s<>"]+$/.test(value) || /^"op:\/\/[^<>"/]+\/[^<>"/]+\/[^<>"]+"$/.test(value)

/**
 * What `op.env` holds for one variable. A line still holding the template's `<vault>` is not a reference.
 *
 * @example
 * referenceState({ text: "# OPENROUTER_API_KEY=op://<vault>/<item>/<field>", name: "OPENROUTER_API_KEY" }) // "missing"
 */
export const referenceState = (input: { readonly text: string; readonly name: string }): ReferenceState => {
  const given = A.filter(linesOf(input.text), Str.startsWith(`${input.name}=`))
  if (!A.isReadonlyArrayNonEmpty(given)) return "missing"
  return A.every(given, (line) => isReference(Str.slice(input.name.length + 1)(line))) ? "reference" : "not-a-reference"
}

/**
 * Which file gives a stack a variable's reference, and whether the line it takes is one. The stacks read `op.env`
 * and then the owner's `op.env.local` as one text and take the last line of a name, a reference or not
 * (`referencesIn` in `@beep/infra`, which tooling may not import, so its rule is written again here and held to the
 * same cases by this package's tests): a name his own file has is that file's, and within a file the last line wins
 * over the ones above it. What this command says of a reference, and what it gives a deploy beside it, is read from
 * that same line.
 *
 * @example
 * referenceGiven({ committed: "A=op://v/i/f\n", own: "A=op://<vault>/<item>/<field>\nA=op://w/j/g\n", name: "A" })
 * // { state: "reference", file: localEnvFile }
 */
export const referenceGiven = (input: {
  readonly committed: string
  readonly own: string
  readonly name: string
}): { readonly state: ReferenceState; readonly file: string } => {
  const lastOf = (text: string) => A.findLast(linesOf(text), Str.startsWith(`${input.name}=`))
  const taken = O.match(lastOf(input.own), {
    onSome: (line) => O.some({ line, file: localEnvFile }),
    onNone: () => O.map(lastOf(input.committed), (line) => ({ line, file: opEnvFile }))
  })
  return O.match(taken, {
    onNone: () => ({ state: "missing", file: opEnvFile }),
    onSome: ({ line, file }) => ({
      state: isReference(Str.slice(input.name.length + 1)(line)) ? "reference" : "not-a-reference",
      file
    })
  })
}

/**
 * `op.env` with one variable's reference written: in place of its commented line when there is one, else at the end.
 *
 * @example
 * withReference({ text: "# A=op://<vault>/<item>/<field>\n", name: "A", reference: "op://v/i/password" }) // "A=op://v/i/password\n"
 */
export const withReference = (input: {
  readonly text: string
  readonly name: string
  readonly reference: string
}): string => {
  const { text, name } = input
  const line = `${name}=${input.reference}`
  const lines = Str.split("\n")(text)
  const at = A.findFirstIndex(lines, (one) => new RegExp(`^#\\s*${name}=`).test(Str.trim(one)))
  return O.match(at, {
    onNone: () => `${Str.endsWith("\n")(text) || text === "" ? text : `${text}\n`}${line}\n`,
    onSome: (index) =>
      A.join(
        A.map(lines, (one, i) => (i === index ? line : one)),
        "\n"
      )
  })
}

/** Which file a stack takes a variable's line from, and whether that line is a reference (`referenceGiven`). */
type TakenLine = ReturnType<typeof referenceGiven>

/**
 * The stop a run makes before step 1 on what op.env and op.env.local hold, if it makes one: a line of op.env that is
 * not a reference, his token's names taken from op.env, one of the two names without the other or not a reference,
 * and staging without them. The run stops with it and the dry run says it, so the two never differ.
 */
export const filesStop = (input: {
  readonly committed: string
  readonly token: TakenLine
  readonly accountId: TakenLine
  /** The lines the stacks take the emails that may open a preview, and production's sign-up list, from. */
  readonly access: TakenLine
  readonly signUp: TakenLine
  readonly previewByToken: boolean
  readonly sizes: ReadonlyArray<SetupSize>
}): O.Option<string> => {
  const { token, accountId } = input
  // The tracked file holds comments and references and nothing else: a value typed there in any form would be
  // committed with the reference this command writes, so any other line stops the run before it writes or says so.
  const stray = strayLines(input.committed)
  if (A.isReadonlyArrayNonEmpty(stray)) {
    return O.some(
      `${opEnvFile} is tracked by git and holds only comments and lines NAME=op://vault/item/field. Line ${A.join(A.map(stray, String), ", ")} is neither. If a value was typed there, take it out (and change it wherever it came from if the file was ever committed), then run this again. Nothing was started; no line was printed.`
    )
  }
  // His token's references are his own: the commands that use them read op.env.local alone, and op.env is public.
  const misplaced = A.filterMap(
    [
      [previewTokenName, token],
      [previewAccountIdName, accountId]
    ] as const,
    ([name, given]) => (given.file === opEnvFile && given.state !== "missing" ? Result.succeed(name) : Result.failVoid)
  )
  if (A.isReadonlyArrayNonEmpty(misplaced)) {
    const one = misplaced.length === 1
    return O.some(
      `${opEnvFile} names ${A.join(misplaced, " and ")}, and the repository's stack would take ${one ? "it" : "them"} from there. Your own token's references go in ${localEnvFile} (git ignores it): move ${one ? "that line" : "both lines"} there, then run this again. Nothing was started.`
    )
  }
  if (
    (token.state === "missing") !== (accountId.state === "missing") ||
    token.state === "not-a-reference" ||
    accountId.state === "not-a-reference"
  ) {
    return O.some(
      `${localEnvFile} must name both ${previewTokenName} and ${previewAccountIdName} as op:// references (a name with a space in quotes), or neither; the last line of each name is the one taken. Nothing was started; no line was printed.`
    )
  }
  if (!input.previewByToken && has(input.sizes, "staging")) {
    return O.some(
      `The repository's stack gives previews and staging your own token for the previews' account, and makes none there. Write ${previewTokenName}="op://<vault>/<item>/<field>" and ${previewAccountIdName}="op://<vault>/<item>/<field>" into ${localEnvFile} (git ignores it), then run this again. Nothing was started.`
    )
  }
  // The two lists of emails are 1Password items the stacks ask for themselves (Benjamin, 2026-11-26): the repository's
  // stack writes both to GitHub, production's own reads its sign-up list. Without a reference a run stops here, never
  // with a default, so a run again cannot close production or leave the previews open.
  const lists = A.filter(
    [
      [previewAccessName, input.access, has(input.sizes, "staging"), "the emails that may open a preview"],
      [
        signUpName,
        input.signUp,
        has(input.sizes, "staging") || has(input.sizes, "production"),
        "production's sign-up list (emails, or closed)"
      ]
    ] as const,
    ([, line, needed]) => needed && line.state !== "reference"
  )
  if (A.isReadonlyArrayNonEmpty(lists)) {
    const lines = A.join(
      A.map(lists, ([name]) => `${name}="op://<vault>/<item>/<field>"`),
      " and "
    )
    const what = A.join(
      A.map(lists, ([name, , , said]) => `${name}, ${said}`),
      "; "
    )
    return O.some(
      `The stacks ask 1Password for ${what}, on one line separated by commas. Make ${lists.length === 1 ? "a 1Password item whose field holds it" : "a 1Password item for each, whose field holds the list"}, write ${lines} into ${localEnvFile} (git ignores it), then run this again. Nothing was started; no line was printed.`
    )
  }
  return O.none()
}

/**
 * The numbers of the lines of a references file that are neither blank, nor a comment, nor `NAME=op://…`. Such a
 * line is where a value typed by mistake would sit, whatever its form (`export NAME=…`, `NAME = …`, another name).
 *
 * @example
 * strayLines("# a comment\nA=op://v/i/f\nexport B=hunter2\n") // [3]
 */
export const strayLines = (text: string): ReadonlyArray<number> =>
  A.flatMap(linesOf(text), (line, index) => {
    if (line === "" || Str.startsWith("#")(line)) return []
    const reference = O.exists(Str.match(/^[A-Z][A-Z0-9_]*=(.*)$/)(line), (found) => isReference(`${found[1]}`))
    return reference ? [] : [index + 1]
  })

/**
 * The names a `.env` file sets, whatever it sets them to.
 *
 * @example
 * namesIn("# c\nA=1\nexport B = 2\n") // ["A", "B"]
 */
export const namesIn = (dotenv: string): ReadonlyArray<string> =>
  A.flatMap(linesOf(dotenv), (line) =>
    O.match(Str.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/)(line), {
      onNone: () => [],
      onSome: (found) => [`${found[1]}`]
    })
  )

/**
 * The root's env files that `bun run` loads into this command's environment before it starts, as Bun 1.4 does with no
 * `env` setting in `bunfig.toml`: `.env`, the one for `NODE_ENV` (development when it is unset), and `.env.local`
 * except under test. Alchemy reads the root `.env` itself too. A variable set in the shell is kept over a file's.
 *
 * @example
 * envFilesFor(O.none()) // [".env", ".env.development", ".env.local"]
 */
export const envFilesFor = (nodeEnv: O.Option<string>): ReadonlyArray<string> => {
  const mode = O.getOrElse(
    O.filter(nodeEnv, (value) => value !== ""),
    () => "development"
  )
  return [".env", `.env.${mode}`, ...(mode === "test" ? [] : [".env.local"])]
}
