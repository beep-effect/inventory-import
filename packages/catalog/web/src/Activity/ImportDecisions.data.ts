/**
 * The decisions list's words: who proposed a value, and what the list is called. The columns are in
 * `ImportDecisionsTable.data.ts`, since they read `ImportDecisions.rules.ts`, which reads these words.
 *
 * @packageDocumentation
 */

/** The words for who proposed a value: a rule, the model or a person. */
export const importDecisionSourceWords = { rule: "Rule", model: "Model", person: "Person" } as const

/** What the decisions list is, for its caption and its skeleton. */
export const importDecisionsCaption = "Values that imports changed, and who decided each"
