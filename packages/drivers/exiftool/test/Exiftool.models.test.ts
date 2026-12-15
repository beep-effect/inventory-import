/**
 * The ExifTool driver's models round-trip through their encoded form, its argument builders put `-config` first, and
 * the beep QA provenance travels into XMP-beepQA tags and back.
 *
 * @packageDocumentation
 */

import { describe, expectTypeOf, it } from "@effect/vitest"
import {
  assertFalse,
  assertInclude,
  assertNone,
  assertSome,
  assertTrue,
  deepStrictEqual,
  strictEqual
} from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import {
  BuildReadTagsArgsOptions,
  BuildWriteTagsArgsOptions,
  buildReadTagsArgs,
  buildWriteTagsArgs,
  exiftoolVersionArgs
} from "@beep/exiftool/Exiftool"
import {
  BEEP_QA_XMP_NAMESPACE_URI,
  BeepQaTagName,
  RenderBeepQaConfigOptions,
  beepQaRawTagKey,
  provenanceFromRawTags,
  provenanceTagAssignments,
  renderBeepQaExiftoolConfig
} from "@beep/exiftool/ExiftoolConfig"
import { ExiftoolErrorContext, ExiftoolErrorFromUnknownOptions, ProcessExitCode } from "@beep/exiftool/ExiftoolError"
import {
  BeepQaProvenance,
  EpochMilliseconds,
  ExifMetadata,
  ExiftoolWritableExtension,
  PositiveMilliseconds,
  ReadTagsRequest,
  SafeTagName,
  TagAssignment,
  TagCount,
  WriteTagsRequest,
  WriteXmpPacketRequest
} from "@beep/exiftool/ExiftoolModels"
import { IdentityAuthority } from "@beep/rdf/Authority"

/** A property that `decode(encode(x))` is equivalent to `x`, run over values generated from the schema. */
const roundTrips = <T, E>(subject: { readonly name: string; readonly schema: S.Codec<T, E> }): void => {
  const equivalent = S.toEquivalence(subject.schema)
  const encode = S.encodeEffect(subject.schema)
  const decode = S.decodeEffect(subject.schema)
  it.effect.prop(
    `round-trips ${subject.name} through encoded form`,
    [Arbitrary.schema(subject.schema)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* encode(value)
      const decoded = yield* decode(encoded)
      assertTrue(equivalent(decoded, value))
    }),
    { arbitrary: { runs: 25 } }
  )
}

const fullProvenance = BeepQaProvenance.make({
  actionId: "act-9",
  capturedAtEpochMs: 1753900000000,
  clockOffsetMs: O.some(12.5),
  commitSha: O.some("abc1234"),
  scenarioName: "sash-drag",
  sessionId: "sess-1",
  sourceVideo: O.some("video/capture.webm"),
  toolVersions: O.some({ exiftool: "13.55" })
})

const requiredProvenance = BeepQaProvenance.make({
  actionId: "act-9",
  capturedAtEpochMs: 1753900000000,
  scenarioName: "sash-drag",
  sessionId: "sess-1"
})

