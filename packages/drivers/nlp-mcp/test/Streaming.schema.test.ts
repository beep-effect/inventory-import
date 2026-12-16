import { describe, expect, it } from "@effect/vitest"
import { assertSuccess } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import {
  DatasetLoadError,
  DatasetLoadJsonOptions,
  DatasetLoadJsonlOptions,
  DatasetLoadLinesOptions,
  DatasetLoadTextOptions,
  DatasetMeta,
  DatasetResult
} from "@beep/nlp-mcp/Streaming/DatasetLoader"
import { JsonlLineError, JsonlReadOptions, JsonlStats, JsonlValidationResult } from "@beep/nlp-mcp/Streaming/Jsonl"
import { PipelineProcessOptions, PipelineResult } from "@beep/nlp-mcp/Streaming/Pipeline"
import { TextReadOptions, TextStreamOptions, TextStreamStats } from "@beep/nlp-mcp/Streaming/TextStream"
import {
  CountJsonlOptions,
  CountLinesOptions,
  DataOutput,
  DatasetMetaOutput,
  ExtractMatchesOptions,
  FileInfoOutput,
  FilterLinesOptions,
  JsonlOutput,
  JsonlStatsOutput,
  LinesOutput,
  LoadJsonOptions,
  LoadJsonlOptions,
  LoadLinesOptions,
  LoadTextOptions,
  PipelineOutput,
  ProcessFileOptions,
  ReadJsonlOptions,
  ReadLinesOptions,
  SampleJsonlOptions,
  SampleLinesOptions,
  TextStatsOptions,
  TextStatsOutput,
  ValidateJsonlOptions
} from "@beep/nlp-mcp/StreamingTools"
import { UnknownValue } from "@beep/schema/Wire"

const StringDatasetResult = DatasetResult(S.String)

const propRuns = { arbitrary: { runs: 25 } }

type RoundTripSchema = S.Top & S.ConstraintDecoder<unknown> & S.ConstraintEncoder<unknown>

const encodeResultOf = <Sch extends S.Top & S.ConstraintEncoder<unknown>>(input: {
  readonly schema: Sch
  readonly value: Sch["Type"]
}): Result.Result<unknown, S.SchemaError> => S.encodeUnknownResult(input.schema)(input.value)

const decodeResultOf = <Sch extends S.Top & S.ConstraintDecoder<unknown>>(input: {
  readonly schema: Sch
  readonly encoded: unknown
}): Result.Result<Sch["Type"], S.SchemaError> => S.decodeUnknownResult(input.schema)(input.encoded)

const assertRoundTrip = <Sch extends RoundTripSchema>(input: {
  readonly schema: Sch
  readonly value: Sch["Type"]
}): void => {
  // Generated values may be objects without a prototype, so the round trip is compared with the schema's equivalence.
  const equivalent = S.toEquivalence(input.schema)
  const sameAfterRoundTrip = encodeResultOf(input).pipe(
    Result.flatMap((encoded) => decodeResultOf({ encoded, schema: input.schema })),
    Result.map((decoded) => equivalent(decoded, input.value))
  )
  assertSuccess(sameAfterRoundTrip, true)
}

const jsonSchemaDefinitionsOf = (schema: S.Top): unknown => S.toJsonSchemaDocument(schema).definitions

