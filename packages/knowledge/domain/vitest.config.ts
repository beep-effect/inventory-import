import { configDefaults, defineConfig } from "vitest/config"

import { limits } from "../../../vitest.shared.ts"

// Three projects, as a model's package has them. "fast" is what `test` runs. "prove" holds the files named
// `*.prove.test.ts`, the proofs of the model's rules, and "verify" the files named `*.verify.test.ts`, the search
// of the whole model under Verify; the package gets its `prove` and `verify` scripts with its first proof, and
// turbo runs neither before (turbo.json says what each reads).
const prove = ["test/**/*.prove.test.ts"]
const verify = ["test/**/*.verify.test.ts"]

// Separate caches keep concurrent test, proof and search runs from clearing each other's modules.
const cache = (name: string) => ({ fsModuleCachePath: `node_modules/.vitest-cache/${name}` })

// Alchemy imports the source through Node and compares list schemas by identity. Load the model
// through the same module cache so forwarding an unchanged list does not enumerate its elements.
const modelServer = { deps: { external: [/\/packages\/knowledge\/domain\/src\//] } }

export default defineConfig({
  test: {
    ...limits,
    fsModuleCachePath: "node_modules/.vitest-cache",
    projects: [
      {
        extends: true,
        test: {
          name: "fast",
          include: ["test/**/*.test.ts"],
          exclude: [...configDefaults.exclude, ...prove, ...verify],
          ...cache("fast")
        }
      },
      { extends: true, test: { name: "prove", include: prove, server: modelServer, ...cache("prove") } },
      { extends: true, test: { name: "verify", include: verify, server: modelServer, ...cache("verify") } }
    ]
  }
})
