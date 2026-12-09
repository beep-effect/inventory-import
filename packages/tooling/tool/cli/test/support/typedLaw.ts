/**
 * What the tests of a law that runs one type-aware oxlint rule (`deprecated-apis`, `misused-spread`) share: a small
 * repository with this repository's own profile, installed packages and tools, its files committed before the law runs
 * as the real one's are; a tsconfig for one of its packages; and a comment that turns rules off, put together here so
 * no test file holds one itself, since the laws read the test files too.
 *
 * @packageDocumentation
 */

import { expect } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { RepoError } from "../../src/Cli.errors.ts"
import type { RepoShape } from "../../src/Repo.service.ts"
import { Repo } from "../../src/Repo.service.ts"
import type { Tree } from "./tree.ts"
import { json } from "./tree.ts"

type OffOptions = { readonly rules?: string }

type Off =
  | `oxlint-disable ${string}`
  | `oxlint-disable-next-line ${string}`
  | `oxlint-disable-line ${string}`
  | `eslint-disable ${string}`
  | `eslint-disable-next-line ${string}`
  | `eslint-disable-line ${string}`

/** A comment that turns rules off: the tool's directive for a file, a line or the next line, naming `rules`. */
export const off: {
  (scope: "" | "-next-line" | "-line", options: OffOptions): (tool: "oxlint" | "eslint") => Off
  (tool: "oxlint" | "eslint", scope: "" | "-next-line" | "-line", options: OffOptions): Off
} = dual(3, (tool: "oxlint" | "eslint", scope: "" | "-next-line" | "-line", { rules = "" }: OffOptions): Off =>
  Str.trim(`${tool}-disable${scope} ${rules}`)
)

type ProjectOptions = { readonly types?: ReadonlyArray<string> }

/** A strict tsconfig that includes these folders, with these packages' types. */
export const project: {
  (options: ProjectOptions): (include: ReadonlyArray<string>) => string
  (include: ReadonlyArray<string>, options: ProjectOptions): string
} = dual(2, (include: ReadonlyArray<string>, { types = [] }: ProjectOptions): string =>
  json({
    compilerOptions: {
      noEmit: true,
      strict: true,
      module: "esnext",
      moduleResolution: "bundler",
      target: "ES2025",
      lib: ["ESNext", "DOM"],
      jsx: "react-jsx",
      allowImportingTsExtensions: true,
      types
    },
    include
  })
)

/** This repository's root, from this file's folder: its profile and what it has installed are what the law is run with. */
export const real: {
  (path: string): (repo: RepoShape) => string
  (repo: RepoShape, path: string): string
} = dual(2, (repo: RepoShape, path: string): string => repo.resolve(import.meta.dirname, "../../../../../..", path))

/**
 * Makes the repository's files the law's: this repository's profile unless the test wrote its own, its installed
 * packages, each link from a package's `node_modules` to another package, every file committed, then the `untracked`
 * files written after the commit.
 */
export const committedRepository = Effect.fn("committedRepository")(function* (input: {
  /** The law's profile, from the root. */
  readonly profile: string
  /** Each link to make, from a package's `node_modules` name to the package it is, both from the root. */
  readonly links: Readonly<Record<string, string>>
  /** The files written after the commit. */
  readonly untracked: Tree
}): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const here = (path: string) => repo.join(repo.root, path)
  const own = here(input.profile)
  const given = yield* repo.exists(own)
  if (!given) {
    const text = yield* repo.text(real(repo, input.profile))
    yield* repo.write(own, text)
  }
  yield* repo.run("ln", ["-s", real(repo, "node_modules"), here("node_modules")])
  yield* Effect.forEach(
    R.toEntries(input.links),
    ([link, target]) =>
      Effect.andThen(
        repo.run("mkdir", ["-p", repo.dirname(here(link))]),
        repo.run("ln", ["-s", here(target), here(link)])
      ),
    { concurrency: 1, discard: true }
  )
  yield* repo.run("git", ["init", "-q"])
  yield* repo.run("git", ["add", "--all"])
  const committed = yield* repo.run("git", [
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.test",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-q",
    "-m",
    "files"
  ])
  expect(committed.code, committed.stderr).toBe(0)
  yield* Effect.forEach(R.toEntries(input.untracked), ([file, content]) => repo.write(here(file), content), {
    concurrency: 1,
    discard: true
  })
})
