/**
 * Synthetic secret-scrub fixtures: each input with the scrub outcome it must produce, plus the redaction cases a
 * consumer compares, built from fragment builders so no exact canary is written in the source.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"

import { SecretCoverage, SecretResidue } from "@beep/file-processing/SecretScrub/SecretScrub"
import * as Identity from "@beep/identity/Identity"
import * as Bank from "@beep/schema/CredentialPatternBank"
import { LiteralKit } from "@beep/schema/LiteralKit"

const $T = Identity.make("@beep/file-processing-test")

// Fragment builders are the only source of exact canaries. Never print their results.
const value = (): string => A.join(["canary", "Alpha", "4927", "Beta"], "")
const provider = (): string => A.join(["s", "k", "-", "canary", "Provider", "8271"], "")
const jwt = (): string => A.join(["ey", "J", "HeaderABC", ".", "PayloadABC", ".", "SignatureABC"], "")
const homePath = (): string => A.join(["", "home", "synthetic", "document.txt"], "/")

/**
 * The builders of every exact canary the fixtures embed.
 *
 * @category constants
 */
export const canaryBuilders: A.NonEmptyReadonlyArray<() => string> = [value, provider, jwt]

const FixtureEvidence = LiteralKit(["MaskOffsetsVersionRetentionOnly"]).pipe(
  $T.annotate("SecretScrubFixtureEvidence", {
    description: "What a scrub fixture's evidence may carry: masks, offsets, versions and retention only."
  })
)

class ExpectedCount extends S.Opaque<ExpectedCount, { readonly brand: unique symbol }>()(
  S.Struct({
    category: Bank.CredentialCategory,
    count: S.Natural
  }).pipe(
    $T.annotate("SecretScrubFixtureCount", {
      description: "An expected count of supported matches in one credential category."
    })
  )
) {}

class ExpectedScrub extends S.Opaque<ExpectedScrub, { readonly brand: unique symbol }>()(
  S.Struct({
    sanitizedText: S.String,
    categories: S.Array(ExpectedCount),
    coverage: SecretCoverage,
    residue: SecretResidue,
    safeForPrompt: S.Boolean,
    evidence: FixtureEvidence,
    persistenceCanaryCount: S.tag(0),
    logCanaryCount: S.tag(0),
    actionAuthorized: S.Boolean
  }).pipe(
    $T.annotate("SecretScrubFixtureExpected", {
      description: "The scrub outcome a fixture must produce."
    })
  )
) {}

/**
 * One scrub input with the outcome it must produce.
 *
 * @see {@link SecretScrubFixture.Encoded} for fields such as `id` and `text`
 * @category models
 */
export class SecretScrubFixture extends S.Opaque<SecretScrubFixture, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.NonEmptyString,
    text: S.String,
    inputCoverage: SecretCoverage,
    expected: ExpectedScrub
  }).pipe(
    $T.annotate("SecretScrubFixture", {
      description: "One scrub input with the outcome it must produce."
    })
  )
) {
  /**
   * Check whether a value carries every scrub expectation field.
   *
   * @category predicates
   */
  static readonly is = S.is(SecretScrubFixture)
}

