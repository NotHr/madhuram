ALTER TABLE messages ADD COLUMN voice_id TEXT;
ALTER TABLE messages ADD COLUMN mime TEXT;
CREATE UNIQUE INDEX messages_by_voice ON messages(token, voice_id) WHERE voice_id IS NOT NULL;
