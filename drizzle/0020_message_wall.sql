CREATE TABLE IF NOT EXISTS wall_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 160),
  color TEXT NOT NULL CHECK(color IN ('yellow', 'pink', 'blue', 'green')),
  category TEXT NOT NULL CHECK(category IN ('today', 'wish', 'cheer')),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS wall_messages_created_idx ON wall_messages(created_at, id);
CREATE TABLE IF NOT EXISTS wall_reactions (
  message_id INTEGER NOT NULL REFERENCES wall_messages(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY(message_id, user_id)
);
CREATE TABLE IF NOT EXISTS wall_reports (
  message_id INTEGER NOT NULL REFERENCES wall_messages(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY(message_id, user_id)
);
