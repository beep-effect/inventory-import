/**
 * `map components` writes one entry per component, variant and state, each with the path and hash of a screenshot in
 * the shots folder; it skips a route the target keeps off film and lists a state it could not shoot; React names
 * count as readable only when not minified; and the design tokens are read from the computed styles. The page is a
 * fixture here; the walk on the own app's preview is in trial 5's record.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex } from "@noble/hashes/utils.js"

import { UnknownValue } from "@beep/schema/Wire"

import type { ComponentBrowserPage, ComponentElement, ComponentPageShape } from "../src/ComponentPage.service.ts"
import { ComponentPage } from "../src/ComponentPage.service.ts"
import {
  chooseElements,
  deniedRoute,
  hoverUnseen,
  readFibers,
  readableName,
  shotMasks,
  walkRoutes
} from "../src/Components.rules.ts"
import {
  ComponentEntry,
  ComponentShot,
  ComponentStyles,
  ComponentsError,
  FoundElement
} from "../src/Components.schema.ts"
import { readComponents } from "../src/Components.task.ts"
import { makeSessionPace } from "../src/SessionPace.task.ts"
import { Target } from "../src/Target.schema.ts"
import { parseColor, parseFamilies, readTokens } from "../src/Tokens.rules.ts"

const styles = (overrides: Partial<ComponentStyles.Encoded> = {}) =>
  ComponentStyles.make({
    color: "rgb(24, 24, 27)",
    backgroundColor: "rgba(0, 0, 0, 0)",
    borderColor: "rgb(228, 228, 231)",
    borderRadius: "6px",
    fontFamily: '"IBM Plex Sans", ui-sans-serif, sans-serif',
    fontSize: "14px",
    fontWeight: "500",
    padding: "8px 16px",
    boxShadow: "none",
    ...overrides
  })

const element = (input: {
  readonly index: number
  readonly slot?: string
  readonly variant?: string
  readonly fiber?: string | null
  readonly focusable?: boolean
  readonly shown?: boolean
}) =>
  FoundElement.make({
    index: input.index,
    attributes: {
      ...(input.slot === undefined ? {} : { "data-slot": input.slot }),
      ...(input.variant === undefined ? {} : { "data-variant": input.variant })
    },
    fiber: O.fromNullishOr(input.fiber),
    focusable: input.focusable ?? false,
    shown: input.shown ?? true
  })

const target = Target.make({
  id: "fixture",
  hosts: ["localhost:4173"],
  apiHost: "localhost:4173",
  graphqlPaths: [],
  denyPaths: ["/api/auth"],
  rules: [],
  pace: { requestsPerMinute: 60, actionIntervalMs: 1 },
  capture: { denyRoutes: ["/settings/"], denyDialogs: [], maskFields: [] },
  components: [
    { pattern: "[data-slot]", name: "data-slot", nameFrom: O.some("data-slot"), variants: ["data-variant"] }
  ],
  secrets: [],
  folders: { raw: "/tmp/raw", lock: "/tmp/lock", map: "/tmp/map" }
})
const [rule] = target.components

describe("component rules", () => {
  it("reads a React name as readable only when a minifier did not write it", () => {
    expect(A.filter(["Button", "DataTable", "ImportReview"], readableName)).toEqual([
      "Button",
      "DataTable",
      "ImportReview"
    ])
    expect(A.filter(["e", "Kt", "BZ", "eQ", "_Q", "Xe2", "Box", "Primitive.div"], readableName)).toEqual([])
  })

  it("chooses the first element on screen of each component and variant, named by its attribute", () => {
    if (rule === undefined) return expect.unreachable("the fixture target has a component rule")
    const chosen = chooseElements(
      [
        element({ index: 0, slot: "button", variant: "default", shown: false }),
        element({ index: 1, slot: "button", variant: "default" }),
        element({ index: 2, slot: "button", variant: "default" }),
        element({ index: 3, slot: "button", variant: "outline" }),
        element({ index: 4 }),
        element({ index: 5, slot: "card" })
      ],
      rule
    )
    expect(A.map(chosen, ({ element, component, variant }) => [element.index, component, variant])).toEqual([
      [1, "button", { "data-variant": "default" }],
      [3, "button", { "data-variant": "outline" }],
      [5, "card", {}]
    ])
  })

  it("keeps a route off film when the target denies it or a path under it", () => {
    expect(deniedRoute("/settings", target)).toEqual(O.some("The target keeps /settings/ off film"))
    expect(deniedRoute("/settings/people", target)).toEqual(O.some("The target keeps /settings/ off film"))
    expect(deniedRoute("/api/auth/session", target)).toEqual(O.some("The target keeps /api/auth off film"))
    expect(deniedRoute("/settingsx", target)).toEqual(O.none())
    expect(deniedRoute("/", target)).toEqual(O.none())
  })

  it("walks the landing screen with its query and fragment when no route is given", () => {
    const landing = new URL("https://app.test/?import=123&step=review#rows")
    expect(walkRoutes({ routes: [], landing })).toEqual(["/?import=123&step=review#rows"])
    expect(walkRoutes({ routes: ["/items"], landing })).toEqual(["/items"])
  })

  it("compares the path the browser opens, not the route as written", () => {
    const kept = O.some("The target keeps /settings/ off film")
    expect(deniedRoute("/settings?tab=people", target)).toEqual(kept)
    expect(deniedRoute("/settings#people", target)).toEqual(kept)
    expect(deniedRoute("/./settings", target)).toEqual(kept)
    expect(deniedRoute("/items/../settings/people", target)).toEqual(kept)
    expect(deniedRoute("/%73ettings", target)).toEqual(kept)
    expect(deniedRoute("/items?next=/settings", target)).toEqual(O.none())
    expect(deniedRoute("/settingsx?tab=people", target)).toEqual(O.none())
  })

  it("counts what the fibers gave", () => {
    const reading = readFibers([
      element({ index: 0, fiber: "BZ" }),
      element({ index: 1, fiber: "Button" }),
      element({ index: 2, fiber: "BZ" }),
      element({ index: 3, fiber: null }),
      element({ index: 4, fiber: "" })
    ])
    expect([reading.elements, reading.withFiber, reading.readable, reading.names, reading.unreadable]).toEqual([
      5,
      4,
      1,
      ["Button"],
      ["BZ"]
    ])
  })

  it("names a hovered shot that shows nothing of the hover its styles read", () => {
    const entry = (input: { readonly state: "Rest" | "Hover"; readonly sha256: string; readonly background: string }) =>
      ComponentEntry.make({
        component: "button",
        rule: "[data-slot]",
        variant: {},
        state: input.state,
        route: "/",
        fiber: O.none(),
        styles: styles({ backgroundColor: input.background }),
        shot: ComponentShot.make({ path: "/raw/shot.png", sha256: input.sha256 })
      })
    const rest = entry({ state: "Rest", sha256: Str.repeat("a", 64), background: "rgb(33, 78, 33)" })
    expect(
      hoverUnseen(entry({ state: "Hover", sha256: Str.repeat("a", 64), background: "rgb(40, 90, 40)" }), rest)
    ).toBe(true)
    expect(
      hoverUnseen(entry({ state: "Hover", sha256: Str.repeat("b", 64), background: "rgb(40, 90, 40)" }), rest)
    ).toBe(false)
    expect(
      hoverUnseen(entry({ state: "Hover", sha256: Str.repeat("a", 64), background: "rgb(33, 78, 33)" }), rest)
    ).toBe(false)
  })
})

interface FakeElement extends ComponentElement<FakeElement> {
  readonly selector: string
}

/** A browser page that writes down each move made on it, in order, and answers every style probe alike. */
const browserPage = (log: Array<string>): ComponentBrowserPage<FakeElement> => {
  const fake = (selector: string): FakeElement => ({
    selector,
    hover: () => Promise.resolve(void log.push(`hover ${selector}`)),
    focus: () => Promise.resolve(void log.push(`focus ${selector}`)),
    screenshot: ({ mask }) =>
      Promise.resolve(
        log.push(
          `shoot ${selector} masking ${A.join(
            A.map(mask, (m) => m.selector),
            " "
          )}`
        )
      ).then(() => new Uint8Array([137, 80, 78, 71]))
  })
  return {
    goto: (url) => Promise.resolve(log.push(`open ${url}`)).then(() => null),
    waitForLoadState: () => Promise.resolve(),
    evaluate: (expression) =>
      Str.includes("blur()")(expression)
        ? Promise.resolve(log.push("focus off"))
        : Promise.resolve(log.push("read styles")).then(() => styles()),
    locator: (selector) => ({ ...fake(selector), nth: (index) => fake(`${selector} #${index}`) }),
    mouse: { move: () => Promise.resolve(void log.push("pointer off")) }
  }
}

