---
type: Research
title: "Files as the editing surface: from Markdown blocks to reviewed proposals"
description: A source audit and a design for reconciling identified Markdown claims against a publication head.
---

# From a Markdown edit to a reviewed proposal

## Verdict

**Practical as a bounded spike.** Let someone edit the fields of a claim in Markdown and use the existing CLI
identity to submit it. Two successive files can establish that a field changed. Even a perfect paragraph match
cannot establish when a fact became true, who edited the file, or whether the edit should replace an accepted fact.
The block carries intent, the credential supplies the proposer, and a reviewer rules. See L18-1, L18-5 and L18-9.

The smallest experiment is one private file, one known goal step, one editable claim, and the two T-17 revisions.
Use a fixed base, an edited byte string and a simulated current head. Return a proposal input or a refusal with a
source span. Have a person and an agent make the same correction with their usual editor or shell. Compare the
result with the existing CLI input. A wrong item, a guessed time, a second proposal on retry, or a claim published
on save kills the design. The spike belongs beside the Goal 2 CLI once its input exists. A production file surface
would need its own admission under the later Markdown gate. This is a design and source audit, with no runtime
results. The packet sets the goal order and submission contract.
`inventory-import@61e8983749:explorations/federated-knowledge/design/00-spine.md:617`
`inventory-import@61e8983749:explorations/federated-knowledge/design/02-domain-design.md:214`

## Findings

**L18-1. Basic Memory actually journals edits from a plain editor.** An accepted storage edit gets a project
position and an operation of created, updated, moved or deleted. An API consumer that missed a notification can
resume from its position. Storage entries have no signed-in actor. The writer claims positions in the transaction
after acquiring the note locks. A delete retains the note's identity and old path after the entity disappears.
Each row holds a version and checksum, without the full Markdown body. Later writes can settle materialization
timestamps on older rows. This is a durable ordered change feed, insufficient by itself to replay historical
text or prove who authored a sentence. This extends lane 11's finding about checksums and section reads.
`basic-memory@ad3694e0:src/basic_memory/man/man3/bm-changes(3).md:24`
`basic-memory@ad3694e0:src/basic_memory/indexing/storage_note_changes.py:161`
`basic-memory@ad3694e0:src/basic_memory/models/project.py:123`

**L18-2. An address can identify a place to read while failing to identify the thing that changed.**

- Basic Memory indexes a section by heading path and duplicate ordinal, with line and UTF-8 byte spans. Rename
  the heading or insert another identical sibling and the address changes. Its file move planner takes the first
  eligible missing path with a matching checksum. Two identical deleted files and an identical arrival admit two
  histories. Memsearch includes path, start/end line, content hash and embedding model in the chunk ID. Even an
  unchanged paragraph can get a new ID after an insertion above it. QMD hashes document content and updates a
  path's index row. Each is a reasonable index key with different invalidation rules.
  `basic-memory@ad3694e0:src/basic_memory/models/knowledge.py:398`
  `basic-memory@ad3694e0:src/basic_memory/indexing/change_planning.py:159`
  `memsearch@aa7b907:src/memsearch/chunker.py:50` · `qmd@335195b:src/store.ts:2328`
- OpenViking's file-like addresses are virtual URIs. Its Markdown layout derives names from headings, merges small
  sections and splits oversized ones. Byterover's sync compares local and remote content by relative path, then
  creates, overwrites or removes files. Neither examined algorithm supplies persistent paragraph identity across a
  split, rewrite and rename. `OpenViking@6f9f69c8d:README.md:44`
  `OpenViking@6f9f69c8d:openviking/parse/parsers/markdown.py:10`
  `byterover-cli@1052ac1a:src/server/infra/context-tree/file-context-tree-writer-service.ts:37`
- Git's rename detector pairs deleted and added paths by similarity, with a default 50% threshold and pairing
  heuristics. GumTree derives syntax-aligned edit actions including moves. The XML differ xmldiff exposes both a
  similarity threshold and a unique-attribute match. All can suggest plausible correspondences for a repair UI.
  If two copies have the same content, topology and plausible history, the observed trees cannot choose their
  lineage. [Git diffcore][gitdiff] · [GumTree][gumtree] · [xmldiff matching][xmldiff]

**L18-3. Plain editors preserve explicit IDs only while the bytes carrying them survive.**

- Obsidian and Foam use a visible `^id` at a paragraph or other block and resolve a note plus anchor. Obsidian
  gives compound blocks their own anchor line. Renaming the file can break an external path-based link even when
  the anchor survives. Org stores a global `ID` property on an entry, allowing the entry to move between files.
  Dendron stores the note ID in frontmatter separately from its filename and tracks heading, block and line anchors
  within the note. A note ID alone cannot disambiguate two paragraphs. [Obsidian][obs] · [Foam][foam] · [Org][org]
  · [Dendron node and anchor types][dendron]
