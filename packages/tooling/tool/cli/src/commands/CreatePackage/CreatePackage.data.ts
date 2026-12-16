/**
 * Builds the files for a new workspace package from its family and runtime. All packages get a licence, manifest,
 * TypeScript projects, Vitest configuration, an identity composer and a smoke test.
 *
 * **Details**
 *
 * Screen packages get lint configuration. Browser libraries get DOM types in production and Node
 * types in tests. Domain packages get separate fast, proof and verification test projects and their Turbo inputs.
 * Packages organized by module start with a data file and an identity test in the first module.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { License, PrivateVersion, WorkspaceRepository, WorkspaceType } from "../../Repo.schema.ts"
import { docPackageScripts } from "../../Turbo.schema.ts"
import { examplesWriteScript } from "../Docs/Examples.task.ts"
import { encodedWriteTask } from "../Laws/Encoded.check.ts"
import { beepOf, depthOf, hasScreens, moduleDataPathOf, moduleOf, runsOf } from "./CreatePackage.rules.ts"
import { PackageJson, PackageRuns, PackageTarget } from "./CreatePackage.schema.ts"

/**
 * A file of a new package: its path inside the package's folder, and its text.
 *
 * @category models
 */
export interface PackageFile {
  readonly path: string
  readonly text: string
}

const lines = (all: ReadonlyArray<string>): string => `${A.join(all, "\n")}\n`

/** Builds one parent traversal per package folder segment to reach the workspace root. */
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

const catalog = (names: ReadonlyArray<string>): R.ReadonlyRecord<string, string> =>
  R.fromIterableWith(names, (name) => [name, "catalog:"])

/**
 * A new package’s manifest exports only itself. It includes its family’s metadata, the scripts
 * `config-sync` derives for what it holds, the identity kit by `workspace:*` and everything else by `catalog:`.
 *
 * @category constructors
 */
