/**
 * The agent record's public redaction API, shared with capture scrubbing.
 *
 * @packageDocumentation
 */

import * as Redaction from "@beep/redaction/Redaction"

/**
 * Estimate bits of entropy per character in a candidate token.
 *
 * @category getters
 */
export const entropy = Redaction.entropy

/**
 * Recognize token-shaped text that passes the entropy threshold.
 *
 * @category predicates
 */
export const isHighEntropy = Redaction.isHighEntropy

/**
 * Read the secret values supplied by the configuration provider.
 *
 * @category programs
 */
export const machineSecrets = Redaction.machineSecrets

/**
 * Collect secret values from a supplied environment.
 *
 * @category getters
 */
export const machineSecretsIn = Redaction.machineSecretsIn

/**
 * Build a redactor for the capture session.
 *
 * @category constructors
 */
export const makeRedactor = Redaction.makeRedactor

/**
 * Print the replacement marker for one secret kind.
 *
 * @category converting
 */
export const placeholder = Redaction.placeholder
