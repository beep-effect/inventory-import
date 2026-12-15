/**
 * The pure rules of `map validate`: the files a store may hold, which names are raw capture files, and the rows of
 * the tables DuckDB reads.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { ComponentsReport } from "./Components.schema.ts"
import type { ShapesReport } from "./Shapes.schema.ts"
import type { StateGraph } from "./StateGraph.schema.ts"
import type { OpenApiDocument, StorePart } from "./Store.schema.ts"
import { ComponentRow, OperationRow, RawKind, ShapeRow, StateRow, StoreFinding, TransitionRow } from "./Store.schema.ts"
import { $I } from "./internal/identity.ts"

const lower = Str.toLowerCase
const baseName = (path: string) => A.lastNonEmpty(A.prepend(Str.split(path, "/"), ""))
const segments = (path: string) => A.filter(Str.split(path, "/"), Str.isNonEmpty)

const videos = [".webm", ".mp4", ".mkv", ".mov", ".avi", ".m4v"]
const screenshots = [".png", ".jpg", ".jpeg", ".webp", ".bmp"]
const sessionNames = /^(?:storage[-_]?state|session|cookies?)\.(?:json|txt)$/
const profileFiles = HashSet.make<ReadonlyArray<string>>(
  "Local State",
  "DevToolsActivePort",
  "Login Data",
  "Cookies",
  "Web Data"
)

/** A file's path, its name, and its name in lowercase, as the raw rules read them. */
interface RawName {
  readonly path: string
  readonly name: string
  readonly lowered: string
}

const endsWithAny =
  (ends: ReadonlyArray<string>) =>
  ({ lowered }: RawName): boolean =>
    A.some(ends, (end) => Str.endsWith(lowered, end))

// Tried in order: the first rule that matches names the kind.
const rawRules: ReadonlyArray<{ readonly kind: RawKind; readonly matches: (file: RawName) => boolean }> = [
  { kind: RawKind.Enum.Har, matches: endsWithAny([".har", ".har.json"]) },
  {
    kind: RawKind.Enum.Trace,
    matches: (file) => file.lowered === "trace.zip" || endsWithAny([".trace.zip", ".trace"])(file)
  },
  { kind: RawKind.Enum.Video, matches: endsWithAny(videos) },
  { kind: RawKind.Enum.Screenshot, matches: endsWithAny(screenshots) },
  { kind: RawKind.Enum.Clip, matches: endsWithAny([".gif"]) },
  {
    kind: RawKind.Enum.SessionFile,
    matches: (file) => sessionNames.test(file.lowered) || endsWithAny([".session"])(file)
  },
  {
    kind: RawKind.Enum.BrowserProfile,
    matches: ({ path, name }) => HashSet.has(profileFiles, name) || A.contains(segments(path), "Default")
  }
]

/**
 * The kind of raw capture file a path names, by its file name, or none for any other file
 *
 * **Details**
 *
 * A HAR ends `.har` or `.har.json`; a trace is a Playwright `trace.zip`, a `.trace.zip` or a `.trace`; a video is a
 * `.webm`, `.mp4`, `.mkv`, `.mov`, `.avi` or `.m4v`; a screenshot a `.png`, `.jpg`, `.jpeg`, `.webp` or `.bmp`; a clip
 * a `.gif` (what `map clip` writes); a session file a saved storage state or cookie jar (`storage-state.json`,
 * `session.json`, `cookies.txt`) or a `.session`; and a browser profile any of Chrome's profile files (`Local State`,
 * `DevToolsActivePort`, `Login Data`, `Cookies`, `Web Data`) or anything in a `Default` folder.
 *
 * @category getters
 */
export const rawKindOf = (path: string): O.Option<RawKind> => {
  const name = baseName(path)
  const seen: RawName = { path, name, lowered: lower(name) }
  return A.findFirst(rawRules, (rule) => rule.matches(seen)).pipe(O.map(({ kind }) => kind))
}

/**
 * True when a path lies in a fixture folder: any folder on its way named `fixtures`
 *
 * @category predicates
 */
export const inFixtureFolder = (path: string): boolean => A.contains(A.dropRight(segments(path), 1), "fixtures")

/**
 * The raw kinds the repository's tracked files are checked for: images are left out, since the repository carries
 * its own icons and the screenshots of its documentation
 *
 * @category constants
 */
export const trackedRawKinds = HashSet.make<ReadonlyArray<RawKind>>(
  RawKind.Enum.Har,
  RawKind.Enum.Trace,
  RawKind.Enum.Video,
  RawKind.Enum.SessionFile,
  RawKind.Enum.BrowserProfile
)