describe("streaming schema laws", () => {
  it.prop(
    "round-trips defaulted option schemas",
    {
      textReadOptions: Arbitrary.schema(TextReadOptions),
      textStreamOptions: Arbitrary.schema(TextStreamOptions),
      datasetLoadTextOptions: Arbitrary.schema(DatasetLoadTextOptions),
      datasetLoadLinesOptions: Arbitrary.schema(DatasetLoadLinesOptions),
      datasetLoadJsonlOptions: Arbitrary.schema(DatasetLoadJsonlOptions),
      datasetLoadJsonOptions: Arbitrary.schema(DatasetLoadJsonOptions),
      jsonlReadOptions: Arbitrary.schema(JsonlReadOptions),
      pipelineProcessOptions: Arbitrary.schema(PipelineProcessOptions)
    },
    (values) => {
      assertRoundTrip({ schema: TextReadOptions, value: values.textReadOptions })
      assertRoundTrip({ schema: TextStreamOptions, value: values.textStreamOptions })
      assertRoundTrip({ schema: DatasetLoadTextOptions, value: values.datasetLoadTextOptions })
      assertRoundTrip({ schema: DatasetLoadLinesOptions, value: values.datasetLoadLinesOptions })
      assertRoundTrip({ schema: DatasetLoadJsonlOptions, value: values.datasetLoadJsonlOptions })
      assertRoundTrip({ schema: DatasetLoadJsonOptions, value: values.datasetLoadJsonOptions })
      assertRoundTrip({ schema: JsonlReadOptions, value: values.jsonlReadOptions })
      assertRoundTrip({ schema: PipelineProcessOptions, value: values.pipelineProcessOptions })
    },
    propRuns
  )

  it.prop(
    "round-trips integer-refined result schemas",
    {
      textStreamStats: Arbitrary.schema(TextStreamStats),
      jsonlLineError: Arbitrary.schema(JsonlLineError),
      jsonlStats: Arbitrary.schema(JsonlStats),
      jsonlValidationResult: Arbitrary.schema(JsonlValidationResult),
      stringDatasetResult: Arbitrary.schema(StringDatasetResult),
      pipelineResult: Arbitrary.schema(PipelineResult),
      linesOutput: Arbitrary.schema(LinesOutput),
      fileInfoOutput: Arbitrary.schema(FileInfoOutput),
      textStatsOutput: Arbitrary.schema(TextStatsOutput),
      jsonlOutput: Arbitrary.schema(JsonlOutput),
      jsonlStatsOutput: Arbitrary.schema(JsonlStatsOutput),
      datasetMetaOutput: Arbitrary.schema(DatasetMetaOutput),
      dataOutput: Arbitrary.schema(DataOutput),
      pipelineOutput: Arbitrary.schema(PipelineOutput)
    },
    (values) => {
      assertRoundTrip({ schema: TextStreamStats, value: values.textStreamStats })
      assertRoundTrip({ schema: JsonlLineError, value: values.jsonlLineError })
      assertRoundTrip({ schema: JsonlStats, value: values.jsonlStats })
      assertRoundTrip({ schema: JsonlValidationResult, value: values.jsonlValidationResult })
      assertRoundTrip({ schema: StringDatasetResult, value: values.stringDatasetResult })
      assertRoundTrip({ schema: PipelineResult, value: values.pipelineResult })
      assertRoundTrip({ schema: LinesOutput, value: values.linesOutput })
      assertRoundTrip({ schema: FileInfoOutput, value: values.fileInfoOutput })
      assertRoundTrip({ schema: TextStatsOutput, value: values.textStatsOutput })
      assertRoundTrip({ schema: JsonlOutput, value: values.jsonlOutput })
      assertRoundTrip({ schema: JsonlStatsOutput, value: values.jsonlStatsOutput })
      assertRoundTrip({ schema: DatasetMetaOutput, value: values.datasetMetaOutput })
      assertRoundTrip({ schema: DataOutput, value: values.dataOutput })
      assertRoundTrip({ schema: PipelineOutput, value: values.pipelineOutput })
    },
    propRuns
  )

  it("keeps optional metadata wire shape byte-identical", () => {
    const withoutSize = DatasetMeta.make({
      format: "text",
      loadedAt: 0,
      location: "/tmp/data.txt",
      sourceType: "file"
    })
    const withSize = DatasetMeta.make({
      format: "text",
      loadedAt: 0,
      location: "/tmp/data.txt",
      sizeBytes: O.some(12),
      sourceType: "file"
    })

    assertSuccess(encodeResultOf({ schema: DatasetMeta, value: withoutSize }), {
      format: "text",
      loadedAt: 0,
      location: "/tmp/data.txt",
      sourceType: "file"
    })
    assertSuccess(encodeResultOf({ schema: DatasetMeta, value: withSize }), {
      format: "text",
      loadedAt: 0,
      location: "/tmp/data.txt",
      sizeBytes: 12,
      sourceType: "file"
    })
    assertRoundTrip({ schema: DatasetMeta, value: withSize })
  })

  it("keeps optional error cause wire shape byte-identical", () => {
    const error = DatasetLoadError.make({
      location: "https://example.com/data.json",
      message: "failed"
    })

    const wire = encodeResultOf({ schema: DatasetLoadError, value: error }).pipe(
      Result.flatMap(UnknownValue.FromJson.encodeResult)
    )

    assertSuccess(wire, '{"_tag":"DatasetLoadError","location":"https://example.com/data.json","message":"failed"}')
  })

  it.prop(
    "round-trips tool-parameter option schemas",
    {
      readLinesOptions: Arbitrary.schema(ReadLinesOptions),
      textStatsOptions: Arbitrary.schema(TextStatsOptions),
      sampleLinesOptions: Arbitrary.schema(SampleLinesOptions),
      readJsonlOptions: Arbitrary.schema(ReadJsonlOptions),
      validateJsonlOptions: Arbitrary.schema(ValidateJsonlOptions),
      sampleJsonlOptions: Arbitrary.schema(SampleJsonlOptions),
      loadTextOptions: Arbitrary.schema(LoadTextOptions),
      loadLinesOptions: Arbitrary.schema(LoadLinesOptions),
      loadJsonlOptions: Arbitrary.schema(LoadJsonlOptions),
      loadJsonOptions: Arbitrary.schema(LoadJsonOptions),
      processFileOptions: Arbitrary.schema(ProcessFileOptions),
      filterLinesOptions: Arbitrary.schema(FilterLinesOptions),
      extractMatchesOptions: Arbitrary.schema(ExtractMatchesOptions),
      countLinesOptions: Arbitrary.schema(CountLinesOptions),
      countJsonlOptions: Arbitrary.schema(CountJsonlOptions)
    },
    (values) => {
      assertRoundTrip({ schema: ReadLinesOptions, value: values.readLinesOptions })
      assertRoundTrip({ schema: TextStatsOptions, value: values.textStatsOptions })
      assertRoundTrip({ schema: SampleLinesOptions, value: values.sampleLinesOptions })
      assertRoundTrip({ schema: ReadJsonlOptions, value: values.readJsonlOptions })
      assertRoundTrip({ schema: ValidateJsonlOptions, value: values.validateJsonlOptions })
      assertRoundTrip({ schema: SampleJsonlOptions, value: values.sampleJsonlOptions })
      assertRoundTrip({ schema: LoadTextOptions, value: values.loadTextOptions })
      assertRoundTrip({ schema: LoadLinesOptions, value: values.loadLinesOptions })
      assertRoundTrip({ schema: LoadJsonlOptions, value: values.loadJsonlOptions })
      assertRoundTrip({ schema: LoadJsonOptions, value: values.loadJsonOptions })
      assertRoundTrip({ schema: ProcessFileOptions, value: values.processFileOptions })
      assertRoundTrip({ schema: FilterLinesOptions, value: values.filterLinesOptions })
      assertRoundTrip({ schema: ExtractMatchesOptions, value: values.extractMatchesOptions })
      assertRoundTrip({ schema: CountLinesOptions, value: values.countLinesOptions })
      assertRoundTrip({ schema: CountJsonlOptions, value: values.countJsonlOptions })
    },
    propRuns
  )

  it("settles a tool option the caller left out on the schema, keeping each key optional on the wire", () => {
    assertSuccess(decodeResultOf({ encoded: {}, schema: ReadLinesOptions }), ReadLinesOptions.make({}))
    assertSuccess(encodeResultOf({ schema: ReadLinesOptions, value: ReadLinesOptions.make({}) }), {
      encoding: "utf-8",
      maxLines: 1_000,
      skip: 0,
      skipEmpty: false,
      trim: false
    })
    assertSuccess(
      decodeResultOf({ encoded: {}, schema: ValidateJsonlOptions }),
      ValidateJsonlOptions.make({ maxErrors: 100, maxRecords: 1_000 })
    )
    assertSuccess(
      decodeResultOf({ encoded: {}, schema: LoadLinesOptions }),
      LoadLinesOptions.make({ maxLines: O.none() })
    )

    assertSuccess(
      encodeResultOf({
        schema: ReadLinesOptions,
        value: ReadLinesOptions.make({
          encoding: "utf-8",
          maxLines: 10,
          skip: 2,
          skipEmpty: true,
          tail: O.some(5),
          trim: true
        })
      }),
      { encoding: "utf-8", maxLines: 10, skip: 2, skipEmpty: true, tail: 5, trim: true }
    )

    assertSuccess(
      encodeResultOf({
        schema: ValidateJsonlOptions,
        value: ValidateJsonlOptions.make({ maxErrors: 1, maxRecords: 2 })
      }),
      { maxErrors: 1, maxRecords: 2 }
    )

    assertSuccess(
      encodeResultOf({
        schema: ProcessFileOptions,
        value: ProcessFileOptions.make({ maxLines: 3, skipEmpty: true, stopOnError: false })
      }),
      { maxLines: 3, skipEmpty: true, stopOnError: false }
    )
  })
})

describe("DatasetLoadTextOptions JSON Schema key annotations", () => {
  it("emits the timeout key annotation in the JSON Schema document", () => {
    expect(jsonSchemaDefinitionsOf(DatasetLoadTextOptions)).toMatchObject({
      "@beep/nlp-mcp/DatasetLoadTextOptions": {
        properties: {
          timeout: { allOf: expect.arrayContaining([{ description: "Remote URL load timeout in milliseconds." }]) }
        }
      }
    })
  })
})
