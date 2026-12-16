/**
 * Local input, GitHub token exchange and the PATH op transport. Response bodies and
 * process output are consumed here, where failures have fixed messages.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import type * as CryptoError from "effect/crypto/CryptoError"
import type * as Digest from "effect/crypto/Digest"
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
import * as Socket from "effect/socket/Socket"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { $I } from "../../internal/identity.ts"
import { devToolsLive, pageSecretSourceLive } from "./PageCapture.service.ts"
import { receiptOf, secretFailure } from "./SecretCapture.rules.ts"
import type { CloudflareMint, GitHubMint, PasswordDestination, SecretReceipt } from "./SecretCapture.schema.ts"
import { GitHubPermissions } from "./SecretCapture.schema.ts"
/**
 * Mints a GitHub installation token with access to one repository.
 *
 * @category services
 */
export interface GitHubSecretProviderShape {
  /** Exchange the App's signing credentials for an installation token. */
  readonly mint: (request: GitHubMint) => Effect.Effect<Redacted.Redacted<string>, RepoError>
  /** Revoke a token when storage fails. */
  readonly revoke: (token: Redacted.Redacted<string>) => Effect.Effect<void, RepoError>
}

/**
 * The GitHub App API used by the mint command.
 *
 * @category services
 */
export class GitHubSecretProvider extends Context.Service<GitHubSecretProvider, GitHubSecretProviderShape>()(
  $I.id("GitHubSecretProvider")
) {}

/**
 * Mints an expiring Cloudflare token for one account and revokes it on request.
 *
 * @category services
 */
export interface CloudflareSecretProviderShape {
  /** Mint a token with the requested permission groups and expiry; return its value and ID. */
  readonly mint: (
    request: CloudflareMint
  ) => Effect.Effect<{ readonly token: Redacted.Redacted<string>; readonly id: string }, RepoError>
  /** Revoke a token this command minted, by its ID, with the minting credential of its request. */
  readonly revoke: (minted: { readonly request: CloudflareMint; readonly id: string }) => Effect.Effect<void, RepoError>
}

/**
 * The Cloudflare user-token API used by the mint command.
 *
 * @category services
 */
export class CloudflareSecretProvider extends Context.Service<
  CloudflareSecretProvider,
  CloudflareSecretProviderShape
>()($I.id("CloudflareSecretProvider")) {}

/**
 * Stores or generates a secret in 1Password and verifies its reference.
 *
 * @category services
 */
export interface SecretVaultShape {
  /** Write a concealed password or TOTP field and read back the reference without output. */
  readonly store: (input: {
    readonly destination: PasswordDestination.Encoded
    readonly value: Redacted.Redacted<string>
    readonly kind?: "Totp" | undefined
  }) => Effect.Effect<string, RepoError>
  /** Generate a password in 1Password and return its receipt after read-back. */
  readonly generate: (destination: PasswordDestination) => Effect.Effect<SecretReceipt, RepoError, Digest.Digest>
}

/**
 * The 1Password write and verification route for blind capture.
 *
 * @category services
 */
export class SecretVault extends Context.Service<SecretVault, SecretVaultShape>()($I.id("SecretVault")) {}

