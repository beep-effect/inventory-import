/**
 * The program of `map validate`: check each file of the store against its schema, look for raw capture files in the
 * store and in the repository, look for the target's secrets by value, then rebuild the tables and the capture
 * manifest.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { ComponentsReport } from "./Components.schema.ts"
import { MapStore } from "./MapStore.service.ts"
import { externalDirectory } from "./RawFolder.task.ts"
import { valueCheck } from "./Scrub.rules.ts"
import { SecretReader } from "./SecretReader.service.ts"
import { ShapesReport } from "./Shapes.schema.ts"
import { StateGraph } from "./StateGraph.schema.ts"
import {
  componentRows,
  graphRows,
  isRebuilt,
  isWorkingFile,
  operationRows,
  rawKindOf,
  rawReferences,
  shapeRows,
  storePartOf,
  trackedFindings
} from "./Store.rules.ts"
import {
  ComponentRow,
  OpenApiDocument,
  OperationRow,
  ShapeRow,
  StateRow,
  StoreError,
  StoreFinding,
  StorePart,
  StoreTables,
  StoreValidation,
  TransitionRow
} from "./Store.schema.ts"
import type { Target } from "./Target.schema.ts"
import { CaptureManifest } from "./Target.schema.ts"
import { DesignTokens } from "./Tokens.schema.ts"

const GraphJson = S.fromJsonString(StateGraph).pipe(withStatics((codec) => ({ decodeOption: S.decodeOption(codec) })))
const ComponentsJson = S.fromJsonString(ComponentsReport).pipe(
  withStatics((codec) => ({ decodeOption: S.decodeOption(codec) }))
)
const TokensJson = S.fromJsonString(DesignTokens).pipe(
  withStatics((codec) => ({ decodeOption: S.decodeOption(codec) }))
)
const ShapesJson = S.fromJsonString(ShapesReport).pipe(
  withStatics((codec) => ({ decodeOption: S.decodeOption(codec) }))
)
const OpenApiJson = S.fromJsonString(OpenApiDocument).pipe(
  withStatics((codec) => ({ decodeOption: S.decodeOption(codec) }))
)
const JsonSchemaJson = S.fromJsonString(S.JsonObject).pipe(
  withStatics((codec) => ({ decodeOption: S.decodeOption(codec) }))
)

const StatesJson = StateRow.pipe(
  S.Array,
  S.fromJsonString,
  withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) }))
)
const TransitionsJson = TransitionRow.pipe(
  S.Array,
  S.fromJsonString,
  withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) }))
)
const ComponentsTableJson = ComponentRow.pipe(
  S.Array,
  S.fromJsonString,
  withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) }))
)
const OperationsJson = OperationRow.pipe(
  S.Array,
  S.fromJsonString,
  withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) }))
)
const ShapesTableJson = ShapeRow.pipe(
  S.Array,
  S.fromJsonString,
  withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) }))
)

const ManifestJson = S.fromJsonString(CaptureManifest, { space: 2 }).pipe(
  withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) }))
)

const decodes = (input: { readonly part: StorePart; readonly text: string }): boolean =>
  StorePart.match(input.part, {
    StateGraph: () => O.isSome(GraphJson.decodeOption(input.text)),
    Components: () => O.isSome(ComponentsJson.decodeOption(input.text)),
    Tokens: () => O.isSome(TokensJson.decodeOption(input.text)),
    Shapes: () => O.isSome(ShapesJson.decodeOption(input.text)),
    JsonSchema: () => O.isSome(JsonSchemaJson.decodeOption(input.text)),
    SchemaModule: () => Str.isNonEmpty(Str.trim(input.text)),
    OpenApi: () => O.isSome(OpenApiJson.decodeOption(input.text)),
    Manifest: () => true,
    Table: () => true
  })

type Read = { readonly file: string; readonly part: StorePart; readonly text: string }

const decodedAs = <A>(input: {
  readonly read: ReadonlyArray<Read>
  readonly is: (part: StorePart) => boolean
  readonly decode: (text: string) => O.Option<A>
}): ReadonlyArray<{ readonly file: string; readonly value: A }> =>
  A.flatMap(input.read, ({ file, part, text }) =>
    input.is(part)
      ? input.decode(text).pipe(
          A.fromOption,
          A.map((value) => ({ file, value }))
        )
      : []
  )

/**
 * Validate the target's store and, when nothing is wrong with it, rebuild its tables and its capture manifest
 *
 * **Details**
 *
 * Every file of the store is one of the parts the map commands write, and decodes with that part's schema, or a file
 * a command keeps beside a part while it works (`isWorkingFile`), which is not read as a part. No raw capture file
 * (HAR, trace, video, screenshot, clip, session file, browser profile) sits in the store, no HAR, trace, video,
 * session file or browser profile among the repository's tracked files outside a fixture folder, and no raw file the
 * store names lies inside a repository. No value of the target's secrets appears in any file of the store, plain,
 * URL-encoded or base64 at any offset. Only then are the five tables and `manifest.json` written; the tables and
 * the manifest already there are rebuilt, never read.
 *
 * @category programs
 */