describe("@beep/exiftool models", () => {
  roundTrips({ name: "PositiveMilliseconds", schema: PositiveMilliseconds })
  roundTrips({ name: "EpochMilliseconds", schema: EpochMilliseconds })
  roundTrips({ name: "TagCount", schema: TagCount })
  roundTrips({ name: "SafeTagName", schema: SafeTagName })
  roundTrips({ name: "ProcessExitCode", schema: ProcessExitCode })
  roundTrips({ name: "ExiftoolWritableExtension", schema: ExiftoolWritableExtension })
  roundTrips({ name: "BeepQaTagName", schema: BeepQaTagName })
  roundTrips({ name: "ReadTagsRequest", schema: ReadTagsRequest })
  roundTrips({ name: "TagAssignment", schema: TagAssignment })
  roundTrips({ name: "WriteTagsRequest", schema: WriteTagsRequest })
  roundTrips({ name: "BeepQaProvenance", schema: BeepQaProvenance })
  roundTrips({ name: "WriteXmpPacketRequest", schema: WriteXmpPacketRequest })
  roundTrips({ name: "ExiftoolErrorContext", schema: ExiftoolErrorContext })

  it.effect.prop(
    "round-trips ExiftoolErrorFromUnknownOptions through encoded form",
    [Arbitrary.schema(ExiftoolErrorFromUnknownOptions).pipe(Arbitrary.filter((options) => O.isNone(options.cause)))],
    Effect.fnUntraced(function* ([options]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* ExiftoolErrorFromUnknownOptions.encodeEffect(options)
      const decoded = yield* ExiftoolErrorFromUnknownOptions.decodeUnknownEffect(encoded)
      assertTrue(S.toEquivalence(ExiftoolErrorFromUnknownOptions)(decoded, options))
    }),
    { arbitrary: { runs: 25 } }
  )

  it.effect(
    "keeps Option-modeled optional metadata encoded as omitted keys",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const requiredEncoded = yield* BeepQaProvenance.encodeEffect(requiredProvenance)
      deepStrictEqual(requiredEncoded, {
        actionId: "act-9",
        capturedAtEpochMs: 1753900000000,
        scenarioName: "sash-drag",
        sessionId: "sess-1"
      })

      const fullEncoded = yield* BeepQaProvenance.encodeEffect(fullProvenance)
      deepStrictEqual(fullEncoded, {
        actionId: "act-9",
        capturedAtEpochMs: 1753900000000,
        clockOffsetMs: 12.5,
        commitSha: "abc1234",
        scenarioName: "sash-drag",
        sessionId: "sess-1",
        sourceVideo: "video/capture.webm",
        toolVersions: { exiftool: "13.55" }
      })

      const metadata = ExifMetadata.make({
        fileType: O.some("PNG"),
        imageWidth: O.some(8),
        raw: { "File:FileType": "PNG" }
      })
      const metadataEncoded = yield* ExifMetadata.encodeEffect(metadata)
      deepStrictEqual(metadataEncoded, {
        fileType: "PNG",
        imageWidth: 8,
        raw: { "File:FileType": "PNG" }
      })
    })
  )

  it("rejects tag names that could smuggle extra arguments", () => {
    assertTrue(SafeTagName.is("XMP-beepQA:sessionId"))
    assertFalse(SafeTagName.is(""))
    assertFalse(SafeTagName.is("tag name"))
    assertFalse(SafeTagName.is("tag=value"))
    assertFalse(SafeTagName.is("tag<file"))
  })

  it("builds read, write, and version arguments with -config first", () => {
    deepStrictEqual(
      buildReadTagsArgs(
        BuildReadTagsArgsOptions.make({ configPath: "/tmp/beepqa.config", filePath: "./frame.png", numeric: false })
      ),
      ["-config", "/tmp/beepqa.config", "-j", "-G1", "./frame.png"]
    )

    deepStrictEqual(
      buildReadTagsArgs(
        BuildReadTagsArgsOptions.make({ configPath: "/tmp/beepqa.config", filePath: "./frame.png", numeric: true })
      ),
      ["-config", "/tmp/beepqa.config", "-j", "-G1", "-n", "./frame.png"]
    )

    deepStrictEqual(
      buildWriteTagsArgs(
        BuildWriteTagsArgsOptions.make({
          assignments: [TagAssignment.make({ tagName: "XMP-beepQA:sessionId", value: "sess-1" })],
          configPath: "/tmp/beepqa.config",
          outputPath: "./frames/.tmp/frame.png",
          sourcePath: "./frames/frame.png"
        })
      ),
      [
        "-config",
        "/tmp/beepqa.config",
        "-XMP-beepQA:sessionId=sess-1",
        "-o",
        "./frames/.tmp/frame.png",
        "./frames/frame.png"
      ]
    )

    deepStrictEqual(exiftoolVersionArgs, ["-ver"])
  })

  it("derives the XMP-beepQA namespace URI from the beep identity authority", () => {
    strictEqual(BEEP_QA_XMP_NAMESPACE_URI, "https://beep-effect.com/ns/qa/1.0/")
    strictEqual(BEEP_QA_XMP_NAMESPACE_URI, `${IdentityAuthority}qa/1.0/`)
    expectTypeOf(BEEP_QA_XMP_NAMESPACE_URI).toEqualTypeOf<"https://beep-effect.com/ns/qa/1.0/">()
  })

  it("renders the XMP-beepQA exiftool config template", () => {
    const source = renderBeepQaExiftoolConfig(RenderBeepQaConfigOptions.make({}))

    assertInclude(source, "%Image::ExifTool::UserDefined::beepQA = (")
    assertInclude(source, "GROUPS => { 0 => 'XMP', 1 => 'XMP-beepQA', 2 => 'Image' },")
    assertInclude(source, `NAMESPACE => { 'beepQA' => '${BEEP_QA_XMP_NAMESPACE_URI}' },`)
    assertInclude(source, "WRITABLE => 'string',")
    assertInclude(source, "TagTable => 'Image::ExifTool::UserDefined::beepQA',")
    assertInclude(source, "1;  # end")

    A.forEach(BeepQaTagName.literals, (tagName) => assertInclude(source, `    ${tagName} => { },`))
  })

  it("encodes provenance into ordered XMP-beepQA tag assignments", () => {
    deepStrictEqual(
      A.map(provenanceTagAssignments(fullProvenance), (assignment) => [assignment.tagName, assignment.value]),
      [
        ["XMP-beepQA:sessionId", "sess-1"],
        ["XMP-beepQA:scenarioName", "sash-drag"],
        ["XMP-beepQA:actionId", "act-9"],
        ["XMP-beepQA:capturedAtEpochMs", "1753900000000"],
        ["XMP-beepQA:commitSha", "abc1234"],
        ["XMP-beepQA:sourceVideo", "video/capture.webm"],
        ["XMP-beepQA:clockOffsetMs", "12.5"],
        ["XMP-beepQA:toolVersions", '{"exiftool":"13.55"}']
      ]
    )

    deepStrictEqual(
      A.map(provenanceTagAssignments(requiredProvenance), (assignment) => assignment.tagName),
      ["XMP-beepQA:sessionId", "XMP-beepQA:scenarioName", "XMP-beepQA:actionId", "XMP-beepQA:capturedAtEpochMs"]
    )
  })

  it.effect(
    "decodes provenance back out of ucfirst-capitalized -j -G1 keys",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      strictEqual(beepQaRawTagKey("sessionId"), "XMP-beepQA:SessionId")
      strictEqual(beepQaRawTagKey("capturedAtEpochMs"), "XMP-beepQA:CapturedAtEpochMs")

      const decoded = provenanceFromRawTags({
        "XMP-beepQA:ActionId": "act-9",
        "XMP-beepQA:CapturedAtEpochMs": 1753900000000,
        "XMP-beepQA:ClockOffsetMs": 12.5,
        "XMP-beepQA:CommitSha": "abc1234",
        "XMP-beepQA:ScenarioName": "sash-drag",
        "XMP-beepQA:SessionId": "sess-1",
        "XMP-beepQA:SourceVideo": "video/capture.webm",
        "XMP-beepQA:ToolVersions": '{"exiftool":"13.55"}'
      })

      const encoded = yield* Effect.transposeOption(decoded.pipe(O.map(BeepQaProvenance.encodeEffect)))
      const expectedEncoded = yield* BeepQaProvenance.encodeEffect(fullProvenance)
      assertSome(encoded, expectedEncoded)

      assertNone(
        provenanceFromRawTags({
          "XMP-beepQA:ActionId": "act-9",
          "XMP-beepQA:CapturedAtEpochMs": 1753900000000,
          "XMP-beepQA:ScenarioName": "sash-drag"
        })
      )
    })
  )
})
