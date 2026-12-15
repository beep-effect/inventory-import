import { configDefaults, defineConfig } from "vitest/config"

import { limits } from "../../../vitest.shared.ts"

// Three projects, as a model's package has them. "fast" is what `test` runs. "prove" holds the files named
// `*.prove.test.ts`, the proofs of the model's rules, and "verify" the files named `*.verify.test.ts`, the search
// of the whole model under Verify; the package gets its `prove` and `verify` scripts with its first proof, and
// turbo runs neither before (turbo.json says what each reads).
const prove = ["test/**/*.prove.test.ts"]
const verify = ["test/**/*.verify.test.ts"]

// Each project keeps its own module cache: turbo starts the fast tests, the proofs and the search side by side, and
// each would empty another's folder (../../../vitest.shared.ts says why).
const cache = (name: string) => ({ fsModuleCachePath: `node_modules/.vitest-cache/${name}` })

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
      { extends: true, test: { name: "prove", include: prove, ...cache("prove") } },
      { extends: true, test: { name: "verify", include: verify, ...cache("verify") } }
    ]
  }
})
