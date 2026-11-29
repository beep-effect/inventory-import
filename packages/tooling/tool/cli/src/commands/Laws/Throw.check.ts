/**
 * No `throw` statement is written: code that can fail is an Effect, or a `Result` or an `Option` outside one
 * (Benjamin's rule, 2026-11-29, the twin of the `try` rule: "@effect/tsgo has a diagnostic which bans global error ...
 * ensure that ... such things are caught in every package"). The Effect language service refuses the global `Error` in
 * an Effect's failure channel and in a `catch` callback, but reads no `throw` in plain code; this law does. A throw
 * hides what can fail from the type whatever it throws: a caller sees a value, and the failure arrives as a defect
 * nobody named.
 *
 * What is refused: every `throw` statement, in a function, a method, an arrow or at the top of a module, in every code
 * file git would commit (TypeScript and JavaScript, sources, tests, scripts and configuration alike), and in the code
 * examples of doc comments: an example is copied, so one that shows a `throw` teaches it. Also refused: `@beep/test-throw`
 * named by a file that is no test, since its one function exists so that a test double can fail as the platform it
 * stands for does. What passes: an `Error` built and not thrown (a test's `Effect.die(new Error("boom"))`), a
 * generator's `.throw` method, and the word in a name, a key, a string or a comment.
 *
 * Nothing turns it off: it reads no configuration, no ledger and no comment that would except a file or a line, and
 * it refuses a comment that turns a linter's rule against `throw` off.
 *
 * What is not read, each by name and by Benjamin's decision (`throwLeftOut`, explorations/ideal-architecture/
 * DECISIONS.md, "2026-11-29 — no `throw` statement, repository wide"): `.agents/` and `scratchpad/`, as for the `try`
 * law; the kit's vendored components and hooks (`packages/ui/src/components/`, `packages/ui/src/hooks/`), which
 * stage D leaves out of every Effect rule, whose throws fire only on a mistake the first render shows; the four
 * packages vendored from beep-effect (read from `VendorSubset.data.ts`), which beep-effect owns and which are not
 * edited here; and the helper's own file, which holds the one throw a test double may need.
 *
 * @packageDocumentation
 */
import { $RepoCliId } from "@beep/identity/packages"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { scratchpadFolder } from "../../Repo.schema.ts"
import { err, out } from "../../Report.schema.ts"
import type { Line } from "../../Report.schema.ts"
import { unreadSentence } from "./internal/budget.ts"
import { silencings } from "./internal/directives.ts"
import { readThrow, throwHelper } from "./internal/throwCode.ts"
import { packages as kitPackages } from "../Vendor/VendorSubset.data.ts"

const $I = $RepoCliId.create("commands/Laws/Throw.rules")

/** A code file, by its name: TypeScript or JavaScript, wherever it is. */
const isCode = (file: string) => Str.match(/\.[cm]?[jt]sx?$/)(file).pipe(O.isSome)

/** The file that holds the one allowed `throw`: the function a test double calls to fail as the platform does. */
export const throwHelperFile = "packages/foundation/testing/test-throw/src/throwInTest.ts"

/**
 * What is not read, each from the root: a folder with its closing slash, a file by its whole path. Anything else git
 * would commit is read, a new folder included.
 */
export const throwLeftOut: ReadonlyArray<string> = [
  ".agents/",
  `${scratchpadFolder}/`,
  "packages/ui/src/components/",
  "packages/ui/src/hooks/",
  ...A.map(kitPackages, ({ dir }) => `${dir}/`),
  throwHelperFile
]

/** Whether `file`, from the root, is one of what is not read. */
const isLeftOut = (file: string): boolean =>
  A.some(throwLeftOut, (path) => (Str.endsWith("/")(path) ? Str.startsWith(path)(file) : file === path))

/** Whether `file` is a test's: under a `test` folder, or named `*.test.*`. */
const isTestFile = (file: string): boolean =>
  Str.startsWith("test/")(file) ||
  Str.includes("/test/")(file) ||
  Str.match(/\.test\.[cm]?[jt]sx?$/)(file).pipe(O.isSome)

/** The paths not read, as the output names them each time. */
const notRead = `${A.join(A.dropRight(throwLeftOut, 1), ", ")} and ${A.join(A.takeRight(throwLeftOut, 1), "")} are not read`

/**
 * Whether a directive turns a rule against `throw` off: one that names such a rule under any plugin's spelling
 * (`no-throw-literal`, `only-throw-error`, `no-restricted-syntax`, a rule named `no-throw…`), or names none.
 */
const silences = (rules: ReadonlyArray<string>) =>
  A.isReadonlyArrayEmpty(rules) ||
  A.some(rules, (name) =>
    Str.match(/(?:^|\/)(?:no-restricted-syntax|no-throw[\w-]*|only-throw-error)$/)(name).pipe(O.isSome)
  )

/**
 * What `laws throw` finds: nothing, or a refusal and each `throw` statement; and what keeps it from being sure.
 *
 * @category schemas
 */
