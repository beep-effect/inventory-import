/**
 * The steps that make the copy's PostgreSQL tables. A database keeps the statements it was given, so append a step and
 * never change one.
 *
 * @packageDocumentation
 */

/**
 * The table in which a database records the steps it holds. It is not the ledger of the sign-in tables.
 *
 * @category constants
 */
export const comparisonLedger = "comparisonMigrations"

/**
 * Every step, oldest first. The ids and keys sort by code point, whatever the database's own language is.
 *
 * @category constants
 */
export const comparisonMigrations: ReadonlyArray<ReadonlyArray<string>> = [
  [
    `create table "comparisonBuild" (
    "organizationId" text collate "C" primary key,
    source text not null,
    position bigint not null constraint "comparisonBuild_position_natural" check (position >= 0),
    generation uuid not null,
    standing text not null
      constraint "comparisonBuild_standing_known" check (standing in ('Filling', 'Replaying', 'Published'))
  )`,
    `create table "comparisonRow" (
    "organizationId" text collate "C" not null,
    generation uuid not null,
    key text collate "C" not null,
    position bigint not null constraint "comparisonRow_position_natural" check (position >= 0),
    format integer not null default 1 constraint "comparisonRow_format_known" check (format = 1),
    body text not null,
    constraint "comparisonRow_pk" primary key ("organizationId", generation, key)
  )`
  ],
  // The rows take the form a browser reads. A copy in the earlier form is dropped, and the next relay builds it again.
  [
    `drop table "comparisonRow"`,
    `delete from "comparisonBuild"`,
    `create table "comparisonRow" (
    "organizationId" text collate "C" not null,
    generation uuid not null,
    kind text not null constraint "comparisonRow_kind_known" check (kind in ('Item', 'Coverage')),
    item text collate "C" not null,
    position bigint not null constraint "comparisonRow_position_natural" check (position >= 0),
    format integer not null default 1 constraint "comparisonRow_format_known" check (format = 1),
    body text not null,
    constraint "comparisonRow_pk" primary key ("organizationId", generation, item)
  )`
  ]
]
