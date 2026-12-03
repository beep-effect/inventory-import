/**
 * What follows from a request with nothing read (goals/create-package, steps 1 and 4): whether it names a package
 * the command makes, and if so which one, its name, its folder, its `beep` block, its first module when it has module
 * folders, and its identity composer; the edits to the root's
 * files that register it, each made on the file's text so its comments and layout stay; and the line each finding
 * prints.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { arrayOf, fits, renderArray, stringsIn } from "../../Sync.rules.ts"
import { syncSentence } from "../../Sync.schema.ts"
import { ModuleName, hasModuleFolders } from "../Laws/internal/moduleFoldersCode.ts"
import { uiPackageOf } from "../Laws/internal/uiPackages.ts"
import type { PackageRequest, PackageRuns } from "./CreatePackage.schema.ts"
import {
  BeepMeta,
  ContextLayer,
  ContextPackage,
  CreatePackageFinding,
  DriversPackage,
  Family,
  FamilyName,
  FoundationKind,
  FoundationPackage,
  PackageName,
  PackageTarget,
  ToolingPackage,
  UiSystemLayer,
  UiSystemPackage
} from "./CreatePackage.schema.ts"

/**
 * Values as a sentence says them: `a`, `a or b`, `a, b or c`.
 *
 * @category rendering
 */
export const sayOr = (values: ReadonlyArray<string>): string =>
  A.match(values, {
    onEmpty: () => "nothing",
    onNonEmpty: (all) =>
      A.match(A.initNonEmpty(all), {
        onEmpty: () => A.headNonEmpty(all),
        onNonEmpty: (init) => `${A.join(init, ", ")} or ${A.lastNonEmpty(all)}`
      })
  })

const offered = sayOr(Family.literals)

/** The package a request names before its first module, or the sentence that refuses it. */
const familyTargetOf = (request: PackageRequest): Result.Result<PackageTarget, string> => {
  const takesNo = (family: string): Result.Result<true, string> =>
    O.match(request.layer, {
      onSome: (layer) => Result.fail(`--family ${family} takes no --layer (${layer}): only context and ui-system do`),
      onNone: () =>
        O.match(request.kind, {
          onSome: (kind) => Result.fail(`--family ${family} takes no --kind (${kind}): only foundation does`),
          onNone: () => Result.succeed(true)
        })
    })
  const noKind = (family: string): Result.Result<true, string> =>
    O.match(request.kind, {
      onSome: (kind) => Result.fail(`--family ${family} takes no --kind (${kind}): only foundation does`),
      onNone: () => Result.succeed(true)
    })
  const layerOf: {
    <L extends string>(layers: S.Codec<L>, allowed: ReadonlyArray<string>): (family: string) => Result.Result<L, string>
    <L extends string>(family: string, layers: S.Codec<L>, allowed: ReadonlyArray<string>): Result.Result<L, string>
  } = dual(3, <L extends string>(family: string, layers: S.Codec<L>, allowed: ReadonlyArray<string>) =>
    Result.flatMap(
      Result.fromOption(request.layer, () => `--family ${family} needs --layer: one of ${sayOr(allowed)}`),
      (layer) =>
        Result.fromOption(
          S.decodeUnknownOption(layers)(layer),
          () => `--layer ${layer} is not a layer of ${family}: use ${sayOr(allowed)}`
        )
    )
  )
  const named: Result.Result<string, string> = S.is(PackageName)(request.name)
    ? Result.succeed(request.name)
    : Result.fail(
        `"${request.name}" cannot name a package: use small letters and digits in at most four words joined by single hyphens, starting with a letter, at most 40 characters (pricing, stock-count)`
      )
  const singleton = (family: string): Result.Result<PackageTarget, string> =>
    Result.fail(
      `--family ${family} has one package in this repository, and create-package makes no second: change that package instead. It makes packages of ${offered}`
    )
  return FamilyName.match(request.family, {
    context: () =>
      Result.flatMap(noKind("context"), () =>
        Result.flatMap(layerOf("context", ContextLayer, ContextLayer.literals), (layer) =>
          Result.map(named, (context): PackageTarget => ContextPackage.make({ context, layer }))
        )
      ),
    drivers: () =>
      Result.flatMap(takesNo("drivers"), () =>
        Result.map(named, (name): PackageTarget => DriversPackage.make({ name }))
      ),
    foundation: () =>
      O.match(request.layer, {
        onSome: (layer) =>
          Result.fail(`--family foundation takes no --layer (${layer}): only context and ui-system do`),
        onNone: () =>
          Result.flatMap(
            Result.fromOption(
              request.kind,
              () => `--family foundation needs --kind: one of ${sayOr(FoundationKind.literals)}`
            ),
            (kind) => Result.map(named, (name): PackageTarget => FoundationPackage.make({ name, kind }))
          )
      }),
    tooling: () =>
      Result.flatMap(takesNo("tooling"), () =>
        Result.map(named, (name): PackageTarget => ToolingPackage.make({ name }))
      ),
    "ui-system": () =>
      Result.flatMap(noKind("ui-system"), () =>
        Result.flatMap(layerOf("ui-system", UiSystemLayer, UiSystemLayer.literals), (layer) =>
          Result.map(named, (name): PackageTarget => UiSystemPackage.make({ name, layer }))
        )
      ),
    kernel: () => singleton("kernel"),
    infra: () => singleton("infra"),
    ontology: () => singleton("ontology"),
    "web-kit": () => singleton("web-kit"),
    app: () =>
      Result.fail(
        `--family app: an app is a Worker with its migrations and its deploy wiring, a design of its own, and create-package makes none. It makes packages of ${offered}`
      )
  })
}

