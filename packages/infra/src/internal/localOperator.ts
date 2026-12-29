/**
 * The operator of the stacks that run on one machine. The model records a change of an organization's people only
 * after an operator founds that organization, so a local stack that founds its own names one.
 *
 * @packageDocumentation
 */

/**
 * The seeded account that founds the organizations of a local stack. It is the first admin of neither seeded
 * organization, since an operator cannot found an organization whose first admin it would be.
 *
 * @category constants
 */
export const localOperatorEmail = "priya@example-works.test"
