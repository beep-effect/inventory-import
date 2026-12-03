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
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { relativePath } from "./internal/identityChains.ts"
import { makerLine, readIdentity } from "./internal/identityCode.ts"
import { fixIdentity } from "./internal/identityFix.ts"
import { DeclarationKind } from "./internal/identityModels.ts"
import type { SourceFile } from "./internal/identityPackage.ts"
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
  const identityWorkspace = A.findFirst(workspaces, (ws) => O.contains(ws.manifest.name, "@beep/identity-next"))
  const makerSource = O.flatMap(identityWorkspace, (ws) => {
    const target = ws.manifest.exports["./Identity"]
    return typeof target === "string" ? O.some(repo.join(ws.dir, target)) : O.none()
  })
  const installedMaker = O.orElse(makerSource, () =>
    O.liftThrowable(() => createRequire(repo.join(repo.root, "package.json")).resolve("@beep/identity-next/Identity"))()
  )
  const isMakerSource = (path: string): boolean => O.contains(installedMaker, repo.resolve(repo.root, path))
  let covered = 0
  let changed = 0
  for (const workspace of workspaces) {
    const root = repo.relative(workspace.dir, repo.root)
    if (yield* repo.exists(repo.join(workspace.dir, "vendor.json"))) continue
    if (O.isNone(workspace.manifest.name)) continue
    const pkg = {
      root,
      name: workspace.manifest.name.value,
      imports: workspace.manifest.imports,
      isMakerSource
    }
    const marker = root + "/src/internal/identity.ts"
    const exists = yield* repo.exists(repo.join(repo.root, marker))
    const markerText = exists ? yield* repo.text(repo.join(repo.root, marker)) : ""
    const hasComposer = O.isSome(makerLine({ file: marker, source: markerText, package: pkg }))
    if (hasComposer) covered++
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
    const sources = A.empty<SourceFile>()
    let conflicts = HashMap.empty<string, string>()
    const edited = A.empty<string>()
    for (const file of files) {
      const path = repo.join(repo.root, file)
      if (!(yield* repo.exists(path))) continue
      const source = yield* repo.text(path)
      if (!hasComposer && !flags.census) {
        if (inTests(file)) continue
        const line = makerLine({ file, source, package: pkg })
        if (O.isSome(line))
          lines.push(
            err(
              `${file}:${line.value} R1 only src/internal/identity.ts calls Identity.make: move the composer there and import it here\n  import { $I } from "${relativePath({ from: file, to: marker })}"`
            )
          )
        continue
      }
      sources.push({ file, source })
    }
    if (!hasComposer && !flags.census) continue
    if ((flags.write || flags.tests) && !flags.census) {
      const plans = A.map(sources, (file) => ({
        ...file,
        fix:
          inTests(file.file) === flags.tests
            ? O.some(fixIdentity({ ...file, package: pkg, tests: flags.tests }))
            : O.none()
      }))
      if (!flags.tests && A.some(plans, (plan) => O.exists(plan.fix, (fixed) => fixed.source !== plan.source))) {
        const proposed = A.map(plans, (file) => ({
          file: file.file,
          source: O.match(file.fix, { onNone: () => file.source, onSome: (fix) => fix.source })
        }))
        const groups = A.groupBy(readPackage({ package: pkg, files: proposed }).names, (one) => one.name)
        for (const [name, places] of R.toEntries(groups)) {
          if (places.length > 1) {
            const files = A.dedupe(A.map(places, (one) => one.file))
            conflicts = HashMap.set(
              conflicts,
              name,
              `R4 the name "${name}" would be shared in ${A.join(files, ", ")}; choose an unused PascalCase prefix before converting it`
            )
          }
        }
      }
      const namesIn = (file: SourceFile) => readIdentity({ ...file, package: pkg, seen: HashMap.empty() }).names
      for (const plan of plans) {
        if (O.isNone(plan.fix)) continue
        let fixed = plan.fix.value
        if (fixed.source !== plan.source && HashMap.size(conflicts) > 0) {
          fixed = fixIdentity({ ...plan, package: pkg, conflicts })
          // A persisted literal can differ from its binding. Hold the file when its proposed name still collides.
          const before = A.groupBy(namesIn(plan), (one) => one.name)
          const after = A.groupBy(namesIn({ file: plan.file, source: fixed.source }), (one) => one.name)
          const blocked = A.findFirst(
            R.toEntries(after),
            ([name, places]) =>
              HashMap.has(conflicts, name) && places.length > O.getOrElse(O.map(R.get(before, name), A.length), () => 0)
          )
          if (O.isSome(blocked)) {
            const reason = HashMap.get(conflicts, blocked.value[0])
            if (O.isSome(reason)) lines.push(err(`${plan.file}:1 identity fix: ${reason.value}`))
            continue
          }
        }
        if (plan.source === fixed.source) {
          for (const place of fixed.left) lines.push(err(`${plan.file}:${place.line} identity fix: ${place.reason}`))
        } else {
          yield* repo.write(repo.join(repo.root, plan.file), fixed.source)
          edited.push(plan.file)
        }
      }
    }
    if (A.isReadonlyArrayNonEmpty(edited)) {
      const format = yield* repo.run("bun", ["run", "format", "--", ...edited])
      if (format.code !== 0) return [err(format.stderr)]
      changed += edited.length
    }
    const fresh = A.empty<{ readonly file: string; readonly source: string }>()
    for (const one of sources) {
      const test = inTests(one.file)
      let source = one.source
      if (A.contains(edited, one.file)) {
        source = yield* repo.text(repo.join(repo.root, one.file))
        const residual = fixIdentity({ file: one.file, source, package: pkg, tests: test, conflicts })
        for (const place of residual.left) lines.push(err(`${one.file}:${place.line} identity fix: ${place.reason}`))
        if (residual.source !== source)
          lines.push(err(`${one.file}:1 identity fix: the formatted file still has a mechanical rewrite`))
      }
      if (!test) fresh.push({ file: one.file, source })
    }
    const read = readPackage({ package: pkg, files: fresh })
    for (const unread of read.unread) lines.push(err(unread.file + ": " + unread.complaint))
    if (flags.census) {
      const declarations = A.filter(read.declarations, (one) => one.covered)
      const nominal = A.filter(declarations, (one) => !DeclarationKind.is.block(one.kind) && one.persistedKey !== true)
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
        lines.push(
          err(
            `${hit.file}:${hit.line} ${hit.rule} ${hit.message}\n  ${Str.includes("⟪")(hit.instead) ? "Complete by hand: " : ""}${hit.instead}`
          )
        )
    }
  }
  if (flags.census)
    return A.prepend(lines, out("workspace\tliteral\tunnamed\told composer\tbare block\tmissing identity"))
  return A.append(lines, out(`identity:check  ${covered} covered packages, ${changed} files changed`))
})
