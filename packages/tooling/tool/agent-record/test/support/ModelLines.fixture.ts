/**
 * The lines in which Claude Code names the model that runs a session, made up for tests. Capture waits for one of them.
 *
 * @packageDocumentation
 */

/**
 * The line in which the harness tells a session its model. It stands in for any session that capture has to keep.
 *
 * @category converting
 */
export const modelLine = (model = "example-model"): string =>
  `{"type":"attachment","attachment":{"type":"model","identity":{"modelId":"${model}"}}}\n`
