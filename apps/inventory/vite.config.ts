import * as NodeServices from "@effect/platform-node/NodeServices"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as R from "effect/Record"
import * as Str from "effect/String"

// Build configuration, run by Node. Its settings come from the environment through Vite's own `loadEnv`, only the
// names below; it reads no file and imports no Node module.
import { cloudflare } from "@cloudflare/vite-plugin"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import compression from "compression"
import { visualizer } from "rollup-plugin-visualizer"
import type { Plugin, PluginOption } from "vite"
import { defineConfig, loadEnv } from "vite"

import { ReachableSources, Walk } from "./src/build/ReachableSources.service.ts"

// One dev server: Vite serves the React app, and the Cloudflare plugin runs
// src/server/worker.main.ts in workerd (the production runtime) for /api/*.

/** A file's path from its `file:` URL, ".." resolved. Written this way, `bun run beep laws screens` reads the list below. */
const fileURLToPath = (url: URL): string => decodeURIComponent(url.pathname)

/** The settings this file reads from the environment: nothing else in it is read. */
interface BuildSettings {
  readonly httpsCertificate: string | undefined
  readonly httpsKey: string | undefined
  readonly previewOrigin: string | undefined
  readonly previewCompression: boolean
  readonly bundleReport: boolean
  readonly servedByAlchemy: boolean
  readonly localState: string | undefined
}

const buildSettings = (mode: string): BuildSettings => {
  const env = loadEnv(mode, fileURLToPath(new URL(".", import.meta.url)), [
    "INVENTORY_HTTPS_",
    "PREVIEW_COMPRESSION",
    "INVENTORY_PREVIEW_ORIGIN",
    "BUNDLE_REPORT",
    "ALCHEMY_CLOUDFLARE_VITE_INJECTED",
    "INVENTORY_LOCAL_STATE"
  ])
  return {
    // `bun run dev:https` (the app CLI's `dev https`, cli/src/commands/Dev/Https.command.ts) sets these to a local
    // certificate and key (PEM text), so the dev server speaks HTTPS the way a deployed copy does. `bun run dev` leaves
    // them unset and serves plain HTTP.
    httpsCertificate: env["INVENTORY_HTTPS_CERT_PEM"],
    httpsKey: env["INVENTORY_HTTPS_KEY_PEM"],
    previewOrigin: env["INVENTORY_PREVIEW_ORIGIN"],
    previewCompression: env["PREVIEW_COMPRESSION"] !== "off",
    bundleReport: env["BUNDLE_REPORT"] === "1",
    // `bun run beep infra dev` (the trial of `alchemy dev`, goals/alchemy-uptake) starts Vite itself and adds its own
    // Cloudflare plugin, with the stack's bindings; it sets this before the file is read. Two Cloudflare plugins in
    // one server each start the Worker, so ours stands down. Unset everywhere else.
    servedByAlchemy: env["ALCHEMY_CLOUDFLARE_VITE_INJECTED"] === "1",
    // The folder the local database and the Worker's other state are kept in, in place of `.wrangler/state`.
    // `bun run two-reviewers` (cli/src/commands/Journey/TwoReviewers.command.ts) gives each run a new one, so it starts on an empty database
    // and leaves the developer's own alone; `db migrate` (cli/src/commands/Db/Migrate.command.ts) reads the same name. Unset everywhere else.
    localState: env["INVENTORY_LOCAL_STATE"]
  }
}

// `bun run preview` compresses what it sends the way Cloudflare does in production (brotli when the browser takes it,
// else gzip; fonts and images as they are), so Lighthouse on the preview measures the bytes a person downloads.
// `PREVIEW_COMPRESSION=off bun run preview` sends everything as it is, for a comparison. Registered before the
// Cloudflare plugin, so it wraps the Worker's answers and the static files alike.
const compressPreview = (settings: BuildSettings): Plugin => ({
  name: "inventory:compress-preview",
  configurePreviewServer(server) {
    // Typed for Node's request and response by packages/patches/types-compression (its own typings name Express's).
    if (settings.previewCompression) {
      server.middlewares.use(compression())
    }
  }
})

// `bun run build:report`: what each chunk of the browser's build is made of, as a treemap
// (.scratch/bundle/client.html) and as data (.scratch/bundle/client.json), with gzip and brotli sizes. Read it
// before moving code between chunks; do not guess. The Worker's build is left out: nobody downloads it.
const bundleReport = (settings: BuildSettings): Array<PluginOption> =>
  settings.bundleReport
    ? [
        {
          ...visualizer({
            filename: ".scratch/bundle/client.html",
            template: "treemap",
            gzipSize: true,
            brotliSize: true
          }),
          applyToEnvironment: (environment) => environment.name === "client"
        },
        {
          ...visualizer({
            filename: ".scratch/bundle/client.json",
            template: "raw-data",
            gzipSize: true,
            brotliSize: true
          }),
          applyToEnvironment: (environment) => environment.name === "client"
        }
      ]
    : []

