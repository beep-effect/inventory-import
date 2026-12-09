/**
 * Where `map record`'s inspector may open. Playwright starts the inspector as a second browser with this process's own
 * environment, not the owned browser's launch options, so the run pins the process's display before anything opens:
 * the proven hidden display, unless the run asks for the person's screen with `--sign-in-on-screen`. Every case reads
 * environments; none opens a window.
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as Scope from "effect/Scope"

import type { DisplayServerShape } from "../src/DisplayServer.service.ts"
import { DisplayServer } from "../src/DisplayServer.service.ts"
import { DisplayOwner } from "../src/HiddenDisplay.schema.ts"
import {
  inspectorDisplay,
  launchDisplay,
  noHiddenDisplay,
  notHiddenDisplay,
  pinDisplay,
  recordDisplays
} from "../src/OwnedBrowser.task.ts"

// The person's own Plasma session, as a terminal on their desktop passes it to the tool.
const desktop = {
  WAYLAND_DISPLAY: "wayland-0",
  DISPLAY: ":0",
  XDG_SESSION_TYPE: "wayland",
  HOME: "/home/person"
}

// The machine: the desktop's Xwayland on :0, the agent display service's Xvfb on :97, a desktop Xorg on :50.
const owners: Readonly<Record<number, DisplayOwner>> = {
  0: DisplayOwner.cases.Running.make({ program: "Xwayland", arguments: ["/usr/bin/Xwayland", ":0"] }),
  50: DisplayOwner.cases.Running.make({ program: "Xorg", arguments: ["/usr/lib/Xorg", ":50", "vt2"] }),
  97: DisplayOwner.cases.Running.make({ program: "Xvfb", arguments: ["/usr/bin/Xvfb", ":97", "-screen", "0"] })
}
const owner: DisplayServerShape["owner"] = (display) =>
  Effect.succeed(
    owners[display.number] ??
      DisplayOwner.cases.Absent.make({ reason: "no X server holds /tmp/.X" + display.number + "-lock" })
  )
const machine = DisplayServer.of({ owner })

const inspector = (input: { readonly onScreen: boolean; readonly hiddenDisplay: O.Option<string> }) =>
  inspectorDisplay({ ...input, env: desktop }).pipe(
    Effect.provideService(DisplayServer, machine),
    Effect.match({ onFailure: (reason) => "refused: " + reason, onSuccess: (env) => env })
  )

it.effect(
  "opens the inspector on the proven hidden display by default, on X11 with no Wayland display",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const env = yield* inspector({ onScreen: false, hiddenDisplay: O.some(":97") })
    expect(env).toEqual({ DISPLAY: ":97", XDG_SESSION_TYPE: "x11", HOME: "/home/person" })
  })
)

it.effect(
  "refuses the run before anything opens when no hidden display is named, or the one named is not hidden",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const unnamed = yield* inspector({ onScreen: false, hiddenDisplay: O.none() })
    expect(unnamed).toBe("refused: " + noHiddenDisplay)
    const own = yield* inspector({ onScreen: false, hiddenDisplay: O.some(":0") })
    expect(own).toBe(
      "refused: " +
        notHiddenDisplay({ value: ":0", reason: "displays :0 and :1 are the ones a desktop session takes first" })
    )
    const drawn = yield* inspector({ onScreen: false, hiddenDisplay: O.some(":50") })
    expect(drawn).toBe(
      "refused: " +
        notHiddenDisplay({ value: ":50", reason: "its server is Xorg, not Xvfb or Xvnc, so it may draw on a screen" })
    )
  })
)

it.effect(
  "opens the inspector on the person's own screen only when the run asks for it, hidden display or not",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    for (const hiddenDisplay of [O.none(), O.some(":97")]) {
      const env = yield* inspector({ onScreen: true, hiddenDisplay })
      expect(env).toEqual(desktop)
    }
  })
)

it.effect(
  "pins the process's display variables for the run and puts back exactly what was there when it ends",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    // A stand-in for the process environment, so the test never moves this process's own display.
    const env: Record<string, string | undefined> = { ...desktop, PATH: "/usr/bin" }
    const scope = yield* Scope.make()
    yield* pinDisplay({ env, to: { DISPLAY: ":97", XDG_SESSION_TYPE: "x11", HOME: "/elsewhere" } }).pipe(
      Scope.provide(scope)
    )
    // Only the three display variables move: WAYLAND_DISPLAY is gone, not the text "undefined".
    expect(env).toEqual({ DISPLAY: ":97", XDG_SESSION_TYPE: "x11", HOME: "/home/person", PATH: "/usr/bin" })
    expect("WAYLAND_DISPLAY" in env).toBe(false)
    yield* Scope.close(scope, Exit.void)
    expect(env).toEqual({ ...desktop, PATH: "/usr/bin" })
  })
)

it.effect(
  "reads both recording displays before the pin, so the hidden browser still launches once the inspector is pinned",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
    const hiddenDisplay = O.some(":97")
    const env: Record<string, string | undefined> = { ...desktop }
    const displays = yield* recordDisplays({ onScreen: false, hiddenDisplay, env }).pipe(
      Effect.provideService(DisplayServer, machine)
    )
    const scope = yield* Scope.make()
    yield* pinDisplay({ env, to: displays.inspector }).pipe(Scope.provide(scope))
    // Read again once pinned, :97 is this session's own display, and the browser's check refuses it.
    const readAfter = yield* launchDisplay({ headless: false, onScreen: false, hiddenDisplay, env }).pipe(
      Effect.provideService(DisplayServer, machine),
      Effect.match({ onFailure: (reason) => "refused: " + reason, onSuccess: () => "launched" })
    )
    yield* Scope.close(scope, Exit.void)
    expect(readAfter).toBe(
      "refused: " + notHiddenDisplay({ value: ":97", reason: "it is this session's own display (DISPLAY is :97)" })
    )
    expect(displays.browser).toEqual({
      env: { XDG_SESSION_TYPE: "wayland", HOME: "/home/person", DISPLAY: ":97" },
      args: ["--ozone-platform=x11"]
    })
    expect(displays.inspector).toEqual({ DISPLAY: ":97", XDG_SESSION_TYPE: "x11", HOME: "/home/person" })
  })
)
