/**
 * What the FFmpeg service reads back from its tools' output: the probe a ffprobe JSON payload describes, the progress
 * events ffmpeg's `-progress` blocks report, and the luminance samples the signalstats filter prints.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { LumaValue, LuminanceSample } from "../FFmpegCapture.schema.ts"
import {
  FFmpegProgressEvent,
  FFmpegProgressPercent,
  FrameCount,
  FrameIndex,
  NonNegativeSeconds,
  PositiveFrameRate,
  VideoDimension,
  VideoProbe
} from "../FFmpegModels.schema.ts"
import { $I } from "./identity.ts"

/** A number ffprobe or ffmpeg wrote, as a JSON number or as text. */
const FiniteReading = S.Union([S.Finite, S.FiniteFromString]).pipe(
  $I.annotate("FiniteReading", { description: "A finite number a tool wrote, as a JSON number or as text." }),
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

/** A field ffprobe may print as a number or as text. */
const NumberOrText = S.Union([S.Finite, S.String])

/** One video stream of ffprobe's JSON, each field present only when ffprobe printed it. */
class FfprobeStream extends S.Opaque<FfprobeStream, { readonly brand: unique symbol }>()(
  S.Struct({
    avg_frame_rate: S.OptionFromOptionalKey(NumberOrText).pipe(S.withConstructorDefault(Effect.succeedNone)),
    duration: S.OptionFromOptionalKey(NumberOrText).pipe(S.withConstructorDefault(Effect.succeedNone)),
    height: S.OptionFromOptionalKey(VideoDimension).pipe(S.withConstructorDefault(Effect.succeedNone)),
    nb_frames: S.OptionFromOptionalKey(NumberOrText).pipe(S.withConstructorDefault(Effect.succeedNone)),
    r_frame_rate: S.OptionFromOptionalKey(NumberOrText).pipe(S.withConstructorDefault(Effect.succeedNone)),
    start_time: S.OptionFromOptionalKey(NumberOrText).pipe(S.withConstructorDefault(Effect.succeedNone)),
    width: S.OptionFromOptionalKey(VideoDimension).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe($I.annotate("FfprobeStream", { description: "One video stream of ffprobe's JSON output." }))
) {}

/** The container section of ffprobe's JSON, each field present only when ffprobe printed it. */
class FfprobeFormat extends S.Opaque<FfprobeFormat, { readonly brand: unique symbol }>()(
  S.Struct({
    duration: S.OptionFromOptionalKey(NumberOrText).pipe(S.withConstructorDefault(Effect.succeedNone)),
    start_time: S.OptionFromOptionalKey(NumberOrText).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe($I.annotate("FfprobeFormat", { description: "The container section of ffprobe's JSON output." }))
) {}

/**
 * The ffprobe JSON payload the probe asks for.
 *
 * @see {@link FfprobeOutput.Encoded} for the encoded shape ffprobe writes.
 * @category models
 */
export class FfprobeOutput extends S.Opaque<FfprobeOutput, { readonly brand: unique symbol }>()(
  S.Struct({
    format: S.OptionFromOptionalKey(FfprobeFormat).pipe(S.withConstructorDefault(Effect.succeedNone)),
    streams: S.Array(FfprobeStream)
  }).pipe($I.annotate("FfprobeOutput", { description: "The ffprobe JSON payload the probe asks for." }))
) {
  /** Decode the payload from ffprobe's JSON text. */
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
  )
}

export declare namespace FfprobeOutput {
  /**
   * {@link FfprobeOutput} as ffprobe writes it: each field omitted when ffprobe printed none.
   *
   * @see {@link FfprobeOutput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly format?: {
      readonly duration?: string | number
      readonly start_time?: string | number
    }
    readonly streams: ReadonlyArray<{
      readonly avg_frame_rate?: string | number
      readonly duration?: string | number
      readonly height?: number
      readonly nb_frames?: string | number
      readonly r_frame_rate?: string | number
      readonly start_time?: string | number
      readonly width?: number
    }>
  }
}

/** A finite number from a value a tool wrote. */
const finiteOf = (value: unknown): O.Option<number> => FiniteReading.decodeUnknownOption(value)

/** Whether a frame-rate value is the `num/den` text form. */
const isRationalText = (value: string | number): value is string => P.isString(value) && Str.includes("/")(value)

/** The quotient a `num/den` text states, a zero or unreadable part read as none. */
const quotientOf = (text: string): O.Option<number> => {
  const parts = Str.split(text, "/")
  return pipe(
    O.all({
      numerator: O.flatMap(A.get(parts, 0), finiteOf),
      denominator: pipe(
        A.get(parts, 1),
        O.flatMap(finiteOf),
        O.filter((denominator) => denominator !== 0)
      )
    }),
    O.map(({ numerator, denominator }) => numerator / denominator)
  )
}

/** A frame rate written as a number or as a `num/den` rational. */
const rationalOf = (value: string | number): O.Option<number> =>
  isRationalText(value) ? quotientOf(value) : finiteOf(value)

/**
 * The probe a ffprobe payload describes for one video: the first video stream, the container as a fallback.
 *
 * @category converting
 */
export const probeFromOutput = (reading: {
  readonly videoPath: string
  readonly output: FfprobeOutput
}): VideoProbe => {
  const stream = A.head(reading.output.streams)
  const format = reading.output.format
  const ofStream = <A>(field: (stream: FfprobeStream) => O.Option<A>): O.Option<A> => O.flatMap(stream, field)
  const ofFormat = <A>(field: (format: FfprobeFormat) => O.Option<A>): O.Option<A> => O.flatMap(format, field)
  const seconds = (value: string | number): O.Option<NonNegativeSeconds> =>
    O.flatMap(finiteOf(value), NonNegativeSeconds.decodeUnknownOption)
  const frameRate = (value: string | number): O.Option<PositiveFrameRate> =>
    O.flatMap(rationalOf(value), PositiveFrameRate.decodeUnknownOption)
  return VideoProbe.make({
    videoPath: reading.videoPath,
    durationSeconds: ofStream((s) => O.flatMap(s.duration, seconds)).pipe(
      O.orElse(() => ofFormat((f) => O.flatMap(f.duration, seconds)))
    ),
    fps: ofStream((s) => O.orElse(s.avg_frame_rate, () => s.r_frame_rate).pipe(O.flatMap(frameRate))),
    frameCount: ofStream((s) =>
      O.flatMap(s.nb_frames, (value) => O.flatMap(finiteOf(value), FrameCount.decodeUnknownOption))
    ),
    height: ofStream((s) => s.height),
    rFrameRate: ofStream((s) => O.flatMap(s.r_frame_rate, frameRate)),
    startTimeSeconds: ofStream((s) => O.flatMap(s.start_time, finiteOf)).pipe(
      O.orElse(() => ofFormat((f) => O.flatMap(f.start_time, finiteOf)))
    ),
    width: ofStream((s) => s.width)
  })
}

/**
 * The key-value lines of one ffmpeg `-progress` block read so far, the unfinished tail of the stream, and its text.
 *
 * @category models
 */
export interface ProgressState {
  readonly block: Readonly<Record<string, string>>
  readonly buffer: string
  readonly stdout: string
}

/**
 * The progress state before any output arrived.
 *
 * @category constants
 */
export const emptyProgress: ProgressState = { block: {}, buffer: "", stdout: "" }

/** The progress event one finished `-progress` block reports, when it names a frame count. */
const progressEventOf = (finished: {
  readonly block: Readonly<Record<string, string>>
  readonly expectedFrames: number
  readonly progress: string
}): O.Option<FFmpegProgressEvent> =>
  pipe(
    R.get(finished.block, "frame"),
    O.flatMap(finiteOf),
    O.flatMap(FrameCount.decodeUnknownOption),
    O.map((frameCount) =>
      FFmpegProgressEvent.make({
        frameCount,
        kind: "Progress",
        outTimeSeconds: pipe(
          R.get(finished.block, "out_time_ms"),
          O.orElse(() => R.get(finished.block, "out_time_us")),
          O.flatMap(finiteOf),
          O.map((micros) => micros / 1_000_000),
          O.flatMap(NonNegativeSeconds.decodeUnknownOption)
        ),
        percent: FFmpegProgressPercent.make(
          finished.expectedFrames > 0
            ? Num.clamp((frameCount / finished.expectedFrames) * 100, { minimum: 0, maximum: 100 })
            : 0
        ),
        progress: finished.progress,
        speed: R.get(finished.block, "speed")
      })
    )
  )

/** The state after one complete `key=value` progress line, and the event it finished, if any. */
const consumeProgressLine = (step: {
  readonly state: ProgressState
  readonly line: string
  readonly expectedFrames: number
}): readonly [ProgressState, O.Option<FFmpegProgressEvent>] =>
  pipe(
    Str.indexOf("=")(step.line),
    O.filter((separator) => separator > 0),
    O.match({
      onNone: (): readonly [ProgressState, O.Option<FFmpegProgressEvent>] => [step.state, O.none()],
      onSome: (separator): readonly [ProgressState, O.Option<FFmpegProgressEvent>] => {
        const key = Str.slice(0, separator)(step.line)
        const value = Str.slice(separator + 1)(step.line)
        return key === "progress"
          ? [
              { block: {}, buffer: step.state.buffer, stdout: step.state.stdout },
              progressEventOf({ block: step.state.block, expectedFrames: step.expectedFrames, progress: value })
            ]
          : [
              { block: R.set(step.state.block, key, value), buffer: step.state.buffer, stdout: step.state.stdout },
              O.none()
            ]
      }
    })
  )

/**
 * The state after one chunk of ffmpeg's progress output, and the events its finished blocks report, in order.
 *
 * @category converting
 */
export const consumeProgressChunk = (step: {
  readonly state: ProgressState
  readonly chunk: string
  readonly expectedFrames: number
}): readonly [ProgressState, ReadonlyArray<FFmpegProgressEvent>] => {
  const combined = `${step.state.buffer}${step.chunk}`
  const lines = Str.split(combined, /\r?\n/)
  const finished = Str.endsWith("\n")(combined)
  const completeLines = finished ? lines : A.dropRight(lines, 1)
  const start: ProgressState = {
    block: step.state.block,
    buffer: finished ? "" : A.join(A.takeRight(lines, 1), ""),
    stdout: `${step.state.stdout}${step.chunk}`
  }
  const initial: readonly [ProgressState, ReadonlyArray<FFmpegProgressEvent>] = [start, A.empty()]
  return A.reduce(completeLines, initial, ([state, events], line) => {
    const [next, event] = consumeProgressLine({ state, line, expectedFrames: step.expectedFrames })
    return [next, O.match(event, { onNone: () => events, onSome: (found) => A.append(events, found) })]
  })
}

/** Leading and trailing whitespace of a tool's captured output. */
const OUTPUT_EDGES = /^\s+|\s+$/g

/**
 * A tool's captured output without the whitespace at its two ends.
 *
 * @category formatting
 */
export const outputText = (captured: string): string => pipe(captured, Str.replace(OUTPUT_EDGES, ""))

/** A `frame:N pts:… pts_time:T` header the metadata filter prints before a frame's values. */
const frameLinePattern = /^frame:(\d+)\s+pts:\S+\s+pts_time:([-+.\dEe]+)/

/** The `lavfi.signalstats.YAVG=V` line the metadata filter prints for a frame. */
const yavgLinePattern = /^lavfi\.signalstats\.YAVG=([-+.\dEe]+)/

/** The frame whose luma line is awaited. */
interface PendingFrame {
  readonly frameIndex: FrameIndex
  readonly ptsTimeSeconds: NonNegativeSeconds
}

/** The frame a header names, when its index and its timestamp are both valid. */
const pendingFrameOf = (match: RegExpMatchArray): O.Option<PendingFrame> =>
  O.all({
    frameIndex: pipe(A.get(match, 1), O.flatMap(finiteOf), O.flatMap(FrameIndex.decodeUnknownOption)),
    ptsTimeSeconds: pipe(A.get(match, 2), O.flatMap(finiteOf), O.flatMap(NonNegativeSeconds.decodeUnknownOption))
  })

/** The sample a luma line gives the pending frame, its value clamped into the 8-bit range. */
const sampleOf = (found: {
  readonly match: RegExpMatchArray
  readonly pending: PendingFrame
}): O.Option<LuminanceSample> =>
  pipe(
    A.get(found.match, 1),
    O.flatMap(finiteOf),
    O.map((value) => Num.clamp(value, { minimum: 0, maximum: 255 })),
    O.flatMap(LumaValue.decodeUnknownOption),
    O.map((meanLuma) =>
      LuminanceSample.make({
        frameIndex: found.pending.frameIndex,
        meanLuma,
        ptsTimeSeconds: found.pending.ptsTimeSeconds
      })
    )
  )

/** What the luminance reader holds between lines. */
interface LuminanceScan {
  readonly pending: O.Option<PendingFrame>
  readonly samples: ReadonlyArray<LuminanceSample>
}

/** The scan after one line: a header sets the pending frame, a luma line completes it. */
const scanLuminanceLine = (step: { readonly scan: LuminanceScan; readonly line: string }): LuminanceScan =>
  pipe(
    Str.match(frameLinePattern)(step.line),
    O.match({
      onSome: (header): LuminanceScan => ({ pending: pendingFrameOf(header), samples: step.scan.samples }),
      onNone: (): LuminanceScan =>
        pipe(
          O.all({ match: Str.match(yavgLinePattern)(step.line), pending: step.scan.pending }),
          O.match({
            onNone: () => step.scan,
            onSome: (found): LuminanceScan => ({
              pending: O.none(),
              samples: O.match(sampleOf(found), {
                onNone: () => step.scan.samples,
                onSome: (sample) => A.append(step.scan.samples, sample)
              })
            })
          })
        )
    })
  )

/**
 * The per-frame luminance samples the signalstats metadata printout holds, in decode order.
 *
 * @category converting
 */
export const luminanceSamplesOf = (stdout: string): ReadonlyArray<LuminanceSample> => {
  const initial: LuminanceScan = { pending: O.none(), samples: A.empty() }
  return A.reduce(Str.split(stdout, /\r?\n/), initial, (scan, line) => scanLuminanceLine({ scan, line })).samples
}
