/**
 * Canaries for minting an expiring Cloudflare token, its request, its revocation and its failures.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertExitFailure, assertExitSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Console from "effect/Console"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import type * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Sink from "effect/Sink"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../src/Cli.errors.ts"
import { CloudflareMint } from "../src/commands/Secrets/SecretCapture.schema.ts"
import type { CloudflareSecretProviderShape, SecretVaultShape } from "../src/commands/Secrets/SecretCapture.service.ts"
import {
  CloudflareSecretProvider,
  SecretVault,
  cloudflareSecretProvider
} from "../src/commands/Secrets/SecretCapture.service.ts"
import { mintCloudflare } from "../src/commands/Secrets/Secrets.command.ts"

const canary = "cfut_synthetic-cloudflare-canary-0123456789"
const minterCanary = "cfut_synthetic-minting-credential-canary-01"
const tokenId = Str.repeat(32)("a")
const account = Str.repeat(32)("b")
const group = Str.repeat(32)("c")
const vaultId = Str.repeat(26)("v")
const itemId = Str.repeat(26)("i")
const reference = `op://${vaultId}/${itemId}/password`
const input = {
  keyRef: "op://test/minter/password",
  accountId: account,
  permissionGroups: [group],
  minutes: 15,
  vault: "test",
  title: "Synthetic Cloudflare token"
}

const { Exited } = Data.taggedEnum<ChildProcessSpawner.ExitStatus>()

const answer = (stdout: string) =>
  ChildProcessSpawner.makeHandle({
    pid: ChildProcessSpawner.ProcessId(1),
    exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(0)),
    exitStatus: Effect.succeed(Exited({ code: ChildProcessSpawner.ExitCode(0) })),
    isRunning: Effect.succeed(false),
    kill: () => Effect.void,
    stdin: Sink.drain,
    stdout: Stream.make(stdout).pipe(Stream.encodeText),
    stderr: Stream.empty,
    all: Stream.empty,
    getInputFd: () => Sink.drain,
    getOutputFd: () => Stream.empty,
    unref: Effect.succeed(Effect.void)
  })

it.effect(
  "asks Cloudflare for one account, the given groups and an expiry, then revokes by ID with the minting credential",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
    const spawner = ChildProcessSpawner.make((command) => {
      if (!ChildProcess.isStandardCommand(command))
        return Effect.die(RepoError.make({ path: "cloudflare mint test", message: "Expected an op key read" }))
      expect(command.command).toBe("op")
      expect(command.args).toEqual(["read", "--no-newline", input.keyRef])
      return Effect.succeed(answer(minterCanary))
    })
    const http = HttpClient.make((request, url) => {
      expect(request.headers["authorization"] === `Bearer ${minterCanary}`).toBe(true)
      if (request.method === "DELETE") {
        expect(url.href).toBe(`https://api.cloudflare.com/client/v4/user/tokens/${tokenId}`)
        return Effect.succeed(HttpClientResponse.fromWeb(request, Response.json({ success: true }, { status: 200 })))
      }
      expect(request.method).toBe("POST")
      expect(url.href).toBe("https://api.cloudflare.com/client/v4/user/tokens")
      if (!(request.body instanceof HttpBody.Uint8Array))
        return Effect.die(RepoError.make({ path: "cloudflare mint test", message: "Expected a JSON request body" }))
      expect(new TextDecoder().decode(request.body.body)).toBe(
        `{"name":"${input.title}","policies":[{"effect":"allow","resources":{"com.cloudflare.api.account.${account}":"*"},"permission_groups":[{"id":"${group}"}]}],"expires_on":"1970-01-01T00:15:00Z"}`
      )
      return Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          Response.json({ success: true, result: { id: tokenId, value: canary } }, { status: 200 })
        )
      )
    })
    const provider = yield* Layer.build(
      cloudflareSecretProvider.pipe(
        Layer.provide([
          Layer.succeed(ChildProcessSpawner.ChildProcessSpawner, spawner),
          Layer.succeed(HttpClient.HttpClient, http)
        ])
      )
    )
    const request = CloudflareMint.make({ ...input, permissionGroups: [group] })
    const minted = yield* CloudflareSecretProvider.use(({ mint, revoke }) =>
      mint(request).pipe(Effect.tap((token) => revoke({ request, id: token.id })))
    ).pipe(Effect.provideContext(provider))
    expect(Redacted.value(minted.token) === canary).toBe(true)
    expect(minted.id).toBe(tokenId)
  })
)

const exercise = Effect.fnUntraced(function* ({
  program,
  stored
}: {
  readonly program: Effect.Effect<void, RepoError, CloudflareSecretProvider | SecretVault | Digest.Digest>
  readonly stored: Effect.Effect<string, RepoError>
}): Effect.fn.Return<{
  readonly exit: Exit.Exit<void, RepoError>
  readonly stdout: ReadonlyArray<string>
  readonly stderr: ReadonlyArray<string>
  readonly minted: number
  readonly revoked: ReadonlyArray<string>
}> {
  const minted = yield* Ref.make(0)
  const revoked = yield* Ref.make(A.empty<string>())
  const stdout: Array<string> = []
  const stderr: Array<string> = []
  const captureConsole: Console.Console = {
    ...console,
    log: (value: unknown) => {
      stdout.push(String(value))
    },
    error: (value: unknown) => {
      stderr.push(String(value))
    }
  }
  const mint: CloudflareSecretProviderShape["mint"] = () =>
    Ref.update(minted, Num.increment).pipe(Effect.as({ token: Redacted.make(canary), id: tokenId }))
  const revoke: CloudflareSecretProviderShape["revoke"] = ({ id }) => Ref.update(revoked, A.append(id))
  const store: SecretVaultShape["store"] = () => stored
  const generate: SecretVaultShape["generate"] = () =>
    Effect.die(RepoError.make({ path: "cloudflare mint test", message: "Unexpected generation" }))
  const exit = yield* program.pipe(
    Effect.provideService(Console.Console, captureConsole),
    Effect.provide([
      Digest.layerWebCrypto,
      Layer.succeed(CloudflareSecretProvider, CloudflareSecretProvider.of({ mint, revoke })),
      Layer.succeed(SecretVault, SecretVault.of({ store, generate }))
    ]),
    Effect.exit
  )
  expect(A.some(stdout, Str.includes(canary))).toBe(false)
  expect(A.some(stderr, Str.includes(canary))).toBe(false)
  return { exit, stdout, stderr, minted: yield* Ref.get(minted), revoked: yield* Ref.get(revoked) }
})

it.effect(
  "prints only the receipt once the vault holds the token",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const run = yield* exercise({ program: mintCloudflare(input), stored: Effect.succeed(reference) })
    assertExitSuccess(run.exit, undefined)
    expect(run.stdout).toHaveLength(1)
    expect(run.stdout[0]).toMatch(
      new RegExp(
        `^\\{"reference":"${reference}","length":${canary.length},"prefix":"cfut","hash":"[0-9a-f]{8}"\\}$`,
        "u"
      )
    )
    expect(run.revoked).toEqual([])
  })
)

it.effect(
  "revokes the token by its ID when the vault cannot confirm the write",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const run = yield* exercise({
      program: mintCloudflare(input),
      stored: Effect.fail(RepoError.make({ path: "op", message: canary }))
    })
    assertExitFailure(
      run.exit,
      Cause.fail(
        RepoError.make({
          path: "op",
          message:
            "1Password could not confirm the write and read-back. Run op-doctor and inspect the requested vault before retrying."
        })
      )
    )
    expect(run.stdout).toEqual([])
    expect(run.revoked).toEqual([tokenId])
  })
)

it.effect.each([
  { ...input, minutes: 2 },
  { ...input, minutes: 1441 },
  { ...input, permissionGroups: [] },
  { ...input, accountId: "not-an-account" },
  { ...input, permissionGroups: ["Access: Apps and Policies Write"] }
])(
  "refuses a request Cloudflare should not see, before minting",
  Effect.fnUntraced(function* (request: Parameters<typeof mintCloudflare>[0]): Effect.fn.Return<void> {
    const run = yield* exercise({ program: mintCloudflare(request), stored: Effect.succeed(reference) })
    assertExitFailure(
      run.exit,
      Cause.fail(
        RepoError.make({
          path: "secrets mint-cloudflare",
          message:
            "Supply an op:// reference for the minting credential, a 32-character account ID, at least one permission group ID, minutes from 5 to 1440, a vault, and an item title."
        })
      )
    )
    expect(run.minted).toBe(0)
  })
)
