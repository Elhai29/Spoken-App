-- סכמת SPOKEN ל-Cloudflare D1.
-- הרצה: npx wrangler d1 execute spoken-db --remote --file=./schema.sql

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  -- NULL = מנהל שמונה מראש ועדיין לא נרשם; בהרשמה הסיסמה תישמר כאן.
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'user',
  permissions TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS participants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  style TEXT NOT NULL DEFAULT 'ספוקן וורד',
  photo_key TEXT,
  in_next_show INTEGER NOT NULL DEFAULT 0,
  videos TEXT NOT NULL DEFAULT '[]',
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS shows (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  title TEXT NOT NULL DEFAULT 'מופע SPOKEN',
  date_iso TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  tickets_url TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  show_date_iso TEXT NOT NULL,
  title TEXT NOT NULL,
  question TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS rsvps (
  notification_id TEXT NOT NULL,
  username TEXT NOT NULL,
  choice TEXT NOT NULL CHECK (choice IN ('audience', 'reader', 'not-coming')),
  answered_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (notification_id, username)
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  subscription TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS auditions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  style TEXT NOT NULL DEFAULT '',
  about TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- מופע placeholder בתאריך שעבר: האפליקציה תציג "מופע חדש יפורסם בקרוב"
-- עד שאלחי יקבע מועד אמיתי.
INSERT OR IGNORE INTO shows (id, title, date_iso, location, note, tickets_url)
VALUES (1, 'מופע SPOKEN', '2026-06-18T20:30:00', 'מועדון הופעות, תל אביב', 'הכניסה דרך החניון האחורי 🚗', '');

-- אותם משתתפים כמו ב-data.js: אלחי ודנה במופע הקרוב, יוסי ומיכל לא.
INSERT OR IGNORE INTO participants (id, name, username, style, photo_key, in_next_show, videos, sort_order) VALUES
  ('1', 'אלחי', 'אלחי', 'שירה מדוברת וקטעי מעבר', NULL, 1,
   '[{"id":"v1","title":"מילים ברוח","url":null}]', 1),
  ('2', 'דנה', 'דנה', 'ספוקן וורד נוקב', NULL, 1,
   '[{"id":"v2","title":"שירת רחוב","url":null},{"id":"v3","title":"זמן שאבד","url":null}]', 2),
  ('3', 'יוסי', 'יוסי', 'ראפ', NULL, 0, '[]', 3),
  ('4', 'מיכל', 'מיכל', 'פופ אקוסטי', NULL, 0, '[]', 4);
