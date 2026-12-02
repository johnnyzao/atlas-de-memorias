CREATE TABLE library (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL DEFAULT 0,
  bytes INTEGER NOT NULL DEFAULT 0 CHECK (bytes >= 0),
  settings TEXT NOT NULL DEFAULT '{}'
);
INSERT INTO library (id) VALUES (1);

CREATE TABLE photos (
  id TEXT PRIMARY KEY,
  album_id TEXT NOT NULL,
  original_type TEXT NOT NULL,
  filename TEXT NOT NULL,
  bytes INTEGER NOT NULL CHECK (bytes > 0),
  created_at INTEGER NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('pending', 'ready', 'live', 'cleaning'))
);
CREATE INDEX photos_cleanup ON photos (state, created_at);

CREATE TRIGGER reserve_photo_bytes AFTER INSERT ON photos
BEGIN UPDATE library SET bytes = bytes + NEW.bytes WHERE id = 1; END;

CREATE TRIGGER free_photo_bytes AFTER DELETE ON photos
BEGIN UPDATE library SET bytes = bytes - OLD.bytes WHERE id = 1; END;

CREATE TABLE albums (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL
);

CREATE TRIGGER require_photos_on_insert BEFORE INSERT ON albums
WHEN EXISTS (
  SELECT 1 FROM json_each(NEW.data, '$.photos') AS item
  LEFT JOIN photos AS p ON p.id = json_extract(item.value, '$.id')
  WHERE p.id IS NULL OR p.album_id <> NEW.id OR p.state NOT IN ('ready', 'live')
)
BEGIN SELECT RAISE(ABORT, 'atlas_photo_unavailable'); END;

CREATE TRIGGER require_photos_on_update BEFORE UPDATE OF data ON albums
WHEN EXISTS (
  SELECT 1 FROM json_each(NEW.data, '$.photos') AS item
  LEFT JOIN photos AS p ON p.id = json_extract(item.value, '$.id')
  WHERE p.id IS NULL OR p.album_id <> NEW.id OR p.state NOT IN ('ready', 'live')
)
BEGIN SELECT RAISE(ABORT, 'atlas_photo_unavailable'); END;

CREATE TRIGGER publish_photos_on_insert AFTER INSERT ON albums
BEGIN
  UPDATE photos SET state = 'live' WHERE state = 'ready' AND id IN (
    SELECT json_extract(value, '$.id') FROM json_each(NEW.data, '$.photos')
  );
END;

CREATE TRIGGER publish_photos_on_update AFTER UPDATE OF data ON albums
BEGIN
  UPDATE photos SET state = 'live' WHERE state = 'ready' AND id IN (
    SELECT json_extract(value, '$.id') FROM json_each(NEW.data, '$.photos')
  );
END;
