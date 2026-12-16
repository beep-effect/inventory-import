/**
 * Rows of Tesseract's TSV output, as the tests write them: the header, and one word row on a page.
 *
 * @packageDocumentation
 */

/**
 * The header line `tesseract <image> - tsv` prints first.
 *
 * @category constants
 */
export const tsvHeader = "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext"

/** Where a word sits and what Tesseract read there. */
interface WordPlace {
  readonly block: number
  readonly paragraph: number
  readonly line: number
  readonly confidence: string
  readonly text: string
}

/**
 * A word row on a numbered page.
 *
 * @category constructors
 */
export const tsvWordOnPage = (word: WordPlace & { readonly page: number }): string =>
  `5\t${word.page}\t${word.block}\t${word.paragraph}\t${word.line}\t1\t0\t0\t9\t9\t${word.confidence}\t${word.text}`

/**
 * A word row on the first page.
 *
 * @category constructors
 */
export const tsvWord = (word: WordPlace): string => tsvWordOnPage({ page: 1, ...word })