export const validateStore = Effect.fn("Map.validateStore")(function* (input: {
  readonly target: Target
  readonly targetDirectory: string
  readonly repository: string
}): Effect.fn.Return<StoreValidation, StoreError, MapStore | SecretReader | FileSystem.FileSystem | Path.Path> {
  const store = yield* MapStore
  const reader = yield* SecretReader
  const paths = yield* Path.Path
  const folder = yield* externalDirectory({
    raw: input.target.folders.map,
    targetDirectory: input.targetDirectory
  }).pipe(
    Effect.mapError(() => StoreError.make({ message: "The target's map folder must be outside every Git repository" }))
  )
  const files = yield* store.files(folder)
  const raw = A.flatMap(files, (file) =>
    O.match(rawKindOf(file), {
      onNone: () => [],
      onSome: (kind) => [StoreFinding.cases.RawFile.make({ file, kind, place: "Store" })]
    })
  )
  const unknown = A.flatMap(files, (file) =>
    O.isNone(rawKindOf(file)) && O.isNone(storePartOf(file)) && !isWorkingFile(file)
      ? [StoreFinding.cases.UnknownFile.make({ file })]
      : []
  )
  // A graph's lock and a write cut off are no part, but what they hold is looked through for secrets all the same.
  const working = yield* Effect.forEach(
    A.filter(files, (file) => O.isNone(rawKindOf(file)) && isWorkingFile(file)),
    (file) => Effect.map(store.read(paths.join(folder, file)), (text) => ({ file, text })),
    { concurrency: 4 }
  )
  const parts = A.flatMap(files, (file) =>
    O.match(storePartOf(file), {
      onNone: () => [],
      onSome: (part) => (O.isNone(rawKindOf(file)) && !isRebuilt(part) ? [{ file, part }] : [])
    })
  )
  const read = yield* Effect.forEach(
    parts,
    ({ file, part }) => Effect.map(store.read(paths.join(folder, file)), (text) => ({ file, part, text })),
    { concurrency: 4 }
  )
  const undecodable = A.flatMap(read, ({ file, part, text }) =>
    decodes({ part, text }) ? [] : [StoreFinding.cases.Undecodable.make({ file, part })]
  )
  const graphs = A.map(
    decodedAs({ read, is: StorePart.is.StateGraph, decode: GraphJson.decodeOption }),
    ({ file, value }) => ({ file, graph: value })
  )
  const components = A.map(
    decodedAs({ read, is: StorePart.is.Components, decode: ComponentsJson.decodeOption }),
    ({ file, value }) => ({ file, report: value })
  )
  const shapeReports = decodedAs({ read, is: StorePart.is.Shapes, decode: ShapesJson.decodeOption })
  const documents = decodedAs({ read, is: StorePart.is.OpenApi, decode: OpenApiJson.decodeOption })

  const secrets = yield* Effect.forEach(
    input.target.secrets,
    (reference) =>
      reader.read(reference).pipe(
        Effect.mapBoth({
          onSuccess: Redacted.value,
          onFailure: () => StoreError.make({ message: `Could not read the target's secret ${reference}` })
        })
      ),
    { concurrency: 1 }
  )
  const check = valueCheck(secrets)
  const leaked = A.flatMap([...read, ...working], ({ file, text }) => {
    const hit = check({ file, text })
    return hit === undefined
      ? []
      : [StoreFinding.cases.SecretValue.make({ file, offset: hit.offset, sha256: hit.sha256 })]
  })

  const tracked = yield* store.tracked(input.repository)
  const inRepository = trackedFindings(tracked)

  const references = rawReferences({ graphs, components })
  const misplaced = yield* Effect.filter(references, (reference) => store.inRepository(reference.path), {
    concurrency: 4
  })
  const badReferences = A.map(misplaced, ({ file, path }) =>
    StoreFinding.cases.RawReferenceInRepository.make({ file, path })
  )

  const texts = HashMap.fromIterable(A.map(read, ({ file, text }) => [file, text] as const))
  const fromGraphs = A.map(graphs, graphRows)
  const tables = StoreTables.make({
    states: A.flatMap(fromGraphs, (rows) => rows.states),
    transitions: A.flatMap(fromGraphs, (rows) => rows.transitions),
    components: A.flatMap(components, componentRows),
    operations: A.flatMap(documents, ({ file, value }) => operationRows({ file, document: value })),
    shapes: A.flatMap(shapeReports, ({ value }) =>
      shapeRows({ report: value, jsonSchemaText: (file) => texts.pipe(HashMap.get(file), O.map(Str.trim)) })
    )
  })
  const findings = [...raw, ...unknown, ...undecodable, ...leaked, ...inRepository, ...badReferences]
  const clean = A.isReadonlyArrayEmpty(findings)
  if (clean) {
    const unwritable = () => StoreError.make({ message: "Could not encode the store's tables" })
    yield* Effect.forEach(
      [
        ["states", StatesJson.encodeEffect(tables.states)],
        ["transitions", TransitionsJson.encodeEffect(tables.transitions)],
        ["components", ComponentsTableJson.encodeEffect(tables.components)],
        ["operations", OperationsJson.encodeEffect(tables.operations)],
        ["shapes", ShapesTableJson.encodeEffect(tables.shapes)]
      ] as const,
      ([table, encode]) =>
        encode.pipe(
          Effect.mapError(unwritable),
          Effect.flatMap((text) =>
            store.replace({ file: paths.join(folder, "tables", `${table}.json`), text: `${text}\n` })
          )
        ),
      { concurrency: 1, discard: true }
    )
    const manifest = yield* ManifestJson.encodeEffect(
      CaptureManifest.make({
        target: input.target.id,
        files: A.map(references, ({ path, sha256 }) => ({ path, sha256 }))
      })
    ).pipe(Effect.mapError(() => StoreError.make({ message: "Could not encode the capture manifest" })))
    yield* store.replace({ file: paths.join(folder, "manifest.json"), text: `${manifest}\n` })
  }
  return StoreValidation.make({
    target: input.target.id,
    store: folder,
    files: read.length,
    rows:
      tables.states.length +
      tables.transitions.length +
      tables.components.length +
      tables.operations.length +
      tables.shapes.length,
    raw: references.length,
    tracked: tracked.length,
    written: clean,
    findings
  })
})
