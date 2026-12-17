-- Add the knowledge model's read rows on D1. knowledgeRow holds one row for each projection (VersionRows,
-- ProposalRows) and work item stream, with the number of the last event it applied; knowledgeProjectionMarker holds
-- one row for each event a projection applied, inserted last in its batch with its number read back from the row, so
-- a batch whose row moved since it was read, or whose event was applied already, fails whole. Both start empty: the
-- knowledge model starts empty, and no stored row is carried in.
CREATE TABLE `knowledgeProjectionMarker` (
	`projection` text NOT NULL,
	`stream` text NOT NULL,
	`seq` integer NOT NULL,
	CONSTRAINT `knowledgeProjectionMarker_pk` PRIMARY KEY(`projection`, `stream`, `seq`),
	CONSTRAINT "knowledgeProjectionMarker_projection_encoded" CHECK(typeof("projection") = 'text'),
	CONSTRAINT "knowledgeProjectionMarker_stream_encoded" CHECK(typeof("stream") = 'text'),
	CONSTRAINT "knowledgeProjectionMarker_seq_encoded" CHECK(typeof("seq") = 'integer')
);
--> statement-breakpoint
CREATE TABLE `knowledgeRow` (
	`projection` text NOT NULL,
	`stream` text NOT NULL,
	`seq` integer NOT NULL,
	`state` text NOT NULL,
	CONSTRAINT `knowledgeRow_pk` PRIMARY KEY(`projection`, `stream`),
	CONSTRAINT "knowledgeRow_projection_encoded" CHECK(typeof("projection") = 'text'),
	CONSTRAINT "knowledgeRow_stream_encoded" CHECK(typeof("stream") = 'text'),
	CONSTRAINT "knowledgeRow_seq_encoded" CHECK(typeof("seq") = 'integer'),
	CONSTRAINT "knowledgeRow_state_encoded" CHECK(typeof("state") = 'text')
);
