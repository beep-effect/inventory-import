/**
 * The files of a new package, by its family (goals/create-package, step 2): what its siblings hold and nothing else.
 * Every package has its licence, its `package.json`, its two TypeScript projects, its vitest config, its identity
 * composer (`src/internal/identity.ts`) and one test that its identity composes, in `test/<Module>/` of its first
 * module where it has module folders (`laws module-folders`) and in `test/` otherwise; a package with module folders
 * also has its first module's data file, `src/<Module>/<Module>.data.ts` (decision of 2026-11-30, "a new module's
 * first file is its data file"), so the module it lists holds a file; a package with screens also has
 * `components.json` and `.oxlintrc.json`, a package that runs in the browser with no screens (the foundation kind
 * `browser`) `.oxlintrc.json` and a TypeScript project with the DOM and no Node types, and a domain the multi-project vitest config and its `turbo.json`. The
 * `package.json` is a value (`manifestOf`), encoded through its schema by the task. A test holds each family's files
 * and manifest keys equal to a sibling's (`test/CreatePackageParity.test.ts`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import {
  beepOf,
  composerOf,
  depthOf,
  folderOf,
  identifierRootOf,
  moduleDataPathOf,
  moduleOf,
  packageNameOf,
  pascal,
  pathFrom,
  runsOf
} from "./CreatePackage.rules.ts"
import type { PackageRuns } from "./CreatePackage.schema.ts"
import { PackageJson, PackageTarget } from "./CreatePackage.schema.ts"

/** A file of a new package: its path inside the package's folder, and its text. */
export interface PackageFile {
  readonly path: string
  readonly text: string
}

const lines = (all: ReadonlyArray<string>): string => `${A.join(all, "\n")}\n`

/** Whether a package is a context's domain, which gets the multi-project vitest config and a `turbo.json`. */
const isDomain: (target: PackageTarget) => boolean = PackageTarget.match({
  context: ({ layer }) => layer === "domain",
  drivers: () => false,
  foundation: () => false,
  tooling: () => false,
  "ui-system": () => false
})

/** The path from a package's folder up to the root: `../../..` for `packages/pricing/domain`. */
const upFrom = (folder: string): string => A.join(A.replicate("..", depthOf(folder)), "/")

const license = lines([
  "MIT License",
  "",
  "Copyright (c) 2026 Benjamin Oppold",
  "",
  "Permission is hereby granted, free of charge, to any person obtaining a copy",
  'of this software and associated documentation files (the "Software"), to deal',
  "in the Software without restriction, including without limitation the rights",
  "to use, copy, modify, merge, publish, distribute, sublicense, and/or sell",
  "copies of the Software, and to permit persons to whom the Software is",
  "furnished to do so, subject to the following conditions:",
  "",
  "The above copyright notice and this permission notice shall be included in all",
  "copies or substantial portions of the Software.",
  "",
  'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR',
  "IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,",
  "FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE",
  "AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER",
  "LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,",
  "OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE",
  "SOFTWARE."
])

/**
 * What a package is, in the words a description and a header start from.
 *
 * @category rules
 */
export const wordsOf: (target: PackageTarget) => string = PackageTarget.match({
  context: ({ context, layer }) => `the ${context} context's ${layer}`,
  drivers: ({ name }) => `the ${name} driver`,
  foundation: ({ name, kind }) => `the ${name} library (${kind})`,
  tooling: ({ name }) => `the ${name} tool`,
  "ui-system": ({ name, layer }) => `the ${name} package of the design system (${layer})`
})

const catalog = (names: ReadonlyArray<string>): Readonly<Record<string, string>> =>
  R.fromEntries(A.map(names, (name) => [name, "catalog:"] as const))

/**
 * A new package's `package.json`: the `beep` block of its family, only `./package.json` exported, the scripts
 * `config-sync` derives for what it holds, the identity kit by `workspace:*` and everything else by `catalog:`.
 *
 * @category rules
 */
