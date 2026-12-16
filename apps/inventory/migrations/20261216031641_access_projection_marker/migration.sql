-- Add accessProjectionMarker, the marker an access projection leaves for each event it applied, keyed by the
-- organization, the projection, and the event's stream and number. MemberRows writes one per Organization event, in
-- the same batch as the member row and the people line it writes, every other statement conditional on its absence,
-- so an event handed twice writes once. It starts empty: the model starts empty, and no stored row is carried in.
CREATE TABLE `accessProjectionMarker` (
	`organizationId` text NOT NULL,
	`projection` text NOT NULL,
	`stream` text NOT NULL,
	`seq` integer NOT NULL,
	CONSTRAINT `accessProjectionMarker_pk` PRIMARY KEY(`organizationId`, `projection`, `stream`, `seq`),
	CONSTRAINT `fk_accessProjectionMarker_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "accessProjectionMarker_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "accessProjectionMarker_projection_encoded" CHECK(typeof("projection") = 'text'),
	CONSTRAINT "accessProjectionMarker_stream_encoded" CHECK(typeof("stream") = 'text'),
	CONSTRAINT "accessProjectionMarker_seq_encoded" CHECK(typeof("seq") = 'integer')
);
