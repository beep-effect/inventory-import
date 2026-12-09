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
 * @category predicates
 */
export const rawKindOf = (path: string): O.Option<RawKind> => {
  const name = baseName(path)
  const lowered = lower(name)
  if (A.some([".har", ".har.json"], (end) => Str.endsWith(lowered, end))) return O.some(RawKind.Enum.Har)
  if (lowered === "trace.zip" || A.some([".trace.zip", ".trace"], (end) => Str.endsWith(lowered, end)))
    return O.some(RawKind.Enum.Trace)
  if (A.some(videos, (end) => Str.endsWith(lowered, end))) return O.some(RawKind.Enum.Video)
  if (A.some(screenshots, (end) => Str.endsWith(lowered, end))) return O.some(RawKind.Enum.Screenshot)
  if (Str.endsWith(lowered, ".gif")) return O.some(RawKind.Enum.Clip)
  if (sessionNames.test(lowered) || Str.endsWith(lowered, ".session")) return O.some(RawKind.Enum.SessionFile)
  if (HashSet.has(profileFiles, name) || A.contains(segments(path), "Default"))
    return O.some(RawKind.Enum.BrowserProfile)
  return O.none()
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
 * @category programs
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

/**
 * The part of the store a file is, by its path relative to the store, or none for a file no map command writes
 *
 * **Details**
 *
 * Every part but the tables sits at the store's top: `states.json` (or a `*.states.json` a walk named), each
 * `components-<run>.json` and `tokens-<run>.json`, `shapes.json`, each `<Name>.schema.json` and `<Name>.ts`,
 * `openapi.json` and `manifest.json`. The tables are the five files of `tables/`.
 *
 * @category predicates
 */
export const storePartOf = (file: string): O.Option<StorePart> => {
  if (HashSet.has(tableFiles, file)) return O.some("Table")
  if (Str.includes("/")(file) || Str.startsWith(file, ".")) return O.none()
  if (file === "states.json" || Str.endsWith(file, ".states.json")) return O.some("StateGraph")
  if (/^components-[\w-]+\.json$/.test(file)) return O.some("Components")
  if (/^tokens-[\w-]+\.json$/.test(file)) return O.some("Tokens")
  if (file === "shapes.json") return O.some("Shapes")
  if (file === "openapi.json") return O.some("OpenApi")
  if (file === "manifest.json") return O.some("Manifest")
  if (/^\w+\.schema\.json$/.test(file)) return O.some("JsonSchema")
  if (/^\w+\.ts$/.test(file)) return O.some("SchemaModule")
  return O.none()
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
 * @category programs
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
 * @category programs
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
 * @category programs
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
 * @category programs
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
 * @category programs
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