export const manifestOf = (input: {
  readonly target: PackageTarget
  readonly description: O.Option<string>
}): PackageJson => {
  const folder = folderOf(input.target)
  const screens = runsOf(input.target) === "screens"
  const lint = screens
    ? `oxlint --quiet src test; lint=$?; oxlint --disable-nested-config --deny-warnings -c ${upFrom(folder)}/.oxlintrc.shadcn.jsonc src && exit $lint`
    : "oxlint --quiet src test"
  return PackageJson.make({
    name: packageNameOf(input.target),
    version: "0.0.0",
    private: true,
    description: O.match(input.description, {
      onNone: () => `${wordsOf(input.target)}: what it holds is said here once it holds something`,
      onSome: (description) => description
    }),
    license: "MIT",
    type: "module",
    sideEffects: [],
    exports: { "./package.json": "./package.json" },
    scripts: {
      check: "tsrs -p tsconfig.json && tsrs -p tsconfig.test.json",
      lint,
      test: isDomain(input.target) ? "vitest run --project fast" : "vitest run"
    },
    dependencies: { "@beep/identity": "workspace:*", effect: "catalog:" },
    devDependencies: catalog(
      screens
        ? [
            "@effect/vitest",
            "@types/node",
            "@types/react",
            "@types/react-dom",
            "oxlint",
            "tsrs",
            "typescript",
            "vitest"
          ]
        : ["@effect/vitest", "@types/node", "vitest"]
    ),
    peerDependencies: screens ? O.some(catalog(["react", "react-dom"])) : O.none(),
    beep: beepOf(input.target)
  })
}

/**
 * The two TypeScript projects of a browser package with no screens: the DOM's types and no Node's in its source, so
 * the source cannot reach a Node global, and Node's in its tests. The client's own, without `jsx`: such a package holds
 * no `.tsx`.
 */
const browserTsconfig = (input: { readonly up: string; readonly test: boolean }): PackageFile => ({
  path: input.test ? "tsconfig.test.json" : "tsconfig.json",
  text: lines([
    "{",
    `  "extends": "${input.up}/tsconfig.base.json",`,
    input.test ? '  "include": ["src", "test"],' : '  "include": ["src"],',
    '  "compilerOptions": {',
    '    "lib": ["ESNext", "DOM"],',
    '    "module": "esnext",',
    '    "moduleResolution": "bundler",',
    input.test ? '    "types": ["node"]' : '    "types": []',
    "  }",
    "}"
  ])
})

const tsconfigs = (input: { readonly up: string; readonly runs: PackageRuns }): ReadonlyArray<PackageFile> =>
  input.runs === "browser"
    ? [browserTsconfig({ up: input.up, test: false }), browserTsconfig({ up: input.up, test: true })]
    : input.runs === "screens"
      ? [
          {
            path: "tsconfig.json",
            text: lines([
              "{",
              `  "extends": "${input.up}/tsconfig.base.json",`,
              `  "$schema": "${input.up}/node_modules/@effect/tsgo/schema.json",`,
              '  "compilerOptions": {',
              '    "lib": ["ESNext", "DOM"],',
              '    "module": "esnext",',
              '    "moduleResolution": "bundler",',
              '    "types": ["vite/client"],',
              '    "jsx": "react-jsx"',
              "  },",
              '  "include": ["src"]',
              "}"
            ])
          },
          {
            path: "tsconfig.test.json",
            text: lines([
              "{",
              '  "extends": "./tsconfig.json",',
              '  "compilerOptions": { "types": ["vite/client", "node"] },',
              '  "include": ["src", "test"]',
              "}"
            ])
          }
        ]
      : [
          {
            path: "tsconfig.json",
            text: lines([
              "{",
              `  "extends": "${input.up}/tsconfig.base.json",`,
              '  "include": ["src"],',
              '  "compilerOptions": { "types": ["node"] }',
              "}"
            ])
          },
          {
            path: "tsconfig.test.json",
            text: lines([
              "{",
              `  "extends": "${input.up}/tsconfig.base.json",`,
              '  "include": ["src", "test"],',
              '  "compilerOptions": { "types": ["node"] }',
              "}"
            ])
          }
        ]