const OpId = S.String.check(S.isPattern(/^[a-z0-9]{26}$/))
const CreatedItem = S.fromJsonString(S.Struct({ id: OpId, vault: S.Struct({ id: OpId }) })).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)
const GeneratedPassword = S.RedactedFromValue(S.String.check(S.isPattern(/^[!-~]{32}$/))).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)
const TokenAnswer = S.fromJsonString(
  S.Struct({
    token: S.RedactedFromValue(S.String.check(S.isPattern(/^ghs_[A-Za-z0-9_.-]+$/)))
  })
).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)
const JwtClaims = S.fromJsonString(S.Struct({ iss: S.String, iat: S.Int, exp: S.Int })).pipe(
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)
const MintBody = S.fromJsonString(
  S.Struct({
    repositories: S.Tuple([S.String]),
    permissions: GitHubPermissions
  })
).pipe(
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)
const CloudflareMintBody = S.fromJsonString(
  S.Struct({
    name: S.String,
    policies: S.Tuple([
      S.Struct({
        // literal-case: Cloudflare spells a granting policy allow.
        effect: S.tag("allow"),
        resources: S.Record(S.String, S.String),
        permission_groups: S.Array(S.Struct({ id: S.String }))
      })
    ]),
    expires_on: S.String
  })
).pipe(
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)
const CloudflareMintAnswer = S.fromJsonString(
  S.Struct({
    result: S.Struct({
      id: S.String.check(S.isPattern(/^[0-9a-f]{32}$/)),
      value: S.RedactedFromValue(S.String.check(S.isPattern(/^[A-Za-z0-9_-]{30,200}$/)))
    })
  })
).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)
const PasswordItem = S.fromJsonString(
  S.Struct({
    fields: S.Tuple([
      S.Struct({
        // literal-case: 1Password defines this template field value.
        id: S.tag("password"),
        // literal-case: 1Password defines this template field value.
        type: S.tag("CONCEALED"),
        // literal-case: 1Password defines this template field value.
        purpose: S.tag("PASSWORD"),
        value: S.RedactedFromValue(S.NonEmptyString)
      })
    ])
  })
).pipe(
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)
const TotpItem = S.fromJsonString(
  S.Struct({
    fields: S.Tuple([
      S.Struct({
        // literal-case: 1Password defines this template field value.
        id: S.tag("otp"),
        // literal-case: 1Password defines this template field value.
        type: S.tag("OTP"),
        label: S.String,
        value: S.RedactedFromValue(S.NonEmptyString)
      })
    ])
  })
).pipe(
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)
const PastedSecret = S.RedactedFromValue(
  S.String.check(S.isPattern(/^[ -~\u0080-\u{10FFFF}]+$/u), S.isMinLength(5), S.isMaxLength(4096))
).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)
const EnrollmentUri = S.RedactedFromValue(
  S.String.check(S.isPattern(/^otpauth:\/\/totp\/[^\s?#]+\?[^\s#]+$/u), S.isMaxLength(4096))
).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)
const auth = (token: Redacted.Redacted<string>) => (request: HttpClientRequest.HttpClientRequest) =>
  pipe(
    request,
    HttpClientRequest.bearerToken(token),
    HttpClientRequest.setHeaders({
      accept: "application/vnd.github+json",
      "x-github-api-version": "2026-03-10",
      "user-agent": "inventory-import-cli"
    })
  )

const runSecretProcess = Effect.fnUntraced(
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
    if (code !== 0) return yield* RepoError.make({ path: "secrets", message: "The local command failed." })
    return stdout
  },
  Effect.scoped,
  Effect.timeout("30 seconds")
)

/**
 * The shell arguments that run `op` with its standard input on a real pipe; the `op` arguments follow.
 *
 * @category constants
 */
export const pipedOp = ["-c", 'cat | exec op "$@"', "sh"] as const

const referenceOfCreated = (field: "password" | "otp") => (answer: string) =>
  CreatedItem.decodeEffect(answer).pipe(Effect.map((item) => `op://${item.vault.id}/${item.id}/${field}`))

/**
 * Reads one TOTP enrollment QR from the supplied image and keeps the URI concealed.
 *
 * @category programs
 */
export const decodeEnrollmentQr = Effect.fnUntraced(
  function* (
    image: string
  ): Effect.fn.Return<
    Redacted.Redacted<string>,
    RepoError | PlatformError.PlatformError | Cause.TimeoutError | S.SchemaError,
    ChildProcessSpawner.ChildProcessSpawner | Path.Path
  > {
    const path = yield* Path.Path
    const output = yield* runSecretProcess(
      ChildProcess.make(
        "zbarimg",
        ["--quiet", "--raw", "--nodbus", "-Sdisable", "-Sqrcode.enable", path.resolve(image)],
        {
          stdin: "ignore",
          stdout: "pipe",
          stderr: "ignore"
        }
      )
    )
    const value = yield* EnrollmentUri.decodeEffect(Str.replace(/\r?\n$/u, "")(output))
    const uri = new URL(Redacted.value(value))
    const seeds = uri.searchParams.getAll("secret")
    const [seed] = seeds
    if (seeds.length !== 1 || !/^[A-Z2-7]+={0,6}$/iu.test(seed ?? "")) {
      return yield* RepoError.make({ path: "zbarimg", message: "The enrollment URI needs one Base32 seed." })
    }
    return value
  },
  secretFailure({
    path: "secrets import-qr",
    message: "Supply an image file with exactly one TOTP enrollment QR. Check that zbarimg is installed."
  })
)

/**
 * Accepts one explicitly submitted paste in a masked local dialog.
 *
 * @category programs
 */
export const readSecretPaste = (destination: PasswordDestination) =>
  Effect.fnUntraced(
    function* (
      env: R.ReadonlyRecord<string, string>
    ): Effect.fn.Return<
      Redacted.Redacted<string>,
      RepoError | PlatformError.PlatformError | Cause.TimeoutError | S.SchemaError,
      ChildProcessSpawner.ChildProcessSpawner
    > {
      const output = yield* runSecretProcess(
        ChildProcess.make(
          "kdialog",
          [
            "--title",
            "Store a new secret in 1Password",
            "--password",
            `Paste one new secret of at least five characters for vault “${destination.vault}”, item “${destination.title}”. Copy and paste only inside this private session.`
          ],
          { env, extendEnv: false, stdin: "ignore", stdout: "pipe", stderr: "ignore", forceKillAfter: "2 seconds" }
        )
      )
      return yield* PastedSecret.decodeEffect(Str.replace(/\r?\n$/u, "")(output))
    },
    secretFailure({
      path: "secrets paste",
      message:
        "The private dialog did not return a single-line secret of at least five characters within 30 seconds. Check kdialog before retrying."
    })
  )

/**
 * Runs the 1Password commands and keeps verification output within the vault service.
 *
 * @category layers
 */
export const secretVaultLive = Layer.effect(
  SecretVault,
  Effect.gen(function* () {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const store: SecretVaultShape["store"] = Effect.fnUntraced(
      function* ({
        destination: { title, vault },
        value,
        kind
      }: Parameters<SecretVaultShape["store"]>[0]): Effect.fn.Return<
        string,
        S.SchemaError | RepoError | PlatformError.PlatformError | Cause.TimeoutError
      > {
        const field = kind === "Totp" ? "otp" : "password"
        const template = yield* field === "otp"
          ? TotpItem.encodeEffect({ fields: [{ id: "otp", type: "OTP", label: "one-time password", value }] })
          : PasswordItem.encodeEffect({
              fields: [{ id: "password", type: "CONCEALED", purpose: "PASSWORD", value }]
            })
        // op reads a template only from a real pipe, so a shell's cat hands it the stream.
        const answer = yield* runSecretProcess(
          ChildProcess.make(
            "sh",
            [
              ...pipedOp,
              "item",
              "create",
              "-",
              "--category",
              field === "otp" ? "login" : "password",
              "--title",
              title,
              "--vault",
              vault,
              "--format",
              "json"
            ],
            {
              stdin: Stream.make(template).pipe(Stream.encodeText),
              stdout: "pipe",
              stderr: "ignore"
            }
          )
        ).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner))
        const reference = yield* referenceOfCreated(field)(answer)
        const stored = yield* runSecretProcess(
          ChildProcess.make("op", ["read", reference, "--no-newline"], {
            stdin: "ignore",
            stdout: "pipe",
            stderr: "ignore"
          })
        ).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner))
        // A TOTP field reads back as its current code, so the seed is checked by the code it yields.
        const held = field === "otp" ? /^[0-9]{6,8}$/u.test(stored) : stored === Redacted.value(value)
        if (!held) return yield* RepoError.make({ path: "op", message: "The vault did not hold the value written." })
        return reference
      },
      secretFailure({
        path: "op",
        message:
          "1Password could not confirm the write and read-back. Run op-doctor and inspect the requested vault before retrying."
      })
    )
    const generate: SecretVaultShape["generate"] = Effect.fnUntraced(
      function* ({
        title,
        vault
      }: PasswordDestination): Effect.fn.Return<
        SecretReceipt,
        S.SchemaError | RepoError | PlatformError.PlatformError | Cause.TimeoutError,
        Digest.Digest
      > {
        const reference = yield* runSecretProcess(
          ChildProcess.make(
            "op",
            [
              "item",
              "create",
              "--category",
              "password",
              "--generate-password=letters,digits,symbols,32",
              "--title",
              title,
              "--vault",
              vault,
              "--format",
              "json"
            ],
            { stdin: "ignore", stdout: "pipe", stderr: "ignore" }
          )
        ).pipe(
          Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
          Effect.flatMap(referenceOfCreated("password"))
        )
        const password = yield* runSecretProcess(
          ChildProcess.make("op", ["read", reference, "--no-newline"], {
            stdin: "ignore",
            stdout: "pipe",
            stderr: "ignore"
          })
        ).pipe(
          Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
          Effect.flatMap(GeneratedPassword.decodeEffect)
        )
        return yield* receiptOf(reference)(password)
      },
      secretFailure({
        path: "op",
        message:
          "1Password could not confirm password generation and read-back. Run op-doctor and inspect the requested vault before retrying."
      })
    )
    return SecretVault.of({ store, generate })
  })
)

