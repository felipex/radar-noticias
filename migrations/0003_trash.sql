-- Lixeira: artigos descartados ficam aqui até serem apagados.
ALTER TABLE articles ADD COLUMN trashed_at TEXT;
CREATE INDEX IF NOT EXISTS idx_articles_trashed ON articles (trashed_at);
-- Endereços apagados: impedem que o artigo volte na próxima atualização.
CREATE TABLE IF NOT EXISTS deleted_urls (url TEXT PRIMARY KEY, deleted_at TEXT NOT NULL);
