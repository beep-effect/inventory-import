/**
 * What `map test` and `map record` hand to Playwright Test's worker: the target file, the spec folder, the run's
 * folder outside every repository and the system's Chrome.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

const path = S.NonEmptyString

/**
 * One guarded Playwright Test run
 *
 * **Details**
 *
 * `map test` writes it as JSON into the `APP_MAP_TEST_RUN` variable of the runner it starts. The package's
 * `playwright.config.ts` and the guarded fixture decode it; neither looks anything up on its own.
 *
 * @see {@link TestRun.Encoded} for fields such as `target` and `specs`
 * @category models
 */
export class TestRun extends S.Opaque<TestRun, { readonly brand: unique symbol }>()(
  S.Struct({
    target: path.pipe(S.annotateKey({ description: "Absolute path of the target JSON file" })),
    specs: path.pipe(
      S.annotateKey({ description: "Absolute path of the folder of specs, inside the target's folder" })
    ),
    output: path.pipe(
      S.annotateKey({ description: "Absolute path of the run's folder outside every repository: traces and results" })
    ),
    chrome: path.pipe(S.annotateKey({ description: "Absolute path of the system's Chrome" }))
  }).pipe($I.annotate("TestRun", { description: "One guarded Playwright Test run" }))
) {}

export declare namespace TestRun {
  /**
   * The run as JSON carries it.
   *
   * @see {@link TestRun} for the schema that checks fields such as `target` and `specs`
   * @category models
   */
  export interface Encoded {
    readonly target: string
    readonly specs: string
    readonly output: string
    readonly chrome: string
  }
}

/**
 * The guarded test run as the JSON text of the APP_MAP_TEST_RUN variable
 *
 * @see {@link TestRunJson.Encoded} for the test run json supplied as a string
 * @category models
 */
export const TestRunJson = S.fromJsonString(TestRun).pipe(
  $I.annotate("TestRunJson", { description: "The guarded test run as the JSON text of the APP_MAP_TEST_RUN variable" })
)
export type TestRunJson = typeof TestRunJson.Type
export declare namespace TestRunJson {
  /**
   * The JSON text of the variable.
   *
   * @see {@link TestRunJson} for the schema that checks the test run json supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The variable `map test` sets for the runner and its worker.
 *
 * @category constants
 */
export const testRunVariable = "APP_MAP_TEST_RUN"
