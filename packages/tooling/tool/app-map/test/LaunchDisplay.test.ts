/**
 * Exercise where the owned browser may open: headless, headed only on a named hidden X display, and capture's sign-in
 * browser on the person's own screen only when they ask for it.
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, it, layer } from "@effect/vitest"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import * as S from "effect/Schema"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { launchDisplay, noHiddenDisplay } from "../src/OwnedBrowser.task.ts"
import { Target } from "../src/Target.schema.ts"
import { withVerifiedSession } from "../src/VerifiedSession.task.ts"

// The person's own session, as a terminal on their desktop passes it to the capture tool.
const desktop = { WAYLAND_DISPLAY: "wayland-0", DISPLAY: ":0", HOME: "/home/person" }

it.effect(
  "refuses a headed launch with no hidden display, or with one that is not an X display",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    for (const hiddenDisplay of [O.none(), O.some(""), O.some("wayland-0"), O.some("host:0")]) {
      const refused = yield* launchDisplay({ headless: false, onScreen: false, hiddenDisplay, env: desktop }).pipe(
        Effect.match({ onFailure: (reason) => reason, onSuccess: () => "launched" })
      )
      expect(refused).toBe(noHiddenDisplay)
    }
    expect(noHiddenDisplay).toContain("APP_MAP_HIDDEN_DISPLAY")
    expect(noHiddenDisplay).toContain("--sign-in-on-screen")
  })
)

it.effect(
  "opens a headed launch on X11 at the hidden display, with no Wayland display and not the person's own",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
    const launch = yield* launchDisplay({
      headless: false,
      onScreen: false,
      hiddenDisplay: O.some(":97"),
      env: desktop
    })
    expect(launch.env).toEqual({ DISPLAY: ":97", HOME: "/home/person" })
    expect(launch.args).toEqual(["--ozone-platform=x11"])
  })
)

it.effect(
  "opens a headless launch with no display at all, whatever hidden display is named or asked for",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
    for (const hiddenDisplay of [O.none(), O.some(":97")])
      for (const onScreen of [false, true]) {
        const launch = yield* launchDisplay({ headless: true, onScreen, hiddenDisplay, env: desktop })
        expect(launch.env).toEqual({ HOME: "/home/person" })
        expect(launch.args).toEqual(["--ozone-platform=headless"])
      }
  })
)

it.effect(
  "opens the sign-in browser on the person's own display only when it is asked for, with or without a hidden display",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
    for (const hiddenDisplay of [O.none(), O.some(":97")]) {
      const launch = yield* launchDisplay({ headless: false, onScreen: true, hiddenDisplay, env: desktop })
      expect(launch.env).toEqual(desktop)
      expect(launch.args).toEqual([])
    }
  })
)

layer(NodeServices.layer)("the recording browser with --sign-in-on-screen", (it) => {
  it.effect(
    "refuses the run before the sign-in browser opens when the recording browser has no hidden display",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError,
      FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
    > {
      const target = yield* S.decodeEffect(Target)({
        id: "launch-display-fixture",
        hosts: ["app.fixture.test"],
        apiHost: "app.fixture.test",
        graphqlPaths: [],
        denyPaths: [],
        rules: [],
        pace: { requestsPerMinute: 60, actionIntervalMs: 1000 },
        capture: { recordHosts: ["app.fixture.test"], denyRoutes: [], denyDialogs: [], maskFields: [] },
        components: [],
        secrets: [],
        folders: { raw: "~/data-home/app-map/fixture", lock: "~/data-home/app-map/fixture/lock", map: "~/map" }
      })
      const opened: Array<string> = []
      const said = yield* withVerifiedSession({
        target,
        targetDirectory: "/nonexistent-target-directory",
        headless: false,
        signInOnScreen: true,
        onDirectory: () => opened.push("directory"),
        installGuard: () => Effect.sync(() => opened.push("browser")),
        signIn: () => Effect.sync(() => opened.push("sign-in")),
        inspect: () => Effect.succeed({ signedIn: false, landingSurface: "none" }),
        record: () => Effect.void
      }).pipe(
        Effect.scoped,
        Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({})),
        Effect.match({ onFailure: (reason) => reason, onSuccess: () => "ran" })
      )
      expect(said).toBe(noHiddenDisplay)
      expect(opened).toEqual([])
    })
  )
})
