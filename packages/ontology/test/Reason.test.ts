/**
 * Gate 9's checks, on a machine written for each case (report 14 section 6.9): the gate fails, never skips, when no
 * Java of the pinned version is installed, when the jar cannot be fetched and when its bytes are not the approved
 * ones, and it fails when a run does not come to what it must. No Java and no jar is used here: the real run is the
 * package's `reason` task, in `bun run check:full`.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertExitSuccess, assertNone, assertSome, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual, identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestConsole from "effect/testing/TestConsole"
import * as TestSchema from "effect/testing/TestSchema"

import { diagnosticPath } from "@beep/cli-help/DiagnosticPath"

import { Invariant } from "@inventory/kernel/Invariant"
import { vocabulary } from "@inventory/kernel/Terms"

import days from "../fixtures/cq/catalog-days.fixture.ttl?raw"
import entryIsPerson from "../fixtures/reason/entry-is-person.ttl?raw"
import entryIsTenant from "../fixtures/reason/entry-is-tenant.ttl?raw"
import entryNamesMember from "../fixtures/reason/entry-names-member.ttl?raw"
import personIsTenant from "../fixtures/reason/person-is-tenant.ttl?raw"
import recordIsOrganization from "../fixtures/reason/record-is-organization.ttl?raw"
import threadGraph from "../generated/fixtures/CQ-P06.graph.ttl?raw"
import lock from "../robot.lock.json" with { type: "json" }
import { sayEnding } from "../src/Ending.rules.ts"
import { linesOf } from "../src/Graph.schema.ts"
import type { MachineShape, RobotCommand } from "../src/Reason.service.ts"
import {
  GateFailed,
  JarFound,
  JarNotFetched,
  JarNotPinned,
  JavaFound,
  JavaNotPinned,
  JavaVersion,
  Machine,
  MachineNotRead,
  RobotLock,
  RobotResult,
  Run,
  RunRefused,
  WorkFileNotWritten,
  majorOf,
  packetFolder,
  reason,
  refusalSentence,
  robotPin,
  runs
} from "../src/Reason.service.ts"
import { threadHandWritten } from "../src/Thread.rules.ts"
import type { TurtleRefused } from "../src/Turtle.rules.ts"
import { readTurtle } from "../src/Turtle.rules.ts"
import { runReason } from "../src/commands/Reason.command.ts"
import { $I } from "../src/internal/identity.ts"
import {
  handWrittenFixtures,
  identity as identityQuestion,
  ontology,
  roleless,
  sameness,
  trading
} from "./support/fixtures.ts"

const displayed = (file: string) => diagnosticPath({ text: file, file })

const java17 = JavaFound.make({
  where: "/opt/java-17/bin/java",
  version: JavaVersion.makeOption({ text: "17.0.2", major: O.some(17) })
})
const java27 = JavaFound.make({
  where: "java",
  version: JavaVersion.makeOption({ text: "27.0.1.1", major: O.some(27) })
})
const absent = JavaFound.make({ where: "/opt/none/bin/java", version: O.none() })

/** What ROBOT prints for an inconsistency (v1.9.11, tried by hand), and its exit code. */
const inconsistent = RobotResult.cases.Exited.make({
  code: 1,
  output: "ERROR org.obolibrary.robot.ReasonerHelper - The ontology is inconsistent. TIP: use a tool like Protege"
})
const fine = RobotResult.cases.Exited.make({ code: 0, output: "" })

/** Whether a result is an exit of 0, the only one the gate passes. */
const exitedZero = RobotResult.match({ Exited: ({ code }) => code === 0, Stopped: () => false })

type RobotAnswer = {
  (document: string): (command: RobotCommand) => RobotResult
  (command: RobotCommand, document: string): RobotResult
}

const caseData = (approved: JarFound) => {
  const jarDefault = Effect.succeedSome(approved)
  class CaseData extends S.Opaque<CaseData, { readonly brand: unique symbol }>()(
    S.Struct({
      javas: S.Array(JavaFound.annotateKey({ description: "One Java candidate" }).pipe(S.Opaque<JavaFound>())).pipe(
        S.annotateKey({ description: "The Java versions offered to the gate" }),
        S.withConstructorDefault(Effect.succeed([java27, java17]))
      ),
      jar: S.Option(JarFound).pipe(
        S.annotateKey({ description: "The jar already in the cache, if any" }),
        S.withConstructorDefault(jarDefault)
      ),
      fetched: S.Option(JarFound).pipe(
        S.annotateKey({ description: "The jar in the cache after a simulated fetch, if any" }),
        S.withConstructorDefault(jarDefault)
      ),
      fetchFails: S.Option(S.String).pipe(
        S.annotateKey({ description: "The reason a simulated fetch fails, if any" }),
        S.withConstructorDefault(Effect.succeedNone)
      )
    }).pipe($I.annotate("CaseData", { description: "The fake machine's inputs for one reasoner case" }))
  ) {}
  return CaseData
}

type CaseData = S.Schema.Type<ReturnType<typeof caseData>>
type Case = Parameters<ReturnType<typeof caseData>["make"]>[0] & { readonly robot?: RobotAnswer }

const refusedFiles = [
  "test_Ravi> a inv:Tenant",
  "inv:AuditEntry , inv:Person",
  "inv:AuditEntry , inv:Tenant",
  "test_WorksCoPacker> a inv:Organization",
  "inv:USD a inv:UnitOfMeasure"
]
const honest: {
  (command: RobotCommand): (document: string) => RobotResult
  (document: string, command: RobotCommand): RobotResult
} = dual(2, (document: string, command: RobotCommand): RobotResult =>
  command === "reason" && A.some(refusedFiles, (text) => Str.includes(text)(document)) ? inconsistent : fine
)

