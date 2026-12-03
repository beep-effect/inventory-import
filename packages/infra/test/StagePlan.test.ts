/**
 * What each stage gets, held to Benjamin's decisions: production alone has the real address and a model key and is
 * never seeded; a name that is no stage of this app is refused, so a deploy without --stage stops.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertNone, assertSome, assertSuccess } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { AccessEmails, PreviewPlan, StageName, StagePlan, strayEntryOf } from "@beep/infra/Stage"
import {
  MissingModelKey,
  MissingPreviewAccess,
  MissingPreviewPassword,
  MissingPreviewToken,
  MissingSignUpList,
  UnknownStage,
  UnreadableCollector,
  UnreadableSignUpList,
  accessEmailsFor,
  anyPreviewStage,
  givenPreviewAccess,
  givenPreviewToken,
  givenSignUpList,
  givenTestPassword,
  kindOf,
  modelCollectorFor,
  modelKeyFor,
  planFor,
  signUpListFor,
  telemetryFor,
  testPasswordOf
} from "@beep/infra/StagePlan"

import { planOf } from "./planOf.ts"

const collector = {
  to: "collector",
  address: "TELEMETRY_COLLECTOR_URL",
  authorization: "TELEMETRY_COLLECTOR_AUTHORIZATION"
}

const privateAddress = "private-preview-marker@example.test"
const invalidEntry = "invalid-preview-marker"
const privateInvalidList = `${privateAddress}, ${invalidEntry}`

const expectPrivateDiagnostic = (message: string): void => {
  expect(message).not.toContain(privateAddress)
  expect(message).not.toContain("private-preview-marker")
  expect(message).not.toContain(invalidEntry)
}

describe("the plan of a stage", () => {
  it("production answers at the real address, holds no seed, and reads its model key and sign-up list at deploy", () => {
    expect(planOf("prod")).toEqual({
      stage: "prod",
      kind: "production",
      address: { at: "hostname", hostname: "inventory.beep-effect.com", zone: "beep-effect.com" },
      seeds: [],
      modelKey: { from: "environment", variable: "OPENROUTER_API_KEY" },
      signUp: { from: "environment", variable: "SIGN_UP" },
      access: { from: "nowhere" },
      telemetry: collector,
      deployed: true
    })
  })

  it("only staging and production name a collector for Cloudflare's telemetry", () => {
    expect(
      A.map(["prod", "pr-42", "staging", "test_ben", "dev_ben"], (stage) => [stage, planOf(stage).telemetry])
    ).toEqual([
      ["prod", collector],
      ["pr-42", { to: "nowhere" }],
      ["staging", collector],
      ["test_ben", { to: "nowhere" }],
      ["dev_ben", { to: "nowhere" }]
    ])
  })

  describe("where a stage's telemetry goes", () => {
    const staging = { stage: "staging", source: planOf("staging").telemetry }

    it("is the collector's two paths, with the header it was given", () => {
      expect(
        telemetryFor({
          ...staging,
          address: O.some(" https://otel.example.test/otlp/ "),
          authorization: O.some("Basic abc")
        })
      ).toEqual(
        Result.succeed(
          O.some({
            collector: "https://otel.example.test/otlp",
            traces: "https://otel.example.test/otlp/v1/traces",
            logs: "https://otel.example.test/otlp/v1/logs",
            authorization: O.some("Basic abc")
          })
        )
      )
    })

    it("sends both signals to a collector that needs no authorization", () => {
      const base = "https://otel.example.test/otlp"
      const destinations = telemetryFor({ ...staging, address: O.some(`${base}///`), authorization: O.none() })
      assertSuccess(
        destinations,
        O.some({
          collector: base,
          traces: `${base}/v1/traces`,
          logs: `${base}/v1/logs`,
          authorization: O.none()
        })
      )
      expect(modelCollectorFor(destinations.success)).toEqual(O.some({ url: base, authorization: O.none() }))
    })

    it("is nowhere while no address is named, with or without a header", () => {
      expect(telemetryFor({ ...staging, address: O.none(), authorization: O.some("Basic abc") })).toEqual(
        Result.succeed(O.none())
      )
      expect(
        telemetryFor({
          stage: "prod",
          source: planOf("prod").telemetry,
          address: O.none(),
          authorization: O.none<string>()
        })
      ).toEqual(Result.succeed(O.none()))
    })

    it("is nowhere for a preview, a test stage and a personal one, whatever the variables hold", () => {
      expect(
        A.map(["pr-42", "test_ben", "dev_ben"], (stage) =>
          telemetryFor({
            stage,
            source: planOf(stage).telemetry,
            address: O.some("https://otel.example.test"),
            authorization: O.some("Basic abc")
          })
        )
      ).toEqual([Result.succeed(O.none()), Result.succeed(O.none()), Result.succeed(O.none())])
    })

    it("hands the model's Worker the same collector, base address and header, where the site's telemetry goes, and none elsewhere", () => {
      // Benjamin, 2026-11-26, "Same rule, same collector": the Worker's own default is none, so a stage the rule sends
      // somewhere must hand it the collector, and one it sends nowhere must hand it nothing.
      const handed: {
        (
          address: O.Option<string>
        ): (
          stage: string
        ) => Result.Result<
          O.Option<{ readonly url: string; readonly authorization: O.Option<string> }>,
          UnreadableCollector
        >
        (
          stage: string,
          address: O.Option<string>
        ): Result.Result<
          O.Option<{ readonly url: string; readonly authorization: O.Option<string> }>,
          UnreadableCollector
        >
      } = dual(
        2,
        (
          stage: string,
          address: O.Option<string>
        ): Result.Result<
          O.Option<{ readonly url: string; readonly authorization: O.Option<string> }>,
          UnreadableCollector
        > =>
          Result.map(
            telemetryFor({ stage, source: planOf(stage).telemetry, address, authorization: O.some("Basic abc") }),
            modelCollectorFor
          )
      )
      const given = O.some("https://otel.example.test/otlp/")
      const toCollector = O.some({ url: "https://otel.example.test/otlp", authorization: O.some("Basic abc") })
      expect(
        A.map(["prod", "staging", "pr-42", "test_ben", "dev_ben"], (stage) => [stage, handed(stage, given)])
      ).toEqual([
        ["prod", Result.succeed(toCollector)],
        ["staging", Result.succeed(toCollector)],
        ["pr-42", Result.succeed(O.none())],
        ["test_ben", Result.succeed(O.none())],
        ["dev_ben", Result.succeed(O.none())]
      ])
      expect([handed("prod", O.none()), handed("staging", O.none())]).toEqual([
        Result.succeed(O.none()),
        Result.succeed(O.none())
      ])
    })

    it("stops on an address that is not https, has a query, or is no address", () => {
      for (const address of [
        "http://otel.example.test",
        "https://otel.example.test/v1?key=abc",
        "otel.example.test",
        "https://",
        "https://otel.example.test/otlp#frag",
        `https://otel.example.test/${Str.repeat(2000)("a")}`,
        // The shape is right and no URL has it: a port past 65535, and a host no address has.
        "https://otel.example.test:65536/otlp",
        "https://999.999.999.999/otlp"
      ]) {
        const stopped = telemetryFor({ ...staging, address: O.some(address), authorization: O.none<string>() })
        assertFailure(stopped, UnreadableCollector.make({ stage: "staging", variable: "TELEMETRY_COLLECTOR_URL" }))
        expect(stopped.failure.message).toContain("TELEMETRY_COLLECTOR_URL is not an https address without a query")
      }
    })

    it("names a stage of this app in its refusal, never any text", () => {
      assertNone(S.decodeOption(UnreadableCollector.fields.stage)("live_ben"))
    })
  })

  it("only a preview is behind Cloudflare Access, and reads who may open it at deploy", () => {
    expect(
      A.map(["prod", "pr-42", "staging", "test_ben", "dev_ben"], (stage) => [stage, planOf(stage).access])
    ).toEqual([
      ["prod", { from: "nowhere" }],
      ["pr-42", { from: "environment", variable: "PREVIEW_ACCESS" }],
      ["staging", { from: "nowhere" }],
      ["test_ben", { from: "nowhere" }],
      ["dev_ben", { from: "nowhere" }]
    ])
  })

  describe("who may open a preview", () => {
    const preview = { stage: "pr-42", source: planOf("pr-42").access }

    it("is the emails it is given, lower case, without the spaces around them, each held Redacted", () => {
      // Opened to compare: two `Redacted` values look alike to `toEqual` whatever they hold.
      const opened = (given: string) =>
        Result.map(accessEmailsFor({ ...preview, given: O.some(given) }), O.map(A.map(Redacted.value)))
      expect(opened("Ben@Example.test, qa@example.test")).toEqual(
        Result.succeed(O.some(["ben@example.test", "qa@example.test"]))
      )
      expect(opened("one@example.test")).toEqual(Result.succeed(O.some(["one@example.test"])))
      expect(
        Result.map(accessEmailsFor({ ...preview, given: O.some("one@example.test") }), O.map(A.map(String)))
      ).toEqual(Result.succeed(O.some(["<redacted:Email>"])))
    })

    it("refuses an email with no dot after its @, as the kit's rule does", () => {
      assertFailure(
        accessEmailsFor({ ...preview, given: O.some("ben@example.test, dana@localhost") }),
        MissingPreviewAccess.make({ stage: "pr-42", variable: "PREVIEW_ACCESS", reason: "unreadable" })
      )
    })

    it("stops with none, and says how to set it without repeating anything", () => {
      const stopped = accessEmailsFor({ ...preview, given: O.none() })
      assertFailure(stopped, MissingPreviewAccess.make({ stage: "pr-42", variable: "PREVIEW_ACCESS", reason: "unset" }))
      expect(stopped.failure.message).toBe(
        'Stage "pr-42" has no list of who may open it: PREVIEW_ACCESS is not set, so the preview would answer anyone. ' +
          "Make a 1Password item whose field holds the emails, separated by commas, write " +
          'PREVIEW_ACCESS="op://<vault>/<item>/<field>" in packages/infra/env/op.env.local, and deploy the ' +
          "repository's stack (bun run beep infra setup --staging), which writes it to the preview environment as a secret"
      )
    })

    it("stops on a list with a piece that is no email, and never repeats what it was given", () => {
      for (const given of [
        "",
        " ",
        "ben@example.test,",
        "ben@example.test; qa@example.test",
        privateInvalidList,
        "everyone",
        "@example.test",
        `${Str.repeat(250)("a")}@example.test`,
        A.join(A.replicate("someone@example.test", 200), ",")
      ]) {
        const stopped = accessEmailsFor({ ...preview, given: O.some(given) })
        assertFailure(
          stopped,
          MissingPreviewAccess.make({ stage: "pr-42", variable: "PREVIEW_ACCESS", reason: "unreadable" })
        )
        expectPrivateDiagnostic(stopped.failure.message)
      }
    })

    it("a stage with no policy reads nothing, whatever the variable holds", () => {
      expect(
        A.map(["prod", "staging", "test_ben", "dev_ben"], (stage) =>
          accessEmailsFor({ stage, source: planOf(stage).access, given: O.some("ben@example.test") })
        )
      ).toEqual([
        Result.succeed(O.none()),
        Result.succeed(O.none()),
        Result.succeed(O.none()),
        Result.succeed(O.none())
      ])
    })
  })

  describe("the lists the repository's stack writes to GitHub", () => {
    it("writes the previews' list as it was given, and only once it reads as emails", () => {
      const text = "  Ben@Example.test,  qa@example.test "
      const given = Redacted.make(text)
      assertSuccess(given.pipe(O.some, givenPreviewAccess, Result.map(Redacted.value)), text)
      for (const invalid of ["", "ben@example.test,", "everyone", privateInvalidList]) {
        const stopped = Redacted.make(invalid).pipe(O.some, givenPreviewAccess)
        assertFailure(
          stopped,
          MissingPreviewAccess.make({ stage: anyPreviewStage, variable: "PREVIEW_ACCESS", reason: "unreadable" })
        )
        expectPrivateDiagnostic(stopped.failure.message)
      }
      assertFailure(
        givenPreviewAccess(O.none()),
        MissingPreviewAccess.make({ stage: anyPreviewStage, variable: "PREVIEW_ACCESS", reason: "unset" })
      )
    })

    describe("a sign-up list", () => {
      const opened = (given: string) =>
        Result.map(signUpListFor({ stage: "prod", given: Redacted.make(given) }), Redacted.value)

      it("passes on, as it was given, a list of emails or a lone open or closed", () => {
        for (const given of [
          "Owner@Example.test, second@example.test",
          "owner@example.test second@example.test",
          " owner@example.test,, ",
          "open",
          " OPEN ",
          "closed",
          "",
          " , "
        ]) {
          assertSuccess(opened(given), given)
        }
      })

      it("stops on the first entry that is not an email, counted from 1 over the words, and never names it", () => {
        for (const [given, position] of [
          ["owner@example.test, dana@localhost", 2],
          ["open, owner@example.test", 1],
          ["owner@example.test closed", 2],
          ["dana", 1],
          ["open closed", 1],
          [`owner@example.test,,${privateAddress}\t${invalidEntry}`, 3],
          ["owner@example.test ana@example", 2]
        ] as const) {
          const stopped = signUpListFor({ stage: "prod", given: Redacted.make(given) })
          assertFailure(stopped, UnreadableSignUpList.make({ stage: "prod", variable: "SIGN_UP", position }))
          expectPrivateDiagnostic(stopped.failure.message)
          expect(stopped.failure.message).not.toContain("@")
        }
      })

      it("says which stage's list and which entry", () => {
        const production = signUpListFor({ stage: "prod", given: Redacted.make("owner@example.test, dana@localhost") })
        assertFailure(production, UnreadableSignUpList.make({ stage: "prod", variable: "SIGN_UP", position: 2 }))
        expect(production.failure.message).toContain(
          "Production's sign-up list has an entry that is not an email: entry 2 of SIGN_UP."
        )
        const staging = signUpListFor({ stage: "staging", given: Redacted.make("dana") })
        assertFailure(staging, UnreadableSignUpList.make({ stage: "staging", variable: "SIGN_UP", position: 1 }))
        expect(staging.failure.message).toContain(
          'Stage "staging"\'s sign-up list has an entry that is not an email: entry 1 of SIGN_UP.'
        )
      })

      it("sends production to its 1Password field, and any other stage to its own GitHub environment's secret", () => {
        const production = signUpListFor({ stage: "prod", given: Redacted.make("dana") })
        assertFailure(production, UnreadableSignUpList.make({ stage: "prod", variable: "SIGN_UP", position: 1 }))
        expect(production.failure.message).toContain("1Password")
        const staging = signUpListFor({ stage: "staging", given: Redacted.make("dana") })
        assertFailure(staging, UnreadableSignUpList.make({ stage: "staging", variable: "SIGN_UP", position: 1 }))
        expect(staging.failure.message).toContain('Correct the SIGN_UP secret of the "staging" environment in GitHub')
        expect(staging.failure.message).not.toContain("1Password")
      })

      it("finds no stray entry in a list the site's Worker reads, and the first one in a list it refuses", () => {
        assertNone(strayEntryOf(["owner@example.test", "second@example.test"]))
        assertNone(strayEntryOf(["closed"]))
        assertNone(strayEntryOf([]))
        assertSome(strayEntryOf(["owner@example.test", "x@y"]), 2)
      })
    })

    it("stops without production's sign-up list, so a run again never closes production", () => {
      expect(givenSignUpList(O.some("closed"))).toEqual(Result.succeed("closed"))
      const stopped = givenSignUpList(O.none())
      assertFailure(stopped, MissingSignUpList.make({ variable: "SIGN_UP" }))
      expect(stopped.failure.message).toContain("SIGN_UP is not set")
      expect(stopped.failure.message).toContain("op.env.local")
    })
  })

  it("a preview is on workers.dev with the test accounts, no model key, and sign-up closed to everyone", () => {
    expect(planOf("pr-42")).toMatchObject({
      kind: "preview",
      address: { at: "workersDev" },
      seeds: ["organizations", "accounts"],
      modelKey: { from: "nowhere" },
      signUp: { from: "nowhere" }
    })
  })

  it("staging, what main holds, is on workers.dev with the test accounts, no model key, and reads a sign-up list", () => {
    expect(planOf("staging")).toMatchObject({
      kind: "staging",
      address: { at: "workersDev" },
      seeds: ["organizations", "accounts"],
      modelKey: { from: "nowhere" },
      signUp: { from: "environment", variable: "SIGN_UP" },
      deployed: true
    })
  })

  it("a test stage has the test accounts, no model key, and sign-up closed", () => {
    expect(planOf("test_ben")).toMatchObject({
      kind: "test",
      address: { at: "workersDev" },
      seeds: ["organizations", "accounts"],
      modelKey: { from: "nowhere" },
      signUp: { from: "nowhere" },
      deployed: true
    })
  })

  it("a personal stage is not deployed", () => {
    expect(planOf("dev_ben")).toMatchObject({ kind: "personal", deployed: false })
  })

  it("only production is at a host name, holds a model key, and has no seed", () => {
    const others = A.map(["pr-1", "pr-999", "staging", "test_a", "dev_a"], planOf)
    expect(A.every(others, (other) => other.address.at === "workersDev")).toBe(true)
    expect(A.every(others, (other) => other.modelKey.from === "nowhere")).toBe(true)
    expect(A.every(others, (other) => A.isReadonlyArrayNonEmpty(other.seeds))).toBe(true)
  })

  it.each([
    "live_ben",
    "production",
    "prod2",
    "pr-",
    "pr-0",
    "pr-1a",
    "PR-1",
    "pr-1000000000",
    "stage",
    "staging_1",
    "test_",
    `test_${Str.repeat(42)("a")}`,
    `dev_${Str.repeat(42)("a")}`,
    "",
    "prod "
  ])("refuses the stage name %j", (name) => {
    assertFailure(planFor(name), UnknownStage.make({ stage: name }))
  })

  it("says which names are valid when a deploy omits --stage", () => {
    const refused = kindOf("live_ben")
    assertFailure(refused, UnknownStage.make({ stage: "live_ben" }))
    expect(refused.failure.message).toBe(
      '"live_ben" is not a stage of this app. Name one with --stage: prod, staging, pr-<number>, test_<user> or dev_<user>.'
    )
  })

  it("accepts the preview number and owner suffix boundaries", () => {
    assertSuccess(kindOf("pr-1"), "preview")
    assertSuccess(kindOf("pr-999999999"), "preview")
    assertSuccess(kindOf("test_a"), "test")
    assertSuccess(kindOf(`dev_${Str.repeat(41)("a")}`), "personal")
  })

  it("requires encoded seeds and telemetry even when construction supplies defaults", () => {
    const { seeds, ...preview } = planOf("pr-42")
    const { telemetry, ...production } = planOf("prod")
    assertNone(S.decodeUnknownOption(StagePlan)(preview))
    assertNone(S.decodeUnknownOption(StagePlan)(production))
    expect(seeds).toEqual(["organizations", "accounts"])
    expect(telemetry).toEqual(collector)
  })

  it("describes the role of each seed and each email in the allowlist", () => {
    const [organizations, accounts] = PreviewPlan.fields.seeds.schema.elements
    expect(S.resolveAnnotationsKey(organizations)?.description).toBe("The test organizations loaded first")
    expect(S.resolveAnnotationsKey(accounts)?.description).toBe("The test accounts loaded after their organizations")
    const email = AccessEmails.to.value
    expect(S.resolveAnnotationsKey(email)?.description).toBe("An email allowed through the preview gate")
  })

  it.prop("every plan a stage name gives is a valid plan", [StageName], ([name]) => {
    expect(S.is(StagePlan)(planOf(name))).toBe(true)
  })

  // A plan the schema allows is exactly the plan its own stage name gives: no kind can hold another's values, so
  // production is never seeded or given test accounts, and a personal stage is never deployed.
  it.prop("every plan the schema allows is the one its stage name gives", [Arbitrary.schema(StagePlan)], ([value]) => {
    expect(planFor(value.stage)).toEqual(Result.succeed(value))
    expect(testPasswordOf(value) === "none").toBe(value.kind === "production" || value.kind === "personal")
  })

  describe("the password a stage's test accounts take", () => {
    it("is minted for a test stage, given to a preview and to staging, and the repository's only on a developer's machine", () => {
      expect(
        A.map(["prod", "pr-42", "staging", "test_ben", "dev_ben"], (stage) => [stage, testPasswordOf(planOf(stage))])
      ).toEqual([
        ["prod", "none"],
        ["pr-42", "given"],
        ["staging", "given"],
        ["test_ben", "minted"],
        ["dev_ben", "none"]
      ])
    })

    it("a preview takes the password it is given", () => {
      expect(givenTestPassword({ stage: "pr-42", given: O.some("the previews' password") })).toEqual(
        Result.succeed("the previews' password")
      )
    })

    it("staging with none stops too, and says it is the staging environment", () => {
      const stopped = givenTestPassword({ stage: "staging", given: O.none<string>() })
      assertFailure(
        stopped,
        MissingPreviewPassword.make({ stage: "staging", variable: "PREVIEW_TEST_ACCOUNT_PASSWORD" })
      )
      expect(stopped.failure.message).toContain(
        "so nobody could sign in to this stage. Write the reference PREVIEW_TEST_ACCOUNT_PASSWORD="
      )
      expect(stopped.failure.message).toContain("to the staging environment as a secret.")
    })

    it("a preview with none stops, with a sentence naming the reference", () => {
      const stopped = givenTestPassword({ stage: "pr-42", given: O.none<string>() })
      assertFailure(stopped, MissingPreviewPassword.make({ stage: "pr-42", variable: "PREVIEW_TEST_ACCOUNT_PASSWORD" }))
      expect(stopped.failure.message).toBe(
        'Stage "pr-42" has no password for its test accounts: PREVIEW_TEST_ACCOUNT_PASSWORD is not set, so nobody ' +
          "could sign in to this preview. Write the reference " +
          "PREVIEW_TEST_ACCOUNT_PASSWORD=op://<vault>/<item>/<field> in packages/infra/env/op.env and deploy the " +
          "repository's stack, which asks 1Password for it and gives the password to the preview environment as a secret."
      )
    })
  })

  describe("the token previews and staging deploy with", () => {
    it("is the one the owner gave; with none the repository's stack stops and says where the references go", () => {
      expect(givenPreviewToken(O.some("his own token"))).toEqual(Result.succeed("his own token"))
      const stopped = givenPreviewToken(O.none<string>())
      assertFailure(stopped, MissingPreviewToken.make({ variable: "PREVIEW_CLOUDFLARE_API_TOKEN" }))
      expect(stopped.failure.message).toBe(
        "The repository's stack has no Cloudflare token for previews and staging: PREVIEW_CLOUDFLARE_API_TOKEN is " +
          "not set, so no pull request could get a preview and main could not reach staging. Write the references " +
          'PREVIEW_CLOUDFLARE_API_TOKEN="op://<vault>/<item>/<field>" and ' +
          'PREVIEW_CLOUDFLARE_ACCOUNT_ID="op://<vault>/<item>/<field>" in packages/infra/env/op.env.local (git ' +
          "ignores it) and deploy the stack again; it asks 1Password for both. If they are written there already, " +
          "one of three things kept 1Password's answer out: CI is set in your shell (the stack then asks 1Password " +
          "for nothing, as in a workflow: unset it), the 1Password field is empty, or PREVIEW_CLOUDFLARE_API_TOKEN is " +
          "exported empty in your shell (an empty one is used before 1Password's answer: unset it)."
      )
    })
  })

  describe("the model key a stage is deployed with", () => {
    const keyFor: {
      (
        key: O.Option<string>,
        withoutOnPurpose: boolean
      ): (stage: string) => Result.Result<O.Option<string>, MissingModelKey>
      (
        stage: string,
        key: O.Option<string>,
        withoutOnPurpose: boolean
      ): Result.Result<O.Option<string>, MissingModelKey>
    } = dual(
      3,
      (
        stage: string,
        key: O.Option<string>,
        withoutOnPurpose: boolean
      ): Result.Result<O.Option<string>, MissingModelKey> =>
        modelKeyFor({ stage, source: planOf(stage).modelKey, key, withoutOnPurpose })
    )

    it("stops a production deploy that has none, with a sentence naming the reference and the flag", () => {
      const stopped = keyFor("prod", O.none(), false)
      assertFailure(stopped, MissingModelKey.make({ stage: "prod", variable: "OPENROUTER_API_KEY" }))
      expect(stopped.failure.message).toBe(
        'Stage "prod" has no model key: OPENROUTER_API_KEY is not set, so every model feature would be answered by ' +
          "rules. Write the reference OPENROUTER_API_KEY=op://<vault>/<item>/<field> in packages/infra/env/op.env " +
          "and deploy the repository's stack, which asks 1Password for it and gives the key to the production environment. To " +
          "deploy without a model on purpose, set DEPLOY_WITHOUT_MODEL_KEY=true."
      )
    })

    it("deploys production with its key, and without one only when the flag says it is meant", () => {
      expect(keyFor("prod", O.some("key"), false)).toEqual(Result.succeed(O.some("key")))
      expect(keyFor("prod", O.none(), true)).toEqual(Result.succeed(O.none()))
      // A key given with the flag is still written: the flag allows none, it never drops one.
      expect(keyFor("prod", O.some("key"), true)).toEqual(Result.succeed(O.some("key")))
    })

    it("gives a preview, staging and a test stage no key, whatever the environment holds", () => {
      expect(keyFor("pr-42", O.some("key"), false)).toEqual(Result.succeed(O.none()))
      // Decision I5: production alone holds a key, so staging's deploy never stops for want of one.
      expect(keyFor("staging", O.none(), false)).toEqual(Result.succeed(O.none()))
      expect(keyFor("test_ben", O.none(), false)).toEqual(Result.succeed(O.none()))
    })
  })
})
