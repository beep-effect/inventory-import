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
 * The night's 5,000 walks leave these out before they start, so they report them whether or not each can be read. Only
 * the other searches show that one still cannot.
 *
 * @category constants
 */
export const skippedCatalogPolicies = ["SuggestOnAsk", "SuggestionDeadline", "WriteOnConfirm"] as const