const vitestConfig = (input: { readonly up: string; readonly domain: boolean }): PackageFile => ({
  path: "vitest.config.ts",
  text: input.domain
    ? lines([
        'import { configDefaults, defineConfig } from "vitest/config"',
        "",
        `import { limits } from "${input.up}/vitest.shared.ts"`,
        "",
        '// Three projects, as a model\'s package has them. "fast" is what `test` runs. "prove" holds the files named',
        '// `*.prove.test.ts`, the proofs of the model\'s rules, and "verify" the files named `*.verify.test.ts`, the search',
        "// of the whole model under Verify; the package gets its `prove` and `verify` scripts with its first proof, and",
        "// turbo runs neither before (turbo.json says what each reads).",
        'const prove = ["test/**/*.prove.test.ts"]',
        'const verify = ["test/**/*.verify.test.ts"]',
        "",
        "// Each project keeps its own module cache: turbo starts the fast tests, the proofs and the search side by side, and",
        `// each would empty another's folder (${input.up}/vitest.shared.ts says why).`,
        "const cache = (name: string) => ({ fsModuleCachePath: `node_modules/.vitest-cache/${name}` })",
        "",
        "export default defineConfig({",
        "  test: {",
        "    ...limits,",
        '    fsModuleCachePath: "node_modules/.vitest-cache",',
        "    projects: [",
        "      {",
        "        extends: true,",
        "        test: {",
        '          name: "fast",',
        '          include: ["test/**/*.test.ts"],',
        "          exclude: [...configDefaults.exclude, ...prove, ...verify],",
        '          ...cache("fast")',
        "        }",
        "      },",
        '      { extends: true, test: { name: "prove", include: prove, ...cache("prove") } },',
        '      { extends: true, test: { name: "verify", include: verify, ...cache("verify") } }',
        "    ]",
        "  }",
        "})"
      ])
    : lines([
        'import { defineConfig } from "vitest/config"',
        "",
        `import { limits } from "${input.up}/vitest.shared.ts"`,
        "",
        'export default defineConfig({ test: { include: ["test/**/*.test.ts"], ...limits } })'
      ])
})

const turboJson = (up: string): PackageFile => ({
  path: "turbo.json",
  text: lines([
    "{",
    `  "$schema": "${up}/node_modules/turbo/schema.json",`,
    '  "extends": ["//"],',
    '  "tasks": {',
    "    // The proofs of the model's rules (`*.prove.test.ts`). A proof reads the model's own blocks, named by their",
    "    // endings, how the code is compiled and the pinned library. `bun run beep laws model-inputs` walks the relative",
    "    // imports of every aggregate and decision, and fails on a file no input here reads. Turbo runs it once the",
    "    // package has a `prove` script, with its first proof.",
    '    "prove": {',
    '      "dependsOn": ["//#patches:installed"],',
    '      "inputs": [',
    '        "package.json",',
    '        "turbo.json",',
    '        "tsconfig.json",',
    '        "vitest.config.ts",',
    '        "src/**/*.aggregate.ts",',
    '        "src/**/*.decision.ts",',
    '        "src/**/*.{command,event,state,transition,union,rejection}.ts",',
    '        "src/**/*.{context,middleware,schema,value,id}.ts",',
    '        "test/**/*.prove.test.ts",',
    '        "$TURBO_ROOT$/tsconfig.base.json",',
    '        "$TURBO_ROOT$/vendor/alchemy/*.tgz",',
    '        "$TURBO_ROOT$/vitest.shared.ts"',
    "      ],",
    '      "outputs": []',
    "    },",
    "    // The search of the whole model under Verify (`*.verify.test.ts`): the same blocks, the model that joins them and",
    "    // every block it can import, its own test and the lock file that keeps the rules as written. Turbo runs it once",
    "    // the package has a `verify` script.",
    '    "verify": {',
    '      "env": ["CI", "UPDATE_VERIFY_LOCK"],',
    '      "dependsOn": ["//#patches:installed"],',
    '      "inputs": [',
    '        "package.json",',
    '        "turbo.json",',
    '        "tsconfig.json",',
    '        "vitest.config.ts",',
    '        "src/**/*.aggregate.ts",',
    '        "src/**/*.decision.ts",',
    '        "src/**/*.{command,event,state,transition,union,rejection}.ts",',
    '        "src/**/*.model.ts",',
    '        "src/**/*.{view,query,projection,stream,policy,saga,external,api,middleware,context,rewrite,compaction,schema,value,id}.ts",',
    '        "test/**/*.verify.test.ts",',
    '        "test/**/*.lock.json",',
    '        "$TURBO_ROOT$/tsconfig.base.json",',
    '        "$TURBO_ROOT$/vendor/alchemy/*.tgz",',
    '        "$TURBO_ROOT$/vitest.shared.ts"',
    "      ],",
    '      "outputs": []',
    "    }",
    "  }",
    "}"
  ])
})