interface FixtureShape {
  readonly pin: RobotLock
  readonly data: Ref.Ref<CaseData>
  readonly answer: Ref.Ref<RobotAnswer>
  readonly defect: Ref.Ref<O.Option<Invariant>>
  readonly calls: Ref.Ref<ReadonlyArray<string>>
  readonly fetches: Ref.Ref<ReadonlyArray<string>>
}

class Fixture extends Context.Service<Fixture, FixtureShape>()($I.id("Fixture")) {}

const defaultAnswer: RobotAnswer = dual(2, (command: RobotCommand, document: string): RobotResult =>
  honest(document, command)
)
const defaultData = (pin: RobotLock) => caseData(JarFound.make({ sha256: pin.sha256, bytes: pin.bytes }))

const fixtureLayer = Layer.effect(Fixture)(
  Effect.gen(function* () {
    const pin = yield* robotPin
    const data = yield* Ref.make(defaultData(pin).make({}))
    const answer = yield* Ref.make(defaultAnswer)
    const defect = yield* Ref.make(O.none<Invariant>())
    const calls = yield* Ref.make<ReadonlyArray<string>>([])
    const fetches = yield* Ref.make<ReadonlyArray<string>>([])
    return Fixture.of({ pin, data, answer, defect, calls, fetches })
  })
)

const fakeMachine = Layer.effect(Machine)(
  Effect.gen(function* () {
    const { data, answer, defect, calls, fetches } = yield* Fixture
    const javas: MachineShape["javas"] = defect.pipe(
      Ref.get,
      Effect.flatMap(
        O.match({
          onNone: () =>
            data.pipe(
              Ref.get,
              Effect.map((given) => given.javas)
            ),
          onSome: Effect.die
        })
      )
    )
    const jar: MachineShape["jar"] = fetches.pipe(
      Ref.get,
      Effect.zip(Ref.get(data)),
      Effect.map(([made, given]) => (A.isReadonlyArrayEmpty(made) ? given.jar : given.fetched))
    )
    const fetch: MachineShape["fetch"] = Effect.fnUntraced(function* (url): Effect.fn.Return<void, JarNotFetched> {
      const { fetchFails } = yield* Ref.get(data)
      yield* O.match(fetchFails, {
        onNone: () => Effect.void,
        onSome: (reason) => Effect.fail(JarNotFetched.make({ url, reason }))
      })
      yield* Ref.update(fetches, A.append(url))
    })
    const robot: MachineShape["robot"] = Effect.fnUntraced(function* ({
      command,
      document,
      java
    }): Effect.fn.Return<RobotResult> {
      yield* Ref.update(calls, A.append(`${java} ${command}`))
      const respond = yield* Ref.get(answer)
      return respond(command, document)
    })
    return Machine.of({ javas, jar, fetch, robot })
  })
).pipe(Layer.provideMerge(fixtureLayer))

const prepare = Effect.fn("prepare")(function* ({
  robot,
  ...asked
}: Case): Effect.fn.Return<FixtureShape, never, Fixture> {
  const state = yield* Fixture
  yield* Ref.set(state.data, defaultData(state.pin).make(asked))
  yield* Ref.set(state.answer, O.match(O.fromUndefinedOr(robot), { onNone: () => defaultAnswer, onSome: identity }))
  yield* Ref.set(state.defect, O.none())
  yield* Ref.set(state.calls, [])
  yield* Ref.set(state.fetches, [])
  return state
})

/** Runs the gate on the machine of one case and records its independent call history. */
const gate = Effect.fn("gate")(function* (asked: Case): Effect.fn.Return<
  {
    readonly result: Result.Result<
      ReadonlyArray<string>,
      S.SchemaError | JavaNotPinned | JarNotFetched | JarNotPinned | MachineNotRead | RunRefused | WorkFileNotWritten
    >
    readonly calls: ReadonlyArray<string>
    readonly fetches: ReadonlyArray<string>
    readonly pin: RobotLock
  },
  never,
  Machine | Fixture
> {
  const { pin, calls, fetches } = yield* prepare(asked)
  const result = yield* Effect.result(reason())
  return { result, calls: yield* Ref.get(calls), fetches: yield* Ref.get(fetches), pin }
})

/** The refusal a case ends in, as its sentence; "" when the gate passed. */
const refusalOf = (given: Case) =>
  Effect.map(gate(given), (run) => {
    assertTrue(Result.isFailure(run.result), "expected the tested value to be present")
    return { ...run, refusal: O.some(run.result.failure), sentence: refusalSentence(run.result.failure) }
  })

/** A run's path in the packet, as gate 9 names it. */
const inPacket = (file: string): string => `${packetFolder}${file}`
const refusedName = "fixtures/reason/record-is-organization.ttl"
const nearMissName = inPacket("CQ-P01.fixture.ttl")
const named: {
  (name: string): (given: ReadonlyArray<Run>) => O.Option<Run>
  (given: ReadonlyArray<Run>, name: string): O.Option<Run>
} = dual(2, (given: ReadonlyArray<Run>, name: string): O.Option<Run> => A.findFirst(given, (run) => run.name === name))
const sameFiles = A.makeEquivalence(Str.Equivalence)

/** A plant: the runs with the one named `name` made again by `change`. */
const withRun: {
  (name: string, change: (run: Run) => Run): (given: ReadonlyArray<Run>) => ReadonlyArray<Run>
  (given: ReadonlyArray<Run>, name: string, change: (run: Run) => Run): ReadonlyArray<Run>
} = dual(3, (given: ReadonlyArray<Run>, name: string, change: (run: Run) => Run): ReadonlyArray<Run> =>
  A.map(given, (run) => (run.name === name ? change(run) : run))
)

/** A plant: the runs with the files of the two named runs swapped, their names and verdicts left as they are. */
const swapped: {
  (one: string, other: string): (given: ReadonlyArray<Run>) => ReadonlyArray<Run>
  (given: ReadonlyArray<Run>, one: string, other: string): ReadonlyArray<Run>
} = dual(3, (given: ReadonlyArray<Run>, one: string, other: string): ReadonlyArray<Run> => {
  const pair = O.all([named(given, one), named(given, other)])
  assertTrue(O.isSome(pair), "both named runs must exist")
  const [first, second] = pair.value
  return A.map(given, (run) =>
    run.name === one
      ? Run.make(Struct.assign(run, { files: second.files }))
      : run.name === other
        ? Run.make(Struct.assign(run, { files: first.files }))
        : run
  )
})

