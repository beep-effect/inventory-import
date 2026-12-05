/**
 * Canaries for the mint command's receipt, transport and failure output.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Sink from "effect/Sink"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as KeyFormat from "effect/crypto/KeyFormat"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Signature from "effect/crypto/Signature"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../src/Cli.errors.ts"
import { sayEnding } from "../src/Ending.rules.ts"
import { gitHubSecretProvider, secretVaultLive } from "../src/commands/Secrets/SecretCapture.layer.ts"
import { GitHubMint } from "../src/commands/Secrets/SecretCapture.schema.ts"
import { GitHubSecretProvider } from "../src/commands/Secrets/SecretCapture.service.ts"
import { mintGitHub } from "../src/commands/Secrets/Secrets.command.ts"

const canary = "ghs_synthetic-blind-capture-canary"
const token = Redacted.make(canary)
const vaultId = Str.repeat(26)("v")
const itemId = Str.repeat(26)("i")
const reference = `op://${vaultId}/${itemId}/password`
const input = {
  appId: "123",
  installationId: "456",
  repository: "inventory-import",
  keyRef: "op://test/app/key",
  vault: "test",
  title: "Synthetic blind capture"
}

const decodeTemplate = S.decodeUnknownEffect(
  S.fromJsonString(S.Struct({ fields: S.Tuple([S.Struct({ value: S.RedactedFromValue(S.String) })]) }))
)

const answer = (stdout: string) => (code: number) => {
  const bytes = Stream.make(stdout).pipe(Stream.encodeText)
  const stderr = Stream.make(canary).pipe(Stream.encodeText)
  const status = ChildProcessSpawner.ExitCode(code)
  return ChildProcessSpawner.makeHandle({
    pid: ChildProcessSpawner.ProcessId(1),
    exitCode: Effect.succeed(status),
    exitStatus: Effect.succeed({ _tag: "Exited", code: status }),
    isRunning: Effect.succeed(false),
    kill: () => Effect.void,
    stdin: Sink.drain,
    stdout: bytes,
    stderr,
    all: stderr,
    getInputFd: () => Sink.drain,
    getOutputFd: () => Stream.empty,
    unref: Effect.succeed(Effect.void)
  })
}

const exercise = Effect.fnUntraced(function* ({
  mint,
  output,
  verifyCode
}: {
  readonly mint: Effect.Effect<Redacted.Redacted<string>, RepoError>
  readonly output: string
  readonly verifyCode: number
}): Effect.fn.Return<{
  readonly exit: Exit.Exit<void, RepoError>
  readonly stdout: ReadonlyArray<string>
  readonly stderr: ReadonlyArray<string>
  readonly logs: ReadonlyArray<string>
  readonly calls: ReadonlyArray<ReadonlyArray<string>>
  readonly revoked: number
}> {
  const calls = yield* Ref.make(A.empty<ReadonlyArray<string>>())
  const revoked = yield* Ref.make(0)
  const spawner = ChildProcessSpawner.make(
    Effect.fnUntraced(function* (
      command: ChildProcess.Command
    ): Effect.fn.Return<ChildProcessSpawner.ChildProcessHandle, PlatformError.PlatformError> {
      if (!ChildProcess.isStandardCommand(command)) return yield* Effect.die("Expected one op process")
      expect(command.command).toBe("op")
      const args = A.filter(command.args, P.isString)
      expect(args.length).toBe(command.args.length)
      yield* Ref.update(calls, A.append(args))
      expect(A.some(args, Str.includes(canary))).toBe(false)
      expect(command.options.stderr).toBe("ignore")
      if (A.contains(command.args, "create")) {
        const stdin = command.options.stdin
        if (!Stream.isStream(stdin)) return yield* Effect.die("Expected a stdin stream")
        const template = yield* stdin.pipe(
          Stream.decodeText(),
          Stream.mkString,
          Effect.flatMap(decodeTemplate),
          Effect.catch(() => Effect.die("The op template could not be decoded"))
        )
        expect(Redacted.value(template.fields[0].value) === canary).toBe(true)
        return answer(output)(0)
      }
      expect(command.options.stdout).toBe("ignore")
      return answer("")(verifyCode)
    })
  )
  const stdout: Array<string> = []
  const stderr: Array<string> = []
  const logs: Array<string> = []
  const captureConsole: Console.Console = {
    ...console,
    log: (value: unknown) => {
      stdout.push(String(value))
    },
    error: (value: unknown) => {
      stderr.push(String(value))
    }
  }
  const exit = yield* mintGitHub(input).pipe(
    Effect.tapCause(sayEnding),
    Effect.provideService(Console.Console, captureConsole),
    Effect.provide([
      Digest.layerWebCrypto,
      Logger.layer([
        Logger.make(({ message }) => {
          logs.push(String(message))
        })
      ]),
      secretVaultLive.pipe(Layer.provide(Layer.succeed(ChildProcessSpawner.ChildProcessSpawner, spawner))),
      Layer.succeed(GitHubSecretProvider, {
        mint: () => mint,
        revoke: (value) => Ref.update(revoked, (count) => count + (Redacted.value(value) === canary ? 1 : 0))
      })
    ]),
    Effect.exit
  )
  expect(A.some(stdout, Str.includes(canary))).toBe(false)
  expect(A.some(stderr, Str.includes(canary))).toBe(false)
  expect(A.some(logs, Str.includes(canary))).toBe(false)
  if (Exit.isFailure(exit)) {
    expect(Str.includes(canary)(Cause.pretty(exit.cause))).toBe(false)
    expect(Str.includes(canary)(String(exit.cause))).toBe(false)
  }
  return { exit, stdout, stderr, logs, calls: yield* Ref.get(calls), revoked: yield* Ref.get(revoked) }
})

const created = `{"id":"${itemId}","vault":{"id":"${vaultId}"},"fields":[{"value":"${canary}"}]}`

it.effect("prints only the receipt once op has consumed stdin and verified the reference", () =>
  Effect.gen(function* () {
    const run = yield* exercise({ mint: Effect.succeed(token), output: created, verifyCode: 0 })
    expect(Exit.isSuccess(run.exit)).toBe(true)
    expect(run.stdout).toEqual([
      `{"reference":"${reference}","length":${canary.length},"prefix":"ghs_","hash":"d1363cf8"}`
    ])
    expect(run.stderr).toEqual([])
    expect(run.logs).toEqual([])
    expect(run.revoked).toBe(0)
    expect(run.calls).toEqual([
      [
        "item",
        "create",
        "-",
        "--category",
        "password",
        "--title",
        input.title,
        "--vault",
        input.vault,
        "--format",
        "json"
      ],
      ["read", reference]
    ])
  })
)

it.effect.each([
  Effect.fail(RepoError.make({ path: "github", message: canary })),
  Effect.die({ message: canary, cause: canary })
])("drops the provider's failure and defect details without invoking op", (mint) =>
  Effect.gen(function* () {
    const run = yield* exercise({ mint, output: created, verifyCode: 0 })
    expect(Exit.isFailure(run.exit)).toBe(true)
    expect(run.stderr).toEqual([
      "GitHub token minting failed. Check the App and installation IDs, repository access, and the 1Password key reference."
    ])
    expect(run.stdout).toEqual([])
    expect(run.calls).toEqual([])
  })
)

it.effect.each([
  { output: canary, code: 0, calls: 1 },
  { output: created, code: 1, calls: 2 }
])("suppresses op diagnostics and revokes the token when storage cannot be verified", ({ output, code, calls }) =>
  Effect.gen(function* () {
    const run = yield* exercise({ mint: Effect.succeed(token), output, verifyCode: code })
    expect(Exit.isFailure(run.exit)).toBe(true)
    expect(run.stdout).toEqual([])
    expect(run.stderr).toEqual([
      "1Password could not confirm the write and read-back. Run op-doctor and inspect the requested vault before retrying."
    ])
    expect(run.calls).toHaveLength(calls)
    expect(run.revoked).toBe(1)
  })
)

it.effect("exchanges an in-memory RSA-signed JWT for a repository-scoped token", () =>
  Effect.gen(function* () {
    const signature = yield* Signature.Signature
    const pair = yield* signature.generateKeyPair(Signature.rsaPkcs1v15Sha256)
    const pem = yield* KeyFormat.encode(KeyFormat.pem(KeyFormat.pkcs8), pair.privateKey)
    const spawner = ChildProcessSpawner.make((command) => {
      if (!ChildProcess.isStandardCommand(command)) return Effect.die("Expected an op key read")
      expect(command.command).toBe("op")
      expect(command.args).toEqual(["read", input.keyRef])
      return Effect.succeed(answer(pem)(0))
    })
    const http = HttpClient.make((request, url) => {
      expect(request.method).toBe("POST")
      expect(url.href).toBe("https://api.github.com/app/installations/456/access_tokens")
      expect(
        /^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(request.headers["authorization"] ?? "")
      ).toBe(true)
      if (request.body._tag !== "Uint8Array") return Effect.die("Expected a JSON request body")
      expect(new TextDecoder().decode(request.body.body)).toBe(
        '{"repositories":["inventory-import"],"permissions":{"metadata":"read"}}'
      )
      return Effect.succeed(HttpClientResponse.fromWeb(request, Response.json({ token: canary }, { status: 201 })))
    })
    const provider = gitHubSecretProvider.pipe(
      Layer.provide([
        Layer.succeed(ChildProcessSpawner.ChildProcessSpawner, spawner),
        Layer.succeed(HttpClient.HttpClient, http)
      ])
    )
    const value = yield* GitHubSecretProvider.use(({ mint }) => mint(GitHubMint.make(input))).pipe(
      Effect.provide(provider)
    )
    expect(Redacted.value(value) === canary).toBe(true)
  }).pipe(Effect.provide(Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto))))
)
