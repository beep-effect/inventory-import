/**
 * The policy exceptions shared by the required catalog verification and the longer nightly search.
 *
 * @packageDocumentation
 */

/**
 * Both searches must report exactly these policies. The corresponding story tests exercise the reactions
 * that need aggregate reads, codecs or services outside the explorer.
 *
 * @category constants
 */
export const skippedCatalogPolicies = [
  "MailOnConfirm",
  "SuggestOnAsk",
  "SuggestionDeadline",
  "TellTheChannel",
  "WriteOnConfirm"
] as const
