import config from "./.oxfmtrc.json" with { type: "json" }

export default {
  ...config,
  ignorePatterns: config.ignorePatterns.filter((pattern) => pattern !== "scratchpad/**")
}
