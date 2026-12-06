/**
 * `map shapes` on a capture of this repository's own Inventory API: the Effect Schemas it writes decode every captured
 * body, and its OpenAPI document agrees with the app's own.
 *
 * **Details**
 *
 * The capture fixture is written by hand from the app's response schemas, with made-up values and no header that
 * carries a credential. The document fixture is the app's own, the one the server answers at `/api/v1/openapi.json`,
 * written by `bun run beep app api document` and then `bun run format`; a package of the tooling family may not import
 * the app, so the test reads that copy. When the app's contract changes the routes of the capture, run both commands
 * again.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as FileSystem from "effect/FileSystem"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { withStatics } from "@beep/schema/SchemaUtils"
import { JsonValue } from "@beep/schema/Wire"

import { printEffectSchema } from "../src/EffectSchema.rules.ts"
import { ShapeInference } from "../src/ShapeInference.service.ts"
import type { PrintedModule, ShapeInferenceFailed, ShapeRefused, ShapesReport } from "../src/Shapes.schema.ts"
import { HarExchange } from "../src/Shapes.schema.ts"
import { writeShapes } from "../src/Shapes.task.ts"
import { Target } from "../src/Target.schema.ts"

const fixtures = `${import.meta.dirname}/fixtures/shapes`
const isObject: (node: unknown) => node is S.JsonObject = S.is(S.JsonObject)
const harJson = S.fromJsonString(S.Struct({ log: S.Struct({ entries: S.Array(HarExchange) }) })).pipe(
  withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
)
const documentJson = S.fromJsonString(S.JsonObject).pipe(
  withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
)

// The printed declarations evaluated in order, with S as effect/Schema, as a decoder of JSON text.
const decoderOf =
  (module: PrintedModule) =>
  (text: string): boolean => {
    const body = A.join(
      A.map(module.declarations, ({ name, expression }) => `const ${name} = ${expression};`),
      "\n"
    )
    const decode: unknown = new Function("S", `${body}\nreturn S.decodeUnknownExit(S.fromJsonString(${module.root}));`)(
      S
    )
    const exit: unknown = typeof decode === "function" ? decode(text) : undefined
    return Exit.isExit(exit) && Exit.isSuccess(exit)
  }

const own =
  (node: unknown) =>
  (key: string): unknown =>
    isObject(node) ? node[key] : undefined
const list = (node: unknown): ReadonlyArray<unknown> => (S.is(S.Array(S.Unknown))(node) ? node : [])

// The alternatives an app schema allows: $ref resolved, anyOf and allOf members each taken as one.
const alternatives =
  (document: S.JsonObject) =>
  (node: unknown): ReadonlyArray<S.JsonObject> => {
    if (!isObject(node)) return []
    const ref = node.$ref
    if (P.isString(ref)) {
      const schemas = own(own(document)("components"))("schemas")
      return alternatives(document)(own(schemas)(Str.replace("#/components/schemas/", "")(ref)))
    }
    return [node, ...A.flatMap([...list(node.anyOf), ...list(node.allOf)], alternatives(document))]
  }

const typesOf = (nodes: ReadonlyArray<S.JsonObject>): HashSet.HashSet<string> =>
  HashSet.fromIterable(
    A.flatMap(nodes, (node) => [
      ...(P.isString(node.type) ? [node.type] : A.filter(list(node.type), P.isString)),
      ...(node.enum === undefined ? [] : ["string"])
    ])
  )

const keysOf = (nodes: ReadonlyArray<S.JsonObject>): ReadonlyArray<string> =>
  A.dedupe(A.flatMap(nodes, (node) => (isObject(node.properties) ? R.keys<string, S.Json>(node.properties) : [])))

// Every place the inferred schema says something the app's schema does not, by JSON Pointer.
const disagreements = (input: {
  readonly document: S.JsonObject
  readonly inferred: unknown
  readonly app: ReadonlyArray<unknown>
  readonly at: string
}): ReadonlyArray<string> => {
  const { document, inferred, at } = input
  if (!isObject(inferred)) return []
  const app = A.flatMap(input.app, alternatives(document))
  const appTypes = typesOf(app)
  const inferredTypes = typesOf([inferred])
  const wrongTypes = A.filter(
    [...inferredTypes],
    (type) => !HashSet.has(appTypes, type) && !(type === "integer" && HashSet.has(appTypes, "number"))
  )
  const typeProblems = A.map(
    wrongTypes,
    (type) => `${at}: inferred ${type}, the app has ${A.join([...appTypes], " or ")}`
  )
  const anyOf = A.flatMap(list(inferred.anyOf), (member, index) =>
    disagreements({ document, inferred: member, app: input.app, at: `${at}/anyOf/${index}` })
  )
  const items =
    inferred.items === undefined
      ? []
      : disagreements({
          document,
          inferred: inferred.items,
          app: A.map(app, (node) => node.items),
          at: `${at}/items`
        })
  if (!isObject(inferred.properties)) return [...typeProblems, ...anyOf, ...items]
  const inferredKeys = R.keys<string, S.Json>(inferred.properties)
  const appKeys = keysOf(app)
  const keyProblems = [
    ...A.map(A.difference(inferredKeys, appKeys), (key) => `${at}: inferred key ${key} the app does not have`),
    ...A.map(A.difference(appKeys, inferredKeys), (key) => `${at}: the app's key ${key} was not inferred`)
  ]
  const properties = inferred.properties
  const nested = A.flatMap(inferredKeys, (key) =>
    disagreements({
      document,
      inferred: properties[key],
      app: A.map(app, (node) => own(node.properties)(key)),
      at: `${at}/${key}`
    })
  )
  return [...typeProblems, ...keyProblems, ...anyOf, ...items, ...nested]
}

const objectOr = (node: unknown): S.JsonObject => (isObject(node) ? node : {})
const jsonSchemaOf = (node: unknown): unknown => own(own(own(node)("content"))("application/json"))("schema")

interface Place {
  /** The operation and the request, or the status of a response. */
  readonly at: string
  /** The inferred schema of its JSON body, undefined where it had none. */
  readonly inferred: unknown
  /** The app's schema for the same body. */
  readonly app: unknown
  /** Whether the app's document has the operation or the status at all. */
  readonly inApp: boolean
}

