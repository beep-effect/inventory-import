/**
 * Exercise where the owned browser may open: headless, headed only on a named X display proven hidden (an Xvfb or Xvnc
 * started for it, never :0, :1 or the session's own), and capture's sign-in browser on the person's own screen only
 * when they ask for it. Every case reads launch options; none opens a window.
 * @packageDocumentation
 */

import * as Net from "node:net"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, it, layer } from "@effect/vitest"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { DisplayServerPaths, DisplayServerShape } from "../src/DisplayServer.service.ts"
import { DisplayServer } from "../src/DisplayServer.service.ts"
import { DisplayOwner, XDisplayFromName } from "../src/HiddenDisplay.schema.ts"
import { launchDisplay, noHiddenDisplay, notHiddenDisplay } from "../src/OwnedBrowser.task.ts"
import { Target } from "../src/Target.schema.ts"
import { withVerifiedSession } from "../src/VerifiedSession.task.ts"

// The person's own session, as a terminal on their desktop passes it to the capture tool.
const desktop = { WAYLAND_DISPLAY: "wayland-0", DISPLAY: ":0", HOME: "/srv/person" }

const xvfb = (display: string) =>
  DisplayOwner.cases.Running.make({
    program: "Xvfb",
    arguments: ["/usr/bin/Xvfb", display, "-screen", "0", "1440x900x24"]
  })

// What serves each display number, as a machine running a Plasma session and the agent display service shows it.
const servers = (owners: Readonly<Record<number, DisplayOwner>>) => {
  const owner: DisplayServerShape["owner"] = (display) =>
    Effect.succeed(
      owners[display.number] ??
        DisplayOwner.cases.Absent.make({ reason: "no X server holds /tmp/.X" + display.number + "-lock" })
    )
  return DisplayServer.of({ owner })
}

const machine = servers({
  0: DisplayOwner.cases.Running.make({
    program: "kwin_wayland_wrapper",
    arguments: ["/usr/bin/kwin_wayland_wrapper", "--xwayland"]
  }),
  1: DisplayOwner.cases.Running.make({
    program: "kwin_wayland_wrapper",
    arguments: ["/usr/bin/kwin_wayland_wrapper", "--xwayland"]
  }),
  42: xvfb(":42"),
  50: DisplayOwner.cases.Running.make({ program: "Xorg", arguments: ["/usr/lib/Xorg", ":50", "vt2"] }),
  60: xvfb(":61"),
  97: xvfb(":97")
})

// A headed launch's refusal, or "launched" with the display it would open on.
const headed = (input: {
  readonly hiddenDisplay: string
  readonly env?: R.ReadonlyRecord<string, string | undefined>
  readonly owners?: DisplayServerShape
}) =>
  launchDisplay({
    headless: false,
    onScreen: false,
    hiddenDisplay: O.some(input.hiddenDisplay),
    env: input.env ?? desktop
  }).pipe(
    Effect.provideService(DisplayServer, input.owners ?? machine),
    Effect.match({ onFailure: (reason) => reason, onSuccess: (launch) => "launched on " + launch.env.DISPLAY })
  )

it.effect(
  "refuses a headed launch with no hidden display, or with one that is not an X display",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    for (const hiddenDisplay of [O.none(), O.some(""), O.some("wayland-0"), O.some("host:0")]) {
      const refused = yield* launchDisplay({ headless: false, onScreen: false, hiddenDisplay, env: desktop }).pipe(
        Effect.provideService(DisplayServer, machine),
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
    }).pipe(Effect.provideService(DisplayServer, machine))
    expect(launch.env).toEqual({ DISPLAY: ":97", HOME: "/srv/person" })
    expect(launch.args).toEqual(["--ozone-platform=x11"])
  })
)

it.effect(
  "opens a headless launch with no display at all, whatever hidden display is named or asked for",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
    for (const hiddenDisplay of [O.none(), O.some(":97")])
      for (const onScreen of [false, true]) {
        const launch = yield* launchDisplay({ headless: true, onScreen, hiddenDisplay, env: desktop }).pipe(
          Effect.provideService(DisplayServer, machine)
        )
        expect(launch.env).toEqual({ HOME: "/srv/person" })
        expect(launch.args).toEqual(["--ozone-platform=headless"])
      }
  })
)

