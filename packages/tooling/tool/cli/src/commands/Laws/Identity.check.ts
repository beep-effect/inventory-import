/**
 * Checks package identities and counts declarations by the way each is named.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { usesIdentity } from "./internal/identityCode.ts"
import { fixIdentity } from "./internal/identityFix.ts"
import { DeclarationKind } from "./internal/identityModels.ts"
import { readPackage } from "./internal/identityPackage.ts"

/** Reads each package after its composer is introduced. The census includes every owned workspace. */
export const identityLaw = Effect.fn("Identity.check")(function* (flags: {
  readonly write: boolean
  readonly census: boolean
  readonly tests: boolean
}): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  const repo = yield* Repo
  const workspaces = yield* repo.workspaces
  const tracked = yield* repo.run("git", [
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
    "--",
    "apps",
    "packages"
  ])
  if (tracked.code !== 0) return [err(tracked.stderr)]
  const paths = Str.split(tracked.stdout, "\0")
  const manifests = A.filter(paths, Str.endsWith("/package.json"))
  const lines: Array<Line> = []
  let covered = 0
  let changed = 0
  for (const workspace of workspaces) {
    const root = repo.relative(workspace.dir, repo.root)
    if (yield* repo.exists(repo.join(workspace.dir, "vendor.json"))) continue
    if (O.isNone(workspace.manifest.name)) continue
    const pkg = { root, name: workspace.manifest.name.value }
    const marker = root + "/src/internal/identity.ts"
    const exists = yield* repo.exists(repo.join(repo.root, marker))
    const markerText = exists ? yield* repo.text(repo.join(repo.root, marker)) : ""
    const hasComposer = usesIdentity(markerText)
    if (hasComposer) covered++
    if (!hasComposer && !flags.census) continue
    const nested = A.map(
      A.filter(manifests, (path) => path !== root + "/package.json" && Str.startsWith(root + "/")(path)),
      (path) => repo.dirname(path) + "/"
    )
    const files = A.filter(paths, (file) => {
      if (
        !Str.startsWith(root + "/")(file) ||
        !/\.[cm]?tsx?$/.test(file) ||
        A.some(nested, (folder) => Str.startsWith(folder)(file))
      )
        return false
      const within = Str.slice(root.length + 1)(file)
      if (flags.tests && !flags.census) return /(^|\/)test\//.test(within)
      return (
        /(^|\/)src\//.test(within) &&
        !/(^|\/)(__tests__|tests?|stories|fixtures?)\/|\.(test|spec|stories|fixture)\./.test(within)
      )
    })
    const sources = A.empty<{ readonly file: string; readonly source: string }>()
    const edited = A.empty<string>()
    for (const file of files) {
      const path = repo.join(repo.root, file)
      if (!(yield* repo.exists(path))) continue
      const source = yield* repo.text(path)
      if ((flags.write || flags.tests) && !flags.census) {
        const fixed = fixIdentity({
          file,
          source,
          package: pkg,
          tests: flags.tests
        })
        if (flags.tests) for (const place of fixed.left) lines.push(err(`${file}:${place.line} ${place.reason}`))
        if (source !== fixed.source) {
          yield* repo.write(path, fixed.source)
          edited.push(file)
        }
      }
      sources.push({ file, source })
    }
    if (A.isReadonlyArrayNonEmpty(edited)) {
      const format = yield* repo.run("bun", ["run", "format", "--", ...edited])
      if (format.code !== 0) return [err(format.stderr)]
      changed += edited.length
    }
    if (flags.tests && !flags.census) continue
    const fresh = yield* Effect.forEach(
      sources,
      Effect.fnUntraced(function* (one): Effect.fn.Return<typeof one, RepoError> {
        return A.contains(edited, one.file)
          ? { file: one.file, source: yield* repo.text(repo.join(repo.root, one.file)) }
          : one
      }),
      { concurrency: 1 }
    )
    const read = readPackage({ package: pkg, files: fresh })
    for (const unread of read.unread) lines.push(err(unread.file + ": " + unread.complaint))
    if (flags.census) {
      const declarations = A.filter(read.declarations, (one) => one.covered)
      const nominal = A.filter(declarations, (one) => !DeclarationKind.is.block(one.kind))
      const counts = A.map(
        ["literal", "none", "old-composer"],
        (kind) => A.filter(nominal, (one) => one.naming === kind).length
      )
      const blocks = A.filter(declarations, (one) => one.bareRecord === true).length
      lines.push(
        out(
          A.join(
            A.map([root, ...counts, blocks, Number(!exists && A.isReadonlyArrayNonEmpty(declarations))], String),
            "\t"
          )
        )
      )
    } else {
      for (const hit of read.findings)
        lines.push(err(`${hit.file}:${hit.line} ${hit.rule} ${hit.message}\n  ${hit.instead}`))
    }
  }
  if (flags.census)
    return A.prepend(lines, out("workspace\tliteral\tunnamed\told composer\tbare block\tmissing identity"))
  return A.append(lines, out(`identity:check  ${covered} covered packages, ${changed} files changed`))
})
