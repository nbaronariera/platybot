-- Esquema idempotente: se aplica en cada arranque. Todo el estado del bot vive aquí,
-- así que reiniciarse tras una caída es releer estas tablas (ver docs/recovery).

CREATE TABLE IF NOT EXISTS mailboxes (
  user_id    TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL,
  guild_id   TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_id     TEXT NOT NULL,
  recipient_id  TEXT NOT NULL,
  body          TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'pending', -- pending|scheduled|held|delivered|cancelled
  delivery_turn INTEGER,                          -- turno en que se entrega (NULL si pending/held)
  created_at    INTEGER NOT NULL,
  delivered_at  INTEGER
);
CREATE INDEX IF NOT EXISTS idx_messages_status ON messages(status);

-- Estado de turno global (una sola fila, id=1).
CREATE TABLE IF NOT EXISTS turn_state (
  id           INTEGER PRIMARY KEY CHECK (id = 1),
  current_turn INTEGER NOT NULL DEFAULT 1,
  deadline     INTEGER,                    -- epoch ms; NULL si no fijada
  umpire_notified INTEGER NOT NULL DEFAULT 0 -- 1 si ya se avisó al umpire este turno
);
INSERT OR IGNORE INTO turn_state (id, current_turn) VALUES (1, 1);

-- Acción de turno por jugador (REPLACE si reenvía dentro del mismo turno).
CREATE TABLE IF NOT EXISTS actions (
  turn        INTEGER NOT NULL,
  player_id   TEXT NOT NULL,
  player_name TEXT NOT NULL,
  player_role TEXT NOT NULL,
  body        TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  PRIMARY KEY (turn, player_id)
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT
);

-- Campos de stats configurables por el árbitro (p.ej. combustible, casco, oxígeno en un
-- kriegspiel espacial). Se siembran los 6 clásicos para no cambiar una partida en curso.
CREATE TABLE IF NOT EXISTS stat_fields (
  name          TEXT PRIMARY KEY,           -- id interno [a-z0-9_]
  label         TEXT NOT NULL,              -- etiqueta mostrada
  default_value INTEGER NOT NULL DEFAULT 0,
  position      INTEGER NOT NULL DEFAULT 0  -- orden de render
);
INSERT OR IGNORE INTO stat_fields (name, label, default_value, position) VALUES
  ('health',        '❤️ Health',        100, 0),
  ('money',         '💰 Money',           0, 1),
  ('victories',     '🎖️ Victories',       0, 2),
  ('defeats',       '🏳️ Defeats',         0, 3),
  ('enemy_kills',   '⚔️ Enemy kills',     0, 4),
  ('allied_deaths', '💀 Allied deaths',   0, 5);

-- Valor de cada campo por jugador (clave-valor). Todo entero; el árbitro lo ajusta.
CREATE TABLE IF NOT EXISTS player_stats (
  player_id TEXT NOT NULL,
  field     TEXT NOT NULL,
  value     INTEGER NOT NULL,
  PRIMARY KEY (player_id, field)
);

CREATE TABLE IF NOT EXISTS wiki_channels (
  channel_id TEXT PRIMARY KEY,
  guild_id   TEXT NOT NULL,
  added_by   TEXT NOT NULL,
  added_at   INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS wiki_index (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id TEXT NOT NULL,
  message_id TEXT NOT NULL UNIQUE,
  author     TEXT NOT NULL,
  content    TEXT NOT NULL,
  indexed_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wiki_channel ON wiki_index(channel_id);

CREATE TABLE IF NOT EXISTS audit (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id   TEXT NOT NULL,
  action     TEXT NOT NULL,
  target     TEXT,
  detail     TEXT,        -- JSON
  created_at INTEGER NOT NULL
);