it.effect(
  "opens the sign-in browser on the person's own display only when it is asked for, with or without a hidden display",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
    for (const hiddenDisplay of [O.none(), O.some(":97")]) {
      const launch = yield* launchDisplay({ headless: false, onScreen: true, hiddenDisplay, env: desktop }).pipe(
        Effect.provideService(DisplayServer, machine)
      )
      expect(launch.env).toEqual(desktop)
      expect(launch.args).toEqual([])
    }
  })
)

it.effect(
  "refuses the person's own screen by name: :0, :0.0 and :1, even when the server there claims to be Xvfb",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const lying = servers({ 0: xvfb(":0"), 1: xvfb(":1") })
    for (const name of [":0", ":0.0", ":1"]) {
      const reason = "displays :0 and :1 are the ones a desktop session takes first"
      const onMachine = yield* headed({ hiddenDisplay: name })
      const onLying = yield* headed({ hiddenDisplay: name, owners: lying })
      expect(onMachine).toBe(notHiddenDisplay({ value: name, reason }))
      expect(onLying).toBe(notHiddenDisplay({ value: name, reason }))
    }
  })
)

it.effect(
  "refuses the session's own DISPLAY, whatever its number, host or screen, even when Xvfb serves it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    for (const own of [":42", ":42.0", "unix:42", "localhost:42.0"]) {
      const env = { ...desktop, DISPLAY: own }
      const said = yield* headed({ hiddenDisplay: ":42", env })
      expect(said).toBe(
        notHiddenDisplay({ value: ":42", reason: "it is this session's own display (DISPLAY is " + own + ")" })
      )
    }
    const elsewhere = yield* headed({ hiddenDisplay: ":42", env: R.singleton("HOME", "/srv/person") })
    expect(elsewhere).toBe("launched on :42")
  })
)

it.effect(
  "refuses a display no X server can be proven to serve, naming the variable, the value and the reason",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const said = yield* headed({ hiddenDisplay: ":55" })
    expect(said).toBe(notHiddenDisplay({ value: ":55", reason: "no X server holds /tmp/.X55-lock" }))
    expect(said).toContain("APP_MAP_HIDDEN_DISPLAY is :55")
  })
)

it.effect(
  "refuses a display a screen server holds, and an Xvfb that holds the lock but was started for another display",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const xorg = yield* headed({ hiddenDisplay: ":50" })
    const elsewhere = yield* headed({ hiddenDisplay: ":60" })
    expect(xorg).toBe(
      notHiddenDisplay({ value: ":50", reason: "its server is Xorg, not Xvfb or Xvnc, so it may draw on a screen" })
    )
    expect(elsewhere).toBe(
      notHiddenDisplay({ value: ":60", reason: "the Xvfb that holds its lock was not started for :60" })
    )
  })
)

it.effect(
  "opens on a display an Xvfb started for it serves, and on an Xvnc the same way",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const vnc = servers({ 98: DisplayOwner.cases.Running.make({ program: "Xvnc", arguments: ["Xvnc", ":98"] }) })
    const display = yield* headed({ hiddenDisplay: ":97" })
    const screen = yield* headed({ hiddenDisplay: ":97.0" })
    const onVnc = yield* headed({ hiddenDisplay: ":98", owners: vnc })
    expect(display).toBe("launched on :97")
    expect(screen).toBe("launched on :97.0")
    expect(onVnc).toBe("launched on :98")
  })
)

