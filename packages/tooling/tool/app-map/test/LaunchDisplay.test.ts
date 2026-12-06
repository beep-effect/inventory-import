/**
 * Exercise where the owned browser may open: headless, or headed only on a named hidden X display.
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { launchDisplay, noHiddenDisplay } from "../src/OwnedBrowser.task.ts"

// The person's own session, as a terminal on their desktop passes it to the capture tool.
const desktop = { WAYLAND_DISPLAY: "wayland-0", DISPLAY: ":0", HOME: "/home/person" }

it.effect(
  "refuses a headed launch with no hidden display, or with one that is not an X display",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    for (const hiddenDisplay of [O.none(), O.some(""), O.some("wayland-0"), O.some("host:0")]) {
      const refused = yield* launchDisplay({ headless: false, hiddenDisplay, env: desktop }).pipe(
        Effect.match({ onFailure: (reason) => reason, onSuccess: () => "launched" })
      )
      expect(refused).toBe(noHiddenDisplay)
    }
  })
)

it.effect(
  "opens a headed launch on X11 at the hidden display, with no Wayland display and not the person's own",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
    const launch = yield* launchDisplay({ headless: false, hiddenDisplay: O.some(":97"), env: desktop })
    expect(launch.env).toEqual({ DISPLAY: ":97", HOME: "/home/person" })
    expect(launch.args).toEqual(["--ozone-platform=x11"])
  })
)

it.effect(
  "opens a headless launch with no display at all, whatever hidden display is named",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
    for (const hiddenDisplay of [O.none(), O.some(":97")]) {
      const launch = yield* launchDisplay({ headless: true, hiddenDisplay, env: desktop })
      expect(launch.env).toEqual({ HOME: "/home/person" })
      expect(launch.args).toEqual(["--ozone-platform=headless"])
    }
  })
)
