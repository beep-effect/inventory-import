/**
 * What the `PreToolUse` hook on Bash refuses of `git push` (DECISIONS, 2026-11-29, "the push guard: agents push their own branches without asking"): the pushes
 * CLAUDE.md keeps for Benjamin. Those are a force push (`--force`, `-f`, `--force-with-lease`, a `+` refspec), a push
 * of every branch or tag (`--mirror`, `--all`, `--branches`, `--tags`, `--follow-tags`, `--prune`), and a push to
 * `main`, to a `release/*` branch or of a tag (`refs/tags/…`, or a name such as `v0.7.0`), deletions included. Every
 * other push runs without asking, which is what lets an agent push the branch it works on.
 *
 * **Details**
 *
 * The command is read with the gh hook's lexer (`PrHook.rules.ts`). A simple command is a push when its program is
 * `git` (or a path ending in `/git`), read past `-C <dir>`, `-c <key=value>` and other global flags, and its verb is
 * `push`. The folder a push runs in starts as the payload's `cwd` and follows `cd` and `git -C` in order, so
 * `cd <worktree> && git push` is read in that worktree. A push that names no destination (`git push`,
 * `git push origin`, `git push origin HEAD`) goes to the branch checked out there, which the hook asks git for.
 *
 * Not caught, and said so: what the gh hook cannot see (`bash -c`, `eval`, `ssh`, backticks, aliases, functions,
 * scripts, `xargs`, variables), a `cd` into a variable or `-`, a subshell's `cd` that the lexer reads as lasting, a
 * remote's `push` refspecs or `push.default=matching` in git's configuration, and a tag whose name does not start
 * with `v` and a digit in a folder the hook cannot name. A bare name that is a tag in the push's folder is read as
 * that tag (`git push origin nightly` sends `refs/tags/nightly`, as git does), so it is refused whatever its name. The
 * pre-push step refuses the same kept refs from the refs git sends, whatever harness ran the push
 * (`keptRowsRefusal`). A push that names no destination and whose branch the hook cannot name (a folder it cannot
 * read, a detached head, a folder that is not a checkout) is refused, and the refusal asks for the branch by name.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { program, simpleCommands } from "./PrHook.rules.ts"
import { KeptRef, keptRef } from "./PrHook.schema.ts"

/** A simple command's words, quotes taken off. */
type Words = ReadonlyArray<string>

/**
 * One `git push` of a command: the folder it runs in, when the hook can tell, and its words after `push`.
 *
 * @category models
 */
export interface GitPush {
  readonly directory: O.Option<string>
  readonly args: Words
}

/** The folder `target` names from `from`: none for `-`, a variable, or `~user`. */
const into: {
  (home: O.Option<string>): (from: O.Option<string>) => (target: string) => O.Option<string>
  (from: O.Option<string>, home: O.Option<string>): (target: string) => O.Option<string>
} = dual(
  2,
  (from: O.Option<string>, home: O.Option<string>): ((target: string) => O.Option<string>) =>
    (target: string): O.Option<string> => {
      if (target === "-" || Str.includes("$")(target)) return O.none()
      if (target === "~") return home
      if (Str.startsWith("~/")(target)) return O.map(home, (dir) => `${dir}${Str.slice(1)(target)}`)
      if (Str.startsWith("~")(target)) return O.none()
      if (Str.startsWith("/")(target)) return O.some(target)
      return O.map(from, (dir) => `${dir}/${target}`)
    }
)

/** Where `cd <args>` leaves the shell: its first word that is not a flag, or home with none. */
const changedTo: {
  (from: O.Option<string>, home: O.Option<string>): (args: Words) => O.Option<string>
  (args: Words, from: O.Option<string>, home: O.Option<string>): O.Option<string>
} = dual(3, (args: Words, from: O.Option<string>, home: O.Option<string>): O.Option<string> =>
  O.match(
    A.findFirst(args, (word) => !Str.startsWith("-")(word) || word === "-"),
    { onNone: () => home, onSome: into(from, home) }
  )
)

/** A `git` call's words after the program, read past its global flags, as a push if its verb is `push`. */
const readGit: {
  (directory: O.Option<string>, home: O.Option<string>): (words: Words) => O.Option<GitPush>
  (words: Words, directory: O.Option<string>, home: O.Option<string>): O.Option<GitPush>
} = dual(3, (words: Words, directory: O.Option<string>, home: O.Option<string>): O.Option<GitPush> =>
  O.flatMap(A.head(words), (word) => {
    if (word === "-C")
      return O.flatMap(A.get(words, 1), (target) => readGit(A.drop(words, 2), into(directory, home)(target), home))
    if (word === "-c") return readGit(A.drop(words, 2), directory, home)
    if (Str.startsWith("-")(word)) return readGit(A.drop(words, 1), directory, home)
    return word === "push" ? O.some({ directory, args: A.drop(words, 1) }) : O.none()
  })
)

