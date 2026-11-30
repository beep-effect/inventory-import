/**
 * The library's registry, as a move of the Alchemy pin asks it: the address of a commit's build of a package (the
 * registry answers `<registry>/<name>/<commit>` with a redirect to the tarball, and the redirect is what names its
 * hash), and the tarball itself, checked against the SHA-256 its address states.
 *
 * An answer worth asking again (500, 502, 503 or 504, or no answer at all) is asked again, three times in all, two
 * seconds more between each: seen on 2026-11-29 (goals/repository-acceptance, step 2), one 500 from the registry
 * stopped a move. Every other failure stops the move with the sentence the Python script before it printed, naming the
 * package, the address and what came back. The reason after a status is the standard one for it, where the script
 * printed the one the server sent.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"

import { $RepoCliId } from "@beep/identity/packages"

import { RepoError } from "../../Cli.errors.ts"
import { addressSha256, registry } from "./AlchemyPin.rules.ts"

const $I = $RepoCliId.create("commands/Alchemy/AlchemyRegistry.service")

/** The statuses worth asking again: the server's own failure, or a gateway in front of it. */
const passing = [500, 502, 503, 504]

/** How many times an address is asked. */
const tries = 3

/** The standard reason of a status, as `http.client` would have read it from the registry's answer. */
const reasons: Readonly<Record<number, string>> = {
  300: "Multiple Choices",
  301: "Moved Permanently",
  302: "Found",
  303: "See Other",
  304: "Not Modified",
  307: "Temporary Redirect",
  308: "Permanent Redirect",
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  405: "Method Not Allowed",
  408: "Request Timeout",
  410: "Gone",
  429: "Too Many Requests",
  500: "Internal Server Error",
  501: "Not Implemented",
  502: "Bad Gateway",
  503: "Service Unavailable",
  504: "Gateway Timeout"
}

const statusText = (status: number): string => Str.trimEnd(`HTTP ${status} ${reasons[status] ?? ""}`)

/** What one address answered: its status, its redirect's target, and its body when it was read. */
interface Answer {
  readonly status: number
  readonly location: O.Option<string>
  readonly body: Uint8Array
}

/** What the registry does. */
export interface AlchemyRegistryShape {
  /** The address of the tarball of one commit's build of a package. */
  readonly tarballAddress: (build: {
    readonly name: string
    readonly commit: string
  }) => Effect.Effect<string, RepoError>
  /** A tarball's bytes, which must be the ones its address names. */
  readonly download: (tarball: {
    readonly address: string
    readonly name: string
  }) => Effect.Effect<Uint8Array, RepoError>
}

const stopped = ({ address, message }: { readonly address: string; readonly message: string }) =>
  RepoError.make({ path: address, message })

/**
 * The library's registry, over the fetch client.
 *
 * @category services
 */
export class AlchemyRegistry extends Context.Service<AlchemyRegistry, AlchemyRegistryShape>()($I`AlchemyRegistry`) {
  /** Asks `https://pkg.alchemy.run`; a commit's address is asked without following its redirect. */
  static readonly layer = Layer.effect(
    AlchemyRegistry,
    Effect.gen(function* () {
      const client = yield* HttpClient.HttpClient

      /** One request, read whole within `seconds`, or the text of why there was no answer. */
      const once = ({
        address,
        follow,
        seconds
      }: {
        readonly address: string
        readonly follow: boolean
        readonly seconds: number
      }): Effect.Effect<Result.Result<Answer, string>> =>
        client.get(address).pipe(
          Effect.flatMap((response) =>
            Effect.map(response.arrayBuffer, (body): Answer => ({
              status: response.status,
              location: O.fromNullishOr(response.headers["location"]),
              body: new Uint8Array(body)
            }))
          ),
          Effect.provideService(FetchHttpClient.RequestInit, follow ? {} : { redirect: "manual" }),
          Effect.timeoutOrElse({
            duration: Duration.seconds(seconds),
            orElse: () => Effect.fail("timed out")
          }),
          Effect.map(Result.succeed),
          Effect.catch((failure) => Effect.succeed(Result.fail(Formatter.format(failure))))
        )

      /**
       * An address asked until it answers, as the script's `asked`: an answer, a redirect or a 404 is handed back; a
       * status worth asking again, or no answer, is asked again up to `tries` times, saying so; anything else stops.
       */
      const asked = Effect.fnUntraced(function* (request: {
        readonly what: string
        readonly address: string
        readonly follow: boolean
        readonly seconds: number
        readonly attempt: number
      }): Effect.fn.Return<Answer, RepoError> {
        const { what, address, attempt } = request
        const answer = yield* once(request)
        const failure = Result.match(answer, {
          onFailure: (text) => O.some(text),
          onSuccess: ({ status }) => (A.contains(passing, status) ? O.some(`HTTP ${status}`) : O.none())
        })
        if (Result.isSuccess(answer) && O.isNone(failure)) {
          const { status } = answer.success
          if ((status >= 200 && status < 400) || status === 404) return answer.success
          return yield* stopped({ address, message: `${what}: ${address} answered ${statusText(status)}` })
        }
        if (attempt === tries)
          return yield* stopped({
            address,
            message: Result.match(answer, {
              onFailure: (text) => `${what}: ${address} could not be reached, ${attempt} times: ${text}`,
              onSuccess: ({ status }) => `${what}: ${address} answered ${statusText(status)}, ${tries} times`
            })
          })
        yield* Console.error(
          `  ${what}: ${address} answered ${O.getOrElse(failure, () => "")}; asking again (${attempt + 1} of ${tries})`
        )
        yield* Effect.sleep(Duration.seconds(2 * attempt))
        return yield* asked({ ...request, attempt: attempt + 1 })
      })

      const tarballAddress: AlchemyRegistryShape["tarballAddress"] = Effect.fn("AlchemyRegistry.tarballAddress")(
        function* ({ name, commit }): Effect.fn.Return<string, RepoError> {
          const address = `${registry}/${name}/${commit}`
          const answer = yield* asked({ what: name, address, follow: false, seconds: 60, attempt: 1 })
          if (A.contains([301, 302, 307, 308], answer.status) && O.isSome(answer.location))
            return `${registry}${answer.location.value}`
          if (answer.status === 404)
            return yield* stopped({
              address,
              message: `${name}: the registry has no build of commit ${commit}. It builds commits of main only, and deletes a build a week after main has moved on.`
            })
          if (answer.status >= 300)
            return yield* stopped({ address, message: `${name}: ${address} answered ${statusText(answer.status)}` })
          return yield* stopped({ address, message: `${name}: the registry did not redirect to a tarball` })
        }
      )

      const download: AlchemyRegistryShape["download"] = Effect.fn("AlchemyRegistry.download")(function* ({
        address,
        name
      }): Effect.fn.Return<Uint8Array, RepoError> {
        const answer = yield* asked({ what: name, address, follow: true, seconds: 300, attempt: 1 })
        if (answer.status >= 300)
          return yield* stopped({ address, message: `${name}: ${address} answered ${statusText(answer.status)}` })
        return answer.body
      })

      return AlchemyRegistry.of({ tarballAddress, download })
    })
  )
}

/**
 * Whether bytes are the ones an address names: its SHA-256 is the one in the address.
 *
 * @example namedBy({ address, sha256 }) // true when the address states that hash
 */
export const namedBy = ({ address, sha256 }: { readonly address: string; readonly sha256: string }): boolean =>
  O.contains(addressSha256(address), sha256)
