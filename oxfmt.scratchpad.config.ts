/**
 * Apply the repository formatter to the scratchpad TypeScript files selected by lint:fix.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import config from "./.oxfmtrc.json" with { type: "json" }

export default {
  ...config,
  ignorePatterns: A.filter(config.ignorePatterns, (pattern) => pattern !== "scratchpad/**")
}