/**
 * The `beep` block of a package's `package.json`: its family, its context, layer or kind where the family has one,
 * and its first module where it has module folders.
 *
 * @category rules
 */
export const beepOf: (target: PackageTarget) => BeepMeta = PackageTarget.match({
  context: ({ context, layer, module }) =>
    BeepMeta.make({
      family: "context",
      context: O.some(context),
      layer: O.some(layer),
      modules: O.map(module, A.of)
    }),
  drivers: () => BeepMeta.make({ family: "drivers" }),
  foundation: ({ kind }) => BeepMeta.make({ family: "foundation", kind: O.some(kind) }),
  tooling: () => BeepMeta.make({ family: "tooling", kind: O.some("tool") }),
  "ui-system": ({ layer, module }) =>
    BeepMeta.make({ family: "ui-system", layer: O.some(layer), modules: O.map(module, A.of) })
})

/**
 * Whether a package has module folders, asked as `laws module-folders` asks it: of the UI package its folder and its
 * `beep` block make (`uiPackageOf`), by `hasModuleFolders`. A context's web layer and a ui-system review package do.
 * A folder with an `apps/` in its path reads as an app's (`layerOf`), and `uiPackages` keeps an app only where it has a
 * `src/web/`, which no shell writes: so the law reads such a package as no UI package, and so does the command
 * (`create-package apps --family drivers` takes no `--module`).
 *
 * @category rules
 */
export const takesModules = (target: PackageTarget): boolean => {
  const beep = beepOf(target)
  return O.exists(
    uiPackageOf({ dir: folderOf(target), family: O.some(beep.family), layer: beep.layer }),
    (ui) => ui.layer !== "app" && hasModuleFolders(ui)
  )
}

/**
 * A package's first module: its folder name, for a package with module folders; none for any other.
 *
 * @category rules
 */
export const moduleOf: (target: PackageTarget) => O.Option<string> = PackageTarget.match({
  context: ({ module }) => module,
  drivers: () => O.none(),
  foundation: () => O.none(),
  tooling: () => O.none(),
  "ui-system": ({ module }) => module
})

/**
 * The path of a module's data file inside its package's folder: `src/Prices/Prices.data.ts`.
 *
 * @category rules
 */
export const moduleDataPathOf = (module: string): string => `src/${module}/${module}.data.ts`

/** The most bytes one file name holds on Linux's file systems (`NAME_MAX`, ext4's limit). */
const nameBytes = 255

/**
 * A first module's name `create-package` takes: one `laws module-folders` reads (`ModuleName`) whose data file
 * (`<Module>.data.ts`, which the shell writes) also fits one file name.
 */
const NewModuleName = ModuleName.check(
  S.makeFilter((module: string) => new TextEncoder().encode(`${module}.data.ts`).length <= nameBytes, {
    expected: `a name whose data file fits ${nameBytes} bytes`
  })
)

