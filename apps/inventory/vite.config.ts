import * as NodeServices from "@effect/platform-node/NodeServices"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import type * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Base64 from "effect/encoding/Base64"
import * as Hex from "effect/encoding/Hex"

// Build configuration, run by Node. Its settings come from the environment through Vite's own `loadEnv`, only the
// names below; it reads no file and imports no Node module.
import { bindings } from "@cloudflare/config/public"
import type { CloudflareConfig } from "@cloudflare/vite-plugin"
import { cloudflare } from "@cloudflare/vite-plugin"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import compression from "compression"
import { visualizer } from "rollup-plugin-visualizer"
import type { Plugin, PluginOption, Rolldown, UserConfig } from "vite"
import { build, defineConfig, loadEnv } from "vite"

import { devVarsNames } from "./src/build/LocalSettings.rules.ts"
import { offlineOnFirstScreen, shellFiles } from "./src/build/OfflineShell.rules.ts"
import { ReachableSources, Walk } from "./src/build/ReachableSources.service.ts"
import { ShellFile, ShellFiles } from "./src/web/Offline/values/ShellFiles.value.ts"

// Vite serves the React app and the Cloudflare plugin runs the API Worker in workerd.

/** A file's path from its `file:` URL, ".." resolved. Written this way, `bun run beep laws screens` reads the list below. */
const fileURLToPath = (url: URL): string => decodeURIComponent(url.pathname)

/** The settings this file reads from the environment: nothing else in it is read. */
interface BuildSettings {
  readonly httpsCertificate: string | undefined
  readonly httpsKey: string | undefined
  readonly previewOrigin: string | undefined
  readonly previewCompression: boolean
  readonly bundleReport: boolean
  readonly migrations: string | undefined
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
    "INVENTORY_OFFLINE_MIGRATIONS",
    "INVENTORY_LOCAL_STATE"
  ])
  return {
    // The HTTPS command supplies the local certificate and key as PEM text. Plain HTTP needs neither.
    httpsCertificate: env["INVENTORY_HTTPS_CERT_PEM"],
    httpsKey: env["INVENTORY_HTTPS_KEY_PEM"],
    previewOrigin: env["INVENTORY_PREVIEW_ORIGIN"],
    previewCompression: env["PREVIEW_COMPRESSION"] !== "off",
    bundleReport: env["BUNDLE_REPORT"] === "1",
    migrations: env["INVENTORY_OFFLINE_MIGRATIONS"],
    // The Alchemy development stack injects a Cloudflare plugin with the stack bindings.
    // Starting a second plugin here would start the same Worker twice.
    servedByAlchemy: env["ALCHEMY_CLOUDFLARE_VITE_INJECTED"] === "1",
    // The reviewer journey and its migration share an isolated state directory so each run starts empty.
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
    // The patched compression types accept the Node request and response supplied by the preview server.
    if (settings.previewCompression) {
      server.middlewares.use(compression())
    }
  }
})

// The browser bundle report writes an interactive treemap and machine-readable chunk sizes, including gzip
// and brotli estimates. The Worker bundle is excluded because it is never downloaded by the browser.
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

// Before Tailwind runs, replace whole-folder source directives with the files reachable from the browser
// entry, including imported design-system components. Development keeps the broader source scan.
const web = fileURLToPath(new URL("./src/web", import.meta.url))
const screenPackages = {
  "@inventory/ui": fileURLToPath(new URL("../../packages/foundation/ui-system/ui", import.meta.url)),
  "@inventory/form": fileURLToPath(new URL("../../packages/foundation/ui-system/form", import.meta.url)),
  "@inventory/review": fileURLToPath(new URL("../../packages/review", import.meta.url)),
  "@inventory/access-web": fileURLToPath(new URL("../../packages/access/web", import.meta.url)),
  "@inventory/catalog-web": fileURLToPath(new URL("../../packages/catalog/web", import.meta.url)),
  "@inventory/data-table": fileURLToPath(new URL("../../packages/foundation/ui-system/data-table", import.meta.url))
}
// The data grid's page, which App.component.tsx shows only in a development build (`import.meta.env.DEV`). The walk reads
// imports as text and cannot see that condition, so the page is named: no production screen draws the grid, and
// following it put 19 kB of its classes into every page's stylesheet (143,797 bytes against 124,636).
const developmentPages = [`${web}/Gallery/GridGallery.screen.tsx`]

