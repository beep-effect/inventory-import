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
  ['create table "privateProbe" (nonce uuid primary key)']
]
