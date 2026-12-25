CREATE TABLE players (
  id TEXT PRIMARY KEY NOT NULL,
  handle TEXT NOT NULL COLLATE NOCASE UNIQUE,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE friendships (
  a TEXT NOT NULL,
  b TEXT NOT NULL,
  requester TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending','accepted')),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(a,b),
  FOREIGN KEY(a) REFERENCES players(id),
  FOREIGN KEY(b) REFERENCES players(id)
);
--> statement-breakpoint
CREATE TABLE matches (
  id TEXT PRIMARY KEY NOT NULL,
  white_id TEXT NOT NULL REFERENCES players(id),
  black_id TEXT NOT NULL REFERENCES players(id),
  state TEXT NOT NULL,
  history TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'active',
  winner_id TEXT REFERENCES players(id),
  mode TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX matches_white ON matches(white_id,updated_at);
--> statement-breakpoint
CREATE INDEX matches_black ON matches(black_id,updated_at);
--> statement-breakpoint
CREATE TABLE active_slots (
  player_id TEXT PRIMARY KEY NOT NULL REFERENCES players(id),
  match_id TEXT NOT NULL REFERENCES matches(id)
);
--> statement-breakpoint
CREATE TABLE queue (
  player_id TEXT PRIMARY KEY NOT NULL REFERENCES players(id),
  joined_at INTEGER NOT NULL,
  seen_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX queue_seen ON queue(seen_at,joined_at);
--> statement-breakpoint
CREATE TABLE invites (
  id TEXT PRIMARY KEY NOT NULL,
  sender TEXT NOT NULL REFERENCES players(id),
  recipient TEXT NOT NULL REFERENCES players(id),
  status TEXT NOT NULL DEFAULT 'pending',
  match_id TEXT REFERENCES matches(id),
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX invites_sender ON invites(sender,status,created_at);
--> statement-breakpoint
CREATE INDEX invites_recipient ON invites(recipient,status,created_at);