/**
 * Signs the GitHub App JWT in memory and mints a repository-scoped token.
 *
 * @category layers
 */
export const gitHubSecretProvider = Layer.effect(
  GitHubSecretProvider,
  Effect.gen(function* () {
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
        const key = yield* runSecretProcess(
          ChildProcess.make("op", ["read", request.keyRef], { stdin: "ignore", stdout: "pipe", stderr: "ignore" })
        ).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner), Effect.map(Redacted.make))
        const now = Math.floor((yield* Clock.currentTimeMillis) / 1000)
        const claims = yield* JwtClaims.encodeEffect({ iss: request.appId, iat: now - 60, exp: now + 540 })
        const unsigned = `eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.${Base64Url.encode(claims)}`
        const pem = Redacted.value(key)
        const keyFormat = Str.includes("RSA PRIVATE KEY")(pem) ? KeyFormat.pkcs1 : KeyFormat.pkcs8
        const signingKey = yield* KeyFormat.decodePrivate(KeyFormat.pem(keyFormat), Signature.rsaPkcs1v15Sha256, pem)
        const signed = yield* signature.sign(signingKey, new TextEncoder().encode(unsigned))
        const jwt = Redacted.make(`${unsigned}.${Base64Url.encode(signed)}`)
        const body = yield* MintBody.encodeEffect({
          repositories: [request.repository],
          permissions: request.permissions
        })
        const response = yield* client.execute(
          HttpClientRequest.post(
            `https://api.github.com/app/installations/${request.installationId}/access_tokens`
          ).pipe(auth(jwt), HttpClientRequest.bodyText(body, "application/json"))
        )
        if (response.status !== 201)
          return yield* RepoError.make({ path: "github", message: "GitHub refused the token request." })
        const text = yield* response.text
        const answer = yield* TokenAnswer.decodeEffect(text)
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
          HttpClientRequest.delete("https://api.github.com/installation/token").pipe(auth(token))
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
  })
)

