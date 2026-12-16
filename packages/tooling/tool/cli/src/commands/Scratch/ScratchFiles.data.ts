/**
 * The scratchpad's own configuration, kept here: `scratch new` writes a file that is missing, `scratch check` names one
 * that differs, and the slow test of the templates builds its scratchpad from these texts. The diagnostics gate also
 * checks the scratchpad, which has its own lockfile. The CLI writes package.json only when missing because
 * experiments can add their own libraries.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import type { TemplateFile } from "./ScratchTemplates.data.ts"
import { templateFile } from "./ScratchTemplates.data.ts"

const lines = (all: ReadonlyArray<string>): string => `${A.join(all, "\n")}\n`

/**
 * The scratchpad's files, from its folder.
 *
 * @category constants
 */
export const scratchpadFiles: ReadonlyArray<TemplateFile> = [
  templateFile({
    name: "package.json",
    text: lines([
      "{",
      '  "name": "@inventory/scratchpad",',
      '  "version": "0.0.0",',
      '  "private": true,',
      '  "description": "A place to try an idea against the repository\'s own packages, which resolve from the root\'s install. It lists only the libraries an experiment added, installed here with their own lockfile",',
      '  "license": "MIT",',
      '  "type": "module",',
      '  "scripts": {',
      '    "serve": "vite --config vite.config.ts",',
      '    "tests": "vitest run",',
      '    "types": "tsrs -p tsconfig.json"',
      "  },",
      '  "dependencies": {},',
      '  "devDependencies": {}',
      "}"
    ])
  }),
  templateFile({
    name: ".oxlintrc.json",
    text: lines([
      "{",
      '  "$schema": "../node_modules/@effect/tsgo/oxlint-schema.json",',
      '  "extends": ["../.oxlintrc.web.jsonc", "../.oxlintrc.atoms.jsonc"],',
      '  "ignorePatterns": ["**/.state/**", "**/node_modules/**", "**/dist/**"]',
      "}"
    ])
  }),
  templateFile({
    name: "tsconfig.json",
    text: lines([
      "{",
      "  // One project for every experiment: the repository's profile with nothing turned off, so the type-checker and the",
      "  // Effect diagnostics say of an experiment what they would say of a package. Both the configs law and `bun run beep scratch check`",
      "  // read it. An experiment may draw a screen, so the browser's types and JSX are on. The scratchpad's own configuration",
      "  // files are in it too: the experiments' isolation (their port, their cache) rests on them.",
      '  "extends": "../tsconfig.base.json",',
      '  "$schema": "../node_modules/@effect/tsgo/schema.json",',
      '  "compilerOptions": {',
      '    "lib": ["ESNext", "DOM", "DOM.Iterable"],',
      '    "module": "esnext",',
      '    "moduleResolution": "bundler",',
      '    "types": ["node", "vite/client"],',
      '    "jsx": "react-jsx"',
      "  },",
      '  "include": ["**/*.ts", "**/*.tsx", "**/*.mts", "**/*.cts"],',
      '  "exclude": ["**/node_modules", "**/.state", "**/*.bombadil.ts"]',
      "}"
    ])
  }),
  templateFile({
    name: "vitest.config.ts",
    text: lines([
      'import { defineConfig } from "vitest/config"',
      "",
      "// Every experiment's tests, on Node as the repository's tests run. An empty scratchpad passes. The limits are the",
      "// repository's (vitest.shared.ts at the root), written out: the scratchpad keeps its own lockfile and imports",
      "// nothing from the workspaces.",
      "export default defineConfig({",
      "  test: {",
      '    include: ["experiments/*/test/**/*.test.{ts,tsx}"],',
      "    passWithNoTests: true,",
      "    testTimeout: 30_000,",
      "    hookTimeout: 60_000,",
      "    // Its own cache of transformed modules, as every package keeps.",
      '    fsModuleCachePath: "node_modules/.vitest-cache"',
      "  }",
      "})"
    ])
  }),
  templateFile({
    name: "vite.config.ts",
    text: lines([
      'import tailwindcss from "@tailwindcss/vite"',
      'import react from "@vitejs/plugin-react"',
      'import { defineConfig } from "vite"',
      "",
      "// Serves one experiment's page: `bun run beep scratch serve experiments/<name>`. Its cache is that experiment's own, in its",
      "// ignored `.state` folder (a relative `cacheDir` is read from the folder served). Its port is the first free one from",
      "// 5273 upward, so two experiments can be served at once, and never the app's 5173. The app's build never reads this",
      "// file or an experiment.",
      "export default defineConfig({",
      "  plugins: [react(), tailwindcss()],",
      '  cacheDir: ".state/vite",',
      "  // Every page module of the served experiment is scanned for its dependencies at start, the lazily loaded ones too:",
      '  // a dependency first met when a lazy chunk loads made Vite optimize again mid-session ("Outdated Optimize Dep"),',
      '  // and the page then held two copies of React ("Invalid hook call").',
      '  optimizeDeps: { entries: ["**/*.tsx", "!**/*.test.tsx", "!**/node_modules/**", "!.state/**"] },',
      "  server: { port: 5273, strictPort: false }",
      "})"
    ])
  })
]
