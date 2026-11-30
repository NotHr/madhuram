import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { audioResponse } from "./recording";

let archive;
export function localArchive() {
  if (archive) return archive;
  const db = new DatabaseSync(
    process.env.HEARTH_DB || join(homedir(), ".hearth-spaces.sqlite3"),
  );
  db.exec(
    readFileSync(
      join(process.cwd(), "cloudflare/migrations/0001_archive.sql"),
      "utf8",
    ),
  );
  db.exec("BEGIN IMMEDIATE");
  try {
    if (
      !db
        .prepare("PRAGMA table_info(messages)")
        .all()
        .some((column) => column.name === "voice_id")
    ) {
      db.exec(
        readFileSync(
          join(process.cwd(), "cloudflare/migrations/0002_voice_messages.sql"),
          "utf8",
        ),
      );
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  archive = {
    get: (sql, ...args) => db.prepare(sql).get(...args),
    all: (sql, ...args) => db.prepare(sql).all(...args),
    run: (sql, ...args) => db.prepare(sql).run(...args),
    batch(statements) {
      db.exec("BEGIN IMMEDIATE");
      try {
        for (const [sql, ...args] of statements) db.prepare(sql).run(...args);
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    saveStory(token, memory, audio, mime) {
      db.prepare("INSERT INTO stories VALUES(?,?,?,?,?)").run(
        token,
        memory.id,
        JSON.stringify(memory),
        Buffer.from(audio, "base64"),
        mime,
      );
    },
    recording(token, id) {
      const row = this.get(
        "SELECT audio,mime FROM stories WHERE token=? AND id=?",
        token,
        id,
      );
      return audioResponse(row?.audio, row?.mime);
    },
  };
  return archive;
}
