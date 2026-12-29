-- The feed's three roles, made once in an empty database by the image's entrypoint. The relay owns the copy's tables,
-- Electric replicates them, and the site's Worker looks up which build is published. None is a superuser.
\set ON_ERROR_STOP on
\getenv relay FEED_RELAY_PASSWORD
\getenv electric FEED_ELECTRIC_PASSWORD
\getenv reader FEED_READER_PASSWORD

create role inventory_relay login password :'relay';
create role inventory_electric login replication password :'electric';
create role inventory_reader login password :'reader';

revoke all on database feed from public;
revoke all on schema public from public;
grant connect, create on database feed to inventory_relay;
grant connect on database feed to inventory_electric, inventory_reader;
grant usage, create on schema public to inventory_relay;
grant usage on schema public to inventory_electric, inventory_reader;
