CREATE TABLE IF NOT EXISTS articles (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id    TEXT NOT NULL,
  url          TEXT NOT NULL UNIQUE,
  title        TEXT NOT NULL,
  summary      TEXT NOT NULL DEFAULT '',
  published_at TEXT,
  fetched_at   TEXT NOT NULL,
  read_at      TEXT,
  starred      INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_articles_sort ON articles (COALESCE(published_at, fetched_at) DESC);
CREATE INDEX IF NOT EXISTS idx_articles_source ON articles (source_id);
CREATE INDEX IF NOT EXISTS idx_articles_unread ON articles (read_at);

CREATE TABLE IF NOT EXISTS article_tags (
  article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  tag        TEXT NOT NULL,
  auto       INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (article_id, tag)
);
CREATE INDEX IF NOT EXISTS idx_tags_tag ON article_tags (tag);

CREATE TABLE IF NOT EXISTS source_status (
  source_id     TEXT PRIMARY KEY,
  last_run      TEXT,
  last_ok       TEXT,
  last_error    TEXT,
  last_found    INTEGER,
  last_inserted INTEGER
);
