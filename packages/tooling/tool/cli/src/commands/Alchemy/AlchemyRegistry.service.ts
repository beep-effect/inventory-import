/**
 * The library's registry, as a move of the Alchemy pin asks it: the address of a commit's build of a package (the
 * registry answers `<registry>/<name>/<commit>` with a redirect to the tarball, and the redirect is what names its
 * hash), and the tarball itself, checked against the SHA-256 its address states.
 *
 * **Details**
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
import * as Data from "effect/Data"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"

import { RepoError } from "../../Cli.errors.ts"
import { $I } from "../../internal/identity.ts"
import { NpmPackument } from "./AlchemyCeiling.schema.ts"
import { addressSha256, registry } from "./AlchemyPin.rules.ts"

/**
 * npm's registry, where the library publishes its releases.
 *
 * @category constants
 */
export const npmRegistry = "https://registry.npmjs.org"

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

/** The statuses that redirect: a commit's address answers one, naming its tarball. */
const redirects = [301, 302, 307, 308]

/**
 * What one answer means, read once: no answer, or a status worth asking again (asked again); a redirect with its
 * target, a 404, or an answer (handed back); anything else (stops the move).
 */
type RegistryAnswer = Data.TaggedEnum<{
  readonly Unreachable: { readonly why: string }
  readonly Busy: { readonly status: number }
  readonly Redirect: { readonly status: number; readonly location: string }
  readonly NotFound: {}
  readonly Answered: { readonly status: number; readonly body: Uint8Array }
  readonly Refused: { readonly status: number }
}>
const RegistryAnswer = Data.taggedEnum<RegistryAnswer>()

/** What `asked` hands back: a redirect, a 404, or an answer. */
type Handed = Data.TaggedEnum.Value<RegistryAnswer, "Redirect" | "NotFound" | "Answered">

/** The status an answer handed back came with. */
const statusOf = (answer: Handed): number => (RegistryAnswer.$is("NotFound")(answer) ? 404 : answer.status)

/** Reads one request's outcome into what it means. */
const answerOf: (outcome: Result.Result<Answer, string>) => RegistryAnswer = Result.match({
  onFailure: (why) => RegistryAnswer.Unreachable({ why }),
  onSuccess: ({ status, location, body }) =>
    A.contains(passing, status)
      ? RegistryAnswer.Busy({ status })
      : status === 404
        ? RegistryAnswer.NotFound()
        : location.pipe(
            O.filter(() => A.contains(redirects, status)),
            O.match({
              onSome: (target) => RegistryAnswer.Redirect({ status, location: target }),
              onNone: () =>
                status >= 200 && status < 400
                  ? RegistryAnswer.Answered({ status, body })
                  : RegistryAnswer.Refused({ status })
            })
          )
})

/**
 * What the registry does.
 *
 * @category services
 */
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
  /** What npm's registry lists of a package, where the library publishes its releases (`vendor alchemy ceiling`). */
  readonly packument: (name: string) => Effect.Effect<NpmPackument, RepoError>
}

const stopped = ({ address, message }: { readonly address: string; readonly message: string }) =>
  RepoError.make({ path: address, message })

/**
 * The library's registry, over the fetch client.
 *
 * @category services
 */
