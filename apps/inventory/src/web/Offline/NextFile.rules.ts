/**
 * What the person does next about a file that is not, or no longer, on this device. A browser that takes no new file
 * sends them to the online import, in every place that would otherwise ask for a file.
 *
 * @packageDocumentation
 */

/**
 * Whether this browser may still be given a file.
 *
 * @category models
 */
export interface TakesFiles {
  /** The site offers offline import no more, so this browser finishes what it has and takes nothing new. */
  readonly noNewFiles: boolean
}

/**
 * The next step, each as a sentence of its own.
 *
 * @category models
 */
export interface NextStep {
  /** For the file the page was working on. */
  readonly again: string
  /** For any file after it. */
  readonly another: string
}

/**
 * Choose a file here, or import it online where this browser takes no new one.
 *
 * **Details**
 *
 * Another file needs edit access, and so does the online import. The sentences say so instead of leaving it out for some
 * readers: a message can stay on screen while the person's access changes.
 *
 * @category formatting
 */
export const nextStep = ({ noNewFiles }: TakesFiles): NextStep =>
  noNewFiles
    ? {
        again: "With edit access, you can import the file online.",
        another: "With edit access, you can import another file online."
      }
    : { again: "Choose it again.", another: "With edit access, you can choose another file." }