/**
 * The names the app's local settings file sets, none when there is none: each is handed to the Worker from that file
 * (`devVarsNames`). The file is the one the Cloudflare plugin reads, the first there of `.dev.vars.<mode>` and
 * `.dev.vars`, never both. A build is given none: it is the bundle Cloudflare runs, with the stack's settings.
 */
const localSettingNames = Effect.fnUntraced(function* ({
  command,
  mode
}: {
  readonly command: "build" | "serve"
  readonly mode: string
}): Effect.fn.Return<ReadonlyArray<string>, PlatformError.PlatformError, FileSystem.FileSystem> {
  if (command === "build") return []
  const fs = yield* FileSystem.FileSystem
  const candidates = A.map([`.dev.vars.${mode}`, ".dev.vars"], (name) => fileURLToPath(new URL(name, import.meta.url)))
  const file = yield* Effect.findFirst(candidates, (candidate) => fs.exists(candidate))
  if (O.isNone(file)) return []
  const text = yield* fs.readFileString(file.value)
  return devVarsNames(text)
})

/**
 * The Worker's config with each name `.dev.vars` sets declared a secret, over the config's own binding of that name:
 * the plugin hands the Worker only declared names. A name the file does not set keeps the config's default, and is not
 * declared, since the plugin warns of every declared secret it finds no value for.
 */
const withLocalSettings =
  (names: ReadonlyArray<string>) =>
  (config: CloudflareConfig): CloudflareConfig =>
    O.fromUndefinedOr(config.worker).pipe(
      O.match({
        onNone: () => config,
        onSome: (worker) => ({
          ...config,
          worker: {
            ...worker,
            env: { ...worker.env, ...R.fromIterableWith(names, (name) => [name, bindings.secret()]) }
          }
        })
      })
    )

/** The walk over the machine's own files, which the build runs on. */
const walkOnDisk = ReachableSources.layer.pipe(Layer.provide(NodeServices.layer))

// The Git mirror needs the S3 declarations. None of its provider runtimes belongs in the Worker.
const providerPackage = Str.match(/@(?:alchemy\.run[\\/](?:aws|kubernetes)|distilled\.cloud[\\/]anthropic)(?![\w.-])/u)

const separateWebsiteRuntime = (): Plugin => ({
  name: "inventory:separate-website-runtime",
  apply: "build",
  applyToEnvironment: (environment) => environment.config.consumer === "server",
  generateBundle: {
    order: "post",
    handler(_options, bundle) {
      const chunks = A.filter(R.values(bundle), (file) => file.type === "chunk")
      for (const chunk of chunks) {
        // Module IDs catch bundled code after minification. External imports can survive as bare specifiers.
        const provider = A.findFirst(
          [...chunk.moduleIds, ...chunk.imports, ...chunk.dynamicImports, chunk.code],
          providerPackage
        ).pipe(O.flatMap(A.get(0)))
        if (O.isSome(provider))
          return this.error(`Worker chunk ${chunk.fileName} includes ${Str.replaceAll("\\", "/")(provider.value)}.`)
      }
      this.info(`Checked ${chunks.length} Worker chunks. No AWS, Kubernetes or Anthropic provider runtimes found.`)
      const separate = A.some(
        chunks,
        (file) =>
          file.isDynamicEntry &&
          file.facadeModuleId !== null &&
          Str.endsWith("/src/server/WorkerApp.layer.ts")(file.facadeModuleId)
      )
      if (!separate) this.error("The website runtime must be a separate dynamically imported Worker module.")
    }
  }
})

const digest = (source: string | Uint8Array) =>
  Effect.promise(() =>
    crypto.subtle.digest(
      "SHA-256",
      typeof source === "string" ? new TextEncoder().encode(source) : new Uint8Array(source)
    )
  ).pipe(Effect.map((bytes) => new Uint8Array(bytes)))

const listed = ({ path, source }: { readonly path: string; readonly source: string | Uint8Array }) =>
  digest(source).pipe(Effect.map((hash) => ShellFile.make({ path, integrity: `sha256-${Base64.encode(hash)}` })))

const htmlAsset = (file: Rolldown.OutputBundle[string] | undefined) =>
  file?.type === "asset" && typeof file.source === "string" ? O.some(file.source) : O.none()

/** Ends the build with a message that names this file's plugin: Rollup's own way for a plugin to fail. */
type Fail = (message: string) => never

type Built = Rolldown.OutputBundle[string]

