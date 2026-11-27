CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY,production_id TEXT NOT NULL,title TEXT NOT NULL,type TEXT NOT NULL,file_name TEXT NOT NULL,object_key TEXT NOT NULL UNIQUE,content_type TEXT NOT NULL,size INTEGER NOT NULL DEFAULT 0,external INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_media_production ON media(production_id);
CREATE INDEX IF NOT EXISTS idx_media_external ON media(external);
