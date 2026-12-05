/**
 * Apply the repository formatter to the scratchpad TypeScript files selected by lint:fix.
 *
 * @packageDocumentation
 */

import config from "./.oxfmtrc.json" with { type: "json" }

export default {
  ...config,
  ignorePatterns: config.ignorePatterns.filter((pattern) => pattern !== "scratchpad/**")
}