/** Whether decision 34's refusal joins its near miss's files and the refused file after them, both runs there. */
const pairedWithNearMiss = (given: ReadonlyArray<Run>): boolean =>
  O.exists(O.all([named(given, refusedName), named(given, nearMissName)]), ([refused, nearMiss]) =>
    sameFiles(refused.files, [...nearMiss.files, recordIsOrganization])
  )

/** The runs of the packet whose last file is not the hand-written fixture of the file their name names, by name. */
const misjoined = (given: ReadonlyArray<Run>): ReadonlyArray<string> =>
  A.map(
    A.filter(
      given,
      (run) =>
        Str.startsWith(packetFolder)(run.name) &&
        !A.some(
          handWrittenFixtures,
          ([name, text]) => inPacket(name) === run.name && O.contains(A.last(run.files), text)
        )
    ),
    (run) => run.name
  )

/**
 * The texts of `handWrittenFixtures` no run of their own holds consistent, by name: a run that must be consistent and
 * joins the text last. A text that is only another run's file, or a file of a run that must be inconsistent, is not.
 */
const unrun = (given: ReadonlyArray<Run>): ReadonlyArray<string> =>
  A.map(
    A.filter(
      handWrittenFixtures,
      ([, text]) => !A.some(given, (run) => run.must === "Consistent" && O.contains(A.last(run.files), text))
    ),
    ([name]) => name
  )

const expectedLines = (pin: RobotLock): ReadonlyArray<string> => [
  `ROBOT v1.9.11 (sha256 ${pin.sha256}) with HermiT under Java 17.0.2 at ${displayed("/opt/java-17/bin/java")}`,
  "ban 1, the near miss: the same person is a member of two tenants: the thread's graph is in the DL profile and consistent",
  "ban 2, the near miss: an audit entry names a member of the person, in the tenant: fixtures/reason/entry-names-member.ttl is in the DL profile and consistent",
  "ban 1, refused: a person is a tenant: fixtures/reason/person-is-tenant.ttl is in the DL profile and reported inconsistent",
  "ban 2, refused: an audit entry is the person it is about: fixtures/reason/entry-is-person.ttl is in the DL profile and reported inconsistent",
  "ban 2, refused: an audit entry is the organization it is about: fixtures/reason/entry-is-tenant.ttl is in the DL profile and reported inconsistent",
  "slice 1, step 5's fixture: a node typed only a tenant: explorations/erp-ontology/assets/requirements/cq/bare-type.fixture.ttl is in the DL profile and consistent",
  "decision 34, the near miss: each tenant's record of an organization is of it, and is not it: explorations/erp-ontology/assets/requirements/cq/CQ-P01.fixture.ttl is in the DL profile and consistent",
  "slice 1, CQ-P02's fixture: records that state no trading role, and the open reading, which states no flag: explorations/erp-ontology/assets/requirements/cq/CQ-P02.fixture.ttl is in the DL profile and consistent",
  "slice 1, CQ-P09's fixture: a record held by one tenant, one held by none and one held by two: explorations/erp-ontology/assets/requirements/cq/CQ-P09.fixture.ttl is in the DL profile and consistent",
  "slice 1, CQ-P04's fixture: a tenant's decisions on its records, each at its date-time: explorations/erp-ontology/assets/requirements/cq/CQ-P04.fixture.ttl is in the DL profile and consistent",
  "slice 1, CQ-P05's fixture beside CQ-P04's: two records stated the same, the way identity is never stated: explorations/erp-ontology/assets/requirements/cq/CQ-P05.fixture.ttl is in the DL profile and consistent",
  "slice 1, model-call.ttl: one model call of each purpose: explorations/erp-ontology/assets/requirements/cq/model-call.ttl is in the DL profile and consistent",
  "slice 1, CQ-P07's fixture: a tenant with an active admin, one whose only admin is revoked, one with no members: explorations/erp-ontology/assets/requirements/cq/CQ-P07.fixture.ttl is in the DL profile and consistent",
  "slice 1, CQ-P03's fixture: contacts at two accounts, each for its purpose: explorations/erp-ontology/assets/requirements/cq/CQ-P03.fixture.ttl is in the DL profile and consistent",
  "slice 1, sutton-party.ttl: one record of each Sutton type the coverage table places: explorations/erp-ontology/assets/requirements/cq/sutton-party.ttl is in the DL profile and consistent",
  "decision 34, refused: a tenant's record of an organization is that organization: fixtures/reason/record-is-organization.ttl is in the DL profile and reported inconsistent",
  "Slice 2 catalog, stock and value fixture: fixtures/cq/catalog.fixture.ttl is in the DL profile and consistent",
  "Decision 62 forbids using USD as a stock unit: fixtures/reason/currency-is-stock-unit.ttl is in the DL profile and reported inconsistent"
]