/** The flags that name a package's family, as a person writes them: `--family context --layer web`. */
const flagsOf: (target: PackageTarget) => string = PackageTarget.match({
  context: ({ layer }) => `--family context --layer ${layer}`,
  drivers: () => "--family drivers",
  foundation: ({ kind }) => `--family foundation --kind ${kind}`,
  tooling: () => "--family tooling",
  "ui-system": ({ layer }) => `--family ui-system --layer ${layer}`
})

/** A package with its first module. */
const withModule = (module: ModuleName): ((target: PackageTarget) => PackageTarget) =>
  PackageTarget.match({
    context: ({ context, layer }): PackageTarget => ContextPackage.make({ context, layer, module: O.some(module) }),
    drivers: (target): PackageTarget => target,
    foundation: (target): PackageTarget => target,
    tooling: (target): PackageTarget => target,
    "ui-system": ({ name, layer }): PackageTarget => UiSystemPackage.make({ name, layer, module: O.some(module) })
  })

/**
 * The package with its first module, or the sentence that refuses it: a package with module folders needs `--module`,
 * a name `laws module-folders` would refuse in `beep.modules` is refused here, and so is one too long to name the
 * module's data file (`<Module>.data.ts`, which the shell writes); any other package takes none.
 */
const placeModule =
  (module: O.Option<string>) =>
  (target: PackageTarget): Result.Result<PackageTarget, string> =>
    takesModules(target)
      ? O.match(module, {
          onNone: () =>
            Result.fail(
              `${flagsOf(target)} makes a package with module folders, so it needs --module: the folder name of its first module, named for what the person sees there (Notices, Items). Its package.json lists it in beep.modules and its first test sits in test/<Module>/`
            ),
          onSome: (name) =>
            !S.is(ModuleName)(name)
              ? Result.fail(
                  `--module "${name}" cannot name a module's folder, and laws module-folders would refuse it in beep.modules: write one name with no slash, dot or space, never values or internal (Notices, Items)`
                )
              : S.is(NewModuleName)(name)
                ? Result.succeed(withModule(name)(target))
                : Result.fail(
                    `--module "${name}" is too long for the module's first file: ${moduleDataPathOf(name)} needs a file name of at most ${nameBytes} bytes, so write a shorter name (Notices, Items)`
                  )
        })
      : O.match(module, {
          onNone: () => Result.succeed(target),
          onSome: (name) =>
            Result.fail(
              `${flagsOf(target)} takes no --module (${name}): only a package with module folders does, a context's web layer and a ui-system review package. Take --module off`
            )
        })

/**
 * The package a request names, or the sentence that refuses it: a name that cannot name a package, a family the
 * command makes none of, a layer or a kind missing, unknown to the family, or given to a family that takes none, and
 * a first module missing, given to a package with no module folders, one `laws module-folders` would refuse, or one too
 * long for its data file's name. Each
 * sentence says what to write instead.
 *
 * @category rules
 */
export const targetOf = (request: PackageRequest): Result.Result<PackageTarget, string> =>
  Result.flatMap(familyTargetOf(request), placeModule(request.module))

/**
 * A package's name: `@inventory/<context>-<layer>` for a context's layer and `@inventory/<name>` for a ui-system
 * package; `@beep/<name>` for a driver, a foundation library and a tool.
 *
 * @category rules
 */
export const packageNameOf: (target: PackageTarget) => string = PackageTarget.match({
  context: ({ context, layer }) => `@inventory/${context}-${layer}`,
  drivers: ({ name }) => `@beep/${name}`,
  foundation: ({ name }) => `@beep/${name}`,
  tooling: ({ name }) => `@beep/${name}`,
  "ui-system": ({ name }) => `@inventory/${name}`
})

/**
 * A package's folder, from the root.
 *
 * @category rules
 */
export const folderOf: (target: PackageTarget) => string = PackageTarget.match({
  context: ({ context, layer }) => `packages/${context}/${layer}`,
  drivers: ({ name }) => `packages/drivers/${name}`,
  foundation: ({ name, kind }) => `packages/foundation/${kind}/${name}`,
  tooling: ({ name }) => `packages/tooling/tool/${name}`,
  "ui-system": ({ name }) => `packages/foundation/ui-system/${name}`
})

/**
 * Where a package's code runs: `screens` for a context's web layer and every ui-system package, `browser` for a
 * foundation package of the kind `browser` (a DOM project with no Node types, the browser lint, and no screens), and
 * `node` for everything else.
 *
 * @category rules
 */