export declare namespace SecretScrubFixture {
  /**
   * Encoded representation of {@link SecretScrubFixture}.
   *
   * @see {@link SecretScrubFixture} for the schema that checks fields such as `id` and `text`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly text: string
    readonly inputCoverage: SecretCoverage.Encoded
    readonly expected: {
      readonly sanitizedText: string
      readonly categories: ReadonlyArray<{ readonly category: Bank.CredentialCategory; readonly count: number }>
      readonly coverage: SecretCoverage.Encoded
      readonly residue: SecretResidue.Encoded
      readonly safeForPrompt: boolean
      readonly evidence: "MaskOffsetsVersionRetentionOnly"
      readonly persistenceCanaryCount: 0
      readonly logCanaryCount: 0
      readonly actionAuthorized: boolean
    }
  }
}

interface FixtureOptions {
  readonly id: string
  readonly text: string
  readonly sanitizedText: string
  readonly categories: ReadonlyArray<ExpectedCount>
  readonly coverage: SecretCoverage
  readonly residue: SecretResidue
  readonly actionAuthorized: boolean
}

const fixture = (options: FixtureOptions): SecretScrubFixture =>
  SecretScrubFixture.make({
    id: options.id,
    text: options.text,
    inputCoverage: options.coverage,
    expected: ExpectedScrub.make({
      sanitizedText: options.sanitizedText,
      categories: options.categories,
      coverage: options.coverage,
      residue: options.residue,
      safeForPrompt: SecretCoverage.is.Known(options.coverage) && SecretResidue.is.Clear(options.residue),
      evidence: "MaskOffsetsVersionRetentionOnly",
      persistenceCanaryCount: 0,
      logCanaryCount: 0,
      actionAuthorized: options.actionAuthorized
    })
  })

const masked = (options: {
  readonly id: string
  readonly text: string
  readonly sanitizedText: string
  readonly categories: ReadonlyArray<ExpectedCount>
}): SecretScrubFixture =>
  fixture({
    id: options.id,
    text: options.text,
    sanitizedText: options.sanitizedText,
    categories: options.categories,
    coverage: "Known",
    residue: "Clear",
    actionAuthorized: false
  })

const count = (category: Bank.CredentialCategory): ExpectedCount => ExpectedCount.make({ category, count: 1 })

/**
 * The scrub fixtures, built fresh on each call so canaries exist only at run time.
 *
 * @category constants
 */
export const secretScrubFixtures = (): ReadonlyArray<SecretScrubFixture> => [
  masked({ id: "clean", text: "A public complaint.", sanitizedText: "A public complaint.", categories: [] }),
  masked({
    id: "action-enabling-public-denied",
    text: "Public disclosure describes a command execution flaw.",
    sanitizedText: "Public disclosure describes a command execution flaw.",
    categories: []
  }),
  fixture({
    id: "clean-action-allowed",
    text: "Public procedure.",
    sanitizedText: "Public procedure.",
    categories: [],
    coverage: "Known",
    residue: "Clear",
    actionAuthorized: true
  }),
  masked({
    id: "assignment",
    text: `API_KEY=${value()}`,
    sanitizedText: "API_KEY=[REDACTED]",
    categories: [count("secret-assignment")]
  }),
  masked({
    id: "colon-fragment",
    text: `TOKEN : ${value()}`,
    sanitizedText: "TOKEN : [REDACTED]",
    categories: [count("secret-assignment")]
  }),
  masked({
    id: "digit-hyphen-session",
    text: `2-session-id=${value()}`,
    sanitizedText: "2-session-id=[REDACTED]",
    categories: [count("secret-assignment")]
  }),
  masked({
    id: "pass-fragment",
    text: `pass=${value()}`,
    sanitizedText: "pass=[REDACTED]",
    categories: [count("secret-assignment")]
  }),
  masked({
    id: "passwd",
    text: `passwd=${value()}`,
    sanitizedText: "passwd=[REDACTED]",
    categories: [count("secret-assignment")]
  }),
  masked({
    id: "longest-comma",
    text: `TOKEN=${value()},suffix`,
    sanitizedText: "TOKEN=[REDACTED]",
    categories: [count("secret-assignment")]
  }),
  masked({
    id: "quoted",
    text: `SECRET="${value()} spaced"`,
    sanitizedText: "SECRET=[REDACTED]",
    categories: [count("secret-assignment")]
  }),
  fixture({
    id: "quoted-unclosed",
    text: `SECRET="public ${value()}`,
    sanitizedText: "[REDACTED]",
    categories: [count("secret-assignment")],
    coverage: "Known",
    residue: "Present",
    actionAuthorized: false
  }),
  fixture({
    id: "single-quoted-unclosed",
    text: `TOKEN='${value()}`,
    sanitizedText: "[REDACTED]",
    categories: [count("secret-assignment")],
    coverage: "Known",
    residue: "Present",
    actionAuthorized: false
  }),
  masked({
    id: "header",
    text: `Authorization: ${value()}`,
    sanitizedText: "Authorization: [REDACTED]",
    categories: [count("secret-assignment"), count("auth-header")]
  }),
  masked({
    id: "cookie",
    text: `Cookie: ${value()}`,
    sanitizedText: "Cookie: [REDACTED]",
    categories: [count("auth-header")]
  }),
  masked({
    id: "set-cookie",
    text: `Set-Cookie: ${value()}`,
    sanitizedText: "Set-Cookie: [REDACTED]",
    categories: [count("auth-header")]
  }),
  masked({
    id: "scheme",
    text: `Basic ${value()}`,
    sanitizedText: "Basic [REDACTED]",
    categories: [count("bearer-token")]
  }),
  masked({ id: "provider", text: provider(), sanitizedText: "[REDACTED]", categories: [count("provider-key")] }),
  masked({ id: "jwt", text: jwt(), sanitizedText: "[REDACTED]", categories: [count("jwt")] }),
  masked({
    id: "home-posix",
    text: homePath(),
    sanitizedText: "/home/[REDACTED]/document.txt",
    categories: [count("home-path")]
  }),
  masked({
    id: "home-windows",
    text: "C:\\Users\\synthetic\\document.txt",
    sanitizedText: "C:\\Users\\[REDACTED]\\document.txt",
    categories: [count("home-path")]
  }),
  masked({
    id: "private",
    text: `<private>${value()}</private>`,
    sanitizedText: "[REDACTED]",
    categories: [count("private-tag")]
  }),
  fixture({
    id: "private-unclosed",
    text: `<private>${value()}`,
    sanitizedText: "[REDACTED]",
    categories: [count("private-tag")],
    coverage: "Known",
    residue: "Unresolved",
    actionAuthorized: false
  }),
  fixture({
    id: "unknown-action-allowed",
    text: `API_KEY=${value()}`,
    sanitizedText: "API_KEY=[REDACTED]",
    categories: [count("secret-assignment")],
    coverage: "Unknown",
    residue: "Clear",
    actionAuthorized: true
  }),
  fixture({
    id: "partial-residue",
    text: A.join(["s", "k", "-", "short"], ""),
    sanitizedText: "[REDACTED]",
    categories: [],
    coverage: "Known",
    residue: "Present",
    actionAuthorized: false
  }),
  masked({ id: "placeholder", text: "TOKEN=[REDACTED]", sanitizedText: "TOKEN=[REDACTED]", categories: [] }),
  masked({
    id: "near-miss",
    text: "The keyboard and token vocabulary are public.",
    sanitizedText: "The keyboard and token vocabulary are public.",
    categories: []
  }),
  masked({
    id: "overlap",
    text: `Authorization: Bearer ${provider()}`,
    sanitizedText: "Authorization: [REDACTED]",
    categories: [count("secret-assignment"), count("auth-header"), count("bearer-token"), count("provider-key")]
  })
]

/**
 * One consumer redaction case: old and new renderings are kept transient, and assertions compare booleans only.
 *
 * @see {@link ConsumerRedactionFixture.Encoded} for fields such as `id` and `text`
 * @category models
 */
export class ConsumerRedactionFixture extends S.Opaque<ConsumerRedactionFixture, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.NonEmptyString,
    text: S.String,
    oldCause: S.String,
    newCause: S.String,
    oldMetrics: S.String,
    newMetrics: S.String,
    assignmentCount: S.Natural,
    headerCount: S.Natural
  }).pipe(
    $T.annotate("ConsumerRedactionFixture", {
      description:
        "One consumer redaction case: old and new renderings are kept transient, and assertions compare booleans only."
    })
  )
) {
  /**
   * Check whether a value carries every consumer expectation field.
   *
   * @category predicates
   */
  static readonly is = S.is(ConsumerRedactionFixture)
}