/** A built file's content, whichever way the bundler holds it. */
const contentOf = (file: Built) => (file.type === "chunk" ? file.code : file.source)

const textOf = (file: Built) => {
  const content = contentOf(file)
  if (typeof content === "string") return content
  return Str.endsWith(".js")(file.fileName) ? new TextDecoder().decode(content) : ""
}

const offlineEntry = (files: ReadonlyArray<Built>) => {
  const page = A.findFirst(files, (file) => file.fileName === "src/build/offline.html")
  const worker = A.findFirst(files, (file) => file.type === "chunk" && file.name === "Shell.main")
  return O.all({ page: O.map(page, textOf), worker: O.map(worker, textOf) })
}

const offlineAssets = ({
  files,
  page,
  worker,
  fail
}: {
  readonly files: ReadonlyArray<Built>
  readonly page: string
  readonly worker: string
  readonly fail: Fail
}) => {
  const paths = shellFiles({
    html: page,
    serviceWorker: worker,
    files: A.map(files, (file) => ({ path: file.fileName, text: textOf(file) }))
  })
  const database = A.findFirst(paths, (path) => Str.startsWith("offline-import/assets/Database.main-")(path))
  if (
    O.isNone(database) ||
    !A.every(["Reader.main-", "Csv.rules-", "Xlsx.rules-", "pglite-", "initdb-"], (prefix) =>
      A.some(paths, (path) => Str.startsWith(`offline-import/assets/${prefix}`)(path))
    ) ||
    !A.every([".woff2", ".css", ".wasm", ".data"], (ext) => A.some(paths, (path) => Str.endsWith(ext)(path)))
  ) {
    return fail(`Incomplete offline page: ${A.join(paths, ", ")}`)
  }
  return { database: database.value, assets: A.filter(files, (file) => A.contains(paths, file.fileName)) }
}

/** The headers of the static files, with the offline page's own: a year in the cache, and one worker that may compile. */
const offlineHeaders = Effect.fnUntraced(function* ({
  database,
  fail
}: {
  readonly database: string
  readonly fail: Fail
}): Effect.fn.Return<string, PlatformError.PlatformError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const headers = yield* fs.readFileString(fileURLToPath(new URL("./public/_headers", import.meta.url)))
  const policy = A.findFirst(Str.split(headers, "\n"), (line) => Str.includes("Content-Security-Policy:")(line))
  if (O.isNone(policy)) return fail("No static page policy.")
  const workerPolicy = Str.replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'")(policy.value)
  return `${headers}
/offline-import/assets/*
  Cache-Control: public, max-age=31536000, immutable

/${database}
  ! Content-Security-Policy
${workerPolicy}
`
})

/**
 * The offline page is a build of its own, run inside the site's: the page, its service worker and its workers.
 * In one build with the site they would share chunks, and the first screen would carry the offline page's modules.
 */
const offlineBuild = ({ mode, settings }: { readonly mode: string; readonly settings: BuildSettings }) =>
  Effect.promise(() =>
    build({
      configFile: false,
      root: fileURLToPath(new URL(".", import.meta.url)),
      mode,
      logLevel: "warn",
      publicDir: false,
      plugins: [usedSourcesOnly("Offline/Offline.main.tsx"), react(), tailwindcss()],
      resolve: { alias: { "@": web } },
      build: {
        write: false,
        assetsInlineLimit: 0,
        // A worker's script must itself be within the service worker's scope on a cold launch.
        assetsDir: "offline-import/assets",
        rolldownOptions: {
          input: ["src/build/offline.html", "src/web/Offline/Shell.main.ts"],
          output: {
            // The service worker's imports are relative to the folder it is registered in.
            entryFileNames: (chunk) =>
              chunk.name === "Shell.main" ? "offline-import/[name]-[hash].js" : "offline-import/assets/[name]-[hash].js"
          }
        }
      },
      worker: { format: "es", plugins: () => [privateWorker(trialMigrations({ mode, settings }))] }
    })
  ).pipe(Effect.map((built) => ("output" in built ? built.output : [])))

const firstScreenProblem = (bundle: Rolldown.OutputBundle) => {
  const online = htmlAsset(bundle["index.html"])
  if (O.isNone(online)) return O.some("The site has no page.")
  const found = offlineOnFirstScreen({
    html: online.value,
    files: A.map(R.values(bundle), (file) => ({
      path: file.fileName,
      imports: file.type === "chunk" ? file.imports : [],
      modules: file.type === "chunk" ? file.moduleIds : []
    }))
  })
  return A.isReadonlyArrayNonEmpty(found)
    ? O.some(`The first screen must not load the offline import: ${A.join(found, ", ")}`)
    : O.none()
}

