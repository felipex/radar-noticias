-- Fontes cadastradas pela página (só RSS/Atom). As fontes fixas continuam em src/sources.ts.
CREATE TABLE IF NOT EXISTS custom_sources (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  category   TEXT NOT NULL,
  url        TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);
-- Categorias criadas pela página (além de IA e Embarcados, que ficam no código).
CREATE TABLE IF NOT EXISTS categories (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL
);
-- Fontes desativadas (fixas ou cadastradas): não entram na coleta.
CREATE TABLE IF NOT EXISTS disabled_sources (
  source_id   TEXT PRIMARY KEY,
  disabled_at TEXT NOT NULL
);