const isGit = (word: string) => word === "git" || Str.endsWith("/git")(word)

/**
 * Where a command starts: its own folder and the home `~` names, each when known.
 *
 * @category models
 */
export interface Folders {
  readonly cwd: O.Option<string>
  readonly home: O.Option<string>
}

/** Every `git push` of a shell command, each with the folder it runs in. */
const pushesIn: {
  (folders: Folders): (command: string) => ReadonlyArray<GitPush>
  (command: string, folders: Folders): ReadonlyArray<GitPush>
} = dual(2, (command: string, { cwd, home }: Folders): ReadonlyArray<GitPush> => {
  const commands = Iterable.scan(
    simpleCommands(command),
    { directory: cwd, push: O.none<GitPush>() },
    ({ directory }, words) => {
      const run = program(words)
      const first = A.head(run)
      if (O.isNone(first)) return { directory, push: O.none() }
      if (first.value === "cd" || first.value === "pushd")
        return { directory: changedTo(A.drop(run, 1), directory, home), push: O.none() }
      return { directory, push: isGit(first.value) ? readGit(A.drop(run, 1), directory, home) : O.none() }
    }
  )
  return A.getSomes(Iterable.map(commands, ({ push }) => push))
})

/**
 * Every `git push` of a shell command, each with the folder it runs in.
 *
 * @category getters
 */
export const pushesOf: {
  /**
   * Data-last. Ignoring a command that only mentions a push.
   *
   * **Example** (Ignoring a command that only mentions a push)
   *
   * ```ts
   * import { pushesOf } from "./PushHook.rules.ts"
   * import * as O from "effect/Option"
   *
   * const folders = { cwd: O.some("/repo"), home: O.none<string>() }
   *
   * pushesOf(folders)("echo git push origin feature") // => []
   * ```
   */
  (folders: Folders): (command: string) => ReadonlyArray<GitPush>
  /**
   * Data-first. Reading the destination from a git push command.
   *
   * **Example** (Reading the destination from a git push command)
   *
   * ```ts
   * import { pushesOf } from "./PushHook.rules.ts"
   * import * as O from "effect/Option"
   *
   * const folders = { cwd: O.some("/repo"), home: O.none<string>() }
   *
   * pushesOf("git push origin feature", folders)[0]?.args // => ["origin", "feature"]
   * ```
   */
  (command: string, folders: Folders): ReadonlyArray<GitPush>
} = dual(2, pushesIn)

/** The options of `git push` that take the next word as their value. */
const valued = ["--repo", "--receive-pack", "--exec", "-o", "--push-option"]

/** A push's words as its options and its positionals (the remote, then the refspecs). */
const parts = (args: Words): { readonly options: Words; readonly positionals: Words } => {
  const { options, positionals } = A.reduce(
    args,
    { options: Chunk.empty<string>(), positionals: Chunk.empty<string>(), skip: false, ended: false },
    (state, word) => {
      if (state.skip) return { ...state, skip: false }
      if (state.ended || !Str.startsWith("-")(word)) {
        return { ...state, positionals: Chunk.append(state.positionals, word) }
      }
      if (word === "--") return { ...state, ended: true }
      return { ...state, options: Chunk.append(state.options, word), skip: A.contains(valued, word) }
    }
  )
  return { options: Chunk.toReadonlyArray(options), positionals: Chunk.toReadonlyArray(positionals) }
}

/** Whether a word is a cluster of short flags holding `letter`, as `-uf` holds `f`. */
const holds: {
  (letter: string): (word: string) => boolean
  (word: string, letter: string): boolean
} = dual(
  2,
  (word: string, letter: string): boolean => O.isSome(Str.match(/^-[A-Za-z]+$/)(word)) && Str.includes(letter)(word)
)

const forces = (word: string): boolean =>
  word === "--force" || Str.startsWith("--force-with-lease")(word) || word === "--force-if-includes" || holds(word, "f")

const wholesale = ["--mirror", "--all", "--branches", "--tags", "--follow-tags", "--prune"]

const deletes = (word: string): boolean => word === "--delete" || holds(word, "d")

/**
 * The push destination when it is reserved, with a name to print in the refusal.
 *
 * @category formatting
 */
export const keptPushTarget = (name: string): O.Option<string> => O.map(keptRef(name), KeptRef.keptRefWords)

const isHead = (name: string) => name === "HEAD" || name === "@"

/** Where one refspec sends its commits: the name after `:`, or the source itself; none for the checked-out branch. */
const destination = (refspec: string): O.Option<string> => {
  const plain = Str.startsWith("+")(refspec) ? Str.slice(1)(refspec) : refspec
  const colon = Str.indexOf(":")(plain)
  const name = O.match(colon, {
    onNone: () => plain,
    onSome: (at) => (at === Str.length(plain) - 1 ? Str.slice(0, at)(plain) : Str.slice(at + 1)(plain))
  })
  return isHead(name) ? O.none() : O.some(name)
}