// The production stylesheet holds the classes of the files the app can load, not of every component installed:
// `@source "./"` in index.css (all of src/web, what development scans) becomes one `@source` per file reached from
// the entry (src/build/ReachableSources.service.ts), the design-system packages' files it imports included, and the
// packages' whole-folder `@source` lines are dropped. Runs before Tailwind reads the file.
const web = fileURLToPath(new URL("./src/web", import.meta.url))
const screenPackages = {
  "@inventory/ui": fileURLToPath(new URL("../../packages/foundation/ui-system/ui", import.meta.url)),
  "@inventory/form": fileURLToPath(new URL("../../packages/foundation/ui-system/form", import.meta.url)),
  "@inventory/review": fileURLToPath(new URL("../../packages/review", import.meta.url)),
  "@inventory/access-web": fileURLToPath(new URL("../../packages/access/web", import.meta.url)),
  "@inventory/catalog-web": fileURLToPath(new URL("../../packages/catalog/web", import.meta.url))
}
// The data grid's page, which App.component.tsx shows only in a development build (`import.meta.env.DEV`). The walk reads
// imports as text and cannot see that condition, so the page is named: no production screen draws the grid, and
// following it put 19 kB of its classes into every page's stylesheet (143,797 bytes against 124,636).
const developmentPages = [`${web}/Gallery/GridGallery.screen.tsx`]

/** The walk over the machine's own files, which the build runs on. */
const walkOnDisk = ReachableSources.layer.pipe(Layer.provide(NodeServices.layer))

const separateWebsiteRuntime = (): Plugin => ({
  name: "inventory:separate-website-runtime",
  apply: "build",
  applyToEnvironment: (environment) => environment.config.consumer === "server",
  generateBundle(_options, bundle) {
    const separate = A.some(
      R.values(bundle),
      (file) =>
        file.type === "chunk" &&
        file.isDynamicEntry &&
        file.facadeModuleId !== null &&
        Str.endsWith("/src/server/WorkerApp.layer.ts")(file.facadeModuleId)
    )
    if (!separate) this.error("The website runtime must be a separate dynamically imported Worker module.")
  }
})

const usedSourcesOnly = (): Plugin => ({
  name: "inventory:used-sources",
  apply: "build",
  enforce: "pre",
  transform(code, id) {
    if (!Str.endsWith("/src/web/index.css")(id)) return undefined
    // A stylesheet with nowhere to put the list stops the build: Rollup's own way for a plugin to fail, which names the
    // plugin and the file.
    if (!Str.includes('@source "./";')(code)) return this.error('index.css must name its sources with @source "./";')
    // Vite calls this hook and awaits it, so the walk runs here, at the edge, as an Effect run as a Promise (decision
    // 2026-11-29, explorations/ideal-architecture/decisions). A file the walk could not follow fails it with
    // `SourcesUnreachable`, and the build stops on it.
    const walkSources = ReachableSources.pipe(
      Effect.flatMap((walk) =>
        walk.reachable(
          Walk.make({
            entry: `${web}/web.main.tsx`,
            root: web,
            alias: web,
            packages: screenPackages,
            except: developmentPages
          })
        )
      ),
      Effect.map((files) => {
        const sources = A.join(
          A.map(files, (file) => `@source "${file}";`),
          "\n"
        )
        const narrowed = Str.replace(/^@source "\.\.\/\.\.\/\.\.\/\.\.\/packages\/[^"]+";\n/gm, "")(code)
        return Str.replace('@source "./";', sources)(narrowed)
      }),
      // Rollup's own way for a plugin to fail, as for the stylesheet above: it names the plugin and the file.
      Effect.catchTag("SourcesUnreachable", (unreachable) => Effect.sync(() => this.error(unreachable.message)))
    )
    return walkSources.pipe(Effect.provide(walkOnDisk), Effect.runPromise)
  }
})

export default defineConfig(({ mode }) => {
  const settings = buildSettings(mode)
  const https =
    settings.httpsCertificate !== undefined && settings.httpsKey !== undefined
      ? { cert: settings.httpsCertificate, key: settings.httpsKey }
      : undefined
  return {
    plugins: [
      ...bundleReport(settings),
      usedSourcesOnly(),
      separateWebsiteRuntime(),
      compressPreview(settings),
      react(),
      tailwindcss(),
      ...(settings.servedByAlchemy || settings.previewOrigin !== undefined
        ? []
        : [cloudflare(settings.localState === undefined ? {} : { persistState: { path: settings.localState } })])
    ],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src/web", import.meta.url)) }
    },
    // `cors: false`: Vite's dev and preview servers otherwise answer any localhost origin with
    // Access-Control-Allow-Origin, so another app on this machine could read this API's answers. The Worker grants no
    // origin access, and neither do the servers in front of it.
    server: { port: 5173, strictPort: false, cors: false, ...(https === undefined ? {} : { https }) },
    preview: {
      cors: false,
      ...(settings.previewOrigin === undefined ? {} : { proxy: { "/": { target: settings.previewOrigin, ws: true } } })
    },
    // The file reader's worker is reached only through `new URL(..., import.meta.url)`, which Vite's scan of the page
    // does not follow, so its modules were found on the first file, optimised and the page reloaded: the first file
    // on a cold dev server stopped before it was saved. The worker is a scan entry beside the page, so whatever it
    // imports is ready at start. A list of its modules written here went stale when the readers took two more.
    optimizeDeps: { entries: ["**/*.html", "../../packages/catalog/web/src/Reading/Reader.main.ts"] },
    // Keep every asset a file. Vite would otherwise inline small font subsets as data: URIs,
    // which the content security policy (font-src 'self') rightly blocks.
    build: { assetsInlineLimit: 0 },
    // The file reader's worker is an ES module, so it loads the CSV reader or the workbook reader as a chunk of its own, only
    // the one a file needs.
    worker: { format: "es" }
  }
})