layer(NodeServices.layer)("the display server read from lock files and the process table", (it) => {
  // A fixture of the files an Xvfb on :97 leaves: its lock file, its socket, and its process's entry. The process id is
  // made up and the executable link may dangle; nothing runs and no display is connected to.
  const fixture = Effect.fnUntraced(function* (entry: {
    readonly program: string
    readonly commandLine: string
  }): Effect.fn.Return<
    DisplayServerPaths,
    PlatformError.PlatformError,
    FileSystem.FileSystem | Path.Path | Scope.Scope
  > {
    const fs = yield* FileSystem.FileSystem
    const paths = yield* Path.Path
    const root = yield* fs.makeTempDirectoryScoped({ directory: "/tmp", prefix: "app-map-display-" })
    const locks = paths.join(root, "locks")
    const sockets = paths.join(root, "sockets")
    const processes = paths.join(root, "proc")
    yield* fs.makeDirectory(locks)
    yield* fs.makeDirectory(sockets)
    yield* fs.makeDirectory(paths.join(processes, "4242"), { recursive: true })
    yield* fs.writeFileString(paths.join(locks, ".X97-lock"), "      4242\n")
    yield* fs.symlink(entry.program, paths.join(processes, "4242", "exe"))
    yield* fs.writeFileString(paths.join(processes, "4242", "cmdline"), entry.commandLine)
    const socket = paths.join(sockets, "X97")
    yield* Effect.acquireRelease(
      Effect.callback<Net.Server>((resume) => {
        const server = Net.createServer()
        server.listen(socket, () => resume(Effect.succeed(server)))
      }),
      (server) => Effect.callback<void>((resume) => void server.close(() => resume(Effect.void)))
    )
    return { locks, sockets, processes }
  })
  const ownerOf = ({ paths, name }: { readonly paths: DisplayServerPaths; readonly name: string }) =>
    S.decodeEffect(XDisplayFromName)(name).pipe(
      Effect.flatMap((display) => DisplayServer.use((server) => server.owner(display))),
      Effect.provideServiceEffect(DisplayServer, DisplayServer.makeFrom(paths))
    )

  it.effect(
    "finds the Xvfb that holds :97 and its command line, and refuses a number nothing holds",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | PlatformError.PlatformError | string,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const paths = yield* fixture({
        program: "/usr/bin/Xvfb",
        commandLine: "/usr/bin/Xvfb\u0000:97\u0000-nolisten\u0000tcp\u0000"
      })
      const owner = yield* ownerOf({ paths, name: ":97" })
      expect(owner).toEqual(
        DisplayOwner.cases.Running.make({ program: "Xvfb", arguments: ["/usr/bin/Xvfb", ":97", "-nolisten", "tcp"] })
      )
      const none = yield* ownerOf({ paths, name: ":96" })
      expect(DisplayOwner.guards.Absent(none)).toBe(true)
      const launched = yield* launchDisplay({
        headless: false,
        onScreen: false,
        hiddenDisplay: O.some(":97"),
        env: desktop
      }).pipe(Effect.provideServiceEffect(DisplayServer, DisplayServer.makeFrom(paths)))
      expect(launched.env).toEqual({ DISPLAY: ":97", HOME: "/srv/person" })
    }, Effect.scoped)
  )

  it.effect(
    "refuses :97 when Xwayland holds its lock",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | PlatformError.PlatformError | string,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const paths = yield* fixture({
        program: "/usr/bin/Xwayland",
        commandLine: "/usr/bin/Xwayland\u0000:97\u0000-rootless\u0000"
      })
      const said = yield* launchDisplay({
        headless: false,
        onScreen: false,
        hiddenDisplay: O.some(":97"),
        env: desktop
      }).pipe(
        Effect.provideServiceEffect(DisplayServer, DisplayServer.makeFrom(paths)),
        Effect.match({ onFailure: (reason) => reason, onSuccess: () => "launched" })
      )
      expect(said).toBe(
        notHiddenDisplay({
          value: ":97",
          reason: "its server is Xwayland, not Xvfb or Xvnc, so it may draw on a screen"
        })
      )
    }, Effect.scoped)
  )

  it.effect(
    "never proves this machine's :0 hidden, whatever serves it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, FileSystem.FileSystem> {
      const owner = yield* S.decodeEffect(XDisplayFromName)(":0").pipe(
        Effect.flatMap((display) => DisplayServer.use((server) => server.owner(display))),
        Effect.provideServiceEffect(DisplayServer, DisplayServer.make)
      )
      expect(DisplayOwner.guards.Running(owner) && (owner.program === "Xvfb" || owner.program === "Xvnc")).toBe(false)
    })
  )
})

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