export const manifestOf = (input: { readonly target: PackageTarget; readonly description: string }): PackageJson => {
  const folder = PackageTarget.folderOf(input.target)
  const screens = hasScreens(input.target)
  const lint = screens
    ? `oxlint --quiet src test; lint=$?; oxlint --disable-nested-config --deny-warnings -c ${upFrom(folder)}/.oxlintrc.shadcn.jsonc src && exit $lint`
    : "oxlint --quiet src test"
  return PackageJson.make({
    name: PackageTarget.packageNameOf(input.target),
    version: PrivateVersion,
    private: true,
    description: input.description,
    license: License,
    repository: WorkspaceRepository.forDirectory(folder),
    type: WorkspaceType,
    sideEffects: [],
    exports: { "./package.json": "./package.json" },
    scripts: {
      // A package that runs on Node holds its source and its tests in one program with the same options (config-sync's
      // `coveredBy`); a browser or screens package's source has other types than its tests, so it keeps two.
      check:
        runsOf(input.target) === "Node"
          ? "tsrs -p tsconfig.test.json"
          : "tsrs -p tsconfig.json && tsrs -p tsconfig.test.json",
      ...docPackageScripts,
      [encodedWriteTask[0]]: encodedWriteTask[1],
      "examples:write": examplesWriteScript,
      lint,
      test: PackageTarget.isDomain(input.target) ? "vitest run --project fast" : "vitest run"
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
  PackageRuns.match(input.runs, {
    Browser: () => [browserTsconfig({ up: input.up, test: false }), browserTsconfig({ up: input.up, test: true })],
    Screens: () => [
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
    ],
    Node: () => [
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
  })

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
        "// Separate caches keep concurrent test, proof and search runs from clearing each other's modules.",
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
    '      "dependsOn": ["@inventory/patches#patches:installed"],',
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
    '      "dependsOn": ["@inventory/patches#patches:installed"],',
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

/** The lint of a package with screens: its own `.oxlintrc.json`. */
const screenLint = (up: string): PackageFile => ({
  path: ".oxlintrc.json",
  text: lines([
    "{",
    "  // The lint of a package with screens: the shared rules for code with screens, and the atoms rule (goals/atoms).",
    `  "$schema": "${up}/node_modules/@effect/tsgo/oxlint-schema.json",`,
    `  "extends": ["${up}/.oxlintrc.web.jsonc", "${up}/.oxlintrc.atoms.jsonc"],`,
    '  "ignorePatterns": ["dist/**"]',
    "}"
  ])
})

const identity = (target: PackageTarget): PackageFile => ({
  path: "src/internal/identity.ts",
  text: lines([
    "/**",
    ` * The names of declarations in \`${PackageTarget.packageNameOf(target)}\`.`,
    " *",
    " * @packageDocumentation",
    " */",
    "",
    'import * as Identity from "@beep/identity/Identity"',
    "",
    "/**",
    ` * Identity composer for \`${PackageTarget.packageNameOf(target)}\`.`,
    " *",
    " * @category constants",
    " */",
    `export const $I = Identity.make("${PackageTarget.packageNameOf(target)}")`
  ])
})

/**
 * A module's name as a string literal of TypeScript: a name `--module` accepts holds no line break, so only `\` and
 * `"` are escaped.
 */
const literal = (text: string): string => `"${Str.replace(/([\\"])/g, "\\$1")(text)}"`

/**
 * Seeds the first module with a constant holding its name. This gives web and review packages a source file
 * without inventing a screen or component.
 *
 * decision: 2026-11-30-a-new-modules-first-file-is-its-data-file
 */
const moduleData = (target: PackageTarget): ReadonlyArray<PackageFile> =>
  O.match(moduleOf(target), {
    onNone: A.empty,
    onSome: (module) => [
      {
        path: moduleDataPathOf(module),
        text: lines([
          "/**",
          ` * The ${module} module of ${PackageTarget.wordsOf(target)}.`,
          " *",
          " * Keep the module's screens and components together, with their tests grouped by module.",
          " *",
          " * @packageDocumentation",
          " */",
          "",
          "/**",
          " * The module name shared by its folder and the package's `beep.modules` list.",
          " *",
          " * @category constants",
          " */",
          `export const moduleName = ${literal(module)}`
        ])
      }
    ]
  })

/**
 * Places the identity test in the first module’s test folder when the package declares modules, or directly
 * in the package’s test folder otherwise. For a module it also checks that the starter constant names that module.
 */
const smokeTest = (target: PackageTarget): PackageFile => {
  const module = moduleOf(target)
  const identityImport = `import { $I } from "${O.isSome(module) ? "../../" : "../"}src/internal/identity.ts"`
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
            ` * \`${PackageTarget.packageNameOf(target)}\` resolves, its identity composes and its first module's data file names the`,
            " * module: the package's first test."
          ]
        : [
            ` * \`${PackageTarget.packageNameOf(target)}\` resolves and its identity composes: the package's first test, from before it held`,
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
      `describe("${PackageTarget.packageNameOf(target)}", () => {`,
      '  it("composes its identifiers under its own path", () => {',
      `    expect($I.id("Smoke")).toBe("${PackageTarget.packageNameOf(target)}/Smoke")`,
      `    expect($I.requestContext("Actor", "CurrentActor")).toBe("${PackageTarget.packageNameOf(target)}/Actor/CurrentActor")`,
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
 * @category constructors
 */
export const filesOf = ({
  target,
  description
}: {
  readonly target: PackageTarget
  readonly description: string
}): ReadonlyArray<PackageFile> => {
  const folder = PackageTarget.folderOf(target)
  const up = upFrom(folder)
  const runs = runsOf(target)
  const domain = PackageTarget.isDomain(target)
  return A.flatten<ReadonlyArray<ReadonlyArray<PackageFile>>>([
    [{ path: "LICENSE", text: license }],
    [
      {
        path: "README.md",
        text: A.join(
          [
            `# ${PackageTarget.packageNameOf(target)}`,
            "",
            description,
            "",
            "## Use",
            "",
            "There is no public API yet. Run `bun run test` here to exercise the package identity.",
            "",
            "## Boundaries",
            "",
            "Only package metadata is exported. Keep imports out of `src/internal`.",
            "",
            "## Verify",
            "",
            "Run `bun run check` here to type-check the source and tests.",
            ...(domain
              ? [
                  "",
                  "Before changing records, [declare the verification cases](" +
                    up +
                    "/docs/standards/new-packages.md#verifying-a-domain) and use the root CLI to enroll `" +
                    folder +
                    "`."
                ]
              : []),
            "",
            "## Related docs",
            "",
            `- [Package conventions](${up}/docs/standards/new-packages.md)`,
            ""
          ],
          "\n"
        )
      }
    ],
    tsconfigs({ up, runs }),
    [vitestConfig({ up, domain })],
    domain ? [turboJson(up)] : [],
    runs === "Screens" ? [screenLint(up)] : [],
    runs === "Browser" ? [browserLint(up)] : [],
    [identity(target)],
    moduleData(target),
    [smokeTest(target)]
  ])
}