export class AlchemyRegistry extends Context.Service<AlchemyRegistry, AlchemyRegistryShape>()(
  $I.id("AlchemyRegistry")
) {
  /** Asks `https://pkg.alchemy.run`; a commit's address is asked without following its redirect. */
  static readonly layer = Layer.effect(
    AlchemyRegistry,
    Effect.gen(function* () {
      const client = yield* HttpClient.HttpClient

      /** One request, read whole within the supplied duration, or the text of why there was no answer. */
      const once = ({
        address,
        follow,
        timeout
      }: {
        readonly address: string
        readonly follow: boolean
        readonly timeout: Duration.Duration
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
            duration: timeout,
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
        readonly timeout: Duration.Duration
        readonly attempt: number
      }): Effect.fn.Return<Handed, RepoError> {
        const { what, address, attempt } = request
        const outcome = yield* once(request)
        const again = ({ said, last }: { readonly said: string; readonly last: string }) =>
          attempt === tries
            ? stopped({ address, message: last })
            : Console.error(`  ${what}: ${address} answered ${said}; asking again (${attempt + 1} of ${tries})`).pipe(
                Effect.andThen(Duration.seconds(2).pipe(Duration.times(attempt), Effect.sleep)),
                Effect.andThen(asked({ ...request, attempt: attempt + 1 }))
              )
        return yield* RegistryAnswer.$match(answerOf(outcome), {
          Unreachable: ({ why }): Effect.Effect<Handed, RepoError> =>
            again({ said: why, last: `${what}: ${address} could not be reached, ${attempt} times: ${why}` }),
          Busy: ({ status }): Effect.Effect<Handed, RepoError> =>
            again({
              said: `HTTP ${status}`,
              last: `${what}: ${address} answered ${statusText(status)}, ${tries} times`
            }),
          Refused: ({ status }): Effect.Effect<Handed, RepoError> =>
            stopped({ address, message: `${what}: ${address} answered ${statusText(status)}` }),
          Redirect: (handed): Effect.Effect<Handed, RepoError> => Effect.succeed(handed),
          NotFound: (handed): Effect.Effect<Handed, RepoError> => Effect.succeed(handed),
          Answered: (handed): Effect.Effect<Handed, RepoError> => Effect.succeed(handed)
        })
      })

      const tarballAddress: AlchemyRegistryShape["tarballAddress"] = Effect.fn("AlchemyRegistry.tarballAddress")(
        function* ({ name, commit }): Effect.fn.Return<string, RepoError> {
          const address = `${registry}/${name}/${commit}`
          const answer = yield* asked({ what: name, address, follow: false, timeout: Duration.minutes(1), attempt: 1 })
          if (RegistryAnswer.$is("Redirect")(answer)) return `${registry}${answer.location}`
          if (RegistryAnswer.$is("NotFound")(answer))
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
        const answer = yield* asked({ what: name, address, follow: true, timeout: Duration.minutes(5), attempt: 1 })
        if (RegistryAnswer.$is("Answered")(answer) && answer.status < 300) return answer.body
        return yield* stopped({ address, message: `${name}: ${address} answered ${statusText(statusOf(answer))}` })
      })

      const packument: AlchemyRegistryShape["packument"] = Effect.fn("AlchemyRegistry.packument")(
        function* (name): Effect.fn.Return<NpmPackument, RepoError> {
          const address = `${npmRegistry}/${name}`
          const body = yield* download({ address, name })
          return yield* S.decodeEffect(S.fromJsonString(NpmPackument))(new TextDecoder().decode(body)).pipe(
            Effect.mapError((issue) =>
              stopped({
                address,
                message: `${name}: npm's answer is not a package's listing: ${Formatter.format(issue)}`
              })
            )
          )
        }
      )

      return AlchemyRegistry.of({ tarballAddress, download, packument })
    })
  )
}

/**
 * Whether bytes are the ones an address names: its SHA-256 is the one in the address.
 *
 * **Example** (Refusing a registry file with the wrong digest)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import { namedBy } from "./AlchemyRegistry.service.ts"
 *
 * const digest = Str.repeat(64)("a")
 * const address = `https://pkg.alchemy.run/alchemy/-/${digest}.tgz`
 * namedBy({ address, sha256: digest }) // => true
 * namedBy({ address, sha256: Str.repeat(64)("b") }) // => false
 * ```
 *
 * @category predicates
 */
export const namedBy = ({ address, sha256 }: { readonly address: string; readonly sha256: string }): boolean =>
  O.contains(addressSha256(address), sha256)