interface Emitted {
  readonly fileName: string
  readonly source: string | Uint8Array
}

/**
 * Everything the offline page adds to the site. `own` are the files of its folder that the site's build made already:
 * the site's prepare page starts the same database worker, so both builds must name the same files.
 */
const offlineSet = Effect.fnUntraced(function* ({
  mode,
  settings,
  own,
  fail
}: {
  readonly mode: string
  readonly settings: BuildSettings
  readonly own: ReadonlyArray<string>
  readonly fail: Fail
}): Effect.fn.Return<ReadonlyArray<Emitted>, PlatformError.PlatformError | S.SchemaError, FileSystem.FileSystem> {
  const files = yield* offlineBuild({ mode, settings })
  const entry = offlineEntry(files)
  if (O.isNone(entry)) return fail("The offline page or its service worker was not built.")
  const { page, worker } = entry.value
  const { assets, database } = offlineAssets({ files, page, worker, fail })
  const other = A.findFirst(own, (path) => !A.some(assets, (file) => file.fileName === path))
  if (O.isSome(other)) return fail(`The site and the offline page built different files: ${other.value}`)
  const headers = yield* offlineHeaders({ database, fail })
  const first = yield* listed({ path: "/offline-import/", source: page })
  const rest = yield* Effect.forEach(assets, (file) => listed({ path: `/${file.fileName}`, source: contentOf(file) }), {
    concurrency: 1
  })
  const kept = A.prepend(rest, first)
  const version = yield* digest(A.join([worker, headers, ...A.map(kept, (file) => file.integrity)], "\n"))
  const name = `offline-import/shell-${Hex.encode(version)}.js`
  const list = yield* ShellFiles.FromJson.encodeEffect(ShellFiles.make({ worker: `/${name}`, files: kept }))
  const answered = A.map(assets, (file) => `"/${file.fileName}":true`)
  return [
    ...A.map(
      A.filter(assets, (file) => !A.contains(own, file.fileName)),
      (file) => ({ fileName: file.fileName, source: contentOf(file) })
    ),
    { fileName: "_headers", source: headers },
    { fileName: "offline-import/index.html", source: page },
    { fileName: name, source: `const offlinePaths = {${A.join(answered, ",")}};\n${worker}` },
    { fileName: ShellFiles.path, source: list }
  ]
})

// Vite emits worker chunks as assets. Inspect the final HTML and filenames after its HTML plugin finishes.
const offlineShell = ({ mode, settings }: { readonly mode: string; readonly settings: BuildSettings }): Plugin => ({
  name: "inventory:offline-shell",
  apply: "build",
  applyToEnvironment: (environment) => environment.name === "client",
  enforce: "post",
  buildStart() {
    if (settings.migrations !== undefined && !trialMigrations({ mode, settings }))
      this.error("INVENTORY_OFFLINE_MIGRATIONS is only for the offline journeys' build. Unset it and build again.")
  },
  generateBundle: {
    order: "post",
    handler(_options, bundle) {
      const fail = (message: string) => this.error(message)
      const problem = firstScreenProblem(bundle)
      if (O.isSome(problem)) return fail(problem.value)
      const own = A.filter(
        A.map(R.values(bundle), (file) => file.fileName),
        Str.startsWith("offline-import/")
      )
      return Effect.runPromise(
        offlineSet({ mode, settings, own, fail }).pipe(
          Effect.map(A.forEach((file) => this.emitFile({ type: "asset", ...file }))),
          Effect.provide(NodeServices.layer)
        )
      )
    }
  }
})

/**
 * Whether the private database gets the disposable migrations of the upgrade journey. They would change the work people
 * keep, so only the journeys' own build mode takes the setting.
 */
const trialMigrations = ({ mode, settings }: { readonly mode: string; readonly settings: BuildSettings }): boolean =>
  mode === "offline-rehearsal" && settings.migrations === "trial"