- Logseq's file graph writes the target UUID as its `id` property when creating a `((uuid))` reference. Its own
  paste handler removes the ID when copying without UUID retention. Plain text copy-paste bypasses that handler.
  Obsidian Mind documents a split that orphaned promotion links and a duplicate anchor that made recall serve the
  first occurrence. Its gate counts definitions. Those are actual failure cases for an editor-independent adapter.
  [Logseq block references][logref] · [Logseq editor][logeditor]
  `obsidian-mind@fae7be4:.claude/scripts/lib/promoted-gate.ts:4`
  `obsidian-mind@fae7be4:.claude/scripts/lib/promoted-gate.ts:96`
- Trail-Code puts node identity in frontmatter and generated-region boundaries in HTML comments. If the closing
  marker is missing, its preservation routine returns a fresh default human region. Memsearch also explicitly
  strips HTML comments for part of its chunk processing. Hiding essential identity makes loss easy to overlook.
  An attribute such as `{#id}` would likewise require a defined convention in our dialect.
  For sed, patches and full rewrites, use a conspicuous immutable identifier, validate uniqueness, and retain
  the original bytes on error. A digest can detect change but cannot restore a stripped ID.
  `Trail-Code@d8a59c1:src/context/node-file.ts:2` · `Trail-Code@d8a59c1:src/context/node-file.ts:298`
  `memsearch@aa7b907:src/memsearch/chunker.py:24` · [Obsidian syntax][obs]

**L18-4. A native block editor sees information a saved file has discarded.** Notion block objects carry a UUIDv4,
parent and child relationship. Notion also accepts enhanced Markdown via an API. Its update guide documents text
matching, warnings for missed edits, and a guard against accidentally deleting child pages. These are distinct
contracts. Persistent identity across arbitrary strip-and-reimport cycles is **not verified**. AFFiNE's BlockSuite
holds a block tree in a Yjs document and creates child blocks against a parent ID. Yjs relative positions attach to
sequence elements and can cease to resolve when a type disappears. Peritext attaches span boundaries to stable
character identities and shows overlapping format edits that Markdown delimiters alone merge incorrectly.
Automerge keeps causal changes and offers `updateText` to diff two strings. Its documentation warns that infrequent
calls with large differences merge poorly. None of those operation identities arrive with an arbitrary saved file.
[Notion blocks][notion] · [Notion Markdown updates][notionmd] · [AFFiNE][affine] · [BlockSuite store][blocks]
· [Yjs relative positions][yjs] · [Peritext][peritext] · [Automerge changes][autochanges] · [Text edits][autotext]

**L18-5. A small structured island in Markdown can express real claim changes.** Gbrain ships a facts fence with
explicit row numbers, claim, validity and source columns. Striking a row and naming its successor has a different
meaning from striking it and supplying a forget reason. Its pure mapper binds parsed rows to a page/source pair.
The Markdown fence is its record and the DB is a derived index. Its separate page-history import understands a
per-file Git reason trailer and explicitly marks a history gap when one sync covers several changes to a file.
A commit message can record a person's explanation. It cannot fill in per-claim valid time or distinguish
`Changed` from `Refuted` across several claims. In our packet, the publication has structured fields and a closed
reason. A sender's optional note is private to review. A file mtime belongs to neither domain clock.
`gbrain@17838ef5cb:src/core/facts-fence.ts:4` · `gbrain@17838ef5cb:src/core/facts/extract-from-fence.ts:11`
`gbrain@17838ef5cb:docs/guides/page-history.md:123`
`inventory-import@61e8983749:explorations/federated-knowledge/design/00-spine.md:134`
`inventory-import@61e8983749:explorations/federated-knowledge/design/00-spine.md:472`

**L18-6. Parsing, matching and reproduction require different evidence.** Unified/remark's mdast represents
Markdown structure. Unist positions locate nodes in one input. Remark's serializer chooses list markers and
heading forms. markdown-it tokens can carry source line ranges. Tree-sitter-markdown separates block and inline
parsing and explicitly cautions against correctness-critical use of its grammar. Use remark to recognize a pinned,
small dialect and retain input bytes for excerpts and byte equality. Reparse both sides on a full rewrite. Neither
the parser's offset nor a node handle from a previous tree is the identity. Test CRLF and non-BMP characters before
using a JS source position as a UTF-8 byte span. [mdast][mdast] · [unist][unist] · [remark stringify][remark]
· [markdown-it token][mdit] · [tree-sitter-markdown][tsmd]

