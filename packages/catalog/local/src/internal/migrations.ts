/**
 * Append-only statements bundled with the worker. Each inner list runs in the owner's migration transaction.
 *
 * @packageDocumentation
 */

/**
 * The complete migration history for private workspaces.
 *
 * @category constants
 */
export const migrations = [
  [
    `create table "privateDraft" (
    id uuid primary key, head text not null, reviewing boolean not null,
    reader integer not null default 1 constraint "privateDraft_reader_known" check (reader = 1),
    revision integer not null default 0 constraint "privateDraft_revision_natural" check (revision >= 0),
    cursor integer not null default 0 constraint "privateDraft_cursor_valid" check (cursor between 0 and revision)
  )`,
    `create table "privatePiece" (
    draft uuid not null references "privateDraft"(id) on delete cascade,
    seq integer not null constraint "privatePiece_seq_natural" check (seq >= 0),
    body text not null, primary key (draft, seq)
  )`,
    `create table "privatePress" (
    id uuid not null unique,
    draft uuid not null references "privateDraft"(id) on delete cascade,
    seq integer not null constraint "privatePress_seq_natural" check (seq >= 0),
    body text not null, primary key (draft, seq)
  )`
  ],
  ['create table "privateProbe" (nonce uuid primary key)'],
  [
    `create table "comparisonReplica" (
    item text primary key, sku text not null constraint "comparisonReplica_sku_unique" unique,
    generation uuid not null, body text not null
  )`,
    `create table "comparisonCheckpoint" (
    single boolean primary key default true constraint "comparisonCheckpoint_single" check (single),
    handle text not null, reached text not null, "organizationId" text, marker text
  )`,
    `create table "comparisonRow" (sku text primary key, body text not null)`,
    `create table "comparisonCoverage" (
    single boolean primary key default true constraint "comparisonCoverage_single" check (single),
    marker text not null, "verifiedAt" text not null, "current" boolean not null
  )`
  ],
  [
    `create table "sharedDraft" (
    draft uuid primary key references "privateDraft"(id) on delete cascade,
    state text not null, paused boolean not null default false,
    opening integer not null default 0 constraint "sharedDraft_opening_natural" check (opening >= 0),
    run uuid
  )`,
    `create table "sharedChoice" (
    id uuid not null unique,
    draft uuid not null references "sharedDraft"(draft) on delete cascade,
    seq integer not null constraint "sharedChoice_seq_natural" check (seq >= 0),
    opening integer not null constraint "sharedChoice_opening_natural" check (opening >= 0),
    intent text not null, delivery text not null, primary key (draft, seq)
  )`
  ],
  // A workbook's draft has reader 2. A build without this step refuses the whole database as newer, and leaves it as
  // it is, before it would call that draft damaged.
  [
    'alter table "privateDraft" drop constraint "privateDraft_reader_known"',
    'alter table "privateDraft" add constraint "privateDraft_reader_known" check (reader in (1, 2))'
  ]
]
