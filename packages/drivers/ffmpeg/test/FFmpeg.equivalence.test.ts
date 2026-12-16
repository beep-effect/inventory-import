/**
 * Two FFmpeg driver errors with the same declared fields are equivalent, whatever defect each one carries.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"

import { FFmpegError } from "@beep/ffmpeg/FFmpegError"

describe("FFmpeg declared-field equivalence", () => {
  it("compares diagnostic fields and ignores the opaque defect cause", () => {
    const same = FFmpegError.make({ message: "ffmpeg failed", operation: "probeVideo" })
    const twin = FFmpegError.make({ message: "ffmpeg failed", operation: "probeVideo" })
    const other = FFmpegError.make({ message: "ffmpeg failed again", operation: "probeVideo" })
    const first = FFmpegError.fromUnknown("probeVideo", "ffmpeg failed", { cause: { reason: "first" } })
    const second = FFmpegError.fromUnknown("probeVideo", "ffmpeg failed", { cause: { reason: "second" } })

    assertTrue(FFmpegError.equivalence(same, twin))
    assertFalse(FFmpegError.equivalence(same, other))
    assertTrue(FFmpegError.equivalence(first, second))
  })
})
