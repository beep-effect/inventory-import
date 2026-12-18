/**
 * The signing page's address and words, set once. The one thing a reader must not break: every failure that ends a signing says
 * that nothing was recorded, since a person who reads only "failed" may sign twice or not again.
 *
 * @packageDocumentation
 */

/**
 * Where the signing page is: `/knowledge/sign/<proposalId>`.
 *
 * @category constants
 */
export const signingPathPrefix = "/knowledge/sign/"

/**
 * What the signing page says, from its title to the words of a ruling recorded.
 *
 * @category constants
 */
export const signingWords = {
  title: "Sign a ruling",
  loading: "Loading proposal to sign...",
  notPending: "This proposal is no longer waiting to be ruled on.",
  readFailed: "The proposal could not be read",
  notSigned: { title: "Not signed", sentence: "The passkey did not sign. Nothing was recorded." },
  notRecorded: "Not recorded",
  accept: "Accept and sign",
  reject: "Reject…",
  rejectTitle: "Return this proposal",
  rejectDescription: "Choose why it goes back. Returning it asks for the same passkey touch.",
  rejectConfirm: "Return and sign",
  rejectReason: "Why it goes back",
  cancel: "Cancel",
  sendAgain: "Send the signed ruling again",
  signAgain: "Sign and try again",
  noIndependent: {
    title: "No independent source",
    sentence:
      "Every source this claim cites was written by the session that proposed it, or by nobody known. Open them before you accept."
  },
  sources: "Sources",
  checks: "Checks",
  noChecks: "No check was recorded with this claim.",
  noDigest: "No digest",
  digest: "Digest",
  writtenBy: "Authorship",
  accepted: "Accepted and signed.",
  returned: "Returned and signed.",
  publishedAt: "The step now reads at revision"
} as const
