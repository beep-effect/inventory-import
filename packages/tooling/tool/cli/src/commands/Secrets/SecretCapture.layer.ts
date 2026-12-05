/**
 * GitHub token exchange and the PATH op transport. Response bodies and
 * process output are consumed here, where failures have fixed messages.
 *
 * @packageDocumentation
 */

import type * as Cause from "effect/Cause"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as PlatformError from "effect/PlatformError"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import type * as CryptoError from "effect/crypto/CryptoError"
import * as KeyFormat from "effect/crypto/KeyFormat"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Signature from "effect/crypto/Signature"
import * as Base64Url from "effect/encoding/Base64Url"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../../Cli.errors.ts"
import { secretFailure } from "./SecretCapture.rules.ts"
import type { GitHubMint } from "./SecretCapture.schema.ts"
import type { GitHubSecretProviderShape, SecretVaultShape } from "./SecretCapture.service.ts"
import { GitHubSecretProvider, SecretVault } from "./SecretCapture.service.ts"

const OpId = S.String.check(S.isPattern(/^[a-z0-9]{26}$/))
const CreatedItem = S.fromJsonString(S.Struct({ id: OpId, vault: S.Struct({ id: OpId }) }))
const TokenAnswer = S.fromJsonString(
  S.Struct({
    token: S.RedactedFromValue(S.String.check(S.isPattern(/^ghs_[A-Za-z0-9_.-]+$/)))
  })
)
const JwtClaims = S.fromJsonString(S.Struct({ iss: S.String, iat: S.Int, exp: S.Int }))
const MintBody = S.fromJsonString(
  S.Struct({ repositories: S.Tuple([S.String]), permissions: S.Struct({ metadata: S.tag("read") }) })
)
const PasswordItem = S.fromJsonString(
  S.Struct({
    fields: S.Tuple([
      S.Struct({
        id: S.tag("password"),
        type: S.tag("CONCEALED"),
        purpose: S.tag("PASSWORD"),
        value: S.RedactedFromValue(S.NonEmptyString)
      })
    ])
  })
)
const auth = (token: Redacted.Redacted<string>) =>
  HttpClientRequest.setHeaders({
    accept: "application/vnd.github+json",
    "x-github-api-version": "2026-03-10",
    "user-agent": "inventory-import-cli",
    authorization: `Bearer ${Redacted.value(token)}`
  })

const runOp = Effect.fnUntraced(
  function* (
    command: ChildProcess.Command
  ): Effect.fn.Return<
    string,
    RepoError | PlatformError.PlatformError,
    ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
  > {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const child = yield* spawner.spawn(command)
    const [stdout, code] = yield* Effect.all(
      [child.stdout.pipe(Stream.decodeText(), Stream.mkString), child.exitCode],
      {
        concurrency: "unbounded"
      }
    )
    if (code !== 0) return yield* RepoError.make({ path: "op", message: "The 1Password command failed." })
    return stdout
  },
  Effect.scoped,
  Effect.timeout("30 seconds")
)

/** Runs the fixed op commands with captured output and discards the verification read. */
export const secretVaultLive = Layer.effect(
  SecretVault,
  Effect.fnUntraced(function* (): Effect.fn.Return<SecretVaultShape, never, ChildProcessSpawner.ChildProcessSpawner> {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const store: SecretVaultShape["store"] = Effect.fnUntraced(
      function* ({
        destination: { title, vault },
        value
      }: Parameters<SecretVaultShape["store"]>[0]): Effect.fn.Return<
        string,
        S.SchemaError | RepoError | PlatformError.PlatformError | Cause.TimeoutError
      > {
        const template = yield* S.encodeEffect(PasswordItem)({
          fields: [{ id: "password", type: "CONCEALED", purpose: "PASSWORD", value }]
        })
        const answer = yield* runOp(
          ChildProcess.make(
            "op",
            ["item", "create", "-", "--category", "password", "--title", title, "--vault", vault, "--format", "json"],
            {
              stdin: Stream.make(template).pipe(Stream.encodeText),
              stdout: "pipe",
              stderr: "ignore"
            }
          )
        )
        const item = yield* S.decodeEffect(CreatedItem)(answer)
        const reference = `op://${item.vault.id}/${item.id}/password`
        const code = yield* spawner
          .exitCode(
            ChildProcess.make("op", ["read", reference], { stdin: "ignore", stdout: "ignore", stderr: "ignore" })
          )
          .pipe(Effect.timeout("30 seconds"))
        if (code !== 0) return yield* RepoError.make({ path: "op", message: "The suppressed vault read failed." })
        return reference
      },
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
      secretFailure({
        path: "op",
        message:
          "1Password could not confirm the write and read-back. Run op-doctor and inspect the requested vault before retrying."
      })
    )
    return SecretVault.of({ store })
  })()
)