/** The lint of a package that runs in the browser with no screens: the client's own `.oxlintrc.json`. */
const browserLint = (up: string): PackageFile => ({
  path: ".oxlintrc.json",
  text: lines([
    "{",
    "  // The lint of a package that runs in the browser: the shared rules for code that runs in the browser, and the",
    "  // atoms rule.",
    `  "$schema": "${up}/node_modules/@effect/tsgo/oxlint-schema.json",`,
    `  "extends": ["${up}/.oxlintrc.web.jsonc", "${up}/.oxlintrc.atoms.jsonc"],`,
    '  "ignorePatterns": ["dist/**"]',
    "}"
  ])
})

const screenFiles = (input: { readonly folder: string; readonly up: string }): ReadonlyArray<PackageFile> => [
  {
    path: "components.json",
    text: lines([
      "{",
      '  "$schema": "https://ui.shadcn.com/schema.json",',
      '  "style": "new-york",',
      '  "rsc": false,',
      '  "tsx": true,',
      '  "tailwind": {',
      '    "config": "",',
      `    "css": "${pathFrom(input.folder)("packages/foundation/ui-system/ui/src/theme.css")}",`,
      '    "baseColor": "neutral",',
      '    "cssVariables": true,',
      '    "prefix": ""',
      "  },",
      '  "iconLibrary": "lucide",',
      '  "aliases": {',
      '    "components": "@inventory/ui/components",',
      '    "utils": "cn",',
      '    "ui": "@inventory/ui/components",',
      '    "lib": "@inventory/ui/lib",',
      '    "hooks": "@inventory/ui/hooks"',
      "  },",
      '  "registries": {',
      '    "@diceui": "https://diceui.com/r/{style}/{name}.json",',
      '    "@tablecn": "https://www.tablecn.com/r/radix-vega/{name}.json"',
      "  }",
      "}"
    ])
  },
  {
    path: ".oxlintrc.json",
    text: lines([
      "{",
      "  // The lint of a package with screens: the shared rules for code with screens, and the atoms rule (goals/atoms).",
      `  "$schema": "${input.up}/node_modules/@effect/tsgo/oxlint-schema.json",`,
      `  "extends": ["${input.up}/.oxlintrc.web.jsonc", "${input.up}/.oxlintrc.atoms.jsonc"],`,
      '  "ignorePatterns": ["dist/**"]',
      "}"
    ])
  }
]

/** The identity composer's one line, as `@beep/identity` composes the package's path. */
const composeLine: (target: PackageTarget) => string = PackageTarget.match({
  context: ({ context, layer }) =>
    `Id.make("inventory").$InventoryId.compose("${context}").$${pascal(context)}Id.compose("${layer}").$${pascal(layer)}Id`,
  drivers: ({ name }) => `$I.compose("${name}").$${pascal(name)}Id`,
  foundation: ({ name }) => `$I.compose("${name}").$${pascal(name)}Id`,
  tooling: ({ name }) => `$I.compose("${name}").$${pascal(name)}Id`,
  "ui-system": ({ name }) => `Id.make("inventory").$InventoryId.compose("${name}").$${pascal(name)}Id`
})

const isProduct: (target: PackageTarget) => boolean = PackageTarget.match({
  context: () => true,
  drivers: () => false,
  foundation: () => false,
  tooling: () => false,
  "ui-system": () => true
})

const identity = (target: PackageTarget): PackageFile => {
  const product = isProduct(target)
  return {
    path: "src/internal/identity.ts",
    text: lines([
      "/**",
      product
        ? ` * The identity composer of ${wordsOf(target)}. The vendored \`@beep/identity\` makes every root under \`@beep\`, so`
        : ` * The identity composer of ${wordsOf(target)}, composed from the root of \`@beep/identity/packages\`, which has`,
      product
        ? ` * the identifiers read \`${identifierRootOf(target)}/...\` (decision "kernel identity").`
        : ` * no entry for it, so the identifiers read \`${identifierRootOf(target)}/...\`, as they would from one.`,
      " *",
      " * @packageDocumentation",
      " */",
      "",
      product ? 'import * as Id from "@beep/identity/Id"' : 'import { $I } from "@beep/identity/packages"',
      "",
      `/** Identity composer for \`${packageNameOf(target)}\`. */`,
      `export const ${composerOf(target)} = ${composeLine(target)}`
    ])
  }
}

