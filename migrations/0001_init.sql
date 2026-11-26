-- Room Split schema v1. Money is whole taka (INTEGER). Times are UTC ISO-8601 text.
-- The database enforces the PRD's rules too, so an API bug can't store bad rows.

CREATE TABLE rooms (
  id         INTEGER PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at TEXT
);

CREATE TABLE members (
  id      INTEGER PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES rooms (id) ON DELETE CASCADE,
  name    TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 30),
  active  INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  UNIQUE (room_id, name)
);

CREATE TABLE expenses (
  id         INTEGER PRIMARY KEY,
  room_id    INTEGER NOT NULL REFERENCES rooms (id) ON DELETE CASCADE,
  payer_id   INTEGER NOT NULL REFERENCES members (id),
  amount     INTEGER NOT NULL CHECK (typeof(amount) = 'integer' AND amount BETWEEN 1 AND 100000),
  note       TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 200),
  spent_on   TEXT NOT NULL,
  version    INTEGER NOT NULL DEFAULT 1,
  idem_key   TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at TEXT,
  UNIQUE (room_id, idem_key)
);
CREATE INDEX expenses_room_spent ON expenses (room_id, spent_on);

CREATE TABLE expense_shares (
  expense_id INTEGER NOT NULL REFERENCES expenses (id) ON DELETE CASCADE,
  member_id  INTEGER NOT NULL REFERENCES members (id),
  PRIMARY KEY (expense_id, member_id)
);

CREATE TABLE settlements (
  id         INTEGER PRIMARY KEY,
  room_id    INTEGER NOT NULL REFERENCES rooms (id) ON DELETE CASCADE,
  from_id    INTEGER NOT NULL REFERENCES members (id),
  to_id      INTEGER NOT NULL REFERENCES members (id),
  amount     INTEGER NOT NULL CHECK (typeof(amount) = 'integer' AND amount BETWEEN 1 AND 100000),
  method     TEXT NOT NULL CHECK (method IN ('bkash', 'cash')),
  idem_key   TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at TEXT,
  CHECK (from_id <> to_id),
  UNIQUE (room_id, idem_key)
);
CREATE INDEX settlements_room ON settlements (room_id);

CREATE TABLE log (
  id          INTEGER PRIMARY KEY,
  room_id     INTEGER NOT NULL REFERENCES rooms (id) ON DELETE CASCADE,
  actor_name  TEXT NOT NULL,
  action      TEXT NOT NULL,
  before_json TEXT,
  after_json  TEXT,
  at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX log_room ON log (room_id, id);
CREATE INDEX members_room ON members (room_id);
