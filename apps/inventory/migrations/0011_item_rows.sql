-- ItemRowStore's tables: the rows the ItemRows projection writes from each item's events, kept apart from today's
-- `item`, `importReplaced` and `itemSearch` until move 4 (decision of 2026-11-29, "Own tables until move 4").
-- Each holds the model's own words: the record as one text (`fields`) and the version as the id of the change that
-- made it, never a counter. The projection's markers are rows of `projectionMarker` with projection 'ItemRows',
-- the item's instance in `importId` (an `ItemRemoved` names no import), so a redelivery after a removal still finds
-- its organization.
-- itemRow is each stored item's row by its instance, as its create wrote it; a replace and a restore change only
-- `fields` and `version`, a removal deletes it.
-- itemRowCopy is every copy a replace put aside, keyed by the place of the replace's event, `restored` set once a
-- take-back puts it back.

CREATE TABLE itemRow (
  organizationId TEXT NOT NULL REFERENCES organization (id),
  item TEXT NOT NULL,
  createdBy TEXT NOT NULL,
  importId TEXT NOT NULL,
  confirm TEXT NOT NULL,
  sourceRow INTEGER NOT NULL CHECK (sourceRow >= 1),
  sourcePart INTEGER NOT NULL CHECK (sourcePart >= 0),
  fields TEXT NOT NULL,
  version TEXT NOT NULL,
  PRIMARY KEY (organizationId, item)
);

CREATE TABLE itemRowCopy (
  organizationId TEXT NOT NULL REFERENCES organization (id),
  item TEXT NOT NULL,
  stream TEXT NOT NULL,
  seq INTEGER NOT NULL,
  importId TEXT NOT NULL,
  confirm TEXT NOT NULL,
  replacedById TEXT NOT NULL,
  fields TEXT NOT NULL,
  version TEXT NOT NULL,
  replacedBy TEXT NOT NULL,
  restored INTEGER NOT NULL DEFAULT 0 CHECK (restored IN (0, 1)),
  PRIMARY KEY (organizationId, item, stream, seq)
);
CREATE INDEX itemRowCopy_restoring ON itemRowCopy (organizationId, item, importId, restored, replacedBy);