// Check the modules actually emitted by the worker build, after resolution and tree shaking.
const privateWorker = (trial: boolean): Plugin => {
  const database = MutableRef.make(false)
  return {
    name: "inventory:private-worker",
    enforce: "pre",
    // Vite makes the plugin anew for each worker, so what `options` finds holds for this one alone.
    options({ input }) {
      MutableRef.set(database, P.isString(input) && Str.endsWith("/catalog/local/src/Database.main.ts")(input))
    },
    // Every build puts this worker and its files in the offline page's folder, whichever page starts it.
    outputOptions(options) {
      if (!MutableRef.get(database)) return null
      const name = "offline-import/assets/[name]-[hash]"
      return { ...options, entryFileNames: `${name}.js`, chunkFileNames: `${name}.js`, assetFileNames: `${name}.[ext]` }
    },
    resolveId(source, importer) {
      if (
        trial &&
        source === "./internal/migrations.ts" &&
        O.exists(O.fromUndefinedOr(importer), Str.endsWith("/catalog/local/src/Database.main.ts"))
      )
        return fileURLToPath(new URL("../../packages/catalog/local/test/BrowserUpgrade.ts", import.meta.url))
      return undefined
    },
    generateBundle(_options, bundle) {
      const ids = A.flatMap(R.values(bundle), (file) => (file.type === "chunk" ? file.moduleIds : []))
      if (!A.some(ids, Str.endsWith("/catalog/local/src/Database.main.ts"))) return
      const forbidden = A.findFirst(ids, (id) =>
        /(?:^node:|\/packages\/[^/]+\/host\/|\/drivers\/d1\/|\/drizzle-kit\/|\/drizzle-orm\/(?:node-postgres\/|(?:[\w-]+\/)?migrator\.(?:[cm]?js|ts)$)|\/@effect\/sql-d1\/)/.test(
          id
        )
      )
      if (O.isSome(forbidden)) return this.error("Cannot load this module in the private worker: " + forbidden.value)
      for (const dependency of [
        "/@electric-sql/pglite/",
        "/@effect/sql-pglite/",
        "/drizzle-orm/effect-pglite/",
        "/drivers/pglite/src/Database.service.ts"
      ]) {
        if (!A.some(ids, Str.includes(dependency))) return this.error("Private worker is missing " + dependency)
      }
      if (trial !== A.some(ids, Str.endsWith("/catalog/local/test/BrowserUpgrade.ts")))
        return this.error("Only the disposable journey can include migration fixtures.")
      this.info("Verified the private database worker and its browser dependencies.")
    }
  }
}

