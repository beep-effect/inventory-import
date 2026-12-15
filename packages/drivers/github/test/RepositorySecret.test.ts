import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Base64 from "effect/encoding/Base64"

import { GitHubError } from "@beep/github/GitHubError"
import type { SecretScope } from "@beep/github/RepositorySecret"
import { RepositorySecret, SecretInfo } from "@beep/github/RepositorySecret"
import { UnknownValue } from "@beep/schema/Wire"

import { secretFixture } from "./support/fixtures.ts"
import type { FixtureRan, FixtureRun } from "./support/services.ts"
import { runOverFixture, runOverScript } from "./support/services.ts"

const CURVE25519_PUBLIC_KEY = { key: Base64.encode(new Uint8Array(32).fill(7)), key_id: "key-123" }

const run = <A, E>(
  given: Omit<FixtureRun<RepositorySecret, A, E>, "service">
): Effect.Effect<FixtureRan<A>, E, Scope.Scope> => runOverFixture({ service: RepositorySecret.layer, ...given })

const SCOPES: ReadonlyArray<SecretScope> = ["actions", "dependabot", "codespaces"]

const plainNames = (
  infos: ReadonlyArray<SecretInfo>
): Effect.Effect<ReadonlyArray<SecretInfo.Encoded>, S.SchemaError> =>
  Effect.forEach(infos, (info) => SecretInfo.encodeEffect(info), { concurrency: 1 })

describe("RepositorySecret, per store", () => {
  for (const scope of SCOPES) {
    it.effect(
      `set (${scope}) reads that store's public key then PUTs the sealed value`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
        const { requested, routes } = yield* run({
          effect: Effect.flatMap(RepositorySecret, (s) => s.set("TOKEN", Redacted.make("plaintext"), scope)),
          request: {
            [`GET /repos/{owner}/{repo}/${scope}/secrets/public-key`]: Result.succeed(CURVE25519_PUBLIC_KEY),
            [`PUT /repos/{owner}/{repo}/${scope}/secrets/{secret_name}`]: Result.succeed("")
          },
          paginate: {}
        })

        assert.deepStrictEqual(routes, [
          `GET /repos/{owner}/{repo}/${scope}/secrets/public-key`,
          `PUT /repos/{owner}/{repo}/${scope}/secrets/{secret_name}`
        ])

        const put = requested[1]
        assert.strictEqual(put?.params["owner"], "acme")
        assert.strictEqual(put?.params["repo"], "widget")
        assert.strictEqual(put?.params["secret_name"], "TOKEN")
        assert.strictEqual(put?.params["key_id"], "key-123")
        assert.notStrictEqual(put?.params["encrypted_value"], "plaintext")
        assert.isString(put?.params["encrypted_value"])
        const sent = yield* UnknownValue.FromJson.encodeEffect(put?.params)
        assert.notInclude(sent, "plaintext", "the plaintext never appears in the request")
      })
    )

    it.effect(
      `list (${scope}) reads that store's list route`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
        const { value, requested } = yield* run({
          effect: Effect.flatMap(RepositorySecret, (s) => s.list(scope)),
          request: {},
          paginate: {
            [`GET /repos/{owner}/{repo}/${scope}/secrets`]: Result.succeed([
              secretFixture({ name: "A" }),
              secretFixture({ name: "B" })
            ])
          }
        })

        assert.deepStrictEqual(value, [SecretInfo.make({ name: "A" }), SecretInfo.make({ name: "B" })])
        const encoded = yield* plainNames(value)
        assert.deepStrictEqual(encoded, [{ name: "A" }, { name: "B" }])
        assert.deepStrictEqual(requested[0]?.params, { owner: "acme", repo: "widget" })
      })
    )

    it.effect(
      `remove (${scope}) deletes on that store's route`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
        const { value, requested } = yield* run({
          effect: Effect.flatMap(RepositorySecret, (s) => s.remove("TOKEN", scope)),
          request: { [`DELETE /repos/{owner}/{repo}/${scope}/secrets/{secret_name}`]: Result.succeed("") },
          paginate: {}
        })

        assert.isUndefined(value)
        assert.strictEqual(requested[0]?.route, `DELETE /repos/{owner}/{repo}/${scope}/secrets/{secret_name}`)
        assert.deepStrictEqual(requested[0]?.params, { owner: "acme", repo: "widget", secret_name: "TOKEN" })
      })
    )
  }

  it.effect(
    "the data-last forms reach the same store",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { routes } = yield* run({
        effect: Effect.flatMap(RepositorySecret, (s) => s.remove("dependabot")("TOKEN")),
        request: { "DELETE /repos/{owner}/{repo}/dependabot/secrets/{secret_name}": Result.succeed("") },
        paginate: {}
      })

      assert.deepStrictEqual(routes, ["DELETE /repos/{owner}/{repo}/dependabot/secrets/{secret_name}"])
    })
  )
})