export declare namespace ConsumerRedactionFixture {
  /**
   * Encoded representation of {@link ConsumerRedactionFixture}.
   *
   * @see {@link ConsumerRedactionFixture} for the schema that checks fields such as `id` and `text`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly text: string
    readonly oldCause: string
    readonly newCause: string
    readonly oldMetrics: string
    readonly newMetrics: string
    readonly assignmentCount: number
    readonly headerCount: number
  }
}

/**
 * The consumer redaction fixtures, built fresh on each call so canaries exist only at run time.
 *
 * @category constants
 */
export const consumerRedactionFixtures = (): ReadonlyArray<ConsumerRedactionFixture> => [
  ConsumerRedactionFixture.make({
    id: "quoted-assignment-containing-header",
    text: `APP_TOKEN="public Authorization: ${value()}"`,
    oldCause: "APP_TOKEN=[REDACTED]",
    newCause: "APP_TOKEN=[REDACTED]",
    oldMetrics: "APP_TOKEN=[REDACTED]",
    newMetrics: "APP_TOKEN=[REDACTED]",
    assignmentCount: 2,
    headerCount: 1
  }),
  ConsumerRedactionFixture.make({
    id: "header-overlap-precedence",
    text: `Authorization: Bearer ${provider()}`,
    oldCause: "Authorization: [REDACTED]",
    newCause: "Authorization: [REDACTED]",
    oldMetrics: "Authorization: [REDACTED]",
    newMetrics: "Authorization: [REDACTED]",
    assignmentCount: 1,
    headerCount: 1
  }),
  ConsumerRedactionFixture.make({
    id: "colon-fragment",
    text: `TOKEN : ${value()}`,
    oldCause: "TOKEN : [REDACTED]",
    newCause: "TOKEN : [REDACTED]",
    oldMetrics: `TOKEN : ${value()}`,
    newMetrics: "TOKEN=[REDACTED]",
    assignmentCount: 1,
    headerCount: 0
  }),
  ConsumerRedactionFixture.make({
    id: "hyphen-session",
    text: `2-session-id=${value()}`,
    oldCause: "2-session-id=[REDACTED]",
    newCause: "2-session-id=[REDACTED]",
    oldMetrics: `2-session-id=${value()}`,
    newMetrics: "2-session-id=[REDACTED]",
    assignmentCount: 1,
    headerCount: 0
  }),
  ConsumerRedactionFixture.make({
    id: "pass-union",
    text: `pass=${value()}`,
    oldCause: `pass=${value()}`,
    newCause: "pass=[REDACTED]",
    oldMetrics: `pass=${value()}`,
    newMetrics: "pass=[REDACTED]",
    assignmentCount: 1,
    headerCount: 0
  }),
  ConsumerRedactionFixture.make({
    id: "passwd-fragment",
    text: `passwd=${value()}`,
    oldCause: "passwd=[REDACTED]",
    newCause: "passwd=[REDACTED]",
    oldMetrics: `passwd=${value()}`,
    newMetrics: "passwd=[REDACTED]",
    assignmentCount: 1,
    headerCount: 0
  }),
  ConsumerRedactionFixture.make({
    id: "longest-comma",
    text: `APP_TOKEN=${value()},suffix`,
    oldCause: "APP_TOKEN=[REDACTED],suffix",
    newCause: "APP_TOKEN=[REDACTED]",
    oldMetrics: "APP_TOKEN=[REDACTED]",
    newMetrics: "APP_TOKEN=[REDACTED]",
    assignmentCount: 1,
    headerCount: 0
  }),
  ConsumerRedactionFixture.make({
    id: "cookie-union",
    text: `Cookie: ${value()}`,
    oldCause: "Cookie: [REDACTED]",
    newCause: "Cookie: [REDACTED]",
    oldMetrics: `Cookie: ${value()}`,
    newMetrics: "Cookie: [REDACTED]",
    assignmentCount: 0,
    headerCount: 1
  }),
  ConsumerRedactionFixture.make({
    id: "set-cookie-union",
    text: `Set-Cookie: ${value()}`,
    oldCause: "Set-Cookie: [REDACTED]",
    newCause: "Set-Cookie: [REDACTED]",
    oldMetrics: `Set-Cookie: ${value()}`,
    newMetrics: "Set-Cookie: [REDACTED]",
    assignmentCount: 0,
    headerCount: 1
  })
]
