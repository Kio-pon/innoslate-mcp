-- One row per address with an open code, under a keyed hash of the address. No address is written anywhere.
CREATE TABLE IF NOT EXISTS codes (who TEXT PRIMARY KEY, hash TEXT NOT NULL, sent INTEGER NOT NULL, until INTEGER NOT NULL, tries INTEGER NOT NULL);
-- How often something was asked for in the last hour: per address and per network, both under a keyed hash.
CREATE TABLE IF NOT EXISTS counts (what TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL);