describe("RepositorySecret, per environment", () => {
  it.effect(
    "setForEnvironment uses the environment's own public key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { requested, routes } = yield* run({
        effect: Effect.flatMap(RepositorySecret, (s) =>
          s.setForEnvironment("prod", "TOKEN", Redacted.make("plaintext"))
        ),
        request: {
          "GET /repos/{owner}/{repo}/environments/{environment_name}/secrets/public-key":
            Result.succeed(CURVE25519_PUBLIC_KEY),
          "PUT /repos/{owner}/{repo}/environments/{environment_name}/secrets/{secret_name}": Result.succeed({})
        },
        paginate: {}
      })

      assert.deepStrictEqual(routes, [
        "GET /repos/{owner}/{repo}/environments/{environment_name}/secrets/public-key",
        "PUT /repos/{owner}/{repo}/environments/{environment_name}/secrets/{secret_name}"
      ])
      assert.strictEqual(requested[1]?.params["environment_name"], "prod")
      assert.strictEqual(requested[1]?.params["secret_name"], "TOKEN")
      const sent = yield* UnknownValue.FromJson.encodeEffect(requested[1]?.params)
      assert.notInclude(sent, "plaintext")
    })
  )

  it.effect(
    "listForEnvironment and deleteForEnvironment hit the environment routes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const listed = yield* run({
        effect: Effect.flatMap(RepositorySecret, (s) => s.listForEnvironment("prod")),
        request: {},
        paginate: {
          "GET /repos/{owner}/{repo}/environments/{environment_name}/secrets": Result.succeed([
            secretFixture({ name: "A" })
          ])
        }
      })
      assert.deepStrictEqual(listed.value, [SecretInfo.make({ name: "A" })])
      const encoded = yield* plainNames(listed.value)
      assert.deepStrictEqual(encoded, [{ name: "A" }])
      assert.deepStrictEqual(listed.requested[0]?.params, { owner: "acme", repo: "widget", environment_name: "prod" })

      const deleted = yield* run({
        effect: Effect.flatMap(RepositorySecret, (s) => s.deleteForEnvironment("prod", "TOKEN")),
        request: {
          "DELETE /repos/{owner}/{repo}/environments/{environment_name}/secrets/{secret_name}": Result.succeed("")
        },
        paginate: {}
      })
      assert.isUndefined(deleted.value)
      assert.deepStrictEqual(deleted.requested[0]?.params, {
        owner: "acme",
        repo: "widget",
        environment_name: "prod",
        secret_name: "TOKEN"
      })
    })
  )
})

describe("RepositorySecret, when the public key is unusable", () => {
  it.effect(
    "fails typed rather than dying, naming the route it came from",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* run({
        effect: Effect.flatMap(RepositorySecret, (s) => s.set("TOKEN", Redacted.make("plaintext"), "actions")),
        request: {
          "GET /repos/{owner}/{repo}/actions/secrets/public-key": Result.succeed({
            key: "!!! not base64 !!!",
            key_id: "k"
          })
        },
        paginate: {}
      }).pipe(Effect.flip)

      assertTrue(GitHubError.is(error))
      assert.include(error.reason, "public key", "a malformed API public key is input and fails typed, not as a defect")
      const written = yield* UnknownValue.FromJson.encodeEffect(error)
      assert.notInclude(written, "plaintext", "nothing was written")
    })
  )
})

describe("the Redacted seam", () => {
  it.effect(
    "keeps the plaintext out of the obvious leak paths before it is ever sealed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const value = Redacted.make("hunter2")

      assert.notInclude(String(value), "hunter2")
      const json = yield* UnknownValue.FromJson.encodeEffect({ value })
      assert.notInclude(json, "hunter2")
      assert.notInclude(`${value}`, "hunter2")
      assert.strictEqual(Redacted.value(value), "hunter2", "still readable where the code deliberately asks")
    })
  )
})