/**
 * Mints an account-scoped, expiring token with the minting credential read from 1Password.
 *
 * @category layers
 */
export const cloudflareSecretProvider = Layer.effect(
  CloudflareSecretProvider,
  Effect.gen(function* () {
    const client = yield* HttpClient.HttpClient
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const minter = (request: CloudflareMint) =>
      runSecretProcess(
        ChildProcess.make("op", ["read", "--no-newline", request.keyRef], {
          stdin: "ignore",
          stdout: "pipe",
          stderr: "ignore"
        })
      ).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner), Effect.map(Redacted.make))
    const cloudflare = (token: Redacted.Redacted<string>) => (request: HttpClientRequest.HttpClientRequest) =>
      pipe(
        request,
        HttpClientRequest.bearerToken(token),
        HttpClientRequest.setHeaders({ accept: "application/json", "user-agent": "inventory-import-cli" })
      )
    const mint: CloudflareSecretProviderShape["mint"] = Effect.fnUntraced(
      function* (
        request: CloudflareMint
      ): Effect.fn.Return<
        { readonly token: Redacted.Redacted<string>; readonly id: string },
        RepoError | Cause.TimeoutError | PlatformError.PlatformError | S.SchemaError | HttpClientError.HttpClientError
      > {
        const key = yield* minter(request)
        const now = yield* DateTime.now
        const expires = now.pipe(DateTime.add({ minutes: request.minutes }))
        const body = yield* CloudflareMintBody.encodeEffect({
          name: request.title,
          policies: [
            {
              effect: "allow",
              resources: R.singleton(`com.cloudflare.api.account.${request.accountId}`, "*"),
              permission_groups: A.map(request.permissionGroups, (id) => ({ id }))
            }
          ],
          expires_on: expires.pipe(DateTime.formatIso, Str.replace(/\.[0-9]{3}Z$/u, "Z"))
        })
        const response = yield* client.execute(
          HttpClientRequest.post("https://api.cloudflare.com/client/v4/user/tokens").pipe(
            cloudflare(key),
            HttpClientRequest.bodyText(body, "application/json")
          )
        )
        if (response.status !== 200)
          return yield* RepoError.make({ path: "cloudflare", message: "Cloudflare refused the token request." })
        const text = yield* response.text
        const answer = yield* CloudflareMintAnswer.decodeEffect(text)
        return { token: answer.result.value, id: answer.result.id }
      },
      Effect.timeout("45 seconds"),
      secretFailure({
        path: "cloudflare",
        message:
          "Cloudflare did not return a token. Check the account ID, the permission group IDs and the 1Password reference of the minting credential."
      })
    )
    const revoke: CloudflareSecretProviderShape["revoke"] = Effect.fnUntraced(
      function* ({
        request,
        id
      }: {
        readonly request: CloudflareMint
        readonly id: string
      }): Effect.fn.Return<
        void,
        RepoError | Cause.TimeoutError | PlatformError.PlatformError | HttpClientError.HttpClientError
      > {
        const key = yield* minter(request)
        const response = yield* client.execute(
          HttpClientRequest.delete(`https://api.cloudflare.com/client/v4/user/tokens/${id}`).pipe(cloudflare(key))
        )
        if (response.status !== 200)
          return yield* RepoError.make({ path: "cloudflare", message: "Cloudflare did not revoke the token." })
      },
      Effect.timeout("30 seconds"),
      secretFailure({
        path: "cloudflare",
        message: "Cloudflare could not confirm revocation. The token still expires at its set time."
      })
    )
    return CloudflareSecretProvider.of({ mint, revoke })
  })
)

/**
 * The live transports of the secret commands, with redirects disabled for the authenticated requests.
 *
 * @category layers
 */
export const secretCaptureLive = Layer.mergeAll(
  secretVaultLive,
  pageSecretSourceLive.pipe(
    Layer.provide(devToolsLive),
    Layer.provide(
      Layer.merge(
        FetchHttpClient.layer.pipe(Layer.provide(Layer.succeed(FetchHttpClient.RequestInit, { redirect: "error" }))),
        Socket.layerWebSocketConstructorGlobal
      )
    )
  ),
  gitHubSecretProvider.pipe(
    Layer.provide(
      Layer.merge(
        FetchHttpClient.layer.pipe(Layer.provide(Layer.succeed(FetchHttpClient.RequestInit, { redirect: "error" }))),
        Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto))
      )
    )
  ),
  cloudflareSecretProvider.pipe(
    Layer.provide(
      FetchHttpClient.layer.pipe(Layer.provide(Layer.succeed(FetchHttpClient.RequestInit, { redirect: "error" })))
    )
  )
)
