/**
 * Gate 9, the reasoner (report 14 section 6.9; decisions 112, 113 and 121): the pin of the two tools it needs, the
 * runs, and what each run must come to: the thread's five, and one for each hand-written fixture of the party slice
 * with the refusal of decision 34. The machine it runs on is a port, `Machine`, so the checks that come
 * before a run are tested with no Java and no jar: `ReasonMachine.service.ts` gives the real one.
 *
 * **Details**
 *
 * Do not break: the gate fails, never skips. No Java of the pinned major version, a jar that cannot be fetched and a
 * jar whose bytes do not hash to the pin each stop it before any run, and a run that does not come to what it must
 * fails it. A run that must be inconsistent first passes the OWL 2 DL profile check, so the reasoner's refusal is
 * the inconsistency and not a file it could not read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import type * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import { dual, pipe } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { diagnosticPath } from "@beep/cli-help/DiagnosticPath"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { Invariant } from "@inventory/kernel/Invariant"

import tradingFixture from "../../../explorations/erp-ontology/assets/requirements/cq/CQ-P01.fixture.ttl?raw"
import rolelessFixture from "../../../explorations/erp-ontology/assets/requirements/cq/CQ-P02.fixture.ttl?raw"
import contactsFixture from "../../../explorations/erp-ontology/assets/requirements/cq/CQ-P03.fixture.ttl?raw"
import identityFixture from "../../../explorations/erp-ontology/assets/requirements/cq/CQ-P04.fixture.ttl?raw"
import samenessFixture from "../../../explorations/erp-ontology/assets/requirements/cq/CQ-P05.fixture.ttl?raw"
import stewardshipFixture from "../../../explorations/erp-ontology/assets/requirements/cq/CQ-P07.fixture.ttl?raw"
import tenancyFixture from "../../../explorations/erp-ontology/assets/requirements/cq/CQ-P09.fixture.ttl?raw"
import bareTypeFixture from "../../../explorations/erp-ontology/assets/requirements/cq/bare-type.fixture.ttl?raw"
import modelCallFixture from "../../../explorations/erp-ontology/assets/requirements/cq/model-call.ttl?raw"
import suttonPartyFixture from "../../../explorations/erp-ontology/assets/requirements/cq/sutton-party.ttl?raw"
import catalogFixture from "../fixtures/cq/catalog.fixture.ttl?raw"
import currencyAsUnit from "../fixtures/reason/currency-is-stock-unit.ttl?raw"
import entryIsPerson from "../fixtures/reason/entry-is-person.ttl?raw"
import entryIsTenant from "../fixtures/reason/entry-is-tenant.ttl?raw"
import entryNamesMember from "../fixtures/reason/entry-names-member.ttl?raw"
import personIsTenant from "../fixtures/reason/person-is-tenant.ttl?raw"
import recordIsOrganization from "../fixtures/reason/record-is-organization.ttl?raw"
import graph from "../generated/fixtures/CQ-P06.graph.ttl?raw"
import ontology from "../generated/inventory.owl.ttl?raw"
import lock from "../robot.lock.json" with { type: "json" }
import { $I } from "./internal/identity.ts"

/**
 * An address the fetch asks for as it is written: one that URL parsing reads back unchanged. A `.` or `..` step, or a
 * raw backslash, is rewritten before the request, so the jar fetched would not be the one the pin names. The pin's
 * pattern checks the asset URL’s shape. The parser also checks that normalization leaves its spelling unchanged.
 *
 * **Details**
 *
 * decision: 2026-12-01-the-repo-cli-and-ontology-gate-findings-are-fixed-one-pr-each
 */
const parsesAsWritten = S.makeFilter(
  (address: string) => O.exists(S.decodeOption(S.URLFromString)(address), (parsed) => parsed.href === address),
  { expected: "an address URL parsing reads back as it is written" }
)

const Sha256 = S.String.check(S.isPattern(/^[0-9a-f]{64}$/)).pipe(
  $I.annotate("Sha256", { description: "A SHA-256 digest in lower-case hexadecimal" })
)
const JavaMajor = S.Int.check(S.isGreaterThan(0))
  .annotate({ description: "A positive Java major version" })
  .pipe(
    withStatics((schema) => ({
      is: S.is(schema)
    }))
  )
const ObservedJarBytes = S.ByteSizeFromNumber.check(S.isLessThanOrEqualToBigInt(BigInt(Number.MAX_SAFE_INTEGER))).pipe(
  $I.annotate("ObservedJarBytes", { description: "The byte count of a jar on the machine" })
)

/**
 * A release as its tag is written: `v` and a semantic version in its one spelling, with no leading zero. The same text
 * names the jar's cache folder and is printed in the report, so `v01.9.11` would look for the jar of `v1.9.11` in
 * another folder and print a release different from the tag.
 *
 * **Details**
 *
 * decision: 2026-12-01-the-repo-cli-and-ontology-gate-findings-are-fixed-one-pr-each
 */
const Release = S.String.check(
  S.isPattern(/^v\d+\.\d+\.\d+$/),
  S.makeFilter((tag: string) => O.isSome(S.decodeOption(S.SemVerFromString)(Str.slice(1)(tag))), {
    expected: "v and a semantic version with no leading zero, as v1.9.11"
  })
).pipe($I.annotate("Release", { description: "A ROBOT release as its tag is written" }))

/**
 * The pin of the reasoner's two tools
 *
 * **Details**
 *
 * The lock file identifies the ROBOT jar by its download address, byte count and SHA-256 digest. It identifies Java
 * by major version so patch releases can differ across machines.
 *
 * decision: 2026-11-23-reasoner-uses-the-verified-robot-jar
 *
 * decision: 2026-11-23-reasoner-pins-the-java-major
 *
 * @see {@link RobotLock.Encoded} for fields such as `tool` and `release`
 * @category models
 */
