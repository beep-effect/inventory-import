/**
 * The decisions list's words: who proposed a value, and what the list is called. The columns are in
 * `ImportDecisionsTable.data.ts`, since they read `ImportDecisions.rules.ts`, which reads these words.
 *
 * @packageDocumentation
 */

/**
 * The words for who proposed a value: a rule, the model or a person.
 *
 * @category constants
 */
export const importDecisionSourceWords = { Rule: "Rule", Model: "Model", Person: "Person" } as const

/**
 * The confidence words that appear beside a proposal.
 *
 * @category constants
 */
export const importConfidenceWords = { High: "high", Medium: "medium", Low: "low" } as const

/**
 * What the decisions list is, for its caption and its skeleton.
 *
 * @category constants
 */
export const importDecisionsCaption = "Values that imports changed, and who decided each"
