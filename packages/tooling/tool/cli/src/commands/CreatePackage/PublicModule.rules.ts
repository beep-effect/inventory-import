/**
 * Plans the public path of a module against a workspace's manifest and the public-surface laws.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { ts as Ts } from "ts-morph"

import { UnknownValue } from "@beep/schema/Wire"

import { Manifest } from "../../Repo.schema.ts"
import { kindOf } from "../Laws/Boundaries.check.ts"
import type { Layer } from "../Laws/Kinds.schema.ts"
import { Placement, declaredPlace, endingOf, layerOf, patternKey, place, registeredKind } from "../Laws/Kinds.schema.ts"
import {
  captureOf,
  isInternalPath,
  matchingExport,
  missingInternalDenials,
  openedBy,
  targetsOf,
  waysInto
} from "../Laws/internal/internalsCode.ts"
import { hasModuleFolders, isModuleName } from "../Laws/internal/moduleFoldersCode.ts"
import { openedIn } from "../Laws/internal/patternKeysCode.ts"
import { isVendoredUi, uiPackageOf } from "../Laws/internal/uiPackages.ts"

type PublicModulePlan =
  | { readonly manifest: string; readonly specifier: string; readonly extras: ReadonlyArray<string> }
  | { readonly error: string }

type ExportMap = R.ReadonlyRecord<string, unknown>
type ExportEntry = readonly [string, string | null]

const readJson = UnknownValue.FromJson.decodeOption
const encodeValue = S.encodeOption(S.fromJsonString(S.Union([S.String, S.Null])))

/** Check the segments shared by workspace directories, source paths and concrete export keys.
 * @category predicates
 */
