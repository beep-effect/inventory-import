/**
 * The policy exceptions shared by the required catalog verification and the longer nightly search.
 *
 * @packageDocumentation
 */

/**
 * Both searches must report exactly these policies. The corresponding story tests exercise the reactions
 * that need aggregate reads, codecs or services outside the explorer.
 *
 * **Gotchas**
 *
 * A policy missing here was not necessarily run: one that no sequence records an event for is reported idle, not
 * skipped.
 *
 * @category constants
 */
export const skippedCatalogPolicies = [
  "SuggestOnAsk",
  "SuggestionDeadline",
  "TellTheChannel",
  "WriteOnConfirm"
] as const