/**
 * Every tracked file outside a fixture folder that names a HAR, trace, video, session file or browser profile
 *
 * @category constructors
 */
export const trackedFindings = (tracked: ReadonlyArray<string>): ReadonlyArray<StoreFinding> =>
  A.flatMap(tracked, (file) =>
    inFixtureFolder(file)
      ? []
      : rawKindOf(file).pipe(
          O.filter((kind) => HashSet.has(trackedRawKinds, kind)),
          O.match({
            onNone: () => [],
            onSome: (kind) => [StoreFinding.cases.RawFile.make({ file, kind, place: "Repository" })]
          })
        )
  )

/**
 * The names of the five tables, each a JSON array `map validate` writes to the store's `tables` folder
 *
 * @category constants
 */
export const tableNames = ["states", "transitions", "components", "operations", "shapes"] as const

const tableFiles = HashSet.fromIterable(A.map(tableNames, (table) => `tables/${table}.json`))

// Tried in order on a file at the store's top: the first rule that matches names the part.
const partRules: ReadonlyArray<{ readonly part: StorePart; readonly matches: (file: string) => boolean }> = [
  { part: "StateGraph", matches: (file) => file === "states.json" || Str.endsWith(file, ".states.json") },
  { part: "Components", matches: (file) => /^components-[\w-]+\.json$/.test(file) },
  { part: "Tokens", matches: (file) => /^tokens-[\w-]+\.json$/.test(file) },
  { part: "Shapes", matches: (file) => file === "shapes.json" },
  { part: "OpenApi", matches: (file) => file === "openapi.json" },
  { part: "Manifest", matches: (file) => file === "manifest.json" },
  { part: "JsonSchema", matches: (file) => /^\w+\.schema\.json$/.test(file) },
  { part: "SchemaModule", matches: (file) => /^\w+\.ts$/.test(file) }
]

/**
 * The part of the store a file is, by its path relative to the store, or none for a file no map command writes
 *
 * **Details**
 *
 * Every part but the tables sits at the store's top: `states.json` (or a `*.states.json` a walk named), each
 * `components-<run>.json` and `tokens-<run>.json`, `shapes.json`, each `<Name>.schema.json` and `<Name>.ts`,
 * `openapi.json` and `manifest.json`. The tables are the five files of `tables/`.
 *
 * @category getters
 */
export const storePartOf = (file: string): O.Option<StorePart> =>
  HashSet.has(tableFiles, file)
    ? O.some("Table")
    : Str.includes("/")(file) || Str.startsWith(file, ".")
      ? O.none()
      : A.findFirst(partRules, (rule) => rule.matches(file)).pipe(O.map(({ part }) => part))