const usedSourcesOnly = (entry: string): Plugin => ({
  name: "inventory:used-sources",
  apply: "build",
  enforce: "pre",
  transform(code, id) {
    if (!Str.endsWith("/src/web/index.css")(id)) return undefined
    // A stylesheet with nowhere to put the list stops the build: Rollup's own way for a plugin to fail, which names the
    // plugin and the file.
    if (!Str.includes('@source "./";')(code)) return this.error('index.css must name its sources with @source "./";')
    // Vite awaits the transform. A SourcesUnreachable failure rejects it and stops the build.
    // decision: 2026-11-29-commands-only-vite-config-is-a-promise-entry-point
    return Effect.runPromise(
      ReachableSources.pipe(
        Effect.flatMap((walk) =>
          walk.reachable(
            Walk.make({
              entry: `${web}/${entry}`,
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
        Effect.catchTag("SourcesUnreachable", (unreachable) => Effect.sync(() => this.error(unreachable.message))),
        Effect.provide(walkOnDisk)
      )
    )
  }
})

/** The dev server's HTTPS options, when the certificate and its key are both set. */
const httpsOptions = (settings: BuildSettings): { readonly https?: { readonly cert: string; readonly key: string } } =>
  settings.httpsCertificate !== undefined && settings.httpsKey !== undefined
    ? { https: { cert: settings.httpsCertificate, key: settings.httpsKey } }
    : {}

/** The preview server's proxy, when the preview forwards to a deployed origin. */
const previewProxy = (settings: BuildSettings): Pick<NonNullable<UserConfig["preview"]>, "proxy"> =>
  settings.previewOrigin === undefined ? {} : { proxy: { "/": { target: settings.previewOrigin, ws: true } } }

/**
 * The Cloudflare plugin that runs the Worker, unless Alchemy injects its own or the preview forwards elsewhere.
 * The Worker is the app's Cloudflare config, typed by the app's own `Env`, so the plugin writes no types. Its local
 * database is the one `bun run db migrate` writes, in the folder `wrangler d1` keeps it.
 */
const workerPlugins = ({
  settings,
  local
}: {
  readonly settings: BuildSettings
  readonly local: ReadonlyArray<string>
}): ReadonlyArray<PluginOption> =>
  settings.servedByAlchemy || settings.previewOrigin !== undefined
    ? []
    : [
        cloudflare({
          types: { generate: false },
          config: withLocalSettings(local),
          persistState: { path: settings.localState ?? ".wrangler/state" }
        })
      ]

/**
 * How the browser's first load is cut into files: React, Effect and the UI SDK each get a chunk of their own, the other
 * libraries share one, and the app's own code that the page loads before anything else is one more. A deploy changes
 * the app's code far more often than a library, so a person who comes back after one keeps the four library files and
 * fetches only the app's.
 *
 * Each group takes only modules on the first load (`$initial`): one that only a lazy screen imports stays in that
 * screen's chunk. Without the last group, the modules the first load shares with lazy screens became files of their own:
 * 41 on the first load, 31 kB more brotli.
 *
 * The API's contract and the catalog's domain are not on the first load: the browser's runtime (`appRuntime`) asks for
 * its clients as it is built, so they arrive while the first screen is drawn.
 *
 * The warning limit is the budget for every chunk of the browser's build, set just above the largest: the runtime's
 * clients at 407 kB, then Effect's at 390 kB on the first load, where the app's own is 332 kB. A chunk that grows past
 * the limit warns on every build.
 */
const firstLoad = {
  // decision: 2026-12-16-the-runtime-s-clients-load-after-the-first-paint
  chunkSizeWarningLimit: 450,
  rolldownOptions: {
    output: {
      codeSplitting: {
        groups: [
          {
            name: "react",
            test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
            tags: ["$initial"],
            priority: 5
          },
          { name: "effect", test: /node_modules[\\/]effect[\\/]/, tags: ["$initial"], priority: 4 },
          { name: "ui-sdk", test: /node_modules[\\/]@ui-sdk[\\/]/, tags: ["$initial"], priority: 3 },
          { name: "vendor", test: /node_modules[\\/]/, tags: ["$initial"], priority: 2 },
          { name: "app", tags: ["$initial"], priority: 1 }
        ]
      }
    }
  }
} satisfies NonNullable<UserConfig["build"]>

/** The configuration for one run of Vite, given the names `.dev.vars` sets. */
const configFor = ({ mode, local }: { readonly mode: string; readonly local: ReadonlyArray<string> }): UserConfig => {
  const settings = buildSettings(mode)
  const trial = trialMigrations({ mode, settings })
  return {
    plugins: [
      ...bundleReport(settings),
      usedSourcesOnly("web.main.tsx"),
      offlineShell({ mode, settings }),
      separateWebsiteRuntime(),
      compressPreview(settings),
      react(),
      tailwindcss(),
      ...workerPlugins({ settings, local })
    ],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src/web", import.meta.url)) }
    },
    // `cors: false`: Vite's dev and preview servers otherwise answer any localhost origin with
    // Access-Control-Allow-Origin, so another app on this machine could read this API's answers. The Worker grants no
    // origin access, and neither do the servers in front of it.
    server: { port: 5173, strictPort: false, cors: false, ...httpsOptions(settings) },
    preview: { cors: false, ...previewProxy(settings) },
    // The file reader's worker is reached only through `new URL(..., import.meta.url)`, which Vite's scan of the page
    // does not follow, so its modules were found on the first file, optimised and the page reloaded: the first file
    // on a cold dev server stopped before it was saved. The worker is a scan entry beside the page, so whatever it
    // imports is ready at start. A list of its modules written here went stale when the readers took two more.
    optimizeDeps: { entries: ["index.html", "../../packages/catalog/web/src/Reading/Reader.main.ts"] },
    // Keep every asset a file. Vite would otherwise inline small font subsets as data: URIs,
    // which the content security policy (font-src 'self') rightly blocks.
    build: { assetsInlineLimit: 0 },
    environments: { client: { build: firstLoad } },
    // The file reader's worker is an ES module, so it loads the CSV reader or the workbook reader as a chunk of its own, only
    // the one a file needs.
    worker: {
      format: "es",
      plugins: () => [privateWorker(trial)]
    }
  }
}

// Vite takes a configuration it waits for: the `.dev.vars` names are read first, then the configuration is built.
export default defineConfig(({ command, mode }) =>
  Effect.runPromise(
    localSettingNames({ command, mode }).pipe(
      Effect.map((local) => configFor({ mode, local })),
      Effect.provide(NodeServices.layer)
    )
  )
)