export const relativePath = (path: string): boolean =>
  A.every(
    Str.split("/")(path),
    (part) =>
      !Str.isEmpty(part) &&
      part !== "." &&
      part !== ".." &&
      !/[%\\*?#:\s\p{Cc}]/u.test(part) &&
      Str.toLowerCase(part) !== "node_modules"
  )

const publicSource = (path: string): boolean =>
  Str.startsWith("src/")(path) &&
  relativePath(path) &&
  /(?:^|\/)[^./]+(?:\.[^./]+)*(?<!\.d)\.tsx?$/.test(path) &&
  !/(?:^|\/)index(?:\.|$)/.test(path) &&
  !isInternalPath(path)

const codePath = (file: string): string => Str.replace(/\.tsx?$/, "")(Str.slice("src/".length)(file))

const exactKey = (file: string): string =>
  `./${O.match(endingOf(file), {
    onNone: () => codePath(file),
    onSome: (ending) => Str.slice(0, -ending.length - 1)(codePath(file))
  })}`

const concreteKey = (file: string): string => `./${codePath(file)}`

const reaches = (input: { readonly exports: ExportMap; readonly subpath: string; readonly file: string }): boolean =>
  O.exists(openedBy(input), (targets) => A.contains(targets, `./${input.file}`))

/** Appends JSON entries, preserving the original text including conditional key order. */
const appendJson = (input: {
  readonly text: string
  readonly document: Ts.JsonSourceFile
  readonly node: Ts.ObjectLiteralExpression | Ts.ArrayLiteralExpression
  readonly items: ReadonlyArray<string>
}): string => {
  if (A.isReadonlyArrayEmpty(input.items)) return input.text
  const children: ReadonlyArray<Ts.Node> = Ts.isObjectLiteralExpression(input.node)
    ? input.node.properties
    : input.node.elements
  const start = input.node.getStart(input.document)
  const last = O.getOrUndefined(A.last(children))
  const at = last?.end ?? start + 1
  const spaced = /\r?\n/.exec(Str.slice(start, input.node.end)(input.text))
  const first = children[0]
  const lineIndent = (offset: number): string =>
    /^[ \t]*/.exec(
      Str.slice(O.getOrElse(Str.lastIndexOf("\n")(Str.slice(0, offset)(input.text)), () => -1) + 1, offset)(input.text)
    )?.[0] ?? ""
  const indent = first !== undefined ? lineIndent(first.getStart(input.document)) : `${lineIndent(start)}  `
  const gap = spaced !== null ? `${spaced[0]}${indent}` : " "
  const prefix = O.match(A.last(children), { onNone: () => (spaced === null ? "" : gap), onSome: () => `,${gap}` })
  return `${Str.slice(0, at)(input.text)}${prefix}${A.join(input.items, `,${gap}`)}${Str.slice(at)(input.text)}`
}

const fields = (object: Ts.ObjectLiteralExpression): ReadonlyArray<Ts.PropertyAssignment> =>
  A.filter(object.properties, Ts.isPropertyAssignment)

const fieldName = (property: Ts.PropertyAssignment): string =>
  Ts.isStringLiteral(property.name) ? property.name.text : ""

const duplicateKeys = (object: Ts.ObjectLiteralExpression): boolean => {
  const names = A.map(fields(object), fieldName)
  return A.length(A.dedupe(names)) !== A.length(names)
}

const jsonRoot = (document: Ts.JsonSourceFile) => {
  const statement = document.statements[0]
  if (
    statement === undefined ||
    !Ts.isExpressionStatement(statement) ||
    !Ts.isObjectLiteralExpression(statement.expression)
  )
    return O.none()
  return O.some(statement.expression)
}

const objectField = (root: Ts.ObjectLiteralExpression) => (key: string) => {
  const value = O.getOrUndefined(A.findFirst(fields(root), (property) => fieldName(property) === key))?.initializer
  return value !== undefined && Ts.isObjectLiteralExpression(value) && !duplicateKeys(value) ? O.some(value) : O.none()
}

const moduleEdit = (input: {
  readonly root: Ts.ObjectLiteralExpression
  readonly name: string
  readonly document: Ts.JsonSourceFile
}) => {
  const { document } = input
  const field = objectField(input.root)("beep")
  if (O.isNone(field)) return O.none()
  const beep = field.value
  const modules = O.getOrUndefined(
    A.findFirst(fields(beep), (property) => fieldName(property) === "modules")
  )?.initializer
  const module = encodeValue(input.name)
  if (O.isNone(module)) return O.none()
  if (modules !== undefined && !Ts.isArrayLiteralExpression(modules)) return O.none()
  const appendModule = (text: string): string =>
    modules !== undefined
      ? appendJson({ document, text, node: modules, items: [module.value] })
      : appendJson({ document, text, node: beep, items: [`"modules": [${module.value}]`] })
  return O.some({ end: beep.end, appendModule })
}

const writeManifest = (input: {
  readonly text: string
  readonly entries: ReadonlyArray<ExportEntry>
  readonly module: O.Option<string>
}): O.Option<string> => {
  const document = Ts.parseJsonText("package.json", input.text)
  const root = O.filter(jsonRoot(document), (node) => !duplicateKeys(node))
  if (O.isNone(root)) return O.none()
  const field = objectField(root.value)("exports")
  if (O.isNone(field)) return O.none()
  const exported = field.value
  const rendered = O.all(
    A.map(input.entries, ([key, value]) =>
      O.map(O.all([encodeValue(key), encodeValue(value)]), ([name, target]) => `${name}: ${target}`)
    )
  )
  if (O.isNone(rendered)) return O.none()
  const exports = rendered.value
  if (O.isNone(input.module)) return O.some(appendJson({ document, text: input.text, node: exported, items: exports }))
  const edit = moduleEdit({ document, root: root.value, name: input.module.value })
  if (O.isNone(edit)) return O.none()
  const { appendModule, end } = edit.value
  return O.some(
    end < exported.end
      ? appendModule(appendJson({ document, text: input.text, node: exported, items: exports }))
      : appendJson({ document, text: appendModule(input.text), node: exported, items: exports })
  )
}

const planEntries = (input: {
  readonly exports: ExportMap
  readonly files: ReadonlyArray<string>
  readonly key: string
  readonly target: string
  readonly subpath: string
}): { readonly exports: ExportMap; readonly entries: ReadonlyArray<ExportEntry> } | { readonly error: string } => {
  const { exports, files, key, target, subpath } = input
  if (O.isSome(R.get(exports, key))) return invalidPlan(`Export key ${key} already has a different target or a denial`)
  const winning = matchingExport({ exports, subpath })
  if (O.isSome(winning)) return invalidPlan(`Export ${winning.value.key} already controls ${subpath}`)
  const widened = { ...exports, [key]: target }
  const denials = A.dedupe(A.map(missingInternalDenials({ exports: widened, files }), (entry) => entry.key))
  const conflict = A.findFirst(denials, (denial) => O.isSome(R.get(exports, denial)))
  if (O.isSome(conflict)) return invalidPlan(`Export ${conflict.value} must deny access to an internal folder`)
  return {
    exports: { ...widened, ...R.fromEntries(A.map(denials, (denial) => [denial, null] as const)) },
    entries: [[key, target], ...A.map(denials, (denial) => [denial, null] as const)]
  }
}

interface ModuleInput {
  readonly directory: string
  readonly manifest: string
  readonly source: string
  readonly files: ReadonlyArray<string>
  readonly consumers: ReadonlyArray<string>
}
const invalidPlan = (error: string): { readonly error: string } => ({ error })
const packageName = (name: unknown): name is string =>
  P.isString(name) && /^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/.test(name)

const surfaceOf = (input: ModuleInput) => {
  const decoded = readJson(input.manifest)
  if (O.isNone(decoded) || !P.isObject(decoded.value)) return invalidPlan("The manifest must be a JSON object")
  const { name, exports, beep } = decoded.value
  if (!packageName(name) || !P.isObject(exports) || !P.isObject(beep))
    return invalidPlan("The manifest needs a package name, a subpath export map and beep metadata")
  if (R.some(exports, (_, key) => key !== "." && !Str.startsWith("./")(key)))
    return invalidPlan("The manifest needs an export map keyed by package subpaths")
  return { name, exports, beep, raw: decoded.value }
}

const familyOf = (input: {
  readonly directory: string
  readonly source: string
  readonly name: string
  readonly raw: Parameters<typeof Manifest.decodeOption>[0]
}) => {
  const { directory, source, name } = input
  const decodedManifest = Manifest.decodeOption(input.raw)
  if (O.isNone(decodedManifest) || Result.isFailure(kindOf({ dir: directory, manifest: decodedManifest.value })))
    return invalidPlan(`The ${name} manifest needs a recognized family and layer`)
  const opened = declaredPlace({ dir: directory, beep: decodedManifest.value.beep })
  const layer = layerOf(opened)
  if (O.isNone(layer) || layer.value === "app" || layer.value === "ontology" || layer.value === "tool")
    return invalidPlan(`${name} needs an owned library layer to publish ${source}`)
  return { opened, layer: layer.value }
}

const routeOf = (input: ModuleInput & { readonly opened: ReturnType<typeof declaredPlace>; readonly layer: Layer }) => {
  const { opened, layer, directory, source } = input
  const ui = uiPackageOf(opened)
  const patterned = O.isSome(ui) || layer === "domain" || layer === "contract"

  const wrongExtension = O.exists(
    registeredKind(source),
    (registered) => !Str.endsWith(`.${registered.extension}`)(source)
  )
  if (
    wrongExtension ||
    !Placement.guards.Held(place({ file: `${directory}/${source}`, layer: layer, ui: O.isSome(ui) }))
  )
    return invalidPlan(`${source} has an unsupported kind in the ${layer} layer`)

  return { ui, patterned }
}

const currentPath = (input: ModuleInput & { readonly exports: ExportMap }) => {
  const { exports, files, source } = input
  const paths = HashSet.fromIterable(A.map(A.append(files, "package.json"), (file) => `./${file}`))
  const dead = A.findFirst(
    R.toEntries(exports),
    ([key, value]) => !Str.includes("*")(key) && A.some(targetsOf(value), (target) => !HashSet.has(paths, target))
  )
  if (O.isSome(dead)) return invalidPlan(`Stale export key ${dead.value[0]} names a missing file`)
  const ways = A.dedupe(A.map(waysInto({ exports, within: source }), (way) => way.subpath))
  if (A.length(ways) > 1) return invalidPlan(`${source} has ambiguous aliases ${A.join(ways, ", ")}`)
  const existing = ways[0]
  return { existing }
}

const exportOf = (
  input: ModuleInput & { readonly layer: Layer; readonly patterned: boolean; readonly existing: string | undefined }
) => {
  const { directory, source, layer, patterned, existing } = input
  const kind = endingOf(source)
  const acceptedKind = O.filter(kind, (ending) => A.contains(openedIn({ dir: directory, layer: layer }), ending))
  if (patterned && O.isNone(acceptedKind)) return invalidPlan(`The ${layer} layer cannot open the kind of ${source}`)
  const [key, target] =
    patterned && O.isSome(acceptedKind) ? patternKey(acceptedKind.value) : ([exactKey(source), `./${source}`] as const)
  const subpath = existing ?? (patterned ? concreteKey(source) : key)
  return { key, target, subpath }
}

interface Route extends ModuleInput {
  readonly exports: ExportMap
  readonly key: string
  readonly target: string
  readonly subpath: string
  readonly existing: string | undefined
  readonly patterned: boolean
}

const wrongPattern = (route: Route) => {
  const { exports, subpath, existing, patterned, key, target } = route
  const winner = matchingExport({ exports, subpath })
  if (
    existing !== undefined &&
    O.exists(
      winner,
      (entry) => Str.includes("*")(entry.key) && (!patterned || entry.key !== key || entry.value !== target)
    )
  )
    return invalidPlan(`The export for ${subpath} uses a pattern outside the family's kind rules`)
  if (/(?:^|\/)index(?:\.|$)/.test(subpath))
    return invalidPlan(`The export path ${subpath} is reserved for index files`)
  return undefined
}

const entriesOf = (route: Route) => {
  const { exports, files, source, existing, patterned, key, target, subpath } = route
  const wrong = wrongPattern(route)
  if (wrong !== undefined) return wrong
  const fileCollision =
    existing === undefined &&
    !patterned &&
    A.some(
      files,
      (file) =>
        file !== source &&
        publicSource(file) &&
        exactKey(file) === key &&
        A.isReadonlyArrayEmpty(waysInto({ exports, within: file }))
    )
  if (fileCollision) return invalidPlan(`Removing the kind suffix of ${source} would create an ambiguous alias ${key}`)

  return existing === undefined ? planEntries({ exports, files, key, target, subpath }) : { exports, entries: [] }
}

const checkPrivacy = (route: Route & { readonly planned: { readonly exports: ExportMap } }) => {
  const { subpath, source, files, planned } = route
  if (!reaches({ exports: planned.exports, subpath, file: source }))
    return invalidPlan(`${subpath} does not resolve to ${source}`)
  const undenied = missingInternalDenials({ exports: planned.exports, files })
  if (A.isReadonlyArrayNonEmpty(undenied))
    return invalidPlan(`The export map needs the nested denial ${undenied[0].key}`)
  const internal = A.findFirst(
    files,
    (file) => isInternalPath(file) && A.isReadonlyArrayNonEmpty(waysInto({ exports: planned.exports, within: file }))
  )
  if (O.isSome(internal)) return invalidPlan(`The export map opens internal file ${internal.value}`)

  return undefined
}

const openedFiles = (route: Route & { readonly planned: { readonly exports: ExportMap } }) => {
  const { planned, existing, patterned, files, exports, target } = route
  return existing === undefined && patterned
    ? A.filter(
        files,
        (file) =>
          O.isSome(captureOf({ pattern: target, text: `./${file}` })) &&
          reaches({ exports: planned.exports, subpath: concreteKey(file), file }) &&
          !reaches({ exports, subpath: concreteKey(file), file })
      )
    : []
}

const exposureOf = (
  route: Route & {
    readonly planned: { readonly exports: ExportMap }
    readonly ui: ReturnType<typeof uiPackageOf>
    readonly name: string
  }
) => {
  const { existing, exports, directory, ui, key, name, consumers } = route
  const newlyOpened = openedFiles(route)
  const blocked = A.findFirst(newlyOpened, (file) => O.isSome(matchingExport({ exports, subpath: concreteKey(file) })))
  if (O.isSome(blocked))
    return invalidPlan(`The new pattern would override an existing export or denial for ${blocked.value}`)
  const invalid = A.findFirst(
    newlyOpened,
    (file) =>
      !publicSource(file) ||
      isVendoredUi(`${directory}/${file}`) ||
      A.isReadonlyArrayNonEmpty(waysInto({ exports, within: file }))
  )
  if (O.isSome(invalid))
    return invalidPlan(`The new pattern would open an unsupported path or a second alias for ${invalid.value}`)
  if (
    O.isSome(ui) &&
    existing === undefined &&
    !A.some(newlyOpened, (file) => A.contains(consumers, `${name}${Str.slice(1)(concreteKey(file))}`))
  )
    return invalidPlan(`A new UI pattern ${key} needs a concrete import of that kind from another workspace`)

  return { newlyOpened }
}

const validModules = (modules: unknown) =>
  modules === undefined || (A.isArray(modules) && A.every(modules, isModuleName))

const moduleListed = (modules: unknown) => (folder: string) => A.isArray(modules) && A.contains(modules, folder)

const moduleFolder = (source: string) => {
  const segments = Str.split("/")(source)
  return A.length(segments) > 2 && segments[1] !== "values" ? segments[1] : undefined
}

const folderOf = (input: {
  readonly ui: ReturnType<typeof uiPackageOf>
  readonly source: string
  readonly beep: ExportMap
}) => {
  const { ui, source, beep } = input
  const folder = moduleFolder(source)
  const modules = beep["modules"]
  if (!O.exists(ui, hasModuleFolders) || folder === undefined) return { module: O.none<string>() }
  if (!isModuleName(folder) || !validModules(modules))
    return invalidPlan(`Invalid module folder or beep.modules for ${source}`)
  const module = !moduleListed(modules)(folder) ? O.some(folder) : O.none()
  return { module }
}

const prepare = (input: ModuleInput) => {
  const { directory, source, files } = input
  if (!relativePath(directory) || !publicSource(source) || !A.contains(files, source))
    return invalidPlan(`${source} must be a TypeScript module under src/ outside internal/ and index files`)
  if (A.contains(files, "vendor.json") || isVendoredUi(`${directory}/${source}`))
    return invalidPlan(`The vendored source ${source} follows its upstream export registry`)

  return surfaceOf(input)
}

const selectRoute = (
  input: ModuleInput & {
    readonly name: string
    readonly raw: Parameters<typeof Manifest.decodeOption>[0]
    readonly exports: ExportMap
  }
) => {
  const family = familyOf(input)
  if ("error" in family) return family
  const rule = routeOf({ ...input, ...family })
  if ("error" in rule) return rule
  const current = currentPath(input)
  if ("error" in current) return current
  const route = { ...input, ...family, ...rule, ...current }
  const path = exportOf(route)
  if ("error" in path) return path
  return { ...route, ...path }
}

const planExposure = (route: Route & { readonly name: string; readonly ui: ReturnType<typeof uiPackageOf> }) => {
  const planned = entriesOf(route)
  if ("error" in planned) return planned
  const privacy = checkPrivacy({ ...route, planned })
  if (privacy !== undefined) return privacy
  const exposure = exposureOf({ ...route, planned })
  if ("error" in exposure) return exposure
  return { planned, ...exposure }
}

/**
 * Returns the direct import specifier, updated manifest text and any other paths opened by the change.
 * Include the prospective source in the full package-relative file list. For new UI patterns, supply concrete
 * imports from other workspaces that may use the package and kind.
 *
 * @category converting
 */
export const planPublicModule = (input: ModuleInput): PublicModulePlan => {
  const surface = prepare(input)
  if ("error" in surface) return surface
  const route = selectRoute({ ...input, ...surface })
  if ("error" in route) return route
  const exposure = planExposure(route)
  if ("error" in exposure) return exposure
  const folder = folderOf({ ...route, beep: surface.beep })
  if ("error" in folder) return folder
  const { planned, newlyOpened } = exposure
  const { name, source, subpath } = route
  const { module } = folder
  const manifest = writeManifest({ text: input.manifest, entries: planned.entries, module })
  if (O.isNone(manifest)) return invalidPlan("The manifest has an ambiguous export map or module list")
  return {
    manifest: manifest.value,
    specifier: `${name}${Str.slice(1)(subpath)}`,
    extras: A.sort(A.dedupe(A.filter(newlyOpened, (file) => file !== source)), Str.Order)
  }
}