layer(fakeMachine)("gate 9, the reasoner's checks", (it) => {
  it.effect(
    "passes on Java 17 and the approved jar: every run, each named for its ban or its fixture",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Machine | Fixture> {
      const run = yield* gate({})
      assertSuccess(run.result, expectedLines(run.pin))
      // Each run is the profile check and then the reasoner, with the pinned Java and no other.
      expect(run.calls).toStrictEqual(
        A.flatMap(runs, () => ["/opt/java-17/bin/java validate-profile", "/opt/java-17/bin/java reason"])
      )
      expect(run.fetches).toStrictEqual([])
    })
  )

  it.effect(
    "the pin is what decisions 112 and 113 approved",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const pin = yield* robotPin
      expect(Struct.assign(pin, {})).toStrictEqual({
        tool: "ROBOT",
        release: "v1.9.11",
        file: "robot.jar",
        url: "https://github.com/ontodev/robot/releases/download/v1.9.11/robot.jar",
        bytes: ByteSize.bytes(82708624),
        sha256: "53cd275c8e4c0dad1fc2c1c34174876795cd7d6b6926e1444adcbb0cb3c7ab26",
        javaMajor: 17
      })
    })
  )

  it.effect(
    "RobotLock refuses an address URL parsing would rewrite, so the jar fetched is the one the pin names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RobotLock> {
      const release = "https://github.com/ontodev/robot/releases/download/v1.9.11"
      // The pattern holds the asset's shape; a file named `.` or `..` fits it, and parsing still rewrites it.
      for (const url of [`${release}\\robot.jar`, `${release}/../v1.9.10/robot.jar`, `${release}/..`, `${release}/.`]) {
        const failure = yield* RobotLock.decodeUnknownEffect({ ...lock, url }).pipe(Effect.flip)
        expect(failure, url).toBeInstanceOf(S.SchemaError)
      }
      const pin = yield* Effect.orDie(RobotLock.decodeUnknownEffect(lock))
      expect(pin.url).toBe(`${release}/robot.jar`)
    })
  )

  it.effect(
    "RobotLock round-trips the numeric pin and requires the pinned tool on the wire",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RobotLock> {
      const pin = RobotLock.make({ ...lock, tool: "ROBOT", bytes: ByteSize.bytes(82708624) })
      const asserts = new TestSchema.Asserts(RobotLock)
      expect(RobotLock.pipe(S.toEncoded, S.toJsonSchemaDocument).schema).toMatchObject({
        properties: { bytes: { allOf: [{ description: "The jar's size in bytes" }] } }
      })
      yield* asserts.decoding().succeedEffect(lock, pin)
      yield* asserts.encoding().succeedEffect(pin, { ...lock, tool: "ROBOT", bytes: 82708624 })
      const { tool: _tool, ...omitted } = lock
      expect(RobotLock.make({ ...omitted, bytes: pin.bytes }).tool).toBe("ROBOT")
      const missing = yield* RobotLock.decodeUnknownEffect(omitted).pipe(Effect.flip)
      const other = yield* RobotLock.decodeUnknownEffect({ ...lock, tool: "other" }).pipe(Effect.flip)
      expect(missing).toBeInstanceOf(S.SchemaError)
      expect(other).toBeInstanceOf(S.SchemaError)
    })
  )

  it.effect(
    "RobotLock takes a release only in its canonical spelling: v and a semantic version with no leading zero",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RobotLock> {
      for (const release of ["v01.9.11", "v1.09.11", "v1.9.011", "1.9.11", "v1.9"]) {
        const failure = yield* RobotLock.decodeUnknownEffect({ ...lock, release }).pipe(Effect.flip)
        expect(failure, release).toBeInstanceOf(S.SchemaError)
      }
      for (const release of ["v1.9.11", "v0.10.0", "v10.0.100"]) {
        const pin = yield* Effect.orDie(RobotLock.decodeUnknownEffect({ ...lock, release }))
        expect(pin.release).toBe(release)
      }
    })
  )

  it.effect(
    "JavaNotPinned round-trips a positive major and rejects zero and negative majors",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, JavaNotPinned> {
      const diagnostic = JavaNotPinned.make({ major: 17, found: ["java: 27.0.1"] })
      const encoded: JavaNotPinned.Encoded = Struct.assign(diagnostic, {})
      const asserts = new TestSchema.Asserts(JavaNotPinned)
      yield* asserts.decoding().succeedEffect(encoded, diagnostic)
      yield* asserts.encoding().succeedEffect(diagnostic, encoded)
      for (const major of [0, -1]) {
        const failure = yield* JavaNotPinned.decodeEffect(Struct.assign(encoded, { major })).pipe(Effect.flip)
        expect(failure).toBeInstanceOf(S.SchemaError)
      }
    })
  )

  it.effect(
    "keeps the pin-decode error and fallback sentence together",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RobotLock> {
      const failure = yield* RobotLock.decodeUnknownEffect({ ...lock, javaMajor: "seventeen" }).pipe(Effect.flip)
      assertTrue(S.isSchemaError(failure))
      const { issues } = SchemaIssue.makeFormatterStandardSchemaV1()(failure.issue)
      expect(A.map(issues, (issue) => issue.path)).toStrictEqual([["javaMajor"]])
      const prefix = "robot.lock.json is not a pin, or the gate stopped for a reason of its own: "
      expect(refusalSentence(failure)).toBe(prefix + String(failure))
    })
  )

  it.effect(
    "JarNotPinned keeps zero and positive byte counts numeric on the wire",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, JarNotPinned> {
      const asserts = new TestSchema.Asserts(JarNotPinned)
      const diagnostic = { expected: lock.sha256, found: lock.sha256 }
      for (const bytes of [0, 17]) {
        const decoded = JarNotPinned.make({ ...diagnostic, bytes: ByteSize.bytes(bytes) })
        const encoded = Struct.assign(decoded, { bytes })
        yield* asserts.decoding().succeedEffect(encoded, decoded)
        yield* asserts.encoding().succeedEffect(decoded, encoded)
      }
      const empty = JarNotPinned.make({ ...diagnostic, bytes: ByteSize.bytes(0) })
      const failure = yield* JarNotPinned.decodeEffect(empty.pipe(Struct.assign({ bytes: -1 }))).pipe(Effect.flip)
      expect(failure).toBeInstanceOf(S.SchemaError)
    })
  )

  it.effect(
    "pin, observed jar and diagnostic digests reject uppercase, non-hex and short spellings",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const diagnostic = JarNotPinned.make({ expected: lock.sha256, found: lock.sha256, bytes: ByteSize.bytes(1) })
      const encoded = yield* JarNotPinned.encodeEffect(diagnostic)
      for (const sha256 of [
        "53CD275C8E4C0DAD1FC2C1C34174876795CD7D6B6926E1444ADCBB0CB3C7AB26",
        Str.repeat(64)("g"),
        Str.slice(1)(lock.sha256)
      ]) {
        const failures = yield* Effect.all(
          [
            RobotLock.decodeEffect({ ...lock, tool: "ROBOT", sha256 }).pipe(Effect.flip, Effect.orDie),
            JarFound.decodeEffect({ sha256, bytes: 1 }).pipe(Effect.flip, Effect.orDie),
            JarNotPinned.decodeEffect({ ...encoded, expected: sha256 }).pipe(Effect.flip, Effect.orDie),
            JarNotPinned.decodeEffect({ ...encoded, found: sha256 }).pipe(Effect.flip, Effect.orDie)
          ],
          { concurrency: 1 }
        )
        for (const failure of failures) {
          expect(failure).toBeInstanceOf(S.SchemaError)
        }
      }
    })
  )

  it.effect(
    "uses the first of two compatible Java installations for every ROBOT command",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Machine | Fixture> {
      const another = JavaFound.make({
        where: "/opt/other-17/bin/java",
        version: JavaVersion.makeOption({ text: "17.0.3", major: O.some(17) })
      })
      const run = yield* gate({ javas: [java27, java17, another] })
      assertSuccess(run.result, expectedLines(run.pin))
      expect(run.calls).toStrictEqual(
        A.flatMap(runs, () => ["/opt/java-17/bin/java validate-profile", "/opt/java-17/bin/java reason"])
      )
    })
  )

  it.effect(
    "prints one success report to stdout",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Machine | Fixture> {
      const { pin } = yield* prepare({})
      const stdout = (yield* TestConsole.logLines).length
      const stderr = (yield* TestConsole.errorLines).length
      const exit = yield* Effect.exit(runReason())
      const logs = yield* TestConsole.logLines
      const errors = yield* TestConsole.errorLines
      assertExitSuccess(exit, undefined)
      expect(A.drop(logs, stdout)).toStrictEqual([
        A.join(["reason OK  gate 9, the reasoner:", ...expectedLines(pin)], "\n")
      ])
      expect(A.drop(errors, stderr)).toStrictEqual([])
    })
  )

  it.effect(
    "reports a typed refusal once on stderr, in the gate's words, and fails with GateFailed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Machine | Fixture> {
      const expected = `reason FAIL  gate 9, the reasoner:\nJava 17 is not installed, and the pin names it (decision 113). Looked at ${displayed("/opt/none/bin/java")}: no Java answers there. Install Java 17 or set JAVA_HOME to it.`
      yield* prepare({ javas: [absent] })
      const stdout = (yield* TestConsole.logLines).length
      const stderr = (yield* TestConsole.errorLines).length
      const exit = yield* Effect.exit(runReason())
      assertTrue(Exit.isFailure(exit), "the command must fail after reporting")
      expect(exit.cause.reasons).toHaveLength(1)
      const refusal = Cause.findErrorOption(exit.cause)
      assertSome(refusal, GateFailed.make({ gate: "reason" }))
      const reported = yield* TestConsole.errorLines
      expect(A.drop(reported, stderr)).toStrictEqual([expected])
      yield* sayEnding(exit.cause)
      const logs = yield* TestConsole.logLines
      const errors = yield* TestConsole.errorLines
      expect(A.drop(logs, stdout)).toStrictEqual([])
      expect(A.drop(errors, stderr)).toStrictEqual([expected])
    })
  )

  it.effect(
    "lets a defect reach the CLI's ending whole, which says it once: no line of the gate's own, no GateFailed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Machine | Fixture> {
      const state = yield* prepare({ javas: [absent] })
      yield* Ref.set(state.defect, Invariant.makeOption({ message: "the probe stopped" }))
      const stdout = (yield* TestConsole.logLines).length
      const stderr = (yield* TestConsole.errorLines).length
      const exit = yield* Effect.exit(runReason())
      // A run that passed has no cause: the empty one, with no defect, fails the next line.
      const cause = Exit.match(exit, { onSuccess: () => Cause.empty, onFailure: (failed) => failed })
      assertTrue(Cause.hasDies(cause), "the defect must stay a defect")
      assertNone(cause.pipe(Cause.findErrorOption))
      const reported = yield* TestConsole.errorLines
      expect(A.drop(reported, stderr)).toStrictEqual([])
      yield* sayEnding(cause)
      const logs = yield* TestConsole.logLines
      const errors = yield* TestConsole.errorLines
      expect(A.drop(logs, stdout)).toStrictEqual([])
      const said = A.drop(errors, stderr)
      expect(said).toHaveLength(1)
      expect(A.map(said, (line) => Str.includes("the probe stopped")(String(line)))).toStrictEqual([true])
    })
  )

  it.effect(
    "round-trips a run with one file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const encoded = { name: "one", ban: "fixture", files: ["<s> <p> <o> ."], must: "Consistent" } as const
      const run = Run.make(encoded)
      const asserts = new TestSchema.Asserts(Run)
      yield* asserts.decoding().succeedEffect(encoded, run)
      yield* asserts.encoding().succeedEffect(run, encoded)
    })
  )

  it.effect(
    "refuses an empty files list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Run> {
      const failure = yield* Run.decodeUnknownEffect({
        name: "empty",
        ban: "fixture",
        files: [],
        must: "Consistent"
      }).pipe(Effect.flip)
      expect(failure).toBeInstanceOf(S.SchemaError)
    })
  )

  it.effect(
    "refusal 1: no Java is installed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Machine | Fixture> {
      const run = yield* refusalOf({ javas: [absent] })
      expect(O.exists(run.refusal, JavaNotPinned.is)).toBe(true)
      expect(run.sentence).toContain("Java 17 is not installed")
      expect(run.sentence).toContain(`${displayed("/opt/none/bin/java")}: no Java answers there`)
      expect(run.calls).toStrictEqual([])
    })
  )

  it.effect(
    "refusal 2: Java is installed and is not 17",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Machine | Fixture> {
      const run = yield* refusalOf({
        javas: [
          java27,
          JavaFound.make({
            where: "/opt/java-8/bin/java",
            version: JavaVersion.makeOption({ text: "1.8.0_292", major: O.some(8) })
          }),
          JavaFound.make({
            where: "/opt/unknown/bin/java",
            version: JavaVersion.makeOption({ text: "unreadable", major: O.none() })
          }),
          absent
        ]
      })
      expect(O.exists(run.refusal, JavaNotPinned.is)).toBe(true)
      expect(run.sentence).toBe(
        `Java 17 is not installed, and the pin names it (decision 113). Looked at java: 27.0.1.1; ${displayed("/opt/java-8/bin/java")}: 1.8.0_292; ${displayed("/opt/unknown/bin/java")}: unreadable; ${displayed("/opt/none/bin/java")}: no Java answers there. Install Java 17 or set JAVA_HOME to it.`
      )
      expect(run.calls).toStrictEqual([])
      expect(run.fetches).toStrictEqual([])
    })
  )

  it.effect(
    "refusal 3: the jar is not there and cannot be fetched",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Machine | Fixture> {
      const run = yield* refusalOf({ jar: O.none(), fetchFails: O.some("no route to host") })
      expect(O.exists(run.refusal, JarNotFetched.is)).toBe(true)
      expect(run.sentence).toContain(`could not be fetched from ${run.pin.url}: no route to host`)
      expect(run.calls).toStrictEqual([])
      // A fetch that ends with no jar is the same refusal, not a pass.
      const empty = yield* refusalOf({ jar: O.none(), fetched: O.none() })
      expect(O.exists(empty.refusal, JarNotFetched.is)).toBe(true)
      expect(empty.calls).toStrictEqual([])
    })
  )

  it.effect(
    "refusal 4: the jar's bytes do not hash to the pin, kept or just fetched",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Machine | Fixture> {
      const other = JarFound.make({ sha256: Str.repeat(64)("0"), bytes: ByteSize.bytes(82708624) })
      const kept = yield* refusalOf({ jar: O.some(other) })
      expect(O.exists(kept.refusal, JarNotPinned.is)).toBe(true)
      expect(kept.sentence).toBe(
        `The reasoner's jar is not the approved file (decision 112): its sha256 is ${other.sha256} over 82708624 bytes, and the pin names ${kept.pin.sha256}. Delete it and run again to fetch the pinned one.`
      )
      expect(kept.fetches).toStrictEqual([])
      expect(kept.calls).toStrictEqual([])
      const fetched = yield* refusalOf({ jar: O.none(), fetched: O.some(other) })
      expect(O.exists(fetched.refusal, JarNotPinned.is)).toBe(true)
      expect(fetched.fetches).toStrictEqual([fetched.pin.url])
      expect(fetched.calls).toStrictEqual([])
      // The right hash over another size is not the approved file either.
      const short = yield* refusalOf({
        jar: O.some(JarFound.make({ sha256: kept.pin.sha256, bytes: ByteSize.bytes(1) }))
      })
      expect(O.exists(short.refusal, JarNotPinned.is)).toBe(true)
      expect(short.sentence).toBe(
        `The reasoner's jar is not the approved file (decision 112): its sha256 is ${kept.pin.sha256} over 1 bytes, and the pin names ${kept.pin.sha256}. Delete it and run again to fetch the pinned one.`
      )
    })
  )

  it.effect(
    "fetches the jar once when it is missing, and says so",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Machine | Fixture> {
      const run = yield* gate({ jar: O.none() })
      expect(run.fetches).toStrictEqual([run.pin.url])
      assertTrue(Result.isSuccess(run.result), "expected the tested value to be present")
      expect(run.result.success[0]).toContain(", fetched now)")
    })
  )

  it.effect(
    "fails when a run that must be inconsistent is found consistent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Machine | Fixture> {
      const run = yield* refusalOf({
        robot: dual(2, (_command: RobotCommand, _document: string): RobotResult => fine)
      })
      expect(O.exists(run.refusal, RunRefused.is)).toBe(true)
      expect(run.sentence).toContain(
        "fixtures/reason/person-is-tenant.ttl: the reasoner must report an inconsistency, and it found the files consistent"
      )
    })
  )

  it.effect(
    "refuses a zero exit even when it prints the inconsistency sentence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Machine | Fixture> {
      const run = yield* refusalOf({
        robot: dual(2, (command: RobotCommand, document: string): RobotResult =>
          exitedZero(honest(document, command))
            ? fine
            : RobotResult.cases.Exited.make({ code: 0, output: inconsistent.output })
        )
      })
      expect(O.map(O.filter(run.refusal, RunRefused.is), (refused) => refused.run)).toEqual(
        O.some("fixtures/reason/person-is-tenant.ttl")
      )
    })
  )

  it.effect(
    "fails when a run that must be inconsistent stops for another reason: a crash is no refusal",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Machine | Fixture> {
      const run = yield* refusalOf({
        robot: dual(2, (command: RobotCommand, document: string): RobotResult =>
          command === "reason" && !exitedZero(honest(document, command))
            ? RobotResult.cases.Exited.make({ code: 1, output: "java.lang.OutOfMemoryError" })
            : fine
        )
      })
      expect(run.sentence).toContain("must report an inconsistency, and it stopped for another reason")
      expect(run.sentence).toContain("java.lang.OutOfMemoryError")
    })
  )

  it.effect(
    "fails when a run that must be inconsistent never reached an exit, even when its output holds the sentence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Machine | Fixture> {
      const run = yield* refusalOf({
        robot: dual(2, (command: RobotCommand, document: string): RobotResult =>
          command === "reason" && !exitedZero(honest(document, command))
            ? RobotResult.cases.Stopped.make({ output: `${inconsistent.output}\nstopped after 5m` })
            : fine
        )
      })
      expect(run.sentence).toContain("must report an inconsistency, and it stopped for another reason")
    })
  )

  it.effect(
    "fails when the profile check never reached an exit: it did not check the files",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Machine | Fixture> {
      const run = yield* refusalOf({
        robot: dual(2, (command: RobotCommand, document: string): RobotResult =>
          command === "validate-profile"
            ? RobotResult.cases.Stopped.make({ output: "stopped after 5m" })
            : honest(document, command)
        )
      })
      expect(run.sentence).toContain("the joined files must be in the OWL 2 DL profile")
    })
  )

  it.effect(
    "fails when a refused file is not in the DL profile: the refusal must be the inconsistency",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Machine | Fixture> {
      const run = yield* refusalOf({
        robot: dual(2, (command: RobotCommand, document: string): RobotResult =>
          command === "validate-profile" && Str.includes("test_Ravi> a inv:Tenant")(document)
            ? RobotResult.cases.Exited.make({ code: 1, output: "PROFILE VIOLATION ERROR" })
            : honest(document, command)
        )
      })
      expect(run.sentence).toContain(
        "fixtures/reason/person-is-tenant.ttl: the joined files must be in the OWL 2 DL profile"
      )
      // The reasoner is not asked of a file the profile check refused: it stops at the third run.
      expect(A.filter(run.calls, Str.endsWith("reason"))).toHaveLength(2)
    })
  )

  it.effect(
    "fails when a run that must be consistent is not, and when it stops for another reason",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Machine | Fixture> {
      const all = yield* refusalOf({
        robot: dual(2, (command: RobotCommand, _document: string): RobotResult =>
          command === "reason" ? inconsistent : fine
        )
      })
      expect(all.sentence).toContain(
        "the thread's graph: it must be consistent, and the reasoner reports an inconsistency"
      )
      const crashed = yield* refusalOf({
        robot: dual(2, (command: RobotCommand, _document: string): RobotResult =>
          command === "reason" ? RobotResult.cases.Exited.make({ code: 2, output: "Unable to access jarfile" }) : fine
        )
      })
      expect(crashed.sentence).toContain("it must be consistent, and the reasoner stopped for another reason")
    })
  )

  it.effect(
    "a run's document states the triples its files state apart, no more and no fewer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TurtleRefused> {
      const base = "https://example.invalid/unused/"
      const linesIn = (text: string) => Effect.map(readTurtle(base, text), linesOf)
      const each = yield* Effect.forEach(
        runs,
        (run) =>
          Effect.all(
            {
              apart: Effect.map(Effect.forEach(run.files, linesIn, { concurrency: 1 }), (parts) =>
                A.dedupe(A.flatten(parts))
              ),
              joined: linesIn(Run.documentOf(run))
            },
            { concurrency: 1 }
          ),
        { concurrency: 1 }
      )
      for (const { apart, joined } of each) {
        expect(A.sort(joined, Str.Order)).toStrictEqual(A.sort(apart, Str.Order))
        expect(joined.length).toBeGreaterThan(100)
      }
    })
  )

  it("reads Java's major version from its version text, the old form too", () => {
    const versions = [
      "17.0.2",
      "17",
      "27.0.1.1",
      "1.8.0_292",
      "11.0.20+8",
      "x",
      "",
      "0",
      String(Number.MAX_SAFE_INTEGER),
      String(Number.MAX_SAFE_INTEGER + 1)
    ]
    expect(A.map(versions, majorOf)).toStrictEqual([
      O.some(17),
      O.some(17),
      O.some(27),
      O.some(8),
      O.some(11),
      O.none(),
      O.none(),
      O.none(),
      O.some(Number.MAX_SAFE_INTEGER),
      O.none()
    ])
  })

  it("each run joins the generated ontology and its files: the thread's graph, or one fixture of the slice", () => {
    expect(A.map(runs, (run) => [run.name, run.must, run.files.length])).toStrictEqual([
      ["the thread's graph", "Consistent", 2],
      ["fixtures/reason/entry-names-member.ttl", "Consistent", 3],
      ["fixtures/reason/person-is-tenant.ttl", "Inconsistent", 3],
      ["fixtures/reason/entry-is-person.ttl", "Inconsistent", 3],
      ["fixtures/reason/entry-is-tenant.ttl", "Inconsistent", 3],
      ["explorations/erp-ontology/assets/requirements/cq/bare-type.fixture.ttl", "Consistent", 2],
      ["explorations/erp-ontology/assets/requirements/cq/CQ-P01.fixture.ttl", "Consistent", 2],
      ["explorations/erp-ontology/assets/requirements/cq/CQ-P02.fixture.ttl", "Consistent", 2],
      ["explorations/erp-ontology/assets/requirements/cq/CQ-P09.fixture.ttl", "Consistent", 2],
      ["explorations/erp-ontology/assets/requirements/cq/CQ-P04.fixture.ttl", "Consistent", 2],
      ["explorations/erp-ontology/assets/requirements/cq/CQ-P05.fixture.ttl", "Consistent", 3],
      ["explorations/erp-ontology/assets/requirements/cq/model-call.ttl", "Consistent", 2],
      ["explorations/erp-ontology/assets/requirements/cq/CQ-P07.fixture.ttl", "Consistent", 2],
      ["explorations/erp-ontology/assets/requirements/cq/CQ-P03.fixture.ttl", "Consistent", 2],
      ["explorations/erp-ontology/assets/requirements/cq/sutton-party.ttl", "Consistent", 2],
      ["fixtures/reason/record-is-organization.ttl", "Inconsistent", 3],
      ["fixtures/cq/catalog.fixture.ttl", "Consistent", 2],
      ["fixtures/reason/currency-is-stock-unit.ttl", "Inconsistent", 3]
    ])
    expect(A.every(runs, (run) => O.exists(A.head(run.files), Str.includes("inv:Tenant a owl:Class")))).toBe(true)
  })

  it("joins each thread run with its own committed files and CQ-P05 with CQ-P04 first", () => {
    const thread = [ontology, threadGraph]
    const expected = {
      "the thread's graph": thread,
      "fixtures/reason/entry-names-member.ttl": [...thread, entryNamesMember],
      "fixtures/reason/person-is-tenant.ttl": [...thread, personIsTenant],
      "fixtures/reason/entry-is-person.ttl": [...thread, entryIsPerson],
      "fixtures/reason/entry-is-tenant.ttl": [...thread, entryIsTenant],
      [inPacket("CQ-P05.fixture.ttl")]: [ontology, identityQuestion.fixture, sameness.fixture]
    }
    for (const [name, files] of R.toEntries(expected)) {
      expect(
        O.map(named(runs, name), (run) => run.files),
        name
      ).toStrictEqual(O.some(files))
    }
  })

  it("decision 34's refusal joins its near miss's files and the refused file after them, both runs there", () => {
    assertSome(
      O.map(named(runs, nearMissName), (run) => run.files),
      [ontology, trading.fixture]
    )
    assertSome(
      O.map(named(runs, refusedName), (run) => run.files),
      [ontology, trading.fixture, recordIsOrganization]
    )
    expect(pairedWithNearMiss(runs)).toBe(true)
    // Planted: the near miss with another fixture in CQ-P01's place no longer differs from the refusal by one file.
    expect(
      pairedWithNearMiss(
        withRun(runs, nearMissName, (run) =>
          Run.make(Struct.assign(run, { files: [ontology, roleless.fixture] } as const))
        )
      )
    ).toBe(false)
    // Planted: the refused run with another file after CQ-P01's fixture is not decision 34's refusal.
    expect(
      pairedWithNearMiss(
        withRun(runs, refusedName, (run) =>
          Run.make(Struct.assign(run, { files: [ontology, trading.fixture, roleless.fixture] } as const))
        )
      )
    ).toBe(false)
    // Planted: with neither run there, nothing is compared, and the check says so.
    expect(pairedWithNearMiss(A.filter(runs, (run) => run.name !== refusedName && run.name !== nearMissName))).toBe(
      false
    )
  })

  it("each run of the packet joins, last, the fixture its name names", () => {
    expect(A.filter(runs, (run) => Str.startsWith(packetFolder)(run.name))).toHaveLength(10)
    expect(misjoined(runs)).toStrictEqual([])
    // Planted: CQ-P07's and model-call.ttl's files swapped, each run reports a fixture the reasoner did not read.
    expect(misjoined(swapped(runs, inPacket("CQ-P07.fixture.ttl"), inPacket("model-call.ttl")))).toStrictEqual([
      inPacket("model-call.ttl"),
      inPacket("CQ-P07.fixture.ttl")
    ])
    // Planted: a run named by a file the packet does not hold leads nowhere.
    expect(
      misjoined(
        withRun(runs, inPacket("CQ-P03.fixture.ttl"), (run) =>
          Run.make(Struct.assign(run, { name: inPacket("CQ-P33.fixture.ttl") }))
        )
      )
    ).toStrictEqual([inPacket("CQ-P33.fixture.ttl")])
  })

  it.effect(
    "every DL fixture has its own consistent run, with only the exact calendar day outside DL",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TurtleRefused> {
      const base = "https://example.invalid/unused/"
      // The thread's hand-written text is not a file of its own: the thread's graph, the lift beside it, holds it.
      // The profile accepts the declared range, but no literal whose datatype is outside the OWL 2 map.
      const day = `<${vocabulary.base}/fixture/catalog/crate> <${vocabulary.namespace}discontinuedOn> "2025-02-26"^^<http://www.w3.org/2001/XMLSchema#date> .`
      const calendar = yield* Effect.map(readTurtle(base, days), linesOf)
      const expected = yield* Effect.map(readTurtle(base, day), linesOf)
      expect(calendar).toStrictEqual(expected)
      const calendarFile = "catalog-days.fixture.ttl"
      expect(unrun(runs)).toStrictEqual(["CQ-P06.fixture.ttl", calendarFile])
      const thread = yield* Effect.map(readTurtle(base, threadGraph), linesOf)
      const written = yield* Effect.map(readTurtle(base, threadHandWritten), linesOf)
      expect(written.length).toBeGreaterThan(0)
      expect(A.difference(written, thread)).toStrictEqual([])
      expect(O.exists(A.head(runs), (run) => A.contains(run.files, threadGraph))).toBe(true)
      const without = (name: string) => A.filter(runs, (run) => run.name !== name)
      // Planted: with CQ-P03's run left out, its fixture is reasoned over by no run, and the check names it.
      expect(unrun(without(inPacket("CQ-P03.fixture.ttl")))).toStrictEqual([
        "CQ-P06.fixture.ttl",
        "CQ-P03.fixture.ttl",
        calendarFile
      ])
      // Planted: CQ-P01's run left out, its text is still a file of the refused run, which must be inconsistent.
      expect(unrun(without(nearMissName))).toStrictEqual(["CQ-P06.fixture.ttl", "CQ-P01.fixture.ttl", calendarFile])
      // Planted: CQ-P04's run left out, its text is still a file of CQ-P05's run, which holds CQ-P05's consistent.
      expect(unrun(without(inPacket("CQ-P04.fixture.ttl")))).toStrictEqual([
        "CQ-P06.fixture.ttl",
        "CQ-P04.fixture.ttl",
        calendarFile
      ])
      // Planted: CQ-P01's own run made one that must be inconsistent holds it consistent no more.
      expect(
        unrun(withRun(runs, nearMissName, (run) => Run.make(Struct.assign(run, { must: "Inconsistent" } as const))))
      ).toStrictEqual(["CQ-P06.fixture.ttl", "CQ-P01.fixture.ttl", calendarFile])
    })
  )
})