/** Signs the GitHub App JWT in memory and mints a repository-scoped token. */
export const gitHubSecretProvider = Layer.effect(
  GitHubSecretProvider,
  Effect.fnUntraced(function* (): Effect.fn.Return<
    GitHubSecretProviderShape,
    never,
    HttpClient.HttpClient | ChildProcessSpawner.ChildProcessSpawner | Signature.Signature
  > {
    const client = yield* HttpClient.HttpClient
    const signature = yield* Signature.Signature
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const mint: GitHubSecretProviderShape["mint"] = Effect.fnUntraced(
      function* (
        request: GitHubMint
      ): Effect.fn.Return<
        Redacted.Redacted<string>,
        | RepoError
        | Cause.TimeoutError
        | PlatformError.PlatformError
        | S.SchemaError
        | HttpClientError.HttpClientError
        | CryptoError.CryptoError
      > {
        const key = Redacted.make(
          yield* runOp(
            ChildProcess.make("op", ["read", request.keyRef], { stdin: "ignore", stdout: "pipe", stderr: "ignore" })
          ).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner))
        )
        const now = Math.floor((yield* Clock.currentTimeMillis) / 1000)
        const claims = yield* S.encodeEffect(JwtClaims)({ iss: request.appId, iat: now - 60, exp: now + 540 })
        const unsigned = `eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.${Base64Url.encode(claims)}`
        const pem = Redacted.value(key)
        const keyFormat = Str.startsWith("-----BEGIN RSA PRIVATE KEY-----")(Str.trim(pem))
          ? KeyFormat.pkcs1
          : KeyFormat.pkcs8
        const signingKey = yield* KeyFormat.decodePrivate(KeyFormat.pem(keyFormat), Signature.rsaPkcs1v15Sha256, pem)
        const signed = yield* signature.sign(signingKey, new TextEncoder().encode(unsigned))
        const jwt = Redacted.make(`${unsigned}.${Base64Url.encode(signed)}`)
        const body = yield* S.encodeEffect(MintBody)({
          repositories: [request.repository],
          permissions: { metadata: "read" }
        })
        const response = yield* client.execute(
          HttpClientRequest.post(
            `https://api.github.com/app/installations/${request.installationId}/access_tokens`
          ).pipe(auth(jwt), HttpClientRequest.bodyText(body, "application/json"))
        )
        if (response.status !== 201)
          return yield* RepoError.make({ path: "github", message: "GitHub refused the token request." })
        const answer = yield* S.decodeEffect(TokenAnswer)(yield* response.text)
        return answer.token
      },
      Effect.timeout("45 seconds"),
      secretFailure({
        path: "github",
        message:
          "GitHub did not return an installation token. Check the App and installation IDs, repository access, and the 1Password key reference."
      })
    )
    const revoke: GitHubSecretProviderShape["revoke"] = Effect.fnUntraced(
      function* (
        token: Redacted.Redacted<string>
      ): Effect.fn.Return<void, RepoError | HttpClientError.HttpClientError> {
        const response = yield* client.execute(
          HttpClientRequest.del("https://api.github.com/installation/token").pipe(auth(token))
        )
        if (response.status !== 204)
          return yield* RepoError.make({ path: "github", message: "GitHub did not revoke the installation token." })
      },
      Effect.timeout("15 seconds"),
      secretFailure({
        path: "github",
        message: "GitHub could not confirm revocation. The installation token expires automatically."
      })
    )
    return GitHubSecretProvider.of({ mint, revoke })
  })()
)

/** The live transports of the mint command, with redirects disabled for the authenticated requests. */
export const secretCaptureLive = Layer.merge(
  secretVaultLive,
  gitHubSecretProvider.pipe(
    Layer.provide(
      Layer.merge(
        FetchHttpClient.layer.pipe(Layer.provide(Layer.succeed(FetchHttpClient.RequestInit, { redirect: "error" }))),
        Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto))
      )
    )
  )
)
