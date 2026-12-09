/**
 * `map state` turns a driver's snapshot into one state of the walk's graph, once, and `map routes` lists the routes
 * the walk reached and those it saw and did not reach.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import { bundlePaths } from "../src/Routes.rules.ts"
import { KnownRoute, RoutesReport } from "../src/Routes.schema.ts"
import { normaliseSnapshot, readSnapshot, routeTemplate } from "../src/StateGraph.rules.ts"
import { GraphState, RouteTemplate, StateGraphError, StateReceipt, Transition } from "../src/StateGraph.schema.ts"
import { readRoutes, recordSnapshot } from "../src/StateGraph.task.ts"
import { StateGraphStore } from "../src/StateGraphStore.service.ts"
import { Target } from "../src/Target.schema.ts"

const host = "localhost:5173"

const ownApp = (folder: string) =>
  Target.make({
    id: "own-app-fixture",
    hosts: [host],
    apiHost: host,
    apiPaths: ["/api/"],
    graphqlPaths: [],
    denyPaths: ["/api/auth"],
    pace: { requestsPerMinute: 30, actionIntervalMs: 500 },
    folders: { raw: folder, lock: `${folder}/session.lock`, map: folder },
    capture: { denyRoutes: ["/sign-in"], denyDialogs: [], maskFields: [] },
    components: [],
    secrets: [],
    rules: []
  })

const items = `- banner [ref=e1]:
  - link "Items" [ref=e2] [cursor=pointer]:
    - /url: /items
  - link "People" [ref=e3]:
    - /url: http://localhost:5173/people
  - link "Elsewhere" [ref=e4]:
    - /url: https://elsewhere.example.test/x
  - link "Skip to content" [ref=e10]:
    - /url: "#main"
  - link "Download the sample" [ref=e11]:
    - /url: /samples/items_messy.csv
- main [ref=e5]:
  - heading "Items" [level=1] [ref=e6]
  - text: 149 items, 12:04
  - tablist [ref=e7]:
    - tab "Decisions" [selected] [ref=e8]
    - tab "Events" [ref=e9]
  - button "Imports 3" [pressed] [ref=e12]
  - button "Decisions 2" [ref=e13]
`

const itemsLater = pipe(items, Str.replace("149 items, 12:04", "150 items, 12:05"), Str.replaceAll("ref=e", "ref=f"))

const withDialog = `${items}- dialog "Add a person" [ref=e20]:
  - textbox "Email" [active] [ref=e21]
  - button "Cancel" [ref=e22]
`

describe("map state, pure parts", () => {
  it("drops references, cursor marks and digits but keeps names and structure", () => {
    expect(normaliseSnapshot(items)).toBe(normaliseSnapshot(itemsLater))
    expect(normaliseSnapshot(items)).not.toBe(
      normaliseSnapshot(pipe(items, Str.replace('"Items" [level', '"Stock" [level')))
    )
    expect(normaliseSnapshot(items)).not.toContain("ref=")
    expect(normaliseSnapshot(items)).toContain('- heading "Items" [level=0]')
  })

  it("keeps which node holds which, so a button moved out of its group is another screen", () => {
    const inside = `- group "Row" [ref=e1]:\n  - button "Edit" [ref=e2]\n- button "Save" [ref=e3]`
    const beside = `- group "Row" [ref=e1]:\n- button "Edit" [ref=e2]\n- button "Save" [ref=e3]`
    expect(normaliseSnapshot(inside)).not.toBe(normaliseSnapshot(beside))
    expect(normaliseSnapshot(inside)).toBe(normaliseSnapshot(Str.replaceAll(inside, "ref=e", "ref=f")))
  })

  it("reads the overlay on top, the selected tabs and the links", () => {
    const facts = readSnapshot(withDialog)
    expect(O.map(facts.overlay, (overlay) => [overlay.role, overlay.name])).toEqual(O.some(["dialog", "Add a person"]))
    expect(facts.tabs).toEqual(["Decisions", "Imports 0"])
    expect(facts.links).toEqual([
      "/items",
      "http://localhost:5173/people",
      "https://elsewhere.example.test/x",
      "#main",
      "/samples/items_messy.csv"
    ])
    expect(readSnapshot(items).overlay).toEqual(O.none())
  })

  it("names a route by a known template first, then by its id-like segments", () => {
    expect(routeTemplate({ path: "/items?search=oak#top", templates: [] })).toBe("/items")
    expect(routeTemplate({ path: "/", templates: [] })).toBe("/")
    expect(routeTemplate({ path: "/imports/3f2a9c1e-7b4d-4e8a-9c0d-1a2b3c4d5e6f/rows/12", templates: [] })).toBe(
      "/imports/:id/rows/:id"
    )
    expect(routeTemplate({ path: "/imports/new", templates: ["/imports/:import", "/imports/new"] })).toBe(
      "/imports/new"
    )
    expect(routeTemplate({ path: "/imports/abc", templates: ["/imports/:import"] })).toBe("/imports/:import")
  })

  it("reads page paths where a router keeps them and leaves out files, API paths, long paths and comparisons", () => {
    const text = A.join(
      [
        'const pages={"/items":()=>a,"/people/":()=>b};',
        "nav({to:`/activity`});",
        'const api={"/api/v1/items":1};',
        'link({href:"/assets/app.js"});',
        'r({path:"/a/b/c/d/e/f/g"});',
        'r({path:"/teams/$team"});',
        'if(e==="/settings")go();',
        'const x={"no/slash":1}'
      ],
      ""
    )
    const found = A.map(bundlePaths({ text, target: ownApp("/tmp") }), (path) => path.route)
    expect(found).toEqual(["/items", "/people", "/activity", "/teams/:team"])
  })

  it("GraphState, Transition, KnownRoute, StateReceipt and RoutesReport generate only valid values", () => {
    new TestSchema.Asserts(GraphState).arbitrary().verifyGeneration()
    new TestSchema.Asserts(Transition).arbitrary().verifyGeneration()
    new TestSchema.Asserts(KnownRoute).arbitrary().verifyGeneration()
    new TestSchema.Asserts(StateReceipt).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RoutesReport).arbitrary().verifyGeneration()
  })

  it("RouteTemplate and StateGraphError generate only valid values", () => {
    new TestSchema.Asserts(RouteTemplate).arbitrary().verifyGeneration()
    new TestSchema.Asserts(StateGraphError).arbitrary().verifyGeneration()
  })
})

const walk = O.some({ driver: "playwright-cli 0.1.25", harness: "claude-code test" })

const files = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const folder = yield* fs.makeTempDirectoryScoped({ directory: "/tmp", prefix: "app-map-states-" })
  const save = ({ name, text }: { readonly name: string; readonly text: string }) =>
    fs.writeFileString(paths.join(folder, name), text).pipe(Effect.as(paths.join(folder, name)))
  return {
    target: ownApp(folder),
    graph: paths.join(folder, "states.json"),
    items: yield* save({ name: "items.yml", text: items }),
    later: yield* save({ name: "later.yml", text: itemsLater }),
    dialog: yield* save({ name: "dialog.yml", text: withDialog }),
    bundles: folder
  }
})

layer(Layer.mergeAll(NodeServices.layer, StateGraphStore.layer.pipe(Layer.provide(NodeServices.layer))))(
  "map state and map routes",
  (it) => {
    it.effect(
      "records a state once, adds the step that led to a new one, and lists the routes",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        StateGraphError | PlatformError.PlatformError,
        FileSystem.FileSystem | Path.Path | Scope.Scope | StateGraphStore
      > {
        const fs = yield* FileSystem.FileSystem
        const paths = yield* Path.Path
        const saved = yield* files
        const base = { target: saved.target, graph: saved.graph, step: O.none(), walk }
        const first = yield* recordSnapshot({ ...base, snapshot: saved.items, url: `http://${host}/items` })
        expect(first.added).toBe(true)
        expect(first.state.route).toBe("/items")
        expect(first.state.tabs).toEqual(["Decisions", "Imports 0"])
        expect(first.state.links).toEqual(["/items", "/people"])

        const again = yield* recordSnapshot({
          ...base,
          walk: O.none(),
          snapshot: saved.later,
          url: `http://${host}/items?search=oak`
        })
        expect(again.added).toBe(false)
        expect(again.state.id).toBe(first.state.id)

        const opened = yield* recordSnapshot({
          ...base,
          walk: O.none(),
          snapshot: saved.dialog,
          url: `http://${host}/items`,
          step: O.some({ from: first.state.id, action: 'click button "Add a person"' })
        })
        expect(opened.added).toBe(true)
        expect(opened.states).toBe(2)
        expect(O.map(opened.state.overlay, (overlay) => overlay.name)).toEqual(O.some("Add a person"))

        yield* fs.writeFileString(
          paths.join(saved.bundles, "app.js"),
          `({"/activity":a,"/sign-in":b,"/items":c});fetch("/reports")`
        )
        const report = yield* readRoutes({ target: saved.target, graph: saved.graph, bundles: O.some(saved.bundles) })
        expect(A.map(report.routes, (route) => [route.route, route.status])).toEqual([
          ["/activity", "Unreached"],
          ["/items", "Reached"],
          ["/people", "Unreached"],
          ["/sign-in", "Denied"]
        ])
      })
    )

    it.effect(
      "refuses a foreign host, a denied route, a step from an unknown state and a graph with no walk",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        StateGraphError | PlatformError.PlatformError,
        FileSystem.FileSystem | Path.Path | Scope.Scope | StateGraphStore
      > {
        const saved = yield* files
        const base = { target: saved.target, graph: saved.graph, step: O.none(), walk, snapshot: saved.items }
        const foreign = yield* Effect.exit(recordSnapshot({ ...base, url: "http://elsewhere.example.test/items" }))
        const denied = yield* Effect.exit(recordSnapshot({ ...base, url: `http://${host}/sign-in` }))
        const noWalk = yield* Effect.exit(recordSnapshot({ ...base, walk: O.none(), url: `http://${host}/items` }))
        const unknown = yield* Effect.exit(
          recordSnapshot({
            ...base,
            url: `http://${host}/items`,
            step: O.some({ from: "0123456789abcdef", action: "click" })
          })
        )
        expect(A.map([foreign, denied, noWalk, unknown], Exit.isFailure)).toEqual([true, true, true, true])
      })
    )

    it.effect(
      "refuses a denied page by its own path, though its route is a template the deny list does not name",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        StateGraphError | PlatformError.PlatformError | StateReceipt,
        FileSystem.FileSystem | Path.Path | Scope.Scope | StateGraphStore
      > {
        const saved = yield* files
        const target = Target.make(
          Struct.assign(saved.target, { capture: Struct.assign(saved.target.capture, { denyRoutes: ["/people/123"] }) })
        )
        const base = { target, graph: saved.graph, step: O.none(), walk, snapshot: saved.items }
        const allowed = yield* recordSnapshot({ ...base, url: `http://${host}/people/124` })
        expect(allowed.state.route).toBe("/people/:id")
        const refused = yield* Effect.flip(
          recordSnapshot({ ...base, walk: O.none(), url: `http://${host}/people/123` })
        )
        expect(refused.message).toBe("The target denies or never records /people/123")
      })
    )

    it.effect(
      "keeps every state when several commands record into one graph at once",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        StateGraphError | PlatformError.PlatformError,
        FileSystem.FileSystem | Path.Path | Scope.Scope | StateGraphStore
      > {
        const fs = yield* FileSystem.FileSystem
        const paths = yield* Path.Path
        const store = yield* StateGraphStore
        const saved = yield* files
        const base = { target: saved.target, graph: saved.graph, step: O.none(), walk }
        yield* recordSnapshot({ ...base, snapshot: saved.items, url: `http://${host}/items` })
        const screens = yield* Effect.forEach(
          ["Alder", "Birch", "Cedar", "Douglas", "Elm", "Fir"],
          (name) =>
            fs
              .writeFileString(paths.join(saved.bundles, `${name}.yml`), `${items}- heading "${name}" [level=2]\n`)
              .pipe(Effect.as(paths.join(saved.bundles, `${name}.yml`))),
          { concurrency: 1 }
        )
        const receipts = yield* Effect.forEach(
          screens,
          (snapshot) => recordSnapshot({ ...base, walk: O.none(), snapshot, url: `http://${host}/items` }),
          { concurrency: "unbounded" }
        )
        expect(A.every(receipts, (receipt) => receipt.added)).toBe(true)
        const graph = yield* store.read(saved.graph)
        expect(O.map(graph, (held) => held.states.length)).toEqual(O.some(7))
        const left = yield* fs.readDirectory(saved.bundles)
        expect(A.filter(left, (name) => Str.startsWith(name, "."))).toEqual([".states.json.lock"])
      })
    )

    it.effect(
      "keeps a page a bundle names apart from a walked route whose parameter its word would fill",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        StateGraphError | PlatformError.PlatformError,
        FileSystem.FileSystem | Path.Path | Scope.Scope | StateGraphStore
      > {
        const fs = yield* FileSystem.FileSystem
        const paths = yield* Path.Path
        const saved = yield* files
        yield* recordSnapshot({
          target: saved.target,
          graph: saved.graph,
          step: O.none(),
          walk,
          snapshot: saved.items,
          url: `http://${host}/imports/123`
        })
        yield* fs.writeFileString(
          paths.join(saved.bundles, "app.js"),
          `r({path:"/imports/new"});r({path:"/imports/$id"});nav({to:"/imports/456"})`
        )
        const report = yield* readRoutes({ target: saved.target, graph: saved.graph, bundles: O.some(saved.bundles) })
        expect(A.map(report.routes, (route) => [route.route, route.status])).toEqual([
          ["/imports/:id", "Reached"],
          ["/imports/new", "Unreached"],
          ["/items", "Unreached"],
          ["/people", "Unreached"]
        ])
      })
    )

    it.effect(
      "refuses to list the routes of a graph another target's walk wrote",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        StateGraphError | PlatformError.PlatformError | RoutesReport,
        FileSystem.FileSystem | Path.Path | Scope.Scope | StateGraphStore
      > {
        const saved = yield* files
        yield* recordSnapshot({
          target: saved.target,
          graph: saved.graph,
          step: O.none(),
          walk,
          snapshot: saved.items,
          url: `http://${host}/items`
        })
        const other = Target.make(Struct.assign(saved.target, { id: "other-fixture" }))
        const refused = yield* Effect.flip(readRoutes({ target: other, graph: saved.graph, bundles: O.none() }))
        expect(refused.message).toBe("The state graph is target own-app-fixture's, not other-fixture's")
      })
    )

    it.effect(
      "refuses a snapshot saved inside a Git repository",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        StateGraphError | PlatformError.PlatformError | StateReceipt,
        FileSystem.FileSystem | Path.Path | Scope.Scope | StateGraphStore
      > {
        const saved = yield* files
        const paths = yield* Path.Path
        const inside = paths.resolve("package.json")
        const refused = yield* Effect.flip(
          recordSnapshot({
            target: saved.target,
            graph: saved.graph,
            step: O.none(),
            walk,
            snapshot: inside,
            url: `http://${host}/items`
          })
        )
        expect(refused.message).toBe("The snapshot must be saved outside every Git repository")
      })
    )
  }
)