describe("the component page", () => {
  it.live(
    "masks the denied dialogs as well as the fields, and shoots a component at rest with no pointer or focus on the page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ComponentsError> {
      const log: Array<string> = []
      const masked = Target.make(
        Struct.assign(target, {
          capture: { denyRoutes: [], denyDialogs: ['[role="dialog"][aria-label="Delete"]'], maskFields: ["input"] }
        })
      )
      expect(shotMasks(masked.capture)).toEqual(["input", '[role="dialog"][aria-label="Delete"]'])
      const pace = yield* makeSessionPace(masked)
      const page = ComponentPage.make({ page: browserPage(log), pace, target: masked, origin: "http://localhost:4173" })
      yield* page.shoot({ pattern: "[data-slot]", index: 0, state: "Rest" })
      expect(log).toEqual([
        "pointer off",
        "focus off",
        "read styles",
        'shoot [data-slot] #0 masking input [role="dialog"][aria-label="Delete"]'
      ])
      log.length = 0
      yield* page.shoot({ pattern: "[data-slot]", index: 0, state: "Hover" })
      expect(log).toEqual([
        "hover [data-slot] #0",
        "read styles",
        'shoot [data-slot] #0 masking input [role="dialog"][aria-label="Delete"]',
        "pointer off",
        "focus off"
      ])
    })
  )
})