/** The refspecs of a push: its positionals after the remote. */
const refspecsOf = (push: GitPush): Words => A.drop(parts(push.args).positionals, 1)

/** A refspec's source and its destination when it names one: `src:dst` split, `+` taken off. */
const sides = (refspec: string): { readonly source: string; readonly target: O.Option<string> } => {
  const plain = Str.startsWith("+")(refspec) ? Str.slice(1)(refspec) : refspec
  return O.match(Str.indexOf(":")(plain), {
    onNone: () => ({ source: plain, target: O.none() }),
    onSome: (at) => ({ source: Str.slice(0, at)(plain), target: O.some(Str.slice(at + 1)(plain)) })
  })
}

/** Whether a refspec's source is a bare name git could read as a tag: not HEAD, not `refs/…`, not a pattern. */
const bareName = (source: string): boolean =>
  Str.isNonEmpty(source) &&
  !isHead(source) &&
  !Str.startsWith("refs/")(source) &&
  O.isNone(Str.match(/[*^~:?\[\\]/)(source))

/**
 * The bare names of a push's refspecs, which the hook asks git about: each that is a tag in the push's folder is
 * sent as that tag.
 *
 * **Example** (Naming the bare refspec sources of a push)
 *
 * ```ts
 * import { tagCandidates } from "./PushHook.rules.ts"
 * import * as O from "effect/Option"
 *
 * tagCandidates({ directory: O.none(), args: ["origin", "nightly", "HEAD:feat/x", "refs/heads/y"] }) // => ["nightly"]
 * ```
 *
 * @category getters
 */
export const tagCandidates = (push: GitPush): ReadonlyArray<string> =>
  A.dedupe(
    A.filter(
      A.map(refspecsOf(push), (refspec) => sides(refspec).source),
      bareName
    )
  )

/** A refspec with its source read as the tag `refs/tags/<source>`, its destination as a tag when it names it bare. */
const asTag = (refspec: string): string => {
  const plus = Str.startsWith("+")(refspec) ? "+" : ""
  const { source, target } = sides(refspec)
  return O.match(target, {
    onNone: () => `${plus}refs/tags/${source}`,
    onSome: (to) => `${plus}${source}:${Str.startsWith("refs/")(to) ? to : `refs/tags/${to}`}`
  })
}

/**
 * The push as git sends it when `tags` are tags in its folder: each refspec whose bare source is one of them names
 * the tag, `refs/tags/<name>`, so the kept-ref rule sees it.
 *
 * @category combinators
 */
export const withTags: {
  /**
   * Data-last. Reading a bare tag name as the tag.
   *
   * **Example** (Reading a bare tag name as the tag)
   *
   * ```ts
   * import { withTags } from "./PushHook.rules.ts"
   * import * as O from "effect/Option"
   *
   * withTags(["nightly"])({ directory: O.none(), args: ["origin", "nightly"] }).args // => ["origin", "refs/tags/nightly"]
   * ```
   */
  (tags: ReadonlyArray<string>): (push: GitPush) => GitPush
  /**
   * Data-first. Leaving a branch name alone.
   *
   * **Example** (Leaving a branch name alone)
   *
   * ```ts
   * import { withTags } from "./PushHook.rules.ts"
   * import * as O from "effect/Option"
   *
   * withTags({ directory: O.none(), args: ["origin", "feat/x"] }, ["nightly"]).args // => ["origin", "feat/x"]
   * ```
   */
  (push: GitPush, tags: ReadonlyArray<string>): GitPush
} = dual(2, (push: GitPush, tags: ReadonlyArray<string>): GitPush => {
  const { words } = A.reduce(
    push.args,
    { words: Chunk.empty<string>(), skip: false, ended: false, seen: 0 },
    (state, word) => {
      if (state.skip) return { ...state, words: Chunk.append(state.words, word), skip: false }
      if (!state.ended && Str.startsWith("-")(word))
        return {
          ...state,
          words: Chunk.append(state.words, word),
          ended: word === "--",
          skip: A.contains(valued, word)
        }
      const refspec = state.seen >= 1 && A.contains(tags, sides(word).source)
      return { ...state, words: Chunk.append(state.words, refspec ? asTag(word) : word), seen: state.seen + 1 }
    }
  )
  return { directory: push.directory, args: Chunk.toReadonlyArray(words) }
})

/**
 * Whether the push sends the branch checked out in its folder, so the hook must ask git for that branch's name.
 *
 * @category predicates
 */
export const needsBranch = (push: GitPush): boolean => {
  const refspecs = refspecsOf(push)
  return !A.isReadonlyArrayNonEmpty(refspecs) || A.some(refspecs, (refspec) => O.isNone(destination(refspec)))
}

const unnamed =
  "a push that names no destination, from a folder whose branch the hook cannot name (after `cd` into a variable or `-`, a detached head, or a folder that is not a checkout). Name the branch: `git push origin <branch>`"

const why =
  "CLAUDE.md: never push to `main` or a `release/*` branch, force-push or push a tag unless Benjamin asks in that message, and then he runs that push himself."

const instead =
  'Push the branch you work on instead: `git push -u origin <branch>`, then `bun run beep pr open` (CLAUDE.md, "Finished work becomes a pull request").'

/**
 * The refusal of one push, given the branch checked out in its folder (none when git could not name it).
 *
 * @category getters
 */
export const pushRefusal: {
  /**
   * Data-last. Allowing an ordinary update to a topic branch.
   *
   * **Example** (Allowing an ordinary update to a topic branch)
   *
   * ```ts
   * import { pushRefusal } from "./PushHook.rules.ts"
   * import * as O from "effect/Option"
   *
   * O.isNone(pushRefusal(O.some("topic"))({ directory: O.none(), args: ["origin", "topic"] })) // => true
   * ```
   */
  (branch: O.Option<string>): (push: GitPush) => O.Option<string>
  /**
   * Data-first. Recognizing a forced update to a topic branch.
   *
   * **Example** (Recognizing a forced update to a topic branch)
   *
   * ```ts
   * import { pushRefusal } from "./PushHook.rules.ts"
   * import * as O from "effect/Option"
   *
   * O.isSome(pushRefusal({ directory: O.none(), args: ["--force", "origin", "topic"] }, O.some("topic"))) // => true
   * ```
   */
  (push: GitPush, branch: O.Option<string>): O.Option<string>
} = dual(2, (push: GitPush, branch: O.Option<string>): O.Option<string> => {
  const { options } = parts(push.args)
  const refspecs = refspecsOf(push)
  const forced = A.findFirst(options, forces)
  const all = A.findFirst(options, (word) => A.contains(wholesale, word))
  const plus = A.findFirst(refspecs, Str.startsWith("+"))
  const named = A.isReadonlyArrayNonEmpty(refspecs) ? A.map(refspecs, destination) : [O.none<string>()]
  const target = A.findFirst(named, (name) =>
    name.pipe(
      O.orElse(() => branch),
      O.flatMap(keptPushTarget),
      O.map((what) => (O.isNone(name) ? `the checked-out branch, ${what}` : what))
    )
  )
  const said = O.firstSomeOf([
    O.map(forced, (flag) => `a force push (\`${flag}\`)`),
    O.map(plus, (refspec) => `a force push (\`${refspec}\`)`),
    O.map(all, (flag) => `a push of every branch or tag (\`${flag}\`)`),
    O.isNone(branch) && needsBranch(push) ? O.some(unnamed) : O.none<string>(),
    O.map(target, (what) =>
      A.some(options, deletes) || A.some(refspecs, Str.startsWith(":")) ? `a deletion of ${what}` : `a push to ${what}`
    )
  ])
  return O.map(said, (what) => `Refused: ${what}. ${why}\n${instead}`)
})

/**
 * One ref of a push as git hands it to the pre-push hook: the object it sends (all zeros for a deletion) and the
 * full name of the ref it updates on the remote.
 *
 * @category models
 */
export interface PushedRef {
  readonly head: string
  readonly destination: string
}

/**
 * The refusal of a pre-push for the refs git sends, when one of them is kept for the repository owner: `main`, a
 * `release/*` branch or any tag (`refs/tags/…`), sent or deleted. It reads the full ref names git gives the hook, so
 * a tag pushed by its bare name is caught whatever its name and whatever harness ran the push. The owner's own kept
 * push (a release's `git push --atomic`) sets `BEEP_KEPT_PUSH=1`, which the caller reads.
 *
 * **Example** (Refusing a tag the pre-push step is handed)
 *
 * ```ts
 * import { keptRowsRefusal } from "./PushHook.rules.ts"
 * import * as O from "effect/Option"
 *
 * O.isSome(keptRowsRefusal([{ head: "1111111111111111111111111111111111111111", destination: "refs/tags/nightly" }])) // => true
 * ```
 *
 * @category getters
 */
export const keptRowsRefusal = (rows: ReadonlyArray<PushedRef>): O.Option<string> =>
  O.map(
    A.findFirst(rows, (row) =>
      O.map(keptPushTarget(row.destination), (what) =>
        O.isSome(Str.match(/^0+$/)(row.head)) ? `a deletion of ${what}` : `a push to ${what}`
      )
    ),
    (what) => `Refused: ${what}. ${why} When Benjamin runs a kept push himself, he sets BEEP_KEPT_PUSH=1 for that push.`
  )