export const runsOf: (target: PackageTarget) => PackageRuns = PackageTarget.match({
  context: ({ layer }): PackageRuns => (layer === "web" ? "Screens" : "Node"),
  drivers: (): PackageRuns => "Node",
  foundation: ({ kind }): PackageRuns => (kind === "browser" ? "Browser" : "Node"),
  tooling: (): PackageRuns => "Node",
  "ui-system": (): PackageRuns => "Screens"
})

/**
 * Whether a package has screens, so the app's two stylesheet lists name it: `runsOf` says `Screens`.
 *
 * @category rules
 */
export const hasScreens = (target: PackageTarget): boolean => runsOf(target) === "Screens"

/**
 * A name's words as one word of a type's name, as `@beep/identity` spells an accessor: `stock-count` is
 * `StockCount`, `d1` is `D1`.
 *
 * @category rules
 */
export const pascal = (name: string): string =>
  A.join(
    A.map(Str.split("-")(name), (word) => `${Str.toUpperCase(Str.slice(0, 1)(word))}${Str.slice(1)(word)}`),
    ""
  )

/**
 * The name the package's identity composer is exported under: `$PricingDomainId`, `$StripeId`.
 *
 * @category rules
 */
export const composerOf: (target: PackageTarget) => string = PackageTarget.match({
  context: ({ context, layer }) => `$${pascal(context)}${pascal(layer)}Id`,
  drivers: ({ name }) => `$${pascal(name)}Id`,
  foundation: ({ name }) => `$${pascal(name)}Id`,
  tooling: ({ name }) => `$${pascal(name)}Id`,
  "ui-system": ({ name }) => `$${pascal(name)}Id`
})

/**
 * The identifier the composer makes for a name inside the package: `@beep/inventory/pricing/domain/<name>` for the
 * product's packages (the vendored `@beep/identity` roots everything under `@beep`), `@beep/stripe/<name>` for the
 * rest.
 *
 * @category rules
 */
export const identifierRootOf: (target: PackageTarget) => string = PackageTarget.match({
  context: ({ context, layer }) => `@beep/inventory/${context}/${layer}`,
  drivers: ({ name }) => `@beep/${name}`,
  foundation: ({ name }) => `@beep/${name}`,
  tooling: ({ name }) => `@beep/${name}`,
  "ui-system": ({ name }) => `@beep/inventory/${name}`
})

/**
 * How many folders down from the root a package sits: `packages/pricing/domain` is 3.
 *
 * @category rules
 */
export const depthOf = (folder: string): number => Str.split("/")(folder).length

/**
 * The path from a folder to a file of the repository, both from the root: from `packages/pricing/web` to
 * `packages/foundation/ui-system/ui/src/theme.css` is `../../foundation/ui-system/ui/src/theme.css`.
 *
 * @category rules
 */
export const pathFrom =
  (folder: string) =>
  (file: string): string => {
    const from = Str.split("/")(folder)
    const to = Str.split("/")(file)
    const shared = A.reduce(A.zip(from, to), { count: 0, open: true }, (state, [a, b]) =>
      state.open && a === b ? { count: state.count + 1, open: true } : { count: state.count, open: false }
    ).count
    return A.join(A.appendAll(A.replicate("..", from.length - shared), A.drop(to, shared)), "/")
  }

/**
 * The root `package.json` with a `workspaces` pattern added for a package's folder when none covers it, and the
 * pattern added: the folder's parent with `/*`. A file whose list cannot be found is left as it is, with none.
 *
 * @category rules
 */
export const withWorkspace =
  (folder: string) =>
  (text: string): { readonly text: string; readonly added: O.Option<string> } => {
    const block = arrayOf("workspaces")(text)
    return O.match(block, {
      onNone: () => ({ text, added: O.none<string>() }),
      onSome: (found) => {
        const patterns = A.map(stringsIn(found)(text), (entry) => entry.value)
        if (A.some(patterns, (pattern) => fits(pattern)(folder))) return { text, added: O.none<string>() }
        const pattern = `${A.join(A.dropRight(Str.split("/")(folder), 1), "/")}/*`
        const items = A.map(A.append(patterns, pattern), (value) => `"${value}"`)
        return {
          text: `${Str.slice(0, found.start)(text)}${renderArray(found)(items)}${Str.slice(found.end)(text)}`,
          added: O.some(pattern)
        }
      }
    })
  }