describe("component schemas", () => {
  it("ComponentsError generates only valid values", () => {
    new TestSchema.Asserts(ComponentsError).arbitrary().verifyGeneration()
  })
})

describe("design tokens", () => {
  it("reads the colour forms the browser writes and drops a transparent one", () => {
    expect(parseColor("rgb(255, 0, 0)")).toEqual(O.some({ colorSpace: "srgb", components: [1, 0, 0], alpha: 1 }))
    expect(parseColor("rgba(0, 0, 0, 0.5)")).toEqual(O.some({ colorSpace: "srgb", components: [0, 0, 0], alpha: 0.5 }))
    expect(parseColor("oklab(0.38 -0.07 0.05)")).toEqual(
      O.some({ colorSpace: "oklab", components: [0.38, -0.07, 0.05], alpha: 1 })
    )
    expect(parseColor("oklch(0.5 0.1 140 / 50%)")).toEqual(
      O.some({ colorSpace: "oklch", components: [0.5, 0.1, 140], alpha: 0.5 })
    )
    expect(parseColor("rgba(0, 0, 0, 0)")).toEqual(O.none())
    expect(parseColor("color(display-p3 1 0 0)")).toEqual(O.none())
  })

  it("keeps a quoted family whole, commas and all, through to its token", () => {
    expect(parseFamilies('"ACME, Sans", serif')).toEqual(["ACME, Sans", "serif"])
    expect(parseFamilies("'IBM Plex Sans', ui-sans-serif , sans-serif")).toEqual([
      "IBM Plex Sans",
      "ui-sans-serif",
      "sans-serif"
    ])
    const entry = ComponentEntry.make({
      component: "button",
      rule: "[data-slot]",
      variant: {},
      state: "Rest",
      route: "/",
      fiber: O.none(),
      styles: styles({ fontFamily: '"ACME, Sans", serif' }),
      shot: ComponentShot.make({ path: "/raw/shot.png", sha256: Str.repeat("a", 64) })
    })
    expect(readTokens([entry]).fontFamily["fontFamily-1"]?.$value).toEqual(["ACME, Sans", "serif"])
  })

  it("counts an entry once for a colour it holds in several properties", () => {
    const entry = (component: string) =>
      ComponentEntry.make({
        component,
        rule: "[data-slot]",
        variant: {},
        state: "Rest",
        route: "/",
        fiber: O.none(),
        styles: styles({ color: "rgb(1, 2, 3)", backgroundColor: "rgb(1, 2, 3)", borderColor: "rgb(1, 2, 3)" }),
        shot: ComponentShot.make({ path: "/raw/shot.png", sha256: Str.repeat("a", 64) })
      })
    const use = readTokens([entry("button"), entry("badge")]).color["color-1"]?.$extensions["app-map"]
    expect([use?.uses, use?.properties]).toEqual([2, ["backgroundColor", "borderColor", "color"]])
  })
})