export class RobotLock extends S.Class<RobotLock, { readonly brand: unique symbol }>($I.id("RobotLock"))(
  {
    // literal-case: the tool name identified in the reasoner's pin file
    tool: S.tag("ROBOT").pipe(S.annotateKey({ description: "The tool the pin is of" })),
    release: Release.pipe(S.annotateKey({ description: "The release, as its tag is written" })),
    file: S.String.check(S.isPattern(/^[A-Za-z0-9._-]{1,64}$/)).pipe(
      S.annotateKey({ description: "The jar's file name" })
    ),
    url: S.String.check(
      S.isPattern(/^https:\/\/github\.com\/ontodev\/robot\/releases\/download\/v\d+\.\d+\.\d+\/[A-Za-z0-9._-]{1,64}$/),
      parsesAsWritten
    ).pipe(S.annotateKey({ description: "Where the jar is fetched from: the release's own asset" })),
    bytes: S.Int.check(S.isGreaterThan(0)).pipe(
      S.annotateKey({ description: "The jar's size in bytes" }),
      S.decodeTo(
        S.ByteSizeFromNumber.check(
          S.isGreaterThanBigInt(0n),
          S.isLessThanOrEqualToBigInt(BigInt(Number.MAX_SAFE_INTEGER))
        )
      )
    ),
    sha256: Sha256.pipe(S.annotateKey({ description: "The sha256 of the jar's bytes, in lower-case hex" })),
    javaMajor: JavaMajor.pipe(S.annotateKey({ description: "The major version of the Java that runs the jar" }))
  },
  { description: "The pin of the reasoner's two tools" }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}
export declare namespace RobotLock {
  /**
   * `RobotLock` on the wire.
   *
   * @see {@link RobotLock} for the schema that checks fields such as `tool` and `release`
   * @category models
   */
  export interface Encoded {
    // literal-case: the tool name identified in the reasoner's pin file
    readonly tool: "ROBOT"
    readonly release: string
    readonly file: string
    readonly url: string
    readonly bytes: number
    readonly sha256: string
    readonly javaMajor: number
  }
}

/**
 * The pin as `robot.lock.json` holds it, decoded. It fails when the file is not a pin.
 *
 * **Example** (Reading the reasoner release and Java version from the pin)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { robotPin } from "./Reason.service.ts"
 *
 * const pin = await Effect.runPromise(robotPin)
 * pin.release // => "v1.9.11"
 * pin.javaMajor // => 17
 * ```
 *
 * @category programs
 */
export const robotPin = RobotLock.decodeUnknownEffect(lock)

/**
 * The major version a Java's version text names: `17.0.2` is 17, and the old form `1.8.0_292` is 8.
 *
 * **Example** (Reading the major version from a Java version)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { majorOf } from "./Reason.service.ts"
 *
 * majorOf("17.0.21.1") // => O.some(17)
 * ```
 *
 * @category converting
 */
export const majorOf = (version: string): O.Option<number> =>
  pipe(
    // The old form names its major after "1.": tried first, so `1.8.0_292` is 8 and a plain `17.0.2` is 17.
    O.orElse(Str.match(/^1\.(\d+)/)(version), () => Str.match(/^(\d+)/)(version)),
    O.flatMap(A.get(1)),
    O.map(Number),
    O.filter(JavaMajor.is)
  )

/**
 * The version text and its parsed Java major
 *
 * **Details**
 *
 * The version a Java probe reports and the major it names, when readable.
 *
 * @see {@link JavaVersion.Encoded} for the `text` and `major` fields
 * @category models
 */
export class JavaVersion extends S.Opaque<JavaVersion, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.pipe(S.annotateKey({ description: "The original version text" })),
    major: S.Option(JavaMajor).pipe(S.annotateKey({ description: "The major version, when readable" }))
  }).pipe($I.annotate("JavaVersion", { description: "The version text and its parsed Java major" }))
) {}

