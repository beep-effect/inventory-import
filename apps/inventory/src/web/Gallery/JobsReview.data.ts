/**
 * The jobs fixture and the labels shared by its views.
 *
 * @packageDocumentation
 */

import { makeJobs } from "@inventory/review/fixtures/jobs"

/**
 * Sample jobs with their original lines.
 *
 * @category constants
 */
export const jobs = makeJobs()

// The page's words, once: its own tabs and pills and the region's tabs say these (`words` on the region).
/**
 * The labels shared by the jobs view and its line questions.
 *
 * @category constants
 */
export const pageWords = { needs: "Waiting on you", ready: "Ready", out: "Left out", all: "All" } as const
