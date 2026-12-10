/**
 * The mdast-shaped core syntax tree: {@link Point} and {@link Position}, the
 * 26 core node schemas (CommonMark, the GFM extensions, frontmatter and the
 * root), the mdast content unions and the literal domains.
 *
 * **Details**
 *
 * Node `type` strings and field names match the mdast specification
 * (https://github.com/syntax-tree/mdast) exactly. Every node is a branded
 * plain-data `S.Opaque` value: construct with `X.make` (it validates and
 * copies nested nodes, and `position` defaults to `Position.synthetic`),
 * narrow with the structural `S.is` guards or the `type` discriminator.
 *
 * **Gotchas**
 *
 * The MDX node schemas live in `@beep/markdown/MarkdownMdx`, but only the
 * export surface is separate: the content unions here ({@link FlowContent},
 * {@link PhrasingContent}, {@link MarkdownNode}) still include the MDX nodes,
 * so this module's closure loads their schemas (D-43, option M3).
 *
 * @packageDocumentation
 */

export {
  /**
   * Blockquote — a section quoted from somewhere else.
   *
   * @category models
   */
  Blockquote,
  /**
   * Break — a hard line break.
   *
   * @category models
   */
  Break,
  /**
   * The two ways CommonMark spells a hard line break: a trailing backslash or two-or-more trailing spaces.
   *
   * @category models
   */
  BreakStyle,
  /**
   * The three bullet characters an unordered list may use.
   *
   * @category models
   */
  BulletChar,
  /**
   * Code — a code block, fenced or indented.
   *
   * @category models
   */
  Code,
  /**
   * Definition — a link reference definition (`[ref]: /url "title"`).
   *
   * @category models
   */
  Definition,
  /**
   * Delete — GFM strikethrough (`~~foo~~`). Content that is no longer accurate or relevant.
   *
   * @category models
   */
  Delete,
  /**
   * Emphasis — `*foo*` or `_foo_`.
   *
   * @category models
   */
  Emphasis,
  /**
   * The two characters emphasis and strong emphasis may be marked with.
   *
   * @category models
   */
  EmphasisChar,
  /**
   * The two fence characters a fenced code block may use.
   *
   * @category models
   */
  FenceChar,
  /**
   * The union of every node that may appear where mdast expects **flow** content — the sections of a
   * document.
   *
   * @category models
   */
  FlowContent,
  /**
   * FootnoteDefinition — a GFM footnote definition (`[^alpha]: bravo.`), the content a {@link
   * FootnoteReference} points at.
   *
   * @category models
   */
  FootnoteDefinition,
  /**
   * FootnoteReference — a GFM footnote marker (`[^alpha]`), associating this point in the text with a {@link
   * FootnoteDefinition} by identifier.
   *
   * @category models
   */
  FootnoteReference,
  /**
   * Frontmatter — the raw, fidelity-preserving capture of a document's metadata block. `value` is the source
   * text between the fences, exactly as written (never inline-parsed, never decoded); `format` records which
   * fence captured it. The position spans the whole block including both fence lines.
   *
   * @category models
   */
  Frontmatter,
  /**
   * The union of every node that may appear where mdast expects **frontmatter** content — a one-member union,
   * kept because mdast names the category (its member there is `Yaml`; ours is the format-agnostic capture).
   *
   * @category models
   */
  FrontmatterContent,
  /**
   * The frontmatter formats the capture recognizes, keyed by their opening fence: `---` is yaml, `+++` is
   * toml and `---json` is json.
   *
   * @category models
   */
  FrontmatterFormat,
  /**
   * Heading — an ATX or setext heading of depth 1 to 6.
   *
   * @category models
   */
  Heading,
  /**
   * The six legal ATX/setext heading depths.
   *
   * @category models
   */
  HeadingDepth,
  /**
   * The two ways CommonMark spells a heading: `atx` (`# Title`) and `setext` (a title underlined with `=` or
   * `-`).
   *
   * @category models
   */
  HeadingStyle,
  /**
   * Html — a fragment of raw HTML, kept verbatim. Used for both HTML blocks (flow) and inline raw HTML
   * (phrasing); the same node type serves both, as mdast specifies.
   *
   * @category models
   */
  Html,
  /**
   * Image — an inline image (`![alt](url "title")`).
   *
   * @category models
   */
  Image,
  /**
   * ImageReference — an image referring to a {@link Definition} by identifier (`![alt][ref]`).
   *
   * @category models
   */
  ImageReference,
  /**
   * InlineCode — a code span: `foo` written between backtick fences in the source. `value` holds the span's
   * content with the backtick fence stripped and the spec's space-stripping applied.
   *
   * @category models
   */
  InlineCode,
  /**
   * Link — an inline link (`[text](url "title")`), including autolinks.
   *
   * @category models
   */
  Link,
  /**
   * LinkReference — a link referring to a {@link Definition} by identifier (`[text][ref]`).
   *
   * @category models
   */
  LinkReference,
  /**
   * List — an ordered or unordered list.
   *
   * @category models
   */
  List,
  /**
   * The union of every node that may appear where mdast expects **list** content. A one-member union, kept
   * because mdast names the category and later dialects widen it — and a real `Schema.Union`, as documented
   * on `RowContent`.
   *
   * @category models
   */
  ListContent,
  /**
   * The two delimiters an ordered list marker may use (`1.` or `1)`).
   *
   * @category models
   */
  ListDelimiter,
  /**
   * ListItem — one item of a {@link List}.
   *
   * @category models
   */
  ListItem,
  /**
   * A schema matching any node in the tree.
   *
   * @category models
   */
  MarkdownNode,
  /**
   * Every `type` discriminator the node vocabulary defines: the 26 core tags (root and frontmatter included)
   * and the 8 MDX tags, three of which are the JSX attribute carriers that never appear in a `children`
   * array.
   *
   * @category models
   */
  MarkdownNodeKind,
  /**
   * Paragraph — a run of phrasing content.
   *
   * @category models
   */
  Paragraph,
  /**
   * The union of every node that may appear where mdast expects **phrasing** content — the text of a document
   * and its markup.
   *
   * @category models
   */
  PhrasingContent,
  /**
   * A single point in a source document: 1-based `line` and `column`, 0-based `offset`.
   *
   * @category models
   */
  Point,
  /**
   * The source span of a node: `start` inclusive, `end` exclusive.
   *
   * @category models
   */
  Position,
  /**
   * The explicitness of a reference, per mdast's `referenceType` enum.
   *
   * @category models
   */
  ReferenceType,
  /**
   * Root — a whole document, and the only node that is never a child.
   *
   * @category models
   */
  Root,
  /**
   * The union of every node that may appear where mdast expects **row** content — the cells in a {@link
   * TableRow}. A one-member union, kept because mdast names the category.
   *
   * @category models
   */
  RowContent,
  /**
   * Strong — `**foo**` or `__foo__`.
   *
   * @category models
   */
  Strong,
  /**
   * Table — GFM two-dimensional data.
   *
   * @category models
   */
  Table,
  /**
   * The three alignments a GFM table column may declare. A `null` entry in a {@link Table}'s `align` array
   * means the column carries no alignment.
   *
   * @category models
   */
  TableAlign,
  /**
   * TableCell — one cell of a {@link TableRow}: a header cell if its grandparent {@link Table}'s first row, a
   * data cell otherwise.
   *
   * @category models
   */
  TableCell,
  /**
   * The union of every node that may appear where mdast expects **table** content — the rows in a {@link
   * Table}. A one-member union, kept because mdast names the category — and a real `Schema.Union`, as
   * documented on `RowContent`.
   *
   * @category models
   */
  TableContent,
  /**
   * TableRow — one row of a {@link Table}: the labels of the columns if it is the table's first row, a data
   * row otherwise.
   *
   * @category models
   */
  TableRow,
  /**
   * Text — a run of literal characters, with entity references and backslash escapes already resolved into
   * `value`.
   *
   * @category models
   */
  Text,
  /**
   * ThematicBreak — a horizontal rule (`---`, `***`, `___`).
   *
   * @category models
   */
  ThematicBreak,
  /**
   * The three characters a thematic break may be drawn with.
   *
   * @category models
   */
  ThematicBreakChar
} from "./internal/nodes.ts"
export type {
  /**
   * The encoded (wire) shape of {@link FlowContent}.
   *
   * @category models
   */
  FlowContentEncoded,
  /**
   * The encoded (wire) shape of {@link FrontmatterContent}.
   *
   * @category models
   */
  FrontmatterContentEncoded,
  /**
   * The encoded (wire) shape of {@link ListContent}.
   *
   * @category models
   */
  ListContentEncoded,
  /**
   * The encoded (wire) shape of {@link MarkdownNode}.
   *
   * @category models
   */
  MarkdownNodeEncoded,
  /**
   * The node whose `type` tag is `T` — how a type-string selector narrows its result
   * (`MarkdownNodeOfType<"heading">` is {@link Heading}).
   *
   * @category models
   */
  MarkdownNodeOfType,
  /**
   * The union of every node `type` tag this package produces — the selector vocabulary of
   * `MarkdownDocument.find`/`findAll`.
   *
   * @category models
   */
  MarkdownNodeType,
  /**
   * The encoded (wire) shape of {@link PhrasingContent}.
   *
   * @category models
   */
  PhrasingContentEncoded,
  /**
   * The encoded (wire) shape of {@link RowContent}.
   *
   * @category models
   */
  RowContentEncoded,
  /**
   * The encoded (wire) shape of {@link TableContent}.
   *
   * @category models
   */
  TableContentEncoded
} from "./internal/nodes.ts"