export const ThrowFinding = S.TaggedUnion({
  Clean: {},
  Refused: {},
  Unlisted: {
    why: S.String.pipe(S.annotateKey({ description: "What git said when it could not list the files" }))
  },
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" })),
    inExample: S.Boolean.pipe(
      S.annotateKey({ description: "Whether it is in the code example of a doc comment, not in the code" })
    )
  },
  Helper: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line that names the helper, as file:line" }))
  },
  Silenced: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line of the comment, as file:line" })),
    directive: S.String.pipe(S.annotateKey({ description: "The comment's directive, as written" }))
  },
  Unread: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line the law stopped at, as file:line" })),
    why: S.String.pipe(S.annotateKey({ description: "Why the law did not read the file, in words" }))
  }
}).pipe(
  $I.annoteSchema("ThrowFinding", {
    description: "No `throw` statement is written, or a refusal and each place one is, or why that could not be told"
  })
)

/**
 * The decoded value of `ThrowFinding`.
 *
 * @category models
 */
export type ThrowFinding = typeof ThrowFinding.Type

/**
 * The encoded side of `ThrowFinding`, written out.
 *
 * @category models
 */
export declare namespace ThrowFinding {
  export type Encoded =
    | { readonly _tag: "Clean" }
    | { readonly _tag: "Refused" }
    | { readonly _tag: "Unlisted"; readonly why: string }
    | { readonly _tag: "At"; readonly place: string; readonly inExample: boolean }
    | { readonly _tag: "Helper"; readonly place: string }
    | { readonly _tag: "Silenced"; readonly place: string; readonly directive: string }
    | { readonly _tag: "Unread"; readonly place: string; readonly why: string }
}

const instead =
  "Effect.fail or Effect.die with a tagged error inside an Effect, a Result or an Option outside one; a test double that must fail as the platform does calls throwInTest from @beep/test-throw"

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const throwSentence: (finding: ThrowFinding) => Line = ThrowFinding.match({
  Clean: () => out(`throw:check OK  no throw statement is written (${notRead})`),
  Refused: () => err(`throw:check FAIL  a throw statement is written. Write what each line says instead (${notRead}):`),
  Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
  At: ({ inExample, place }) =>
    err(
      inExample
        ? `${place}  a throw statement in a doc comment's example: show ${instead}`
        : `${place}  a throw statement: write ${instead}`
    ),
  Helper: ({ place }) =>
    err(`${place}  ${throwHelper} is named outside a test: only a test double may throw, and only through it`),
  Silenced: ({ directive, place }) =>
    err(`${place}  a comment that turns a rule against throw off (${directive}): no comment does. Remove it`),
  Unread: ({ place, why }) => err(`${place}  ${why}`)
})

/**
 * Reads every code file git would commit, from the repository's root, but what `throwLeftOut` names.
 *
 * @category rules
 */
export const throwStatements = Effect.fn("Throw.throwStatements")(function* (): Effect.fn.Return<
  ReadonlyArray<ThrowFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  // As `laws try` lists them: every file, each ended by a zero byte, once each, with no pathspec.
  const listed = yield* repo.run("git", [
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
    "--deduplicate"
  ])
  // A list git could not give is not an empty list: nothing was checked, and the law says so.
  if (listed.code !== 0) {
    return A.make<[ThrowFinding, ThrowFinding]>(
      ThrowFinding.cases.Refused.make({}),
      ThrowFinding.cases.Unlisted.make({ why: Str.trim(listed.stderr) })
    )
  }
  const files = yield* Effect.filter(
    A.filter(Str.split("\0")(listed.stdout), (file) => isCode(file) && !isLeftOut(file)),
    (file) => repo.exists(repo.join(repo.root, file)),
    { concurrency: 1 }
  )
  const found = yield* Effect.forEach(
    files,
    (file) =>
      Effect.map(repo.text(repo.join(repo.root, file)), (source): ReadonlyArray<ThrowFinding> => {
        const comments = A.map(silencings({ text: source, silences }), ({ directive, line }): ThrowFinding =>
          ThrowFinding.cases.Silenced.make({ place: `${file}:${line}`, directive })
        )
        const read = readThrow({ file, source })
        // A file the law did not read is refused once, where it stopped, in words that say why.
        const statements = O.match(read.unread, {
          onNone: (): ReadonlyArray<ThrowFinding> =>
            A.flatMap(read.found, ({ form, inExample, line }): ReadonlyArray<ThrowFinding> =>
              form === "throw"
                ? A.of(ThrowFinding.cases.At.make({ place: `${file}:${line}`, inExample }))
                : isTestFile(file)
                  ? A.empty()
                  : A.of(ThrowFinding.cases.Helper.make({ place: `${file}:${line}` }))
            ),
          onSome: ({ line, unread }): ReadonlyArray<ThrowFinding> =>
            A.of(ThrowFinding.cases.Unread.make({ place: `${file}:${line}`, why: unreadSentence(unread) }))
        })
        return A.appendAll(comments, statements)
      }),
    { concurrency: 1 }
  )
  const problems = A.flatten(found)
  return A.isArrayNonEmpty(problems)
    ? A.prepend<ThrowFinding, ThrowFinding>(problems, ThrowFinding.cases.Refused.make({}))
    : A.of<ThrowFinding>(ThrowFinding.cases.Clean.make({}))
})