/**
 * A module's name as a string literal of TypeScript: a name `--module` accepts holds no line break, so only `\` and
 * `"` are escaped.
 */
const literal = (text: string): string => `"${Str.replace(/([\\"])/g, "\\$1")(text)}"`

/**
 * The first module's data file, `src/<Module>/<Module>.data.ts`, for a package with module folders (decision of
 * 2026-11-30, "a new module's first file is its data file"): the module's folder must hold a file for `laws
 * module-folders` to pass, and a table of constants is a kind both the web and the review layer hold and invents no
 * UI. Its one constant is the module's name, under a name that is an identifier whatever the module is called.
 */
const moduleData = (target: PackageTarget): ReadonlyArray<PackageFile> =>
  O.match(moduleOf(target), {
    onNone: A.empty,
    onSome: (module) => [
      {
        path: moduleDataPathOf(module),
        text: lines([
          "/**",
          ` * The ${module} module of ${wordsOf(target)}.`,
          " *",
          " * What the person sees there is built in this folder: its first screen or component beside this file, and its",
          ` * tests in \`test/${module}/\`.`,
          " *",
          " * @packageDocumentation",
          " */",
          "",
          "/** The module's name, as the package's `beep.modules` lists it and its folder is named. */",
          `export const moduleName = ${literal(module)}`
        ])
      }
    ]
  })

/**
 * The package's first test, `test/<Module>/Identity.test.ts` in its first module's folder where it has module folders
 * (every test of such a package sits in one), `test/Identity.test.ts` otherwise; its import climbs from where it sits.
 * Where there is a module, the test also reads its data file's constant, so the file is reached from a test and
 * fallow's audit does not count it as dead code.
 */
const smokeTest = (target: PackageTarget): PackageFile => {
  const module = moduleOf(target)
  const identityImport = `import { ${composerOf(target)} } from "${O.isSome(module) ? "../../" : "../"}src/internal/identity.ts"`
  // The imports in the order the formatter sorts them, by the path they name.
  const imports = O.match(module, {
    onNone: () => [identityImport],
    onSome: (name) => {
      const from = literal(`../../${moduleDataPathOf(name)}`)
      const dataImport = `import { moduleName } from ${from}`
      return Order.String(from, `"../../src/internal/identity.ts"`) < 0
        ? [dataImport, identityImport]
        : [identityImport, dataImport]
    }
  })
  return {
    path: O.match(module, { onNone: () => "test/Identity.test.ts", onSome: (name) => `test/${name}/Identity.test.ts` }),
    text: lines([
      "/**",
      ...(O.isSome(module)
        ? [
            ` * \`${packageNameOf(target)}\` resolves, its identity composes and its first module's data file names the`,
            " * module: the package's first test."
          ]
        : [
            ` * \`${packageNameOf(target)}\` resolves and its identity composes: the package's first test, from before it held`,
            " * code of its own."
          ]),
      " *",
      " * @packageDocumentation",
      " */",
      "",
      'import { describe, expect, it } from "@effect/vitest"',
      "",
      ...imports,
      "",
      `describe("${packageNameOf(target)}", () => {`,
      '  it("composes its identifiers under its own path", () => {',
      `    expect(${composerOf(target)}.make("Smoke")).toBe("${identifierRootOf(target)}/Smoke")`,
      "  })",
      ...O.match(module, {
        onNone: A.empty<string>,
        onSome: (name) => [
          "",
          '  it("names its first module as its folder is named", () => {',
          `    expect(moduleName).toBe(${literal(name)})`,
          "  })"
        ]
      }),
      "})"
    ])
  }
}

/**
 * The files of a new package other than its `package.json`, each by its path inside the package's folder, in the
 * order they are written.
 *
 * @category rules
 */
export const filesOf = (target: PackageTarget): ReadonlyArray<PackageFile> => {
  const folder = folderOf(target)
  const up = upFrom(folder)
  const runs = runsOf(target)
  const domain = isDomain(target)
  return A.flatten<ReadonlyArray<ReadonlyArray<PackageFile>>>([
    [{ path: "LICENSE", text: license }],
    tsconfigs({ up, runs }),
    [vitestConfig({ up, domain })],
    domain ? [turboJson(up)] : [],
    runs === "screens" ? screenFiles({ folder, up }) : [],
    runs === "browser" ? [browserLint(up)] : [],
    [identity(target)],
    moduleData(target),
    [smokeTest(target)]
  ])
}