/**
 * `.fallowrc.jsonc` with paths added to `typeAware.projects`, each before the first one that sorts after it, so a
 * list kept in order stays in order. The comments around the list stay; a path already there is not added twice.
 *
 * @category rules
 */
export const withFallowProjects =
  (paths: ReadonlyArray<string>) =>
  (text: string): { readonly text: string; readonly added: ReadonlyArray<string> } =>
    O.match(arrayOf("projects")(text), {
      onNone: () => ({ text, added: A.empty<string>() }),
      onSome: (found) => {
        const written = A.map(stringsIn(found)(text), (entry) => entry.value)
        const added = A.filter(paths, (path) => !A.contains(written, path))
        const placed = A.reduce(added, written, (list, path) => {
          const [before, after] = A.span(list, (entry) => Order.String(entry, path) <= 0)
          return A.appendAll(A.append(before, path), after)
        })
        if (A.isReadonlyArrayEmpty(added)) return { text, added }
        const items = A.map(placed, (value) => `"${value}"`)
        return {
          text: `${Str.slice(0, found.start)(text)}${renderArray(found)(items)}${Str.slice(found.end)(text)}`,
          added
        }
      }
    })

/**
 * `vite.config.ts` with a package added to `screenPackages`, last, as the entries there are written. None when the
 * block is not there or already names the package.
 *
 * @category rules
 */
export const withScreenPackage =
  (entry: { readonly name: string; readonly folder: string }) =>
  (text: string): O.Option<string> =>
    O.flatMap(O.fromNullishOr(/const screenPackages = \{([\s\S]*?)\n\}/.exec(text)), (match) => {
      if (Str.includes(`"${entry.name}":`)(match[0])) return O.none()
      const close = match.index + match[0].length - 1
      const body = Str.trimEnd(Str.slice(0, close - 1)(text))
      const line = `  "${entry.name}": fileURLToPath(new URL("${pathFrom("apps/inventory")(entry.folder)}", import.meta.url))`
      const opened = Str.endsWith("{")(body)
      return O.some(`${body}${opened ? "" : ","}\n${line}\n${Str.slice(close)(text)}`)
    })

/**
 * The app's stylesheet with an `@source` line for a package's `src`, after the last line that names a package's.
 * None when it already has the line.
 *
 * @category rules
 */
export const withSource =
  (folder: string) =>
  (text: string): O.Option<string> => {
    const line = `@source "${pathFrom("apps/inventory/src/web")(`${folder}/src`)}";`
    const lines = Str.split("\n")(text)
    if (A.contains(lines, line)) return O.none()
    const last = A.findLastIndex(lines, (each) => Str.startsWith("@source ")(each))
    return O.some(
      A.join(
        O.match(last, {
          onNone: () => A.append(lines, line),
          onSome: (index) => A.appendAll(A.append(A.take(lines, index + 1), line), A.drop(lines, index + 1))
        }),
        "\n"
      )
    )
  }

const files = (count: number) => `${count} ${count === 1 ? "file" : "files"}`

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const createPackageSentence: (finding: CreatePackageFinding) => Line = CreatePackageFinding.match({
  Planned: ({ name, folder, dryRun }) =>
    out(`create-package  ${name} at ${folder}${dryRun ? " (dry run: nothing is written)" : ""}`),
  File: ({ path, dryRun }) => out(`  ${dryRun ? "would write" : "wrote"}  ${path}`),
  Edit: ({ file, what, dryRun }) => out(`  ${dryRun ? "would edit" : "edited"}  ${file}: ${what}`),
  Then: ({ text }) => out(`  then  ${text}`),
  Formatted: ({ files: count }) => out(`  formatted  ${files(count)}, as \`bun run format\` would`),
  FormatFailed: ({ output }) =>
    err(
      `create-package FAIL  the formatter did not finish on the new files: run \`bun run format\`. It said:\n${output}`
    ),
  Synced: ({ finding }) => syncSentence(finding),
  Installed: () => out("  installed  bun install ran: the workspace is linked and bun.lock names it"),
  InstallFailed: ({ output }) =>
    err(
      `create-package FAIL  bun install did not finish, so the package is not linked and bun.lock does not name it: run \`bun install\`. bun said:\n${output}`
    ),
  Next: ({ text }) => out(`  next  ${text}`)
})