describe("RepositorySecret key-shape failures", () => {
  for (const size of [0, 31, 33]) {
    for (const scope of SCOPES) {
      it.effect(
        `set (${scope}) fails typed for a ${size}-byte public key without writing`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
          const route = `GET /repos/{owner}/{repo}/${scope}/secrets/public-key`
          const { value, requested } = yield* run({
            effect: Effect.flatMap(RepositorySecret, (s) => s.set("TOKEN", Redacted.make("plaintext"), scope)).pipe(
              Effect.flip
            ),
            request: { [route]: Result.succeed({ key: Base64.encode(new Uint8Array(size)), key_id: "k" }) },
            paginate: {}
          })
          assertTrue(GitHubError.is(value))
          assert.strictEqual(value.kind, "Decode")
          assert.strictEqual(value.operation, route)
          assert.include(value.reason, "32-byte key")
          assert.notInclude(value.reason, "plaintext")
          assert.deepStrictEqual(
            A.map(requested, (call) => call.route),
            [route]
          )
        })
      )
    }

    it.effect(
      `setForEnvironment fails typed for a ${size}-byte public key without writing`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
        const route = "GET /repos/{owner}/{repo}/environments/{environment_name}/secrets/public-key"
        const { value, requested } = yield* run({
          effect: Effect.flatMap(RepositorySecret, (s) =>
            s.setForEnvironment("prod", "TOKEN", Redacted.make("plaintext"))
          ).pipe(Effect.flip),
          request: { [route]: Result.succeed({ key: Base64.encode(new Uint8Array(size)), key_id: "k" }) },
          paginate: {}
        })
        assert.deepStrictEqual(
          A.map(requested, (call) => call.route),
          [route]
        )
        assertTrue(GitHubError.is(value))
        assert.strictEqual(value.kind, "Decode")
        assert.strictEqual(value.operation, route)
        assert.include(value.reason, "32-byte key")
      })
    )
  }
})

describe("SecretInfo boundary", () => {
  it.effect(
    "keeps plain listing fields and rejects a non-string name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const info = SecretInfo.make({ name: "TOKEN" })
      const decoded = yield* SecretInfo.decodeEffect({ name: "TOKEN" })
      assert.deepStrictEqual(decoded, info)
      const encoded = yield* SecretInfo.encodeEffect(info)
      assert.deepStrictEqual(encoded, { name: "TOKEN" })
      yield* Effect.flip(SecretInfo.decodeUnknownEffect({ name: 7 }))
    })
  )
})

/** One listing of the decoding tests: how it is read, the operation a failure names, and the path it requests. */
interface ListingCase {
  readonly label: string
  readonly read: (secrets: RepositorySecret["Service"]) => ReturnType<RepositorySecret["Service"]["list"]>
  readonly operation: string
  readonly path: string
}

const storeListing = (scope: SecretScope): ListingCase => ({
  label: scope,
  read: (secrets) => secrets.list(scope),
  operation: "RepositorySecret.list",
  path: `/repos/acme/widget/${scope}/secrets`
})

const LISTINGS: ReadonlyArray<ListingCase> = [
  ...A.map(SCOPES, storeListing),
  {
    label: "environment",
    read: (secrets) => secrets.listForEnvironment("prod"),
    operation: "RepositorySecret.listForEnvironment",
    path: "/repos/acme/widget/environments/prod/secrets"
  }
]

describe("RepositorySecret list response decoding", () => {
  for (const listing of LISTINGS) {
    for (const [kind, name] of [
      ["numeric", 42],
      ["null", null]
    ] as const) {
      it.effect(
        `${listing.label} list rejects a ${kind} name in the typed channel`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
          const { value: error } = yield* runOverScript({
            service: RepositorySecret.layer,
            replies: [{ status: 200, body: { total_count: 2, secrets: [{ name: "A" }, { name }] } }],
            effect: Effect.flatMap(RepositorySecret, listing.read).pipe(Effect.flip)
          })
          assertTrue(GitHubError.is(error))
          assert.strictEqual(error.kind, "Decode")
          assert.strictEqual(error.operation, listing.operation)
        })
      )
    }

    it.effect(
      `${listing.label} list returns selected plain names in API order`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
        const { value, script } = yield* runOverScript({
          service: RepositorySecret.layer,
          replies: [
            {
              status: 200,
              body: {
                total_count: 2,
                secrets: [
                  { name: "B", created_at: "ignored" },
                  { name: "A", updated_at: "ignored" }
                ]
              }
            }
          ],
          effect: Effect.flatMap(RepositorySecret, listing.read)
        })
        const encoded = yield* plainNames(value)
        assert.deepStrictEqual(encoded, [{ name: "B" }, { name: "A" }])
        assert.deepStrictEqual(value, [SecretInfo.make({ name: "B" }), SecretInfo.make({ name: "A" })])
        assert.strictEqual(script.calls[0]?.path, listing.path)
      })
    )
  }
})
