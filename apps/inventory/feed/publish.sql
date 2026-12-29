-- Publishes the copy's one table to Electric by hand, on every `feed up`. Electric's role owns nothing, so it cannot
-- publish another. The full identity gives a reader the whole of a row that was deleted.
\set ON_ERROR_STOP on
alter table "comparisonRow" replica identity full;
grant select on "comparisonRow" to inventory_electric, inventory_reader;
select not exists (select from pg_publication where pubname = 'electric_publication_default') as absent \gset
\if :absent
create publication electric_publication_default;
\endif
alter publication electric_publication_default set table "comparisonRow";
