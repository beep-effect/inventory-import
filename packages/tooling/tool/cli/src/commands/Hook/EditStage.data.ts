/**
 * The laws `hook edit` runs on the file it wrote, in the order it runs them.
 *
 * **Details**
 *
 * `laws late-checks` refuses a drift between this list and the `law:` names in `EditHook.task.ts`. A name here is a
 * check that already runs at the edit, so it is not a late check.
 *
 * @packageDocumentation
 */

/**
 * The laws of the edit stage, in the order `hook edit` runs them.
 *
 * @category constants
 */
export const editStageLaws = [
  "defaults",
  "shapes",
  "unions",
  "empty-checks",
  "module-headers",
  "native-arrays",
  "collections",
  "squash",
  "cause-string",
  "swallow",
  "reporting",
  "die",
  "runs",
  "literal-aliases",
  "option-identity",
  "readonly",
  "test-asserts",
  "test-bodies",
  "unrun-examples",
  "tags"
] as const
