/**
 * Where the one introspection request may go, and the schema a kept answer describes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import * as G from "graphql"

import type { Target } from "./Target.schema.ts"

const loopback = ["localhost", "127.0.0.1", "[::1]"]

const isIntrospection = (data: unknown): data is G.IntrospectionQuery =>
  P.isObject(data) && P.hasProperty(data, "__schema") && P.isObject(data.__schema)

const secure = (url: URL) =>
  url.protocol === "https:" || (url.protocol === "http:" && A.contains(loopback, url.hostname))
const plain = (url: URL) => A.every([url.search, url.hash, url.username, url.password], Str.isEmpty)

const endpointChecks: ReadonlyArray<
  readonly [(input: { readonly url: URL; readonly target: Target }) => boolean, string]
> = [
  [({ url }) => secure(url) && plain(url), "The endpoint must be plain HTTPS, or HTTP on a loopback host"],
  [({ url, target }) => A.contains(target.hosts, url.host), "The endpoint's host is not in the target"],
  [
    ({ url, target }) => A.contains(target.graphqlPaths, url.pathname),
    "The endpoint is not a GraphQL path of the target"
  ]
]

/**
 * The endpoint the request goes to: the one given, or the target's API host and first GraphQL path over HTTPS.
 *
 * **Details**
 *
 * The endpoint must be on a host the target lists, at one of its GraphQL paths, over HTTPS or plain HTTP to a
 * loopback host, with no query, fragment or credentials.
 *
 * @category getters
 */
export const introspectionEndpoint = ({
  target,
  endpoint
}: {
  readonly target: Target
  readonly endpoint: O.Option<string>
}): Result.Result<URL, string> => {
  const fallback = A.head(target.graphqlPaths).pipe(O.map((path) => "https://" + target.apiHost + path))
  const text = O.orElse(endpoint, () => fallback)
  if (O.isNone(text)) return Result.fail("The target lists no GraphQL path")
  const url = URL.parse(text.value)
  if (url === null) return Result.fail("The endpoint is not an address")
  return O.match(
    A.findFirst(endpointChecks, ([allowed]) => !allowed({ url, target })),
    { onNone: () => Result.succeed(url), onSome: ([, message]) => Result.fail(message) }
  )
}

/**
 * Build the schema a kept introspection answer describes, without any request.
 *
 * @category converting
 */
export const clientSchema = (data: unknown): Result.Result<G.GraphQLSchema, string> =>
  isIntrospection(data)
    ? Result.mapError(
        Result.try(() => G.buildClientSchema(data)),
        () => "The kept answer is not a GraphQL schema"
      )
    : Result.fail("The kept answer holds no __schema")