**L18-7. A three-way comparison needs both a key and a conflict policy.** TerminusDB emits a value swap with
before and after values. Its patcher aligns subdocuments by `@id` and can report a delete/edit conflict. Dolt uses
primary keys to identify rows and detects incompatible writes to one cell. Pijul records contextual changes with
dependencies and represents file identity separately from the name. Fossil names artifacts by content hash and
links wiki versions to parents. These systems give useful models for matching and preconditions. A cell-level merge
can still fabricate a new claim, for instance by taking a different dependency from one editor and a passing probe
for the old dependency from another. Make the whole claim and its publication revision the merge unit.
`terminusdb@47afccd9:src/core/document/diff.pl:87` · `terminusdb@47afccd9:src/core/document/patch.pl:84`
[Dolt conflicts][dolt] · [Pijul theory][pijul] · [Fossil artifact format][fossil]

**L18-8. Logseq's maintainers explain both the move and the subsequent split.** In the original design, adding a
block rewrote the whole Markdown file and renaming a page updated every referring file. Tienson Qin reports sync
data loss across clients, poor large-graph performance, unreliable undo, inadequate storage for stable IDs and
timestamps, and difficulty maintaining structured properties collaboratively. The DB work targeted stable
undo/redo, faster opening and typing, richer classes and properties, and offline real-time collaboration. Two-way
Markdown sync was a long-term aim. In April 2026 the team split the products because supporting two architectures
doubled work on features and fixes and confused users. OG keeps the file graph. The main product uses the database.
Its docs say standard Markdown export omits properties and timestamps and the importer can retain only the first
of several queries or embeds in a block. That is an explicit boundary on round trips. [Qin's account][logwhy]
· [Product split][logsplit] · [Importer and exporter][logdb] · [Feature changes][logchanges]

**L18-9. What the surveyed systems actually record from Markdown.** Basic Memory is the direct external-edit to
ordered note-event implementation in L18-1. The following are narrower positive precedents or near misses. No
source opened here demonstrates arbitrary prose edits producing an authoritative, replayable sequence of
evidence-backed, bitemporal claim proposals with separate signed rulings. Deployment reliability for that exact
contract is **not verified**.

- Fossil's `wiki commit` accepts Markdown from a file or stdin and makes a wiki revision artifact. Gollum displays
  external edits after a Git commit. Obsidian Git can automatically commit the vault on a schedule, and Letta's
  current MemFS records Git updates. Pijul's `record` turns working-copy edits into dependency-bearing changes.
  These produce version or patch history. Git commits record trees and parentage, and the Obsidian plugin even
  supports amend. None of these receipts expresses that an authorized reviewer accepted a backdated correction.
  [Fossil wiki command][fossilwiki] · [Fossil artifacts][fossil] · [Gollum][gollum] · [Obsidian Git][obsgit]
  · [Git objects][gitobjects] · [Letta MemFS][letta] · [Pijul record][record]
- OpenKB watches raw inputs, compiles them and appends an ingest operation with a filename to `wiki/log.md`.
  Editing a compiled claim is a different input. LLM Wiki Agent and Obsidian Second Brain instruct the agent to
  append operation summaries. Claude Obsidian makes a recoverable transaction for an orchestrated vault update
  and offers a separate explicit Git checkpoint. These logs attest to the workflow that wrote them. A plain editor
  can bypass workflow instructions. `OpenKB@ff54396:openkb/cli.py:2421` · `OpenKB@ff54396:openkb/cli.py:608`
  `OpenKB@ff54396:openkb/log.py:9` · `llm-wiki-agent@2546740:AGENTS.md:76`
  `obsidian-second-brain@5df352d:commands/obsidian-ingest.md:174`
  `claude-obsidian@c4caf86:skills/wiki/references/operation-transactions.md:7`
  `claude-obsidian@c4caf86:skills/wiki/references/operation-transactions.md:129`
- Gbrain's page snapshots may be pruned, and its imported facts derive from Markdown (L18-5). LLM Wiki offers
  bounded, prunable per-file rollback history. Nocturne versions a node addressed via URI on an API mutation.
  Review can roll it back and cleanup can purge an old version. Letta's legacy shared memory blocks have labels
  and block IDs. Its local checkout points to a different repository for the current runtime. None establishes a
  semantic log for external edits. `gbrain@17838ef5cb:docs/guides/page-history.md:237`
  `llm_wiki@e08cfce:src-tauri/src/commands/file_history.rs:189` · `nocturne_memory@f55f10d:README_EN.md:342`
  `nocturne_memory@f55f10d:README_EN.md:433` · `letta@8816d3a85:README.md:5` · [Legacy blocks][lettablocks]
- Beads at the inspected revision explicitly calls `.beads/issues.jsonl` a viewer/interchange export. The record
  lives in Dolt, and `bd dolt push/pull` synchronizes it. A post-merge JSONL import survives as a legacy fallback.
  The older "JSONL + Git is the record" account would give this experiment the wrong precedent. The other local
  indexers, file trees and typed patcher are accounted for in L18-2, L18-3 and L18-7.
  `beads@b9fabb298:README.md:162` · `beads@b9fabb298:docs/reference/git-integration.md:60`

**L18-10. A trigger determines which snapshots one can observe.** None reconstructs saves that happened entirely
between observations. An explicit submit can make the writer, scope, bytes and boundary of one attempt clear.

- **Watcher.** Basic Memory debounces filesystem events. OpenKB coalesces paths, ignores dotfiles and handles
  create/modify. Memsearch schedules per-path timers. LLM Wiki explicitly rescans because native watchers can lose
  events after overflow or sleep. Inode replacement on Linux can detach a file watch from the new inode. A quiet
  interval cannot prove a paused writer has finished. Use watcher hints for diagnostics alongside full scans.
  Event counts establish neither authorship nor a completion boundary across paths.
  `basic-memory@ad3694e0:src/basic_memory/index/watch_service.py:248` · `OpenKB@ff54396:openkb/watcher.py:60`
  `memsearch@aa7b907:src/memsearch/watcher.py:19`
  `llm_wiki@e08cfce:src-tauri/src/commands/file_sync.rs:28` · [Node filesystem caveats][watch]
- **Commit hook.** Beads illustrates a post-merge import fallback. Pre-commit can check the staged blob.
  Reading the working tree can mix in unstaged edits. Git allows pre-commit bypass. Post-commit sees a fixed
  tree but cannot undo the commit if submission fails. A commit can group many saves and authors.
  `beads@b9fabb298:docs/reference/git-integration.md:60` · [Git hook contracts][hooks] · [Commit trees][gitobjects]
- **Explicit sync.** Gbrain's changed-file import records gaps between observed versions. Use an explicit online
  CLI call on named bytes. To obtain immutable input even with an unrelated writer, take a Git blob or the
  bytes saved at preview time and identify them by digest at submit. A live file reader cannot guarantee atomic
  multi-file snapshots. `gbrain@17838ef5cb:docs/guides/page-history.md:130` · [Git objects][gitobjects]
- **CI on push.** Foam documents publishing a GitHub Pages projection. A push-triggered workflow has a commit SHA
  and declared filters. Unpushed and skipped changes never reach it. CI can reparse committed examples. Deriving
  a user's propose authority from the runner, committer string or branch would violate the pilot's actor checks.
  Production claim submission on push in any of these peers is **not verified**. [Foam publishing][foampub]
  · [Push workflows][ghpush]
  `inventory-import@61e8983749:explorations/federated-knowledge/design/02-domain-design.md:222`

## Proposed mechanism

**Wire boundary.** Render an authorized view on request. Store an immutable base manifest outside the editable
tree keyed by an opaque snapshot token. Bind it to the caller's scope, tenant, stable file ID, format version,
and the set of requested work items. For each permitted slot store its immutable block ID, item key, publication
revision, withdrawn status, canonical claim fingerprint and exact base bytes or a retrievable blob. An unpublished
item has a reserved ID and head zero, even if the file initially contains no block for it. Recheck access online.
A path, Git username and copied token carry no authority. Keep the workspace private to the reader.
`inventory-import@61e8983749:explorations/federated-knowledge/design/00-spine.md:23`

The frontmatter carries `format`, `fileId` and `base`. They are untrusted selectors for that manifest. The manifest
contains the per-item revisions and digests. Writing a higher number into the file cannot rebase it. Use a visible
`^c-<uuid>` suffix on a level-two heading naming the work item. A supported block consists of that heading and one
field list. Only top-level occurrences count. Each field occurs exactly once. Structured values use inline JSON.
For example, an editor changing the existing T-17 block would leave the identity and dependencies in place:

```markdown
## goals/example#17 ^c-5346d171-9f84-4f8b-8afc-08180fda55cd

- State: `Cleared`
- Reason: `{"_tag":"WaitsOnPullRequest","number":42}`
- Valid from: `2026-12-02T10:00:00Z`
- Correction: `{"_tag":"Changed"}`
- Support: `[{"_tag":"PullRequest","number":42,"head":"0123456789abcdef0123456789abcdef01234567"}]`
- Probes: `[{"_tag":"PullRequestState","number":42,"is":"Merged"}]`
```

The identifiers and evidence in the example are illustrative. An initial claim spells its correction as JSON
`null`. A refutation names the specific revision. Only named probe specifications and pointers may be edited.
The route resolves them, stamps authorship, verifies evidence, answers probes and constructs the domain command.
The projected accepted sentence is generated from fields. A prose-only rewording has no proposal representation.
A commit trailer could carry an explanation into an explicitly private draft note later. The spike has no note
field, no editable timestamp for recording, and no place for an evidence excerpt or a ruling. See L18-5.
`inventory-import@61e8983749:explorations/federated-knowledge/design/00-spine.md:134`
`inventory-import@61e8983749:explorations/federated-knowledge/design/00-spine.md:229`

```mermaid
flowchart TD
  B[Authenticated base manifest] --> C[Compare by file and block ID]
  E[Explicit sync of captured Markdown bytes] --> P[Parse the declared dialect]
  P --> C
  H[Current authorized publication heads] --> C
  C -->|Malformed, ambiguous or conflicting| R[Return spans and reason, retain editor bytes]
  C -->|Formatting or movement only| N[Return presentation difference]
  C -->|Changed claim with explicit intent| S[CLI Propose at expected item revision]
  S -->|Receipt| Q[ProposalSubmitted, pending review]
  S -->|HeadMoved| R
  Q --> A[Person reviews and signs a ruling]
  A --> L[Committed ruling and publication events]
  L --> V[Render an authorized generation at receipt position]
```

**Algorithm.** The shell supplies an authenticated base and current view. Steps 1 to 4 then need no I/O.
L18-2, L18-5 and L18-7 motivate the identity and merge rules. The packet owns the commands and retry semantics.
`inventory-import@61e8983749:explorations/federated-knowledge/design/02-domain-design.md:214`

1. Check the input token against the supplied manifest. Strictly decode UTF-8. Parse closed
   frontmatter and mdast blocks with a pinned format version. Reject duplicate keys (including in inline JSON),
   unknown fields, conflict markers, unsupported text, malformed values and missing closure. Report source spans
   into the edited bytes. Markers in nested lists, blockquotes, code fences or HTML never introduce another claim.
2. Build ordered ID maps for the base and edit. Each ID must belong to its reserved slot and heading item. A
   missing, unknown, duplicate or reassigned marker refuses the file. A renamed path with the same file ID and
   sole instance changes only its location. Two files claiming the same ID in the selected workspace are a
   collision. Preflight the registered worktree paths as one set before dispatching any affected claim.
3. On the common IDs compare canonical field values. Added known slots are `BlockInserted`, changed values are
   `BlockEdited`, and absent existing IDs are `BlockDeleted`. On the sequence of surviving IDs find a longest
   common subsequence with a fixed tie break (lexicographically earliest retained ID sequence). IDs outside it
   are `BlockMoved`. Insertions do not make following siblings "move". A block may be both edited and moved.
   These are transient diff labels. Insertion and editing prepare one proposal per changed claim. Order changes
   affect presentation only. Removing a published block or file, splitting one claim, or merging two yields a
   refusal when the structure exposes it. If a split looks exactly like two legal independent changes, a diff
   cannot know the difference. The spike's single-change limit refuses the batch. Withdrawal has a signed route.
4. Three-way compare base B, edit E and head H per bound item. If E equals B, take H for the next projection.
   If E changed and H still has the same live publication revision and fingerprint as B, plan E against H.
   An edit to T-17 can therefore proceed if only T-18 advanced. If the target's head moved, refuse with old
   and new revisions even if fields coincidentally match again. Editing different fields of one claim can violate
   a dependency/probe invariant. A withdrawn item always refuses a write. Pending submits advance the event stream
   without advancing publication head. Keep a stream checkpoint for projection freshness, separate from head.
   Recognize an already-submitted edit by its own receipt. Another actor can submit the same fact.
5. Show the exact diff and digest of the captured input. Dispatch the plan through the normal authenticated
   `Propose` route only on explicit sync of that input. The aggregate checks the expected head at execution.
   A later `HeadMoved` returns a conflict. Never silently retarget or substitute a new correction. Reuse the
   same command and proposal IDs on a retry of the exact attempt. Scope the attempt by actor/session, base, slot
   and full normalized request including the expected head. Persist the IDs and frozen request at the
   boundary before sending, recover the receipt after a lost reply, and handle changed input as a new attempt.
   Look up an existing receipt before repeating evidence I/O. If none exists and resolved evidence changed,
   surface the difference before a fresh attempt. A proposal digest omits fields needed for transport identity.
   `inventory-import@61e8983749:explorations/federated-knowledge/design/02-domain-design.md:274`
6. Fail a file's preflight as one unit. Independent work-item aggregates cannot promise atomic dispatch of a batch.
   A future multi-item CLI must return per-item receipts/failures and resume only unfinished work on explicit
   retry. The spike permits one changed item per submission. Offline means an error, with the original draft
   still on disk. Do not queue background sends.
   `inventory-import@61e8983749:explorations/federated-knowledge/design/00-spine.md:23`

**Convergence contract.** Let `M` be the editable view (envelope and ordered blocks). Exclude derived spans.
For a fixed format and base, `parse(render(M)) = M`. For every accepted encoding `e`,
`render(parse(render(parse(e)))) = render(parse(e))`. Compare that canonical rendering with the captured bytes:
report exact, or give the reason and diff (line endings, whitespace, field order, or block order). Preserve order
in the parsed view. A later publication renderer may sort by item. Never normalize a Unicode spelling inside a
domain string. Keep the raw byte hash, normalized editable-fields hash and domain proposal digest separate. The
last follows the packet's JCS profile and route-enriched data. [RFC 8785][jcs] · L18-6.
`inventory-import@61e8983749:explorations/federated-knowledge/design/02-domain-design.md:320`

A submission receipt means **pending**. The accepted projection can still show Blocked while the editor's draft
says Cleared. After a signed ruling and with no more edits, available storage and a functioning projector, a
generation whose checkpoint covers that receipt yields exactly the authorized fold and canonical renderer at that
checkpoint. Reject leaves the accepted facts as before and returns the review status separately. A stalled projector
reports its checkpoint and lag. Convergence requires connectivity. Build each new generation
in a fresh location and publish its complete manifest atomically. The writable copy is never a background render
destination. This avoids overwriting a newer external save between a checksum check and rename. If the raw edit
cannot round-trip, identify the cause and give the byte diff where authorized, including after a ruling.
The log regenerates a clean authorized view. Recovering the original draft formatting requires its retained bytes.
`inventory-import@61e8983749:explorations/federated-knowledge/design/02-domain-design.md:342`

**Type sketch.** The packet's named value schemas below stand for the proposed contract types. The manifest is a
trusted adapter input constructed after authorization. `fileId` and `token` are opaque lookup keys. A `Ready`
value contains route inputs awaiting evidence checks, never accepted events. All offsets below are half-open UTF-8
byte offsets. The sketch uses the packet's domain values and the repository's tagged unions.
`inventory-import@61e8983749:explorations/federated-knowledge/design/00-spine.md:176`
`inventory-import@61e8983749:docs/standards/schema-first.md:198`

```ts
import * as S from "effect/Schema"

const BlockId = S.String.check(S.isPattern(
  /^c-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
)).pipe(S.brand("BlockId"))

class ClaimFields extends S.Opaque<ClaimFields>()(S.Struct({
  state: BlockerState, reason: Reason, validFrom: S.DateTimeUtcFromString,
  correction: S.OptionFromNullOr(Correction), support: S.NonEmptyArray(Pointer), probes: S.Array(Probe)
})) {}

class Block extends S.Opaque<Block>()(S.Struct({ id: BlockId, item: WorkItemRef, claim: ClaimFields })) {}

class Slot extends S.Opaque<Slot>()(S.Struct({
  id: BlockId, item: WorkItemRef, head: Revision, withdrawn: S.Boolean,
  published: S.Option(Block), fieldsDigest: S.Option(Digest)
})) {}

class RenderedFile extends S.Opaque<RenderedFile>()(S.Struct({
  format: S.Literal("knowledge-edit/1"), fileId: S.String, token: S.String,
  organizationId: OrganizationId, checkpoint: S.String, slots: S.Array(Slot),
  blockOrder: S.Array(BlockId), bytes: S.Uint8Array
})) {}

class FileEdit extends S.Opaque<FileEdit>()(S.Struct({
  path: S.String, bytes: S.Option(S.Uint8Array), otherPathsForFileId: S.Array(S.String)
})) {}

class ProposalInput extends S.Opaque<ProposalInput>()(S.Struct({
  block: Block, organizationId: OrganizationId, expectedHead: Revision
})) {}

const Issue = S.TaggedUnion({
  InvalidSyntax: { detail: S.String }, UnsupportedEdit: { detail: S.String },
  UnknownBase: {}, FileIdCollision: { paths: S.Array(S.String) }, ForbiddenScope: {},
  MissingId: {}, UnknownId: { id: S.String }, DuplicateId: { id: BlockId },
  WrongItem: { id: BlockId }, RemovedClaim: { id: BlockId }, MissingFile: {},
  MissingIntent: { field: S.String }, HeadConflict: { item: WorkItemRef, base: Revision, now: Revision },
  WithdrawnItem: { item: WorkItemRef }, MultipleChanges: {}
})
class Diagnostic extends S.Opaque<Diagnostic>()(S.Struct({
  issue: Issue, span: S.Option(S.Tuple([S.Int, S.Int]))
})) {}
const ReconcileOutcome = S.TaggedUnion({
  Unchanged: {}, Refresh: { currentToken: S.String },
  PresentationOnly: { reasons: S.NonEmptyArray(S.String), canonicalBytes: S.Uint8Array },
  Ready: {
    inputs: S.NonEmptyArray(ProposalInput), presentation: S.Array(S.String),
    canonicalBytes: S.Uint8Array, inputBytesDigest: Digest
  },
  Refused: { diagnostics: S.NonEmptyArray(Diagnostic) }
})

const AvailableBase = S.Option(RenderedFile)

declare function reconcile(
  base: typeof AvailableBase.Type,
  edited: typeof FileEdit.Type,
  current: typeof RenderedFile.Type
): typeof ReconcileOutcome.Type
```

The adapter supplies current slots for the same authorized view even if its token differs. Absence of a trusted
base produces `UnknownBase`. An untouched draft with a newer accepted view returns `Refresh`. The shell diffs
canonical bytes against captured bytes. Access denial leaves the item anonymous. A missing file carries no bytes.
Only the shell reads a file, obtains a credential, assigns transport IDs, fetches evidence, submits commands or
materializes a new generation.
`inventory-import@61e8983749:explorations/federated-knowledge/design/00-spine.md:229`

## Tests

Proposed TDD order. Each row specifies an observable failure. The first eight can use pure fixtures. The last two
need the route/renderer boundary. The reference answers follow the mechanism above and the T-17 fold.
`inventory-import@61e8983749:explorations/federated-knowledge/design/00-spine.md:483`

1. **Golden base.** Render T-17 v1 twice. Both byte strings and raw hashes match. Parse them to the same editable
   fields, slot and order. Reconcile either against the matching manifest and get `Unchanged`, with zero commands.
2. **Presentation.** Change CRLF, list markers, field order and JSON spacing. Include non-BMP text to check byte
   spans. Get only declared presentation differences and a stable canonical render on the second pass. NFC/NFD
   inside actual string data must remain distinguishable.
3. **Single correction.** Edit the fixture with sed, then produce the same edit by replacing the whole file. Each
   plan has one identical T-17 input: Cleared, Changed, explicit Dec 2 10:00 UTC, same dependency, cited pointer,
   named probe, expected v1. No fabricated answer, actor or transaction time occurs in the plan.
4. **Insert and move.** Add a first claim in a reserved empty slot and reorder existing blocks with identical
   display text. Exactly the new claim proposes, with head zero and no correction. Rename the file: same result.
   A stable ID moving and changing in one edit yields one proposal. A second simultaneous copy refuses both.
5. **Lost identity.** Copy-paste a block, strip one or all IDs, swap IDs between item headings, or split/merge the
   blocks. Include an ID inside a code example. Expected results are precise duplicate/missing/mismatched or
   unsupported diagnostics. Neither input file changes and dispatch receives zero calls.
6. **Lost intent.** Delete a block or its file, rewrite only a generated sentence, omit valid time or correction,
   add a duplicate key, spoof an accepted status, or put a purported signed ruling in prose. Each refuses with
   its location or missing-file reason. Check a first claim with an explicit null correction succeeds.
7. **Three writers.** B has A and C. The editor changes A while the log publishes C: only A proposes. If another
   writer changes A's reason while the editor changes its probe, refuse. Repeat after A changes away and back to
   the same bytes at a newer revision, and after a withdrawal. Pending-only stream growth is safe.
8. **Wrong base and adversarial bytes.** Present another tenant's token, an expired token, a forged item revision,
   malformed UTF-8, a truncated list, and a duplicate frontmatter selector. Get refusal without leaking another
   tenant's content. Parse a half-written file which happens to be valid: no submission happens merely on save.
9. **One dispatch across failures.** Race a new publication between planning and dispatch. Expect `HeadMoved`.
   Separately interrupt after the server commits but before receipt is saved. Retry identical bytes with the
   original IDs and recover one receipt. A different actor must not receive it. A failing dependency probe or
   unreachable server yields an error. No silent publish, duplicate, offline delivery, or draft rewrite.
10. **Replay and review.** While Cleared waits, accepted reads stay Blocked. Return it and inspect both views.
    In a fresh run accept on Dec 3 09:00. Read Dec 2 10:00 with knowledge cutoffs either side of acceptance and
    obtain Blocked then Cleared. Crash midway through render, rescan after a missed change, and compare the complete
    regenerated view at the receipt to a clean replay. A newer editor save remains byte-identical throughout.

## Failure modes

| What a user sees | Response and recovery |
| --- | --- |
| A plausible move has two matching sources | Point to both spans. Restore the original marker or split the draft. |
| A formatter strips IDs or rewrites a field | Retain the bytes, show the field and base, refuse lost identity. |
| A save contains only the first complete claim | Treat saves as drafts. Submit only explicitly captured bytes. |
| The base disappeared or the same item advanced | Return the new authorized view and keep the draft for re-edit. |
| Commit trailers describe several different edits | Require per-claim correction and valid time in the block. |
| The domain refuses a probe or a future start | Return the domain reason and preserve the draft. |
| A submit succeeds but a response or render is lost | Recover the receipt, then regenerate at its checkpoint. |
| The editor only changes layout | Return the canonical diff, leave accepted facts and the working copy alone. |
| An accepted read omits private review data | Keep that data off the public file surface and out of its digest. |

These responses follow L18-1 through L18-10. A correct renderer cannot reconstruct intent that never entered the
file, nor attribute an edit to the person whose name appears in a Git commit. Domain checks still have to run on
the server.

## Open questions for Benjamin

No decision is needed for this source audit. One product choice would matter if the later file-surface gate opens.
The pilot's signed review, two clocks, scopes and offline rule already have decisions.
`inventory-import@61e8983749:explorations/federated-knowledge/design/00-spine.md:23`

**What should a prose-only edit to a published claim do in a first user-facing version?**

1. **Explain the supported fields (recommended).** Show the nearest claim and its editable fields, retain the
   writer's words and send nothing. This keeps the agent and a human on the same explicit proposal contract.
2. **Offer a private draft note.** After the writer chooses a claim and supplies the required fields, allow the
   wording to accompany that proposal in Benjamin's review queue. This adds a private editing and retention path.
3. **Keep files read-only for published claims.** Put the draft in a separate Markdown template and use the
   existing CLI route to propose. Choose this if the paired edit shows that mixing read and write confuses users.

[gitdiff]: https://git-scm.com/docs/gitdiffcore
[gumtree]: https://github.com/GumTreeDiff/gumtree
[xmldiff]: https://xmldiff.readthedocs.io/en/stable/api.html
[obs]: https://obsidian.md/help/links
[foam]: https://github.com/foambubble/foam/blob/main/docs/user/features/wikilinks.md
[org]: https://orgmode.org/manual/Handling-Links.html
[dendron]: https://github.com/dendronhq/dendron/blob/master/packages/common-all/src/types/foundation.ts
[logref]: https://github.com/logseq/docs/blob/master/pages/Block%20Reference.md
[logeditor]: https://github.com/logseq/og/blob/master/src/main/frontend/handler/editor.cljs#L1944-L1985
[notion]: https://developers.notion.com/reference/block
[notionmd]: https://developers.notion.com/guides/data-apis/working-with-markdown-content
[affine]: https://github.com/toeverything/AFFiNE
[blocks]: https://blocksuite.io/guide/store
[yjs]: https://docs.yjs.dev/api/relative-positions
[peritext]: https://www.inkandswitch.com/peritext/
[autochanges]: https://automerge.org/docs/reference/glossary/
[autotext]: https://automerge.org/docs/reference/documents/text/
[mdast]: https://github.com/syntax-tree/mdast
[unist]: https://github.com/syntax-tree/unist
[remark]: https://github.com/remarkjs/remark/tree/main/packages/remark-stringify
[mdit]: https://github.com/markdown-it/markdown-it/blob/14.1.0/lib/token.mjs
[tsmd]: https://github.com/tree-sitter-grammars/tree-sitter-markdown
[dolt]: https://www.dolthub.com/docs/concepts/dolt/git/conflicts/
[pijul]: https://pijul.org/manual/theory.html
[fossil]: https://fossil-scm.org/home/doc/trunk/www/fileformat.wiki
[logwhy]: https://discuss.logseq.com/t/why-the-database-version-and-how-its-going/26744
[logsplit]: https://logseq.io/p/e3YDyX5AYr
[logdb]: https://github.com/logseq/docs/blob/master/db-version.md
[logchanges]: https://github.com/logseq/docs/blob/master/db-version-changes.md
[fossilwiki]: https://fossil-scm.org/home/help/wiki
[gollum]: https://github.com/gollum/gollum
[obsgit]: https://github.com/Vinzent03/obsidian-git
[gitobjects]: https://git-scm.com/book/en/v2/Git-Internals-Git-Objects
[letta]: https://docs.letta.com/configuration/memory
[record]: https://pijul.org/manual/reference/record.html
[lettablocks]: https://docs.letta.com/v1-sdk/memory/memory-blocks
[watch]: https://nodejs.org/api/fs.html#caveats
[hooks]: https://git-scm.com/docs/githooks
[foampub]: https://github.com/foambubble/foam/blob/main/docs/user/publishing/publish-to-github-pages.md
[ghpush]: https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#push
[jcs]: https://www.rfc-editor.org/rfc/rfc8785
