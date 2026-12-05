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

/** Validate a local SDL document or GraphQL introspection response with graphql-js before admitting operations.
 * @category programs
 */
export const readCaptureSchema = Effect.fn("Map.readCaptureSchema")(function* (directory: string, file: string) {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const text = yield* fs
    .readFileString(paths.resolve(directory, file))
    .pipe(Effect.mapError(() => "Could not read the saved schema"))
  return yield* Effect.try({
    try: () => {
      let schema: G.GraphQLSchema
      if (Str.startsWith(Str.trimStart(text), "{")) {
        const doc = S.decodeSync(S.fromJsonString(S.JsonObject))(text)
        const data = doc.data ?? doc
        if (doc.errors !== undefined || !P.hasProperty(data, "__schema")) throw new Error("Incomplete introspection")
        // graphql-js constructs all types and relationships before validating the resulting schema.
        schema = G.buildClientSchema(data as unknown as G.IntrospectionQuery)
      } else {
        schema = G.buildSchema(text)
      }
      G.assertValidSchema(schema)
      return schema
    },
    catch: () => "The saved GraphQL schema is invalid. Capture cannot authorize GraphQL operations with it."
  })
})
