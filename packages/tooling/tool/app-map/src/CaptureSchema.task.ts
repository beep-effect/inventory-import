/**
 * Open the schema the target owner already saved. Capture does not perform discovery requests.
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as G from "graphql"

const invalid = "The saved GraphQL schema is invalid. Capture cannot authorize GraphQL operations with it."
const decodeDocument = S.decodeEffect(S.fromJsonString(S.JsonObject))

// graphql-js reads the rest of the introspection result itself while it builds the schema.
const isIntrospection = (value: unknown): value is G.IntrospectionQuery => P.hasProperty(value, "__schema")

const introspected = Effect.fnUntraced(function* (text: string): Effect.fn.Return<G.GraphQLSchema, string> {
  const doc = yield* decodeDocument(text).pipe(Effect.mapError(() => invalid))
  const data = doc.data ?? doc
  if (doc.errors !== undefined || !isIntrospection(data)) return yield* Effect.fail(invalid)
  // graphql-js constructs all types and relationships before validating the resulting schema.
  return yield* Effect.try({ try: () => G.buildClientSchema(data), catch: () => invalid })
})

/** Validate a local SDL document or GraphQL introspection response with graphql-js before admitting operations.
 * @category programs
 */
export const readCaptureSchema = Effect.fn("Map.readCaptureSchema")(function* (input: {
  readonly directory: string
  readonly file: string
}): Effect.fn.Return<G.GraphQLSchema, string, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const text = yield* fs
    .readFileString(paths.resolve(input.directory, input.file))
    .pipe(Effect.mapError(() => "Could not read the saved schema"))
  const schema = Str.startsWith(Str.trimStart(text), "{")
    ? yield* introspected(text)
    : yield* Effect.try({ try: () => G.buildSchema(text), catch: () => invalid })
  yield* Effect.try({ try: () => G.assertValidSchema(schema), catch: () => invalid })
  return schema
})
