/**
 * Checks package identities and counts declarations by the way each is named.
 *
 * @packageDocumentation
 */

import { createRequire } from "node:module"

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { readIdentity } from "./internal/identityCode.ts"
import { fixIdentity } from "./internal/identityFix.ts"
import { DeclarationKind } from "./internal/identityModels.ts"
import type { SourceFile } from "./internal/identityPackage.ts"
import { readPackage } from "./internal/identityPackage.ts"

/** Checks declarations across every owned workspace and counts how they are named. */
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
  const identityWorkspace = A.findFirst(workspaces, (ws) => O.contains(ws.manifest.name, "@beep/identity"))
  const makerSource = O.flatMap(identityWorkspace, (ws) => {
    const target = ws.manifest.exports["./Identity"]
    return typeof target === "string" ? O.some(repo.join(ws.dir, target)) : O.none()
  })
  const installedMaker = O.orElse(makerSource, () =>
    O.liftThrowable(() => createRequire(repo.join(repo.root, "package.json")).resolve("@beep/identity/Identity"))()
  )
  const isMakerSource = (path: string): boolean => O.contains(installedMaker, repo.resolve(repo.root, path))
  const checked = yield* Stream.fromIterable(workspaces).pipe(
    Stream.mapEffect(
      (workspace) =>
        Effect.gen(function* () {
          const root = repo.relative(workspace.dir, repo.root)
          if (yield* repo.exists(repo.join(workspace.dir, "vendor.json")))
            return Result.succeed({ lines: [], changed: 0 })
          if (O.isNone(workspace.manifest.name)) return Result.succeed({ lines: [], changed: 0 })
          const pkg = {
            root,
            name: workspace.manifest.name.value,
            imports: workspace.manifest.imports,
            isMakerSource
          }
          const marker = root + "/src/internal/identity.ts"
          const exists = yield* repo.exists(repo.join(repo.root, marker))
          const nested = A.map(
            A.filter(manifests, (path) => path !== root + "/package.json" && Str.startsWith(root + "/")(path)),
            (path) => repo.dirname(path) + "/"
          )
          const inApp = Str.startsWith("apps/")(root)
          const inTests = (file: string): boolean =>
            Str.startsWith(root + "/test/")(file) || (inApp && Str.startsWith(root + "/cli/test/")(file))
          const files = A.filter(paths, (file) => {
            if (
              !Str.startsWith(root + "/")(file) ||
              !/\.[cm]?tsx?$/.test(file) ||
              A.some(nested, (folder) => Str.startsWith(folder)(file))
            )
              return false
            const within = Str.slice(root.length + 1)(file)
            if (flags.tests && !flags.census && inTests(file)) return true
            return (
              (Str.startsWith("src/")(within) || (inApp && Str.startsWith("cli/src/")(within))) &&
              !/(^|\/)(__tests__|tests?|stories|fixtures?)\/|\.(test|spec|stories|fixture)\./.test(within)
            )
          })
          const sources = yield* Effect.filterMapEffect(
            files,
            (file) =>
              Effect.gen(function* () {
                const path = repo.join(repo.root, file)
                if (!(yield* repo.exists(path))) return Result.failVoid
                const source: SourceFile = { file, source: yield* repo.text(path) }
                return Result.succeed(source)
              }),
            { concurrency: 1 }
          )
          let conflicts = HashMap.empty<string, string>()
          const fixes =
            exists && (flags.write || flags.tests) && !flags.census
              ? yield* Effect.gen(function* () {
                  const plans = A.map(sources, (file) => ({
                    ...file,
                    fix:
                      inTests(file.file) === flags.tests
                        ? O.some(fixIdentity({ ...file, package: pkg, tests: flags.tests }))
                        : O.none()
                  }))
                  if (
                    !flags.tests &&
                    A.some(plans, (plan) => O.exists(plan.fix, (fixed) => fixed.source !== plan.source))
                  ) {
                    const proposed = A.map(plans, (file) => ({
                      file: file.file,
                      source: O.match(file.fix, { onNone: () => file.source, onSome: (fix) => fix.source })
                    }))
                    const groups = A.groupBy(readPackage({ package: pkg, files: proposed }).names, (one) => one.name)
                    conflicts = HashMap.fromIterable(
                      A.flatMap(R.toEntries(groups), ([name, places]) => {
                        if (places.length <= 1) return []
                        const files = A.dedupe(A.map(places, (one) => one.file))
                        return [
                          [
                            name,
                            `R4 the name "${name}" would be shared in ${A.join(files, ", ")}; choose an unused PascalCase prefix before converting it`
                          ] as const
                        ]
                      })
                    )
                  }
                  const namesIn = (file: SourceFile) =>
                    readIdentity({ ...file, package: pkg, seen: HashMap.empty() }).names
                  return yield* Effect.forEach(
                    plans,
                    (plan) =>
                      Effect.gen(function* () {
                        if (O.isNone(plan.fix)) return { lines: [], edited: O.none<string>() }
                        let fixed = plan.fix.value
                        if (fixed.source !== plan.source && HashMap.size(conflicts) > 0) {
                          fixed = fixIdentity({ ...plan, package: pkg, conflicts })
                          // A persisted literal can differ from its binding. Hold the file when its proposed name still collides.
                          const before = A.groupBy(namesIn(plan), (one) => one.name)
                          const after = A.groupBy(namesIn({ file: plan.file, source: fixed.source }), (one) => one.name)
                          const blocked = A.findFirst(
                            R.toEntries(after),
                            ([name, places]) =>
                              HashMap.has(conflicts, name) &&
                              places.length > O.getOrElse(O.map(R.get(before, name), A.length), () => 0)
                          )
                          if (O.isSome(blocked)) {
                            const reason = HashMap.get(conflicts, blocked.value[0])
                            return {
                              lines: A.map(O.toArray(reason), (reason) =>
                                err(`${plan.file}:1 identity fix: ${reason}`)
                              ),
                              edited: O.none<string>()
                            }
                          }
                        }
                        if (plan.source === fixed.source) {
                          return {
                            lines: A.map(fixed.left, (place) =>
                              err(`${plan.file}:${place.line} identity fix: ${place.reason}`)
                            ),
                            edited: O.none<string>()
                          }
                        }
                        yield* repo.write(repo.join(repo.root, plan.file), fixed.source)
                        return { lines: [], edited: O.some(plan.file) }
                      }),
                    { concurrency: 1 }
                  )
                })
              : []
          const edited = A.getSomes(A.map(fixes, (fix) => fix.edited))
          if (A.isReadonlyArrayNonEmpty(edited)) {
            const format = yield* repo.run("bun", ["run", "format", "--", ...edited])
            if (format.code !== 0) return Result.fail(err(format.stderr))
          }
          const scanned = yield* Effect.forEach(
            sources,
            (one) =>
              Effect.gen(function* () {
                const test = inTests(one.file)
                if (!A.contains(edited, one.file))
                  return { fresh: test ? O.none<SourceFile>() : O.some(one), lines: [] }
                const source = yield* repo.text(repo.join(repo.root, one.file))
                const residual = fixIdentity({ file: one.file, source, package: pkg, tests: test, conflicts })
                const lines = A.map(residual.left, (place) =>
                  err(`${one.file}:${place.line} identity fix: ${place.reason}`)
                )
                return {
                  fresh: test ? O.none<SourceFile>() : O.some({ file: one.file, source }),
                  lines:
                    residual.source === source
                      ? lines
                      : A.append(
                          lines,
                          err(`${one.file}:1 identity fix: the formatted file still has a mechanical rewrite`)
                        )
                }
              }),
            { concurrency: 1 }
          )
          const fresh = A.getSomes(A.map(scanned, (one) => one.fresh))
          const read = readPackage({ package: pkg, files: fresh })
          const lines = A.flatten([
            A.flatMap(fixes, (fix) => fix.lines),
            A.flatMap(scanned, (one) => one.lines),
            A.map(read.unread, (unread) => err(unread.file + ": " + unread.complaint))
          ])
          if (flags.census) {
            const declarations = A.filter(read.declarations, (one) => one.covered)
            const nominal = A.filter(
              declarations,
              (one) => !DeclarationKind.is.Block(one.kind) && one.persistedKey !== true
            )
            const counts = A.map(
              ["Literal", "None", "OldComposer"],
              (kind) => A.filter(nominal, (one) => one.naming === kind).length
            )
            const blocks = A.filter(declarations, (one) => one.bareRecord === true).length
            const row = out(
              A.join(
                A.map([root, ...counts, blocks, Number(!exists && A.isReadonlyArrayNonEmpty(declarations))], String),
                "\t"
              )
            )
            return Result.succeed({ lines: A.append(lines, row), changed: edited.length })
          }
          const findings = A.map(read.findings, (hit) =>
            err(
              `${hit.file}:${hit.line} ${hit.rule} ${hit.message}\n  ${Str.includes("⟪")(hit.instead) ? "Complete by hand: " : ""}${hit.instead}`
            )
          )
          return Result.succeed({ lines: A.appendAll(lines, findings), changed: edited.length })
        }),
      { concurrency: 1 }
    ),
    Stream.takeUntil(Result.isFailure),
    Stream.runCollect
  )
  const formatFailure = A.findFirst(checked, Result.isFailure)
  if (O.isSome(formatFailure)) return [formatFailure.value.failure]
  const work = A.filterMap(checked, (result) => result)
  const lines = A.flatMap(work, (workspace) => workspace.lines)
  const changed = A.reduce(work, 0, (total, workspace) => total + workspace.changed)
  if (flags.census)
    return A.prepend(lines, out("workspace\tliteral\tunnamed\told composer\tbare block\tmissing identity"))
  return A.append(lines, out(`identity:check  ${changed} files changed`))
})