const png = (n: number) => new Uint8Array([137, 80, 78, 71, n])

/** A page of three elements: two buttons of one variant and a card. The card cannot be hovered. */
const page = (visited: Array<string>): ComponentPageShape => {
  const visit: ComponentPageShape["visit"] = (route) =>
    Effect.sync(() => {
      visited.push(route)
    })
  const find: ComponentPageShape["find"] = () =>
    Effect.succeed([
      element({ index: 0, slot: "button", variant: "default", fiber: "BZ", focusable: true }),
      element({ index: 1, slot: "button", variant: "default", fiber: "BZ", focusable: true }),
      element({ index: 2, slot: "card", fiber: "Card" })
    ])
  const shoot: ComponentPageShape["shoot"] = ({ index, state }) =>
    index === 2 && state === "Hover"
      ? Effect.fail(ComponentsError.make({ message: "A component took no hover" }))
      : Effect.succeed({
          styles: styles(state === "Hover" ? { backgroundColor: "rgb(33, 78, 33)" } : {}),
          png: png(index * 10 + (state === "Rest" ? 0 : state === "Hover" ? 1 : 2))
        })
  return { visit, find, shoot }
}

layer(NodeServices.layer)("readComponents", (it) => {
  it.effect(
    "writes one entry per component, variant and state, each with its screenshot's path and hash",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      ComponentsError | PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      const folder = yield* fs.makeTempDirectoryScoped()
      const shots = paths.join(folder, "components")
      const visited: Array<string> = []
      const report = yield* readComponents({ target, routes: ["/", "/settings/people"], shots }).pipe(
        Effect.provideService(ComponentPage, ComponentPage.of(page(visited)))
      )
      expect(visited).toEqual(["/"])
      expect(A.map(report.skipped, ({ route }) => route)).toEqual(["/settings/people"])
      expect(A.map(report.entries, ({ component, state }) => `${component} ${state}`)).toEqual([
        "button Rest",
        "button Hover",
        "button Focus",
        "card Rest"
      ])
      expect(A.map(report.missed, ({ component, state, reason }) => [component, state, reason])).toEqual([
        ["card", "Hover", "A component took no hover"]
      ])
      // A minified name is not kept on the entry; a readable one is.
      expect(A.map(report.entries, ({ fiber }) => O.getOrElse(fiber, () => "-"))).toEqual(["-", "-", "-", "Card"])
      for (const entry of report.entries) {
        expect(paths.dirname(entry.shot.path)).toBe(shots)
        const bytes = yield* fs.readFile(entry.shot.path)
        expect(bytesToHex(sha256(bytes))).toBe(entry.shot.sha256)
      }
      expect([report.fibers.elements, report.fibers.withFiber, report.fibers.readable]).toEqual([3, 3, 1])

      const tokens = readTokens(report.entries)
      expect(R.keys(tokens.color)).toEqual(["color-1", "color-2", "color-3"])
      expect(tokens.color["color-1"]?.$extensions["app-map"].uses).toBe(4)
      expect(tokens.color["color-3"]?.$value).toEqual({
        colorSpace: "srgb",
        components: [0.1294, 0.3059, 0.1294],
        alpha: 1
      })
      expect(tokens.fontFamily["fontFamily-1"]?.$value).toEqual(["IBM Plex Sans", "ui-sans-serif", "sans-serif"])
      expect(R.keys(tokens.dimension)).toEqual(["dimension-1", "dimension-2"])
    }, Effect.scoped)
  )

  it.effect(
    "both own-app targets decode, and an older component rule gains no variants and no name attribute",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path
    > {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      const decode = S.decodeEffect(S.fromJsonString(Target))
      for (const file of ["inventory.json", "inventory-preview.json"]) {
        const text = yield* fs.readFileString(paths.join(import.meta.dirname, "..", "targets", file))
        const decoded = yield* decode(text)
        expect(A.map(decoded.components, ({ nameFrom }) => nameFrom)).toEqual([O.some("data-slot")])
      }
      const encoded = yield* S.encodeEffect(Target)(target)
      const older = yield* UnknownValue.FromJson.encodeEffect({
        ...encoded,
        components: [{ pattern: ".card", name: "Card" }]
      })
      const old = yield* decode(older)
      expect(A.map(old.components, ({ variants, nameFrom }) => [variants, nameFrom])).toEqual([[[], O.none()]])
    })
  )
})
