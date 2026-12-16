/**
 * A sync thunk can return a lazy Effect. Replacing the success at once loses that work.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as PathFilter from "effect/PathFilter"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { discardedNestedEffects } from "./internal/discardedNestedEffect.ts"
import { codeFiles } from "./internal/listed.ts"
import type { Node } from "./internal/tryCode.ts"
import {
  child,
  children,
  isNode,
  memberProperty,
  nodes,
  preorder,
  readProgram,
  specifierName,
  unwrapped
} from "./internal/tryCode.ts"

const workspaces = PathFilter.select(
  [
    "apps/**",
    "packages/**",
    "!**/generated/**",
    "!packages/ontology/src/Generated.data.ts",
    "!**/*.d.ts",
    "!**/*.d.mts",
    "!**/*.d.cts"
  ],
  { dot: true }
)

const operation = (value: unknown): string => {
  if (!isNode(value)) return ""
  const node = unwrapped(value)
  if (node.type === "CallExpression") return operation(node["callee"])
  return O.getOrElse(memberProperty(node), () => "")
}

const replaces = (value: unknown): boolean => {
  const name = operation(value)
  return name === "as" || name === "asVoid"
}

/** A method receives the sync call on its left. A free function receives it first. */
const possibleDiscard = (node: Node): boolean => {
  const callee = O.map(child(node, "callee"), unwrapped)
  if (O.isNone(callee)) return false
  const [first, second] = nodes(node["arguments"])
  if (operation(first) === "sync") return replaces(callee.value) || replaces(second)
  return operation(callee.value["object"]) === "sync" && replaces(first)
}

const importsOperation = (node: Node): boolean =>
  node.type === "ImportSpecifier" && A.contains(["sync", "asVoid", "as"], specifierName(child(node, "imported")))

/** Include direct and renamed imports. Leave proof of the calls and their types to the owning project. */
const mayDiscard = (input: { readonly file: string; readonly source: string }): boolean => {
  if (!/\bsync\b/.test(input.source) || !/\basVoid\b|\bas\s*(?:as\b|[^\w$\s])/.test(input.source)) return false
  const parsed = readProgram(input)
  if (Result.isFailure(parsed)) return true
  // A renamed import can hide either operation. Let TypeScript resolve it.
  return Iterable.some(
    preorder([parsed.success.program], children),
    (node) => importsOperation(node) || (node.type === "CallExpression" && possibleDiscard(node))
  )
}

/**
 * Lists the lost calls in source order. An unavailable checker or file list fails the command separately.
 *
 * @category programs
 */
export const discardedNestedEffect = Effect.fn("DiscardedNestedEffect.check")(function* (): Effect.fn.Return<
  ReadonlyArray<Line>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const listed = yield* codeFiles((file) => /\.[cm]?tsx?$/.test(file) && !PathFilter.excludes(workspaces, file))
  if (Result.isFailure(listed)) return yield* RepoError.make({ path: "git", message: listed.failure })
  const files = yield* Effect.filter(
    listed.success,
    (file) => Effect.map(repo.text(repo.join(repo.root, file)), (source) => mayDiscard({ file, source })),
    { concurrency: 16 }
  )
  // A package's tsconfig.json often includes only src. Open its test project explicitly.
  const projects = yield* Effect.filter(
    A.dedupe(
      A.map(A.filter(files, Str.includes("/test/")), (file) => Str.replace(/\/test\/.*$/, "/tsconfig.test.json")(file))
    ),
    (file) => repo.exists(repo.join(repo.root, file))
  )
  const lost = yield* discardedNestedEffects({ root: repo.root, files, projects })
  if (A.isReadonlyArrayEmpty(lost))
    return [
      out(`discarded-nested-effect:check OK  ${A.length(listed.success)} files, ${A.length(files)} sent to TypeScript`)
    ]
  return A.map(lost, ({ file, line, column, endLine, endColumn }) =>
    err(
      `${file}:${line}:${column}-${endLine}:${endColumn} no-discarded-nested-effect  Effect.sync returns an Effect that asVoid or as discards. Compose the inner Effect directly if it should run, or remove the unused construction.`
    )
  )
})