export declare namespace JavaVersion {
  /**
   * `JavaVersion` before the version text codec is applied.
   *
   * @see {@link JavaVersion} for the schema that checks the `text` and `major` fields
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly major: O.Option<number>
  }
}

const JavaVersionFromString = S.String.pipe(
  S.decodeTo(
    JavaVersion,
    SchemaTransformation.transform({
      decode: (text) => ({ text, major: majorOf(text) }),
      encode: (version) => version.text
    })
  )
)

/**
 * The version text java -version names, if it names one
 *
 * **Details**
 *
 * What `java -version` prints to its error stream, read for the version text it names: none when it names none. A
 * version is not written back as the lines Java printed.
 *
 * **Example** (Extracting the Java version from its probe output)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import * as O from "effect/Option"
 * import { JavaVersionFromProbe } from "./Reason.service.ts"
 *
 * const decode = S.decodeEffect(JavaVersionFromProbe)
 * await Effect.runPromise(decode('openjdk version "17.0.2" 2022-01-18')) // => O.some("17.0.2")
 * await Effect.runPromise(decode("Java unavailable")) // => O.none()
 * ```
 *
 * @see {@link JavaVersionFromProbe.Encoded} for the java version from probe supplied as a string
 * @category models
 */
export const JavaVersionFromProbe = S.String.pipe(
  S.decodeTo(S.Option(S.String), {
    decode: SchemaGetter.transform((stderr: string) => O.flatMap(Str.match(/version "([^"]+)"/)(stderr), A.get(1))),
    encode: SchemaGetter.forbidden(() => "a version is not written back as the lines java printed")
  }),
  $I.annotate("JavaVersionFromProbe", { description: "The version text java -version names, if it names one" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)
export type JavaVersionFromProbe = typeof JavaVersionFromProbe.Type
export declare namespace JavaVersionFromProbe {
  /**
   * `JavaVersionFromProbe` on the wire.
   *
   * @see {@link JavaVersionFromProbe} for the schema that checks the java version from probe supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * One place a Java may be, and the version found there
 *
 * **Details**
 *
 * One place the machine may keep a Java, and the version found there: none when no Java answers there.
 *
 * @see {@link JavaFound.Encoded} for the `where` and `version` fields
 * @category models
 */
export class JavaFound extends S.Opaque<JavaFound, { readonly brand: unique symbol }>()(
  S.Struct({
    where: S.String.pipe(S.annotateKey({ description: "The path of the java looked at" })),
    version: S.Option(JavaVersionFromString).pipe(
      S.annotateKey({ description: "The version it says it is; none when nothing answers there" })
    )
  }).pipe($I.annotate("JavaFound", { description: "One place a Java may be, and the version found there" }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
}
export declare namespace JavaFound {
  /**
   * `JavaFound` on the wire.
   *
   * @see {@link JavaFound} for the schema that checks the `where` and `version` fields
   * @category models
   */
  export interface Encoded {
    readonly where: string
    readonly version: O.Option<string>
  }
}

/**
 * The jar as the machine holds it
 *
 * **Details**
 *
 * The jar as the machine holds it: the sha256 and the size of its bytes.
 *
 * @see {@link JarFound.Encoded} for the `sha256` and `bytes` fields
 * @category models
 */
export class JarFound extends S.Opaque<JarFound, { readonly brand: unique symbol }>()(
  S.Struct({
    sha256: Sha256.pipe(S.annotateKey({ description: "The sha256 of the bytes on the machine, in hex" })),
    bytes: ObservedJarBytes.pipe(S.annotateKey({ description: "How many bytes are there" }))
  }).pipe($I.annotate("JarFound", { description: "The jar as the machine holds it" }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
}
export declare namespace JarFound {
  /**
   * `JarFound` on the wire.
   *
   * @see {@link JarFound} for the schema that checks the `sha256` and `bytes` fields
   * @category models
   */
  export interface Encoded {
    readonly sha256: string
    readonly bytes: number
  }
}

/** A command of ROBOT that ran to its end: its exit code and everything it printed. */
class RobotExited extends S.Opaque<RobotExited, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Exited", {
    code: S.Int.pipe(S.annotateKey({ description: "The exit code ROBOT ended with" })),
    output: S.String.pipe(S.annotateKey({ description: "Everything the command printed, both streams and the report" }))
  }).pipe($I.annotate("RobotExited", { description: "A command of ROBOT that ran to its exit" }))
) {}

/**
 * A command of ROBOT that never reached an exit: Java did not start, or the run was stopped at its limit. It has no
 * exit code, so nothing it printed can stand for the reasoner's answer.
 */
class RobotStopped extends S.Opaque<RobotStopped, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Stopped", {
    output: S.String.pipe(S.annotateKey({ description: "What was written before the stop, and why it stopped" }))
  }).pipe($I.annotate("RobotStopped", { description: "A command of ROBOT that did not reach an exit" }))
) {}

/**
 * What one command of ROBOT came to: an exit, or a stop
 *
 * **Details**
 *
 * What a command of ROBOT came to: an exit with its code and output, or a stop with no exit code.
 *
 * @see {@link RobotResult.Encoded} for the cases tagged `Exited` and `Stopped`
 * @category models
 */
export const RobotResult = S.Union([
  RobotExited.annotateKey({ description: "ROBOT ran to its exit" }).pipe(S.Opaque<RobotExited>()),
  RobotStopped.annotateKey({ description: "ROBOT did not reach an exit" }).pipe(S.Opaque<RobotStopped>())
]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("RobotResult", { description: "What one command of ROBOT came to: an exit, or a stop" })
)
export type RobotResult = typeof RobotResult.Type
export declare namespace RobotResult {
  /**
   * `RobotResult` on the wire.
   *
   * @see {@link RobotResult} for the schema that checks the cases tagged `Exited` and `Stopped`
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Exited"; readonly code: number; readonly output: string }
    | { readonly _tag: "Stopped"; readonly output: string }
}

/**
 * No Java of the pinned major version is installed.
 *
 * **Details**
 *
 * No Java of the pinned major version is on the machine. `found` is each place looked at with what answered there.
 *
 * @see {@link JavaNotPinned.Encoded} for fields such as `_tag` and `major`
 * @category errors
 */
export class JavaNotPinned extends S.TaggedError<JavaNotPinned, { readonly brand: unique symbol }>(
  $I.id("JavaNotPinned")
)(
  "JavaNotPinned",
  {
    major: JavaMajor.pipe(S.annotateKey({ description: "The major version the pin names" })),
    found: S.Array(S.String.annotateKey({ description: "One rendered Java probe" })).pipe(
      S.annotateKey({ description: "Each place looked at and what answered there" })
    )
  },
  { description: "No Java of the pinned major version is installed." }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly is = S.is(this)
}
export declare namespace JavaNotPinned {
  /**
   * `JavaNotPinned` on the wire.
   *
   * @see {@link JavaNotPinned} for the schema that checks fields such as `_tag` and `major`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "JavaNotPinned"
    readonly major: number
    readonly found: ReadonlyArray<string>
  }
}

/**
 * A gate failed and has said why.
 *
 * **Details**
 *
 * The gate failed, or stopped, and its lines are already printed: the `reason` command fails with it, and the CLI
 * prints nothing more and exits with 1.
 *
 * @see {@link GateFailed.Encoded} for the `_tag` and `gate` fields
 * @category errors
 */
export class GateFailed extends S.TaggedError<GateFailed, { readonly brand: unique symbol }>($I.id("GateFailed"))(
  "GateFailed",
  { gate: S.String.pipe(S.annotateKey({ description: "The gate that failed, as its command is named" })) },
  { description: "A gate failed and has said why." }
) {
  static readonly is = S.is(this)
}
export declare namespace GateFailed {
  /**
   * `GateFailed` on the wire.
   *
   * @see {@link GateFailed} for the schema that checks the `_tag` and `gate` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "GateFailed"
    readonly gate: string
  }
}

/**
 * The reasoner's jar could not be fetched.
 *
 * **Details**
 *
 * The jar is not on the machine and could not be fetched from the pinned address.
 *
 * @see {@link JarNotFetched.Encoded} for fields such as `_tag` and `url`
 * @category errors
 */
export class JarNotFetched extends S.TaggedError<JarNotFetched, { readonly brand: unique symbol }>(
  $I.id("JarNotFetched")
)(
  "JarNotFetched",
  {
    url: S.String.pipe(S.annotateKey({ description: "The address the jar was asked of" })),
    reason: S.String.pipe(S.annotateKey({ description: "What the fetch came to" }))
  },
  { description: "The reasoner's jar could not be fetched." }
) {
  /** Format the cause of a failed transfer or cache write for the jar URL. */
  static readonly mapError = (url: string) =>
    Effect.mapError((cause: unknown) => JarNotFetched.make({ url, reason: Formatter.format(cause) }))

  static readonly is = S.is(this)
}
export declare namespace JarNotFetched {
  /**
   * `JarNotFetched` on the wire.
   *
   * @see {@link JarNotFetched} for the schema that checks fields such as `_tag` and `url`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "JarNotFetched"
    readonly url: string
    readonly reason: string
  }
}

/**
 * The reasoner's jar is not the approved file.
 *
 * **Details**
 *
 * The jar on the machine is not the one approved: its bytes do not hash to the pin.
 *
 * @see {@link JarNotPinned.Encoded} for fields such as `_tag` and `expected`
 * @category errors
 */
export class JarNotPinned extends S.TaggedError<JarNotPinned, { readonly brand: unique symbol }>($I.id("JarNotPinned"))(
  "JarNotPinned",
  {
    expected: Sha256.pipe(S.annotateKey({ description: "The sha256 the pin names" })),
    found: Sha256.pipe(S.annotateKey({ description: "The sha256 of the jar on the machine" })),
    bytes: ObservedJarBytes.pipe(S.annotateKey({ description: "The size of the jar on the machine" }))
  },
  { description: "The reasoner's jar is not the approved file." }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly is = S.is(this)
}
export declare namespace JarNotPinned {
  /**
   * `JarNotPinned` on the wire.
   *
   * @see {@link JarNotPinned} for the schema that checks fields such as `_tag` and `expected`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "JarNotPinned"
    readonly expected: string
    readonly found: string
    readonly bytes: number
  }
}

/**
 * A run of the reasoner did not come to what it must.
 *
 * **Details**
 *
 * A run did not come to what it must. `output` is what ROBOT printed.
 *
 * @see {@link RunRefused.Encoded} for fields such as `_tag` and `run`
 * @category errors
 */
export class RunRefused extends S.TaggedError<RunRefused, { readonly brand: unique symbol }>($I.id("RunRefused"))(
  "RunRefused",
  {
    run: S.String.pipe(S.annotateKey({ description: "The run, by its name" })),
    reason: S.String.pipe(S.annotateKey({ description: "What it must come to and what it came to" })),
    output: S.String.pipe(S.annotateKey({ description: "What ROBOT printed" }))
  },
  { description: "A run of the reasoner did not come to what it must." }
) {
  static readonly is = S.is(this)
}
export declare namespace RunRefused {
  /**
   * `RunRefused` on the wire.
   *
   * @see {@link RunRefused} for the schema that checks fields such as `_tag` and `run`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "RunRefused"
    readonly run: string
    readonly reason: string
    readonly output: string
  }
}

/**
 * No cache folder is set for the reasoner's jar.
 *
 * **Details**
 *
 * Neither `XDG_CACHE_HOME` nor `HOME` is set, so the machine has no folder to keep the jar in. `cause` is the
 * setting's own refusal.
 *
 * @see {@link CacheFolderUnset.Encoded} for the `_tag` and `cause` fields
 * @category errors
 */
export class CacheFolderUnset extends S.TaggedError<CacheFolderUnset, { readonly brand: unique symbol }>(
  $I.id("CacheFolderUnset")
)(
  "CacheFolderUnset",
  { cause: S.Defect({ includeStack: false }).pipe(S.annotateKey({ description: "The setting's own refusal" })) },
  {
    description: "No cache folder is set for the reasoner's jar."
  }
) {
  /** Keep the configuration failure as the cause of the missing cache folder. */
  static readonly mapError = Effect.mapError((cause: Config.ConfigError) => CacheFolderUnset.make({ cause }))
}
export declare namespace CacheFolderUnset {
  /**
   * `CacheFolderUnset` on the wire.
   *
   * @see {@link CacheFolderUnset} for the schema that checks the `_tag` and `cause` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CacheFolderUnset"
    readonly cause: S.Json
  }
}

/**
 * A step of a run that writes to the temporary folder
 *
 * **Details**
 *
 * The step of a run that writes a file before ROBOT is started.
 *
 * @see {@link WorkStep.Encoded} for the input alternatives `"MakeWorkFolder"` and `"WriteDocument"`
 * @category models
 */
export const WorkStep = LiteralKit(["MakeWorkFolder", "WriteDocument"]).pipe(
  $I.annotate("WorkStep", { description: "A step of a run that writes to the temporary folder" })
)
export type WorkStep = typeof WorkStep.Type
export declare namespace WorkStep {
  /**
   * `WorkStep` on the wire.
   *
   * @see {@link WorkStep} for the schema that distinguishes the cases `"MakeWorkFolder"` and `"WriteDocument"`
   * @category models
   */
  export type Encoded = "MakeWorkFolder" | "WriteDocument"
}

/**
 * A run's work folder or document could not be written.
 *
 * **Details**
 *
 * A run's temporary folder, or the document in it, could not be written, so ROBOT was not started. `cause` is the
 * file system's own failure.
 *
 * @see {@link WorkFileNotWritten.Encoded} for fields such as `_tag` and `step`
 * @category errors
 */
export class WorkFileNotWritten extends S.TaggedError<WorkFileNotWritten, { readonly brand: unique symbol }>(
  $I.id("WorkFileNotWritten")
)(
  "WorkFileNotWritten",
  {
    step: WorkStep.pipe(S.annotateKey({ description: "The step that failed" })),
    cause: S.Defect({ includeStack: false }).pipe(S.annotateKey({ description: "The file system's own failure" }))
  },
  {
    description: "A run's work folder or document could not be written."
  }
) {
  /** Describe a failed write with its step and the original platform error. */
  static readonly mapError = (step: WorkStep) =>
    Effect.mapError((cause: PlatformError.PlatformError) => WorkFileNotWritten.make({ step, cause }))
}
export declare namespace WorkFileNotWritten {
  /**
   * `WorkFileNotWritten` on the wire.
   *
   * @see {@link WorkFileNotWritten} for the schema that checks fields such as `_tag` and `step`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "WorkFileNotWritten"
    readonly step: WorkStep.Encoded
    readonly cause: S.Json
  }
}

/**
 * A read of the machine's files the gate makes
 *
 * **Details**
 *
 * A read of the machine's own files that gate 9 makes before ROBOT runs.
 *
 * @see {@link MachineRead.Encoded} for the input alternatives including `"ReadJar"` and `"ListJavaInstallations"`
 * @category models
 */
export const MachineRead = LiteralKit(["ReadJar", "ListJavaInstallations", "ReadProfileReport"]).pipe(
  $I.annotate("MachineRead", { description: "A read of the machine's files the gate makes" })
)
export type MachineRead = typeof MachineRead.Type
export declare namespace MachineRead {
  /**
   * `MachineRead` on the wire.
   *
   * @see {@link MachineRead} for the schema that distinguishes the cases including `"ReadJar"` and `"ListJavaInstallations"`
   * @category models
   */
  export type Encoded = "ReadJar" | "ListJavaInstallations" | "ReadProfileReport"
}

/**
 * A file or folder of the machine is there and could not be read.
 *
 * **Details**
 *
 * A file or folder of the machine is there and could not be read: a permission or an I/O error, never its absence,
 * which is a miss (the jar is fetched, the folder holds no Java). `cause` is the file system's own failure.
 *
 * @see {@link MachineNotRead.Encoded} for fields such as `_tag` and `step`
 * @category errors
 */
export class MachineNotRead extends S.TaggedError<MachineNotRead, { readonly brand: unique symbol }>(
  $I.id("MachineNotRead")
)(
  "MachineNotRead",
  {
    step: MachineRead.pipe(S.annotateKey({ description: "The read that failed" })),
    cause: S.Defect({ includeStack: false }).pipe(S.annotateKey({ description: "The file system's own failure" }))
  },
  {
    description: "A file or folder of the machine is there and could not be read."
  }
) {
  /** Describe a failed machine read with its step and the original platform error. */
  static readonly mapError = (step: MachineRead) =>
    Effect.mapError((cause: PlatformError.PlatformError) => MachineNotRead.make({ step, cause }))
}
export declare namespace MachineNotRead {
  /**
   * `MachineNotRead` on the wire.
   *
   * @see {@link MachineNotRead} for the schema that checks fields such as `_tag` and `step`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "MachineNotRead"
    readonly step: MachineRead.Encoded
    readonly cause: S.Json
  }
}

/**
 * The profile validation or reasoning command
 *
 * **Details**
 *
 * The two commands gate 9 runs in order.
 *
 * @see {@link RobotCommand.Encoded} for the input alternatives `"validate-profile"` and `"reason"`
 * @category models
 */
// literal-case: ROBOT subcommands passed as command-line arguments
export const RobotCommand = LiteralKit(["validate-profile", "reason"]).pipe(
  $I.annotate("RobotCommand", { description: "The profile validation or reasoning command" })
)
export type RobotCommand = typeof RobotCommand.Type
export declare namespace RobotCommand {
  /**
   * The ROBOT subcommand passed to the reasoner process.
   *
   * @see {@link RobotCommand} for the schema that distinguishes the cases `"validate-profile"` and `"reason"`
   * @category models
   */
  // literal-case: ROBOT subcommands passed as command-line arguments
  export type Encoded = "validate-profile" | "reason"
}

/**
 * A request to run one ROBOT command
 *
 * **Details**
 *
 * One command to run with the chosen Java and the joined Turtle document.
 *
 * @see {@link RobotRequest.Encoded} for fields such as `java` and `command`
 * @category models
 */
export class RobotRequest extends S.Opaque<RobotRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    java: S.String.pipe(S.annotateKey({ description: "The Java executable" })),
    command: RobotCommand.pipe(S.annotateKey({ description: "The ROBOT subcommand" })),
    document: S.String.pipe(S.annotateKey({ description: "The joined Turtle document" }))
  }).pipe($I.annotate("RobotRequest", { description: "A request to run one ROBOT command" }))
) {}
export declare namespace RobotRequest {
  /**
   * `RobotRequest` on the wire.
   *
   * @see {@link RobotRequest} for the schema that checks fields such as `java` and `command`
   * @category models
   */
  export interface Encoded {
    readonly java: string
    readonly command: RobotCommand.Encoded
    readonly document: string
  }
}

/**
 * What the machine gate 9 runs on does: the Javas it has, the jar it holds, the fetch of the jar, and ROBOT itself.
 *
 * @category services
 */
export interface MachineShape {
  /** Each place a Java may be, in the order they are tried, with the version that answers there. Fails when the
   * folder of installed Javas is there and cannot be listed. */
  readonly javas: Effect.Effect<ReadonlyArray<JavaFound>, MachineNotRead>
  /** The jar kept outside the repository, if it is there. Fails when it is there and cannot be read. */
  readonly jar: Effect.Effect<O.Option<JarFound>, MachineNotRead>
  /** Fetches the jar from `url` to where `jar` reads it. */
  readonly fetch: (url: string) => Effect.Effect<void, JarNotFetched>
  /** Runs one command of ROBOT on one Turtle document, with the Java at `java`. Fails when the document could not be
   * written for it, and ROBOT was not started, or when the profile check wrote its report and it cannot be read. */
  readonly robot: (input: RobotRequest) => Effect.Effect<RobotResult, WorkFileNotWritten | MachineNotRead>
}

/**
 * The machine gate 9 runs on: the Javas it has, the jar it holds, the fetch of the jar, and ROBOT itself.
 *
 * @category services
 */
export class Machine extends Context.Service<Machine, MachineShape>()($I.id("Machine")) {}

/**
 * What the reasoner must find: consistent, or inconsistent
 *
 * **Details**
 *
 * What a reasoner run must come to.
 *
 * @see {@link Verdict.Encoded} for the input alternatives `"Consistent"` and `"Inconsistent"`
 * @category models
 */
export const Verdict = LiteralKit(["Consistent", "Inconsistent"]).pipe(
  $I.annotate("Verdict", { description: "What the reasoner must find: consistent, or inconsistent" })
)
export type Verdict = typeof Verdict.Type
export declare namespace Verdict {
  /**
   * `Verdict` on the wire.
   *
   * @see {@link Verdict} for the schema that distinguishes the cases `"Consistent"` and `"Inconsistent"`
   * @category models
   */
  export type Encoded = "Consistent" | "Inconsistent"
}

/**
 * What one run of the reasoner came to
 *
 * **Details**
 *
 * What the reasoner came to: the files consistent, an inconsistency reported, or a stop for another reason.
 *
 * @see {@link ReasonOutcome.Encoded} for the input alternatives including `"Consistent"` and `"Inconsistent"`
 * @category models
 */
export const ReasonOutcome = LiteralKit(["Consistent", "Inconsistent", "Stopped"]).pipe(
  $I.annotate("ReasonOutcome", { description: "What one run of the reasoner came to" })
)
export type ReasonOutcome = typeof ReasonOutcome.Type
export declare namespace ReasonOutcome {
  /**
   * `ReasonOutcome` on the wire.
   *
   * @see {@link ReasonOutcome} for the schema that distinguishes the cases including `"Consistent"` and `"Inconsistent"`
   * @category models
   */
  export type Encoded = "Consistent" | "Inconsistent" | "Stopped"
}

/**
 * A reasoner's result read as its outcome
 *
 * **Details**
 *
 * A reasoner's result read as its outcome: an exit of 0 is consistent; another exit is an inconsistency when ROBOT
 * says so, and a stop for another reason when it does not. A run that never reached an exit is a stop, whatever it
 * printed: only the reasoner's own exit can establish an inconsistency. The outcome is not written back as a result.
 *
 * @see {@link ReasonOutcomeFromResult.Encoded} for the `RobotResult.Encoded` input for ReasonOutcomeFromResult
 * @category models
 */
export const ReasonOutcomeFromResult = RobotResult.pipe(
  S.decodeTo(ReasonOutcome, {
    decode: SchemaGetter.transform(
      RobotResult.match({
        Exited: ({ code, output }) =>
          code === 0
            ? ReasonOutcome.Enum.Consistent
            : Str.includes("The ontology is inconsistent")(output)
              ? ReasonOutcome.Enum.Inconsistent
              : ReasonOutcome.Enum.Stopped,
        Stopped: () => ReasonOutcome.Enum.Stopped
      })
    ),
    encode: SchemaGetter.forbidden(() => "an outcome is not written back as the reasoner's output")
  }),
  $I.annotate("ReasonOutcomeFromResult", { description: "A reasoner's result read as its outcome" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)
export type ReasonOutcomeFromResult = typeof ReasonOutcomeFromResult.Type
export declare namespace ReasonOutcomeFromResult {
  /**
   * `ReasonOutcomeFromResult` on the wire.
   *
   * @see {@link ReasonOutcomeFromResult} for the schema that checks the `RobotResult.Encoded` input for ReasonOutcomeFromResult
   * @category models
   */
  export type Encoded = RobotResult.Encoded
}

/**
 * One run of the reasoner and what it must come to
 *
 * **Details**
 *
 * One run: the files it joins, what the reasoner must find, and the forbidden conclusion it stands for.
 *
 * @see {@link Run.Encoded} for fields such as `name` and `ban`
 * @category models
 */
export class Run extends S.Opaque<Run, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "What the run is called in the gate's output" })),
    ban: S.String.pipe(
      S.annotateKey({
        description: "The forbidden conclusion it stands for and which side of it, or the fixture it holds consistent"
      })
    ),
    files: S.String.pipe(
      S.annotateKey({ description: "A Turtle document to join" }),
      S.NonEmptyArray,
      S.annotateKey({ description: "The Turtle texts it joins, the ontology first" })
    ),
    must: Verdict.pipe(S.annotateKey({ description: "What the reasoner must find for the gate to pass" }))
  }).pipe($I.annotate("Run", { description: "One run of the reasoner and what it must come to" }))
) {
  /**
   * The files of a run as one Turtle document. ROBOT's own `merge` reads each file alone, and a file of data alone
   * declares no property, so its statements are read as annotations and the profile check refuses the merge
   * (tried on v1.9.11). In one document the ontology's declarations come first. A later file's `@base` and prefixes
   * are read from where they stand, so the document states the triples the files state apart, which a test holds.
   *
   * **Example** (Joining the declarations before the fixture statements)
   *
   * ```ts
   * import { Run } from "./Reason.service.ts"
   *
   * const declaration = "<urn:parent> a <http://www.w3.org/2002/07/owl#ObjectProperty> ."
   * const fixture = "<urn:child> <urn:parent> <urn:adult> ."
   * const run = Run.make({ name: "family", ban: "consistent fixture", files: [declaration, fixture], must: "Consistent" })
   * Run.documentOf(run) // => `${declaration}\n${fixture}`
   * ```
   */
  static readonly documentOf = (run: Run): string => A.join(run.files, "\n")

  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}
export declare namespace Run {
  /**
   * `Run` on the wire.
   *
   * @see {@link Run} for the schema that checks fields such as `name` and `ban`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly ban: string
    readonly files: readonly [string, ...ReadonlyArray<string>]
    readonly must: Verdict.Encoded
  }
}

const thread = [ontology, graph] as const

/**
 * Where the party slice's fixtures live (decision 148), from the repository's root: a run of one of them is named by
 * its path, so the name leads to the file. The package's own `fixtures/cq/` holds the thread's, which is not one of
 * them.
 *
 * @category constants
 */
export const packetFolder = "explorations/erp-ontology/assets/requirements/cq/"

/**
 * The runs. First the thread's five (the goal's forbidden conclusions 1 and 2): two that must be consistent and three
 * that must not, each the generated ontology and the thread's graph, the three refusals and one near miss with one
 * file more. Then the eleven party checks: each hand-written fixture with the generated ontology and
 * nothing else, the closure decision 28 names, CQ-P05's beside CQ-P04's as its question reads it; and decision 34's
 * refusal, a tenant's record also typed an organization, beside CQ-P01's fixture, whose own run is its near miss. The last two runs check the catalog fixture and reject USD as a stock unit.
 *
 * @category constants
 */
export const runs: ReadonlyArray<Run> = [
  Run.make({
    name: "the thread's graph",
    ban: "ban 1, the near miss: the same person is a member of two tenants",
    files: thread,
    must: "Consistent"
  }),
  Run.make({
    name: "fixtures/reason/entry-names-member.ttl",
    ban: "ban 2, the near miss: an audit entry names a member of the person, in the tenant",
    files: [...thread, entryNamesMember],
    must: "Consistent"
  }),
  Run.make({
    name: "fixtures/reason/person-is-tenant.ttl",
    ban: "ban 1, refused: a person is a tenant",
    files: [...thread, personIsTenant],
    must: "Inconsistent"
  }),
  Run.make({
    name: "fixtures/reason/entry-is-person.ttl",
    ban: "ban 2, refused: an audit entry is the person it is about",
    files: [...thread, entryIsPerson],
    must: "Inconsistent"
  }),
  Run.make({
    name: "fixtures/reason/entry-is-tenant.ttl",
    ban: "ban 2, refused: an audit entry is the organization it is about",
    files: [...thread, entryIsTenant],
    must: "Inconsistent"
  }),
  Run.make({
    name: `${packetFolder}bare-type.fixture.ttl`,
    ban: "slice 1, step 5's fixture: a node typed only a tenant",
    files: [ontology, bareTypeFixture],
    must: "Consistent"
  }),
  Run.make({
    name: `${packetFolder}CQ-P01.fixture.ttl`,
    ban: "decision 34, the near miss: each tenant's record of an organization is of it, and is not it",
    files: [ontology, tradingFixture],
    must: "Consistent"
  }),
  Run.make({
    name: `${packetFolder}CQ-P02.fixture.ttl`,
    ban: "slice 1, CQ-P02's fixture: records that state no trading role, and the open reading, which states no flag",
    files: [ontology, rolelessFixture],
    must: "Consistent"
  }),
  Run.make({
    name: `${packetFolder}CQ-P09.fixture.ttl`,
    ban: "slice 1, CQ-P09's fixture: a record held by one tenant, one held by none and one held by two",
    files: [ontology, tenancyFixture],
    must: "Consistent"
  }),
  Run.make({
    name: `${packetFolder}CQ-P04.fixture.ttl`,
    ban: "slice 1, CQ-P04's fixture: a tenant's decisions on its records, each at its date-time",
    files: [ontology, identityFixture],
    must: "Consistent"
  }),
  Run.make({
    name: `${packetFolder}CQ-P05.fixture.ttl`,
    ban: "slice 1, CQ-P05's fixture beside CQ-P04's: two records stated the same, the way identity is never stated",
    files: [ontology, identityFixture, samenessFixture],
    must: "Consistent"
  }),
  Run.make({
    name: `${packetFolder}model-call.ttl`,
    ban: "slice 1, model-call.ttl: one model call of each purpose",
    files: [ontology, modelCallFixture],
    must: "Consistent"
  }),
  Run.make({
    name: `${packetFolder}CQ-P07.fixture.ttl`,
    ban: "slice 1, CQ-P07's fixture: a tenant with an active admin, one whose only admin is revoked, one with no members",
    files: [ontology, stewardshipFixture],
    must: "Consistent"
  }),
  Run.make({
    name: `${packetFolder}CQ-P03.fixture.ttl`,
    ban: "slice 1, CQ-P03's fixture: contacts at two accounts, each for its purpose",
    files: [ontology, contactsFixture],
    must: "Consistent"
  }),
  Run.make({
    name: `${packetFolder}sutton-party.ttl`,
    ban: "slice 1, sutton-party.ttl: one record of each Sutton type the coverage table places",
    files: [ontology, suttonPartyFixture],
    must: "Consistent"
  }),
  Run.make({
    name: "fixtures/reason/record-is-organization.ttl",
    ban: "decision 34, refused: a tenant's record of an organization is that organization",
    files: [ontology, tradingFixture, recordIsOrganization],
    must: "Inconsistent"
  }),
  Run.make({
    name: "fixtures/cq/catalog.fixture.ttl",
    ban: "Slice 2 catalog, stock and value fixture",
    files: [ontology, catalogFixture],
    must: "Consistent"
  }),
  Run.make({
    name: "fixtures/reason/currency-is-stock-unit.ttl",
    ban: "Decision 62 forbids using USD as a stock unit",
    files: [ontology, catalogFixture, currencyAsUnit],
    must: "Inconsistent"
  })
]

/** The first Java of the pinned major version, with the version it said it is, or the refusal naming every place
 * looked at. */
const pinnedJava = Effect.fnUntraced(function* (
  pin: RobotLock
): Effect.fn.Return<{ readonly where: string; readonly version: string }, JavaNotPinned | MachineNotRead, Machine> {
  const machine = yield* Machine
  const found = yield* machine.javas
  const pinned = A.findFirst(found, (java) =>
    java.version.pipe(
      O.filter((version) => O.contains(version.major, pin.javaMajor)),
      O.map((version) => ({ where: java.where, version: version.text }))
    )
  )
  if (O.isNone(pinned)) {
    return yield* JavaNotPinned.make({
      major: pin.javaMajor,
      found: A.map(
        found,
        (java) =>
          `${diagnosticPath({ text: java.where, file: java.where })}: ${O.match(java.version, { onNone: () => "no Java answers there", onSome: (version) => version.text })}`
      )
    })
  }
  return pinned.value
})

/** Holds the jar to the pin: fetched when the machine has none, and refused when its bytes are not the approved ones. */
const pinnedJar = Effect.fnUntraced(function* (
  pin: RobotLock
): Effect.fn.Return<boolean, JarNotFetched | JarNotPinned | MachineNotRead, Machine> {
  const machine = yield* Machine
  const kept = yield* machine.jar
  if (O.isNone(kept)) {
    yield* machine.fetch(pin.url)
  }
  const held = O.isSome(kept) ? kept : yield* machine.jar
  if (O.isNone(held)) {
    return yield* JarNotFetched.make({ url: pin.url, reason: "the fetch ended and no jar is there" })
  }
  if (held.value.sha256 !== pin.sha256 || !ByteSize.Equivalence(held.value.bytes, pin.bytes)) {
    return yield* JarNotPinned.make({
      expected: pin.sha256,
      found: held.value.sha256,
      bytes: held.value.bytes
    })
  }
  return O.isNone(kept)
})

/** One run: the profile check, then the reasoner, held to what the run must come to. Answers its line of the report. */
const reasonOne: {
  (run: Run): (java: string) => Effect.Effect<string, RunRefused | WorkFileNotWritten | MachineNotRead, Machine>
  (java: string, run: Run): Effect.Effect<string, RunRefused | WorkFileNotWritten | MachineNotRead, Machine>
} = dual(
  2,
  Effect.fnUntraced(function* (
    java: string,
    run: Run
  ): Effect.fn.Return<string, RunRefused | WorkFileNotWritten | MachineNotRead, Machine> {
    const machine = yield* Machine
    const document = Run.documentOf(run)
    const profile = yield* machine.robot(RobotRequest.make({ java, command: "validate-profile", document }))
    // Only a profile check that ran to an exit of 0 passes: one that never reached an exit did not check the files.
    if (RobotResult.match(profile, { Exited: ({ code }) => code !== 0, Stopped: () => true })) {
      return yield* RunRefused.make({
        run: run.name,
        reason: "the joined files must be in the OWL 2 DL profile, and the profile check refused them",
        output: profile.output
      })
    }
    const reasoned = yield* machine.robot(RobotRequest.make({ java, command: "reason", document }))
    const outcome = yield* ReasonOutcomeFromResult.decodeEffect(reasoned).pipe(
      Effect.catchTag("SchemaError", () =>
        Effect.die(Invariant.make({ message: "a reasoner's result did not read as one of its three outcomes" }))
      )
    )
    const refuse = (reason: string) => RunRefused.make({ run: run.name, reason, output: reasoned.output })
    yield* Verdict.match(run.must, {
      Consistent: () =>
        ReasonOutcome.match(outcome, {
          Consistent: () => Effect.void,
          Inconsistent: () => refuse("it must be consistent, and the reasoner reports an inconsistency"),
          Stopped: () => refuse("it must be consistent, and the reasoner stopped for another reason")
        }),
      Inconsistent: () =>
        ReasonOutcome.match(outcome, {
          Consistent: () => refuse("the reasoner must report an inconsistency, and it found the files consistent"),
          Inconsistent: () => Effect.void,
          Stopped: () => refuse("the reasoner must report an inconsistency, and it stopped for another reason")
        })
    })
    return `${run.ban}: ${run.name} is ${Verdict.match(run.must, {
      Consistent: () => "in the DL profile and consistent",
      Inconsistent: () => "in the DL profile and reported inconsistent"
    })}`
  })
)

/**
 * What gate 9 refuses with: its own refusals, the machine's, and the pin's decoding error.
 *
 * @category models
 */
export type ReasonRefusal =
  | S.SchemaError
  | CacheFolderUnset
  | JavaNotPinned
  | JarNotFetched
  | JarNotPinned
  | MachineNotRead
  | RunRefused
  | WorkFileNotWritten

/**
 * Gate 9: reads the pin, holds Java and the jar to it, and makes every run. Answers the lines of its report, one for
 * the tools, naming the version the Java that ran said it is, and one for each run, each naming the forbidden
 * conclusion or the fixture it stands for.
 *
 * **Details**
 *
 * It fails with `JavaNotPinned`, `JarNotFetched`, `JarNotPinned`, `MachineNotRead`, `RunRefused` or
 * `WorkFileNotWritten`, and with the pin's own decoding error when `robot.lock.json` is not a pin.
 * With Java 17 and the pinned jar, a successful gate returns seventeen report lines.
 *
 * @category programs
 */
export const reason = Effect.fn("ontology.reason")(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  Exclude<ReasonRefusal, CacheFolderUnset>,
  Machine
> {
  const pin = yield* robotPin
  const java = yield* pinnedJava(pin)
  const fetched = yield* pinnedJar(pin)
  const lines = yield* Effect.forEach(runs, (run) => reasonOne(java.where, run), { concurrency: 1 })
  return [
    `ROBOT ${pin.release} (sha256 ${pin.sha256}${fetched ? ", fetched now" : ""}) with HermiT under Java ${java.version} at ${diagnosticPath({ text: java.where, file: java.where })}`,
    ...lines
  ]
})

const machineReadWords = {
  ReadJar: "read the jar",
  ListJavaInstallations: "list the Java installations",
  ReadProfileReport: "read the profile report"
} satisfies R.ReadonlyRecord<MachineRead, string>

const workStepWords = {
  MakeWorkFolder: "make the work folder",
  WriteDocument: "write the document"
} satisfies R.ReadonlyRecord<WorkStep, string>

const causeSentence = (cause: unknown): string => {
  const file =
    PlatformError.isPlatformError(cause) && "pathOrDescriptor" in cause.reason
      ? cause.reason.pathOrDescriptor
      : undefined
  return diagnosticPath({ text: Formatter.format(cause), file: P.isString(file) ? file : undefined })
}

/**
 * A refusal of gate 9 as a sentence for whoever ran it: what was looked for, what was found, and what to do.
 *
 * **Example** (Explaining a missing Java runtime)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import { JavaNotPinned } from "./Reason.service.ts"
 * import { refusalSentence } from "./Reason.service.ts"
 *
 * const refusal = JavaNotPinned.make({ major: 17, found: ["java: 27.0.1"] })
 * const message = refusalSentence(refusal)
 * Str.includes("Install Java 17")(message) // => true
 * ```
 *
 * @category formatting
 */
export const refusalSentence = Match.typeTags<ReasonRefusal, string>()({
  JavaNotPinned: (refusal) =>
    `Java ${refusal.major} is not installed, and the pin names it (decision 113). Looked at ${A.join(refusal.found, "; ")}. Install Java ${refusal.major} or set JAVA_HOME to it.`,
  JarNotFetched: (refusal) =>
    `The reasoner's jar is not on this machine and could not be fetched from ${refusal.url}: ${diagnosticPath({ text: refusal.reason })}`,
  JarNotPinned: (refusal) =>
    `The reasoner's jar is not the approved file (decision 112): its sha256 is ${refusal.found} over ${ByteSize.toNumberUnsafe(refusal.bytes)} bytes, and the pin names ${refusal.expected}. Delete it and run again to fetch the pinned one.`,
  RunRefused: (refusal) =>
    `${refusal.run}: ${diagnosticPath({ text: refusal.reason })}.\n${diagnosticPath({ text: refusal.output })}`,
  CacheFolderUnset: () =>
    "The reasoner's jar is kept under the cache folder, and neither XDG_CACHE_HOME nor HOME is set. Set one of them and run again.",
  MachineNotRead: (refusal) =>
    `The reasoner did not start: the machine could not ${machineReadWords[refusal.step]}: ${causeSentence(refusal.cause)}. Check that it may be read, then run again.`,
  WorkFileNotWritten: (refusal) =>
    `The reasoner was not started: its temporary files could not be written (${workStepWords[refusal.step]}): ${causeSentence(refusal.cause)}. Check that the temporary folder has room and may be written to, then run again.`,
  SchemaError: (refusal) =>
    `robot.lock.json is not a pin, or the gate stopped for a reason of its own: ${String(refusal)}`
})
