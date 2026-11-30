import { Buffer } from "node:buffer";
import { recordingWrites, streamRecording } from "./recording";

export async function chatRecording(db, token, voiceId) {
  const key = "chat/" + voiceId;
  const row = await db.get(
    "SELECT mime, (SELECT count(*) FROM recording_chunks WHERE token=? AND id=?) AS parts FROM messages WHERE token=? AND voice_id=?",
    token,
    key,
    token,
    voiceId || "",
  );
  return streamRecording(db, token, key, row?.parts, row?.mime);
}

export async function chat(db, req, token, user) {
  if (req.method === "GET") {
    const rows = await db.all(
      "SELECT m.id,m.voice_id AS voiceId,m.text,m.created,m.handle,u.name FROM messages m JOIN users u ON u.handle=m.handle WHERE token=? ORDER BY m.id DESC LIMIT 100",
      token,
    );
    return Response.json(rows.reverse());
  }

  const invalid = () =>
    Response.json(
      { error: "Record a voice message to send." },
      { status: 400 },
    );
  if (!req.headers.get("content-type")?.startsWith("multipart/form-data"))
    return invalid();
  const form = await req.formData();
  const audio = form.get("audio"),
    voiceId = form.get("voiceId"),
    transcript = form.get("transcript");
  if (
    !(audio instanceof Blob) ||
    !audio.size ||
    !/^audio\/[\w.+-]+(?:;[\w ="'.,-]+)?$/i.test(audio.type) ||
    typeof voiceId !== "string" ||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(voiceId)
  )
    return invalid();
  if (audio.size > 25000000)
    return Response.json(
      { error: "Recording too large. Record a shorter message." },
      { status: 413 },
    );

  const existing = () =>
    db.get(
      "SELECT handle FROM messages WHERE token=? AND voice_id=?",
      token,
      voiceId,
    );
  const receipt = (status) => Response.json({ voiceId }, { status });
  const previous = await existing();
  if (previous?.handle === user.handle) return receipt(200);
  const encoded = Buffer.from(await audio.arrayBuffer()).toString("base64");
  try {
    await db.batch([
      [
        "INSERT INTO messages(token,handle,text,created,voice_id,mime) VALUES(?,?,?,?,?,?)",
        token,
        user.handle,
        typeof transcript === "string" ? transcript.trim().slice(0, 24000) : "",
        new Date().toISOString(),
        voiceId,
        audio.type,
      ],
      ...recordingWrites(token, "chat/" + voiceId, encoded),
    ]);
  } catch (error) {
    if ((await existing())?.handle === user.handle) return receipt(200);
    throw error;
  }
  return receipt(201);
}
