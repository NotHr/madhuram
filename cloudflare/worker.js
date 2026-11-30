import { archiveRequest } from "../lib/server-api";
import { recordingWrites, streamRecording } from "../lib/recording";

function archiveDatabase(db) {
  const statement = (sql, ...args) => db.prepare(sql).bind(...args);
  return {
    get: (sql, ...args) => statement(sql, ...args).first(),
    all: async (sql, ...args) => (await statement(sql, ...args).all()).results,
    run: (sql, ...args) => statement(sql, ...args).run(),
    batch: (writes) =>
      db.batch(writes.map(([sql, ...args]) => statement(sql, ...args))),
    async saveStory(token, memory, audio, mime) {
      const writes = [
        [
          "INSERT INTO stories(token,id,body,mime) VALUES(?,?,?,?)",
          token,
          memory.id,
          JSON.stringify(memory),
          mime,
        ],
      ];
      writes.push(...recordingWrites(token, memory.id, audio));
      await this.batch(writes);
    },
    async recording(token, id) {
      const row = await this.get(
        "SELECT mime,(SELECT count(*) FROM recording_chunks c WHERE c.token=s.token AND c.id=s.id) AS parts FROM stories s WHERE token=? AND id=?",
        token,
        id,
      );
      return streamRecording(this, token, id, row?.parts, row?.mime);
    },
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    if (!["GET", "POST"].includes(request.method))
      return new Response(null, {
        status: 405,
        headers: { Allow: "GET, POST" },
      });
    const [, , action, ...id] = url.pathname.split("/");
    const result = await archiveRequest(
      request,
      { action, id },
      archiveDatabase(env.DB),
      env,
    );
    const headers = new Headers(result.headers);
    headers.set("Cache-Control", "private, no-store");
    return new Response(result.body, { status: result.status, headers });
  },
};