// Every request and response of the inferred document, beside the same place in the app's document.
const placesOf = (input: { readonly inferred: S.JsonObject; readonly app: S.JsonObject }): ReadonlyArray<Place> =>
  A.flatMap(R.toEntries(objectOr(own(input.inferred)("paths"))), ([path, operations]) =>
    A.flatMap(R.toEntries(objectOr(operations)), ([method, operation]): ReadonlyArray<Place> => {
      const appOperation = own(own(own(input.app)("paths"))(path))(method)
      const request: Place = {
        at: `${method} ${path} request`,
        inferred: jsonSchemaOf(own(operation)("requestBody")),
        app: jsonSchemaOf(own(appOperation)("requestBody")),
        inApp: isObject(appOperation)
      }
      const responses = A.map(R.toEntries(objectOr(own(operation)("responses"))), ([status, response]): Place => {
        const appResponse = own(own(appOperation)("responses"))(status)
        return {
          at: `${method} ${path} ${status}`,
          inferred: jsonSchemaOf(response),
          app: jsonSchemaOf(appResponse),
          inApp: isObject(appResponse)
        }
      })
      return [request, ...responses]
    })
  )

layer(Layer.merge(NodeServices.layer, ShapeInference.layer))("map shapes on the own app's API", (it) => {
  const run = Effect.fnUntraced(function* (): Effect.fn.Return<
    { readonly report: ShapesReport; readonly capture: string },
    string | S.SchemaError | PlatformError.PlatformError | ShapeRefused | ShapeInferenceFailed,
    ShapeInference | FileSystem.FileSystem | Path.Path | Scope.Scope
  > {
    const fs = yield* FileSystem.FileSystem
    const paths = yield* Path.Path
    const folder = yield* fs.makeTempDirectoryScoped()
    const own = yield* fs.readFileString(paths.join(import.meta.dirname, "..", "targets", "inventory.json"))
    const decoded = yield* Target.FromJson.decodeEffect(own)
    const target = Target.make(
      Struct.assign(decoded, {
        folders: { raw: paths.join(folder, "raw"), lock: paths.join(folder, "lock"), map: paths.join(folder, "map") }
      })
    )
    const capture = yield* fs.readFileString(paths.join(fixtures, "own-api.har.json"))
    const report = yield* writeShapes({ target, targetDirectory: folder, capture })
    return { report, capture }
  })

  it.effect(
    "writes Effect v4 Schemas that decode every captured JSON body",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | S.SchemaError | PlatformError.PlatformError | ShapeRefused | ShapeInferenceFailed,
      ShapeInference | FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const { report, capture } = yield* run()
      expect(report.exchanges).toBe(7)
      expect(A.map(report.shapes, ({ operation, part }) => `${operation} ${part}`)).toEqual([
        "GET /api/v1/identity/me Response",
        "GET /api/v1/identity/members Response",
        "GET /api/v1/system/status Response",
        "POST /api/v1/people Request",
        "POST /api/v1/people Response",
        "PUT /api/v1/identity/language Request"
      ])
      const har = yield* harJson.decodeEffect(capture)
      let decodedBodies = 0
      for (const shape of report.shapes) {
        const schemaText = yield* fs.readFileString(shape.jsonSchema)
        const jsonSchema = yield* Effect.fromResult(JsonValue.FromJson.decodeResult(schemaText))
        const written = yield* fs.readFileString(shape.effectSchema)
        // The module on disk is the printer's output for the JSON Schema beside it.
        const printed = yield* printEffectSchema({
          name: shape.name,
          about: `Effect Schemas for the ${Str.toLowerCase(shape.part)} bodies of ${shape.operation}.`,
          jsonSchema
        })
        expect(written).toBe(printed.text)
        const decodes = decoderOf(printed)
        const bodies = A.flatMap(har.log.entries, ({ request, response }) => {
          const path = new URL(request.url).pathname
          if (`${request.method} ${path}` !== shape.operation) return []
          return shape.part === "Request"
            ? request.postData.pipe(
                O.flatMap((data) => data.text),
                A.fromOption
              )
            : A.fromOption(response.content.text)
        })
        expect(bodies.length).toBe(shape.samples)
        for (const body of bodies) {
          expect(decodes(body)).toBe(true)
          decodedBodies++
        }
        expect(decodes("12345")).toBe(false)
      }
      expect(decodedBodies).toBe(8)
    }, Effect.scoped)
  )

  it.effect(
    "writes an OpenAPI document whose routes and fields are the app's own",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | S.SchemaError | PlatformError.PlatformError | ShapeRefused | ShapeInferenceFailed,
      ShapeInference | FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      const { report } = yield* run()
      const openApiFile = paths.join(report.folder, "openapi.json")
      assertSome(report.openApi, openApiFile)
      const inferredText = yield* fs.readFileString(openApiFile)
      const appText = yield* fs.readFileString(paths.join(fixtures, "own-api.openapi.json"))
      const inferred = yield* documentJson.decodeEffect(inferredText)
      const app = yield* documentJson.decodeEffect(appText)
      expect(A.sort(R.keys<string, S.Json>(objectOr(own(inferred)("paths"))), Order.String)).toEqual([
        "/api/v1/identity/language",
        "/api/v1/identity/me",
        "/api/v1/identity/members",
        "/api/v1/people",
        "/api/v1/system/status"
      ])
      const places = placesOf({ inferred, app })
      expect(
        A.map(
          A.filter(places, ({ inApp }) => !inApp),
          ({ at }) => at
        )
      ).toEqual([])
      const compared = A.filter(places, (place) => place.inferred !== undefined)
      expect(compared.length).toBe(6)
      const problems = A.flatMap(compared, (place) =>
        disagreements({ document: app, inferred: place.inferred, app: [place.app], at: place.at })
      )
      expect(problems).toEqual([])
    }, Effect.scoped)
  )
})