const lockFile = /^\.(.+)\.lock$/
const stagingFile = /^\.(.+?)(?:\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?\.writing$/

/**
 * True for a file a map command keeps beside a part while it works on it, which is neither a part nor unknown
 *
 * **Details**
 *
 * A state graph's lock, `.<graph>.lock`, which `map state` keeps beside the graph for good; and a write cut off
 * before its rename: `.<file>.writing` beside a part or a table, and `.<graph>.<uuid>.writing` beside a graph. The
 * next write of the same part replaces the cut-off one, so a rerun goes on.
 *
 * @category predicates
 */
export const isWorkingFile = (file: string): boolean => {
  const name = baseName(file)
  const folder = Str.slice(0, file.length - name.length)(file)
  const part = (base: string) => storePartOf(`${folder}${base}`)
  const named = (pattern: RegExp) => O.flatMap(O.fromNullishOr(pattern.exec(name)), ([, base]) => O.fromNullishOr(base))
  return (
    O.exists(named(lockFile), (base) => Str.isEmpty(folder) && O.contains(part(base), "StateGraph")) ||
    O.exists(named(stagingFile), (base) => O.isSome(part(base)))
  )
}

/**
 * True for the parts `map validate` writes itself, which it rebuilds instead of reading
 *
 * @category predicates
 */
export const isRebuilt = (part: StorePart): boolean => part === "Table" || part === "Manifest"

/**
 * The rows a state graph gives the `states` and `transitions` tables
 *
 * @category converting
 */
export const graphRows = (input: {
  readonly file: string
  readonly graph: StateGraph
}): { readonly states: ReadonlyArray<StateRow>; readonly transitions: ReadonlyArray<TransitionRow> } => ({
  states: A.map(input.graph.states, (state) =>
    StateRow.make({
      graph: input.file,
      id: state.id,
      route: state.route,
      overlayRole: O.map(state.overlay, (overlay) => overlay.role),
      overlayName: O.map(state.overlay, (overlay) => overlay.name),
      tabs: state.tabs,
      links: state.links,
      seenAt: state.seenAt
    })
  ),
  transitions: A.map(input.graph.transitions, (step) =>
    TransitionRow.make({ graph: input.file, fromState: step.from, toState: step.to, action: step.action })
  )
})

const VariantJson = S.fromJsonString(S.Record(S.String, S.String)).pipe(
  withStatics((codec) => ({ encodeOption: S.encodeOption(codec) }))
)

const variantText = (variant: { readonly [attribute: string]: string }): string =>
  O.getOrElse(
    VariantJson.encodeOption(
      R.fromEntries(
        A.sort(
          R.toEntries(variant),
          Order.mapInput(Order.String, ([key]: readonly [string, string]) => key)
        )
      )
    ),
    () => "{}"
  )

/**
 * The rows a components report gives the `components` table, one an entry
 *
 * @category converting
 */
export const componentRows = (input: {
  readonly file: string
  readonly report: ComponentsReport
}): ReadonlyArray<ComponentRow> =>
  A.map(input.report.entries, (entry) =>
    ComponentRow.make({
      report: input.file,
      component: entry.component,
      rule: entry.rule,
      variant: variantText(entry.variant),
      state: entry.state,
      route: entry.route,
      fiber: entry.fiber,
      shot: entry.shot.path,
      shotSha256: entry.shot.sha256
    })
  )

class Responses extends S.Opaque<Responses, { readonly brand: unique symbol }>()(
  S.Struct({
    responses: S.Record(S.String, S.Json).pipe(S.annotateKey({ description: "The operation's responses by status" }))
  }).pipe($I.annotate("Responses", { description: "The responses an OpenAPI operation lists" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(Responses)
}

const methods = HashSet.make<ReadonlyArray<string>>("get", "put", "post", "delete", "patch", "head", "options", "trace")

/**
 * The rows an OpenAPI document gives the `operations` table, one a path and method
 *
 * @category converting
 */
export const operationRows = (input: {
  readonly file: string
  readonly document: OpenApiDocument
}): ReadonlyArray<OperationRow> =>
  A.flatMap(R.toEntries(input.document.paths), ([path, operations]) =>
    A.flatMap(R.toEntries(operations), ([method, operation]) =>
      HashSet.has(methods, lower(method))
        ? [
            OperationRow.make({
              document: input.file,
              method: Str.toUpperCase(method),
              path,
              responses: O.match(Responses.decodeUnknownOption(operation), {
                onNone: () => [],
                onSome: ({ responses }) => A.sort(R.keys(responses), Order.String)
              })
            })
          ]
        : []
    )
  )

/**
 * The rows a shapes report gives the `shapes` table, each with its JSON Schema's text, or none for a shape whose
 * files the store does not hold
 *
 * @category converting
 */
export const shapeRows = (input: {
  readonly report: ShapesReport
  readonly jsonSchemaText: (file: string) => O.Option<string>
}): ReadonlyArray<ShapeRow> =>
  A.flatMap(input.report.shapes, (shape) => {
    const jsonSchema = baseName(shape.jsonSchema)
    return O.match(input.jsonSchemaText(jsonSchema), {
      onNone: () => [],
      onSome: (schema) => [
        ShapeRow.make({
          name: shape.name,
          operation: shape.operation,
          part: shape.part,
          samples: shape.samples,
          jsonSchema,
          effectSchema: baseName(shape.effectSchema),
          schema
        })
      ]
    })
  })

/**
 * The raw files a store's parts name: each state's snapshot and each component's screenshot, once each, by path
 *
 * @category getters
 */
export const rawReferences = (input: {
  readonly graphs: ReadonlyArray<{ readonly file: string; readonly graph: StateGraph }>
  readonly components: ReadonlyArray<{ readonly file: string; readonly report: ComponentsReport }>
}): ReadonlyArray<{ readonly file: string; readonly path: string; readonly sha256: string }> =>
  A.dedupeWith(
    [
      ...A.flatMap(input.graphs, ({ file, graph }) =>
        A.map(graph.states, (state) => ({ file, path: state.snapshot.path, sha256: state.snapshot.sha256 }))
      ),
      ...A.flatMap(input.components, ({ file, report }) =>
        A.map(report.entries, (entry) => ({ file, path: entry.shot.path, sha256: entry.shot.sha256 }))
      )
    ],
    (left, right) => left.path === right.path
  )
