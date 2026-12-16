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

const relativePath = (path: string): boolean =>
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
  return `${Str.slice(0, at)(input.text)}${last !== undefined ? `,${gap}` : spaced !== null ? gap : ""}${A.join(input.items, `,${gap}`)}${Str.slice(at)(input.text)}`
}

const fields = (object: Ts.ObjectLiteralExpression): ReadonlyArray<Ts.PropertyAssignment> =>
  A.filter(object.properties, Ts.isPropertyAssignment)

const fieldName = (property: Ts.PropertyAssignment): string =>
  Ts.isStringLiteral(property.name) ? property.name.text : ""

const duplicateKeys = (object: Ts.ObjectLiteralExpression): boolean => {
  const names = A.map(fields(object), fieldName)
  return A.length(A.dedupe(names)) !== A.length(names)
}

const writeManifest = (input: {
  readonly text: string
  readonly entries: ReadonlyArray<ExportEntry>
  readonly module: O.Option<string>
}): O.Option<string> => {
  const document = Ts.parseJsonText("package.json", input.text)
  const statement = document.statements[0]
  if (
    statement === undefined ||
    !Ts.isExpressionStatement(statement) ||
    !Ts.isObjectLiteralExpression(statement.expression)
  )
    return O.none()
  const root = statement.expression
  const exported = O.getOrUndefined(
    A.findFirst(fields(root), (property) => fieldName(property) === "exports")
  )?.initializer
  const beep = O.getOrUndefined(A.findFirst(fields(root), (property) => fieldName(property) === "beep"))?.initializer
  if (
    exported === undefined ||
    !Ts.isObjectLiteralExpression(exported) ||
    duplicateKeys(root) ||
    duplicateKeys(exported)
  )
    return O.none()
  const rendered = O.all(
    A.map(input.entries, ([key, value]) =>
      O.map(O.all([encodeValue(key), encodeValue(value)]), ([name, target]) => `${name}: ${target}`)
    )
  )
  if (O.isNone(rendered)) return O.none()
  const exports = rendered.value
  if (O.isNone(input.module)) return O.some(appendJson({ document, text: input.text, node: exported, items: exports }))
  if (beep === undefined || !Ts.isObjectLiteralExpression(beep) || duplicateKeys(beep)) return O.none()
  const modules = O.getOrUndefined(
    A.findFirst(fields(beep), (property) => fieldName(property) === "modules")
  )?.initializer
  const module = encodeValue(input.module.value)
  if (O.isNone(module)) return O.none()
  if (modules !== undefined && !Ts.isArrayLiteralExpression(modules)) return O.none()
  const appendModule = (text: string): string =>
    modules !== undefined
      ? appendJson({ document, text, node: modules, items: [module.value] })
      : appendJson({ document, text, node: beep, items: [`"modules": [${module.value}]`] })
  return O.some(
    beep.end < exported.end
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
  if (O.isSome(R.get(exports, key))) return { error: `Export key ${key} already has a different target or a denial` }
  const winning = matchingExport({ exports, subpath })
  if (O.isSome(winning)) return { error: `Export ${winning.value.key} already controls ${subpath}` }
  const widened = { ...exports, [key]: target }
  const denials = A.dedupe(A.map(missingInternalDenials({ exports: widened, files }), (entry) => entry.key))
  const conflict = A.findFirst(denials, (denial) => O.isSome(R.get(exports, denial)))
  if (O.isSome(conflict)) return { error: `Export ${conflict.value} must deny access to an internal folder` }
  return {
    exports: { ...widened, ...R.fromEntries(A.map(denials, (denial) => [denial, null] as const)) },
    entries: [[key, target], ...A.map(denials, (denial) => [denial, null] as const)]
  }
}

/**
 * Returns the direct import specifier, updated manifest text and any other paths opened by the change.
 * Include the prospective source in the full package-relative file list. For new UI patterns, supply concrete
 * imports from other workspaces that may use the package and kind.
 *
 * @category converting
 */
export const planPublicModule = (input: {
  readonly directory: string
  readonly manifest: string
  readonly source: string
  readonly files: ReadonlyArray<string>
  readonly consumers: ReadonlyArray<string>
}): PublicModulePlan => {
  const { directory, source, files, consumers } = input
  if (!relativePath(directory) || !publicSource(source) || !A.contains(files, source))
    return { error: `${source} must be a TypeScript module under src/ outside internal/ and index files` }
  if (A.contains(files, "vendor.json") || isVendoredUi(`${directory}/${source}`))
    return { error: `The vendored source ${source} follows its upstream export registry` }

  const decoded = readJson(input.manifest)
  if (O.isNone(decoded) || !P.isObject(decoded.value)) return { error: "The manifest must be a JSON object" }
  const { name, exports, beep } = decoded.value
  if (
    !P.isString(name) ||
    !/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/.test(name) ||
    !P.isObject(exports) ||
    !P.isObject(beep)
  )
    return { error: "The manifest needs a package name, a subpath export map and beep metadata" }
  if (R.some(exports, (_, key) => key !== "." && !Str.startsWith("./")(key)))
    return { error: "The manifest needs an export map keyed by package subpaths" }
  const decodedManifest = S.decodeOption(Manifest)(decoded.value)
  if (O.isNone(decodedManifest) || Result.isFailure(kindOf({ dir: directory, manifest: decodedManifest.value })))
    return { error: `The ${name} manifest needs a recognized family and layer` }
  const opened = declaredPlace({ dir: directory, beep: decodedManifest.value.beep })
  const layer = layerOf(opened)
  if (O.isNone(layer) || layer.value === "app" || layer.value === "ontology" || layer.value === "tool")
    return { error: `${name} needs an owned library layer to publish ${source}` }
  const ui = uiPackageOf(opened)
  const patterned = O.isSome(ui) || layer.value === "domain" || layer.value === "contract"
  const kind = endingOf(source)
  const wrongExtension = O.exists(
    registeredKind(source),
    (registered) => !Str.endsWith(`.${registered.extension}`)(source)
  )
  if (
    wrongExtension ||
    !Placement.guards.Held(place({ file: `${directory}/${source}`, layer: layer.value, ui: O.isSome(ui) }))
  )
    return { error: `${source} has an unsupported kind in the ${layer.value} layer` }

  const paths = HashSet.fromIterable(A.map(A.append(files, "package.json"), (file) => `./${file}`))
  const dead = A.findFirst(
    R.toEntries(exports),
    ([key, value]) => !Str.includes("*")(key) && A.some(targetsOf(value), (target) => !HashSet.has(paths, target))
  )
  if (O.isSome(dead)) return { error: `Stale export key ${dead.value[0]} names a missing file` }
  const ways = A.dedupe(A.map(waysInto({ exports, within: source }), (way) => way.subpath))
  if (A.length(ways) > 1) return { error: `${source} has ambiguous aliases ${A.join(ways, ", ")}` }
  const existing = ways[0]
  const acceptedKind = O.filter(kind, (ending) => A.contains(openedIn({ dir: directory, layer: layer.value }), ending))
  if (patterned && O.isNone(acceptedKind))
    return { error: `The ${layer.value} layer cannot open the kind of ${source}` }
  const [key, target] =
    patterned && O.isSome(acceptedKind) ? patternKey(acceptedKind.value) : ([exactKey(source), `./${source}`] as const)
  const subpath = existing ?? (patterned ? concreteKey(source) : key)
  const winner = matchingExport({ exports, subpath })
  if (
    existing !== undefined &&
    O.exists(
      winner,
      (entry) => Str.includes("*")(entry.key) && (!patterned || entry.key !== key || entry.value !== target)
    )
  )
    return { error: `The export for ${subpath} uses a pattern outside the family's kind rules` }
  if (/(?:^|\/)index(?:\.|$)/.test(subpath)) return { error: `The export path ${subpath} is reserved for index files` }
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
  if (fileCollision) return { error: `Removing the kind suffix of ${source} would create an ambiguous alias ${key}` }

  const planned =
    existing === undefined ? planEntries({ exports, files, key, target, subpath }) : { exports, entries: [] }
  if ("error" in planned) return planned
  if (!reaches({ exports: planned.exports, subpath, file: source }))
    return { error: `${subpath} does not resolve to ${source}` }
  const undenied = missingInternalDenials({ exports: planned.exports, files })
  if (A.isReadonlyArrayNonEmpty(undenied)) return { error: `The export map needs the nested denial ${undenied[0].key}` }
  const internal = A.findFirst(
    files,
    (file) => isInternalPath(file) && A.isReadonlyArrayNonEmpty(waysInto({ exports: planned.exports, within: file }))
  )
  if (O.isSome(internal)) return { error: `The export map opens internal file ${internal.value}` }

  const newlyOpened =
    existing === undefined && patterned
      ? A.filter(
          files,
          (file) =>
            O.isSome(captureOf({ pattern: target, text: `./${file}` })) &&
            reaches({ exports: planned.exports, subpath: concreteKey(file), file }) &&
            !reaches({ exports, subpath: concreteKey(file), file })
        )
      : []
  const blocked = A.findFirst(newlyOpened, (file) => O.isSome(matchingExport({ exports, subpath: concreteKey(file) })))
  if (O.isSome(blocked))
    return { error: `The new pattern would override an existing export or denial for ${blocked.value}` }
  const invalid = A.findFirst(
    newlyOpened,
    (file) =>
      !publicSource(file) ||
      isVendoredUi(`${directory}/${file}`) ||
      A.isReadonlyArrayNonEmpty(waysInto({ exports, within: file }))
  )
  if (O.isSome(invalid))
    return { error: `The new pattern would open an unsupported path or a second alias for ${invalid.value}` }
  if (
    O.isSome(ui) &&
    existing === undefined &&
    !A.some(newlyOpened, (file) => A.contains(consumers, `${name}${Str.slice(1)(concreteKey(file))}`))
  )
    return { error: `A new UI pattern ${key} needs a concrete import of that kind from another workspace` }

  const segments = Str.split("/")(source)
  const folder = segments[1] ?? ""
  const usesFolders = O.exists(ui, hasModuleFolders) && A.length(segments) > 2 && folder !== "values"
  const modules = beep["modules"]
  if (
    usesFolders &&
    (!isModuleName(folder) || (modules !== undefined && (!A.isArray(modules) || !A.every(modules, isModuleName))))
  )
    return { error: `Invalid module folder or beep.modules for ${source}` }
  const module = usesFolders && !(A.isArray(modules) && A.contains(modules, folder)) ? O.some(folder) : O.none()
  const manifest = writeManifest({ text: input.manifest, entries: planned.entries, module })
  if (O.isNone(manifest)) return { error: "The manifest has an ambiguous export map or module list" }
  return {
    manifest: manifest.value,
    specifier: `${name}${Str.slice(1)(subpath)}`,
    extras: A.sort(A.dedupe(A.filter(newlyOpened, (file) => file !== source)), Str.Order)
  }
}
