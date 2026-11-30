import { Buffer } from "node:buffer";

export function audioResponse(body, mime) {
  if (!body)
    return Response.json({ error: "Recording not found." }, { status: 404 });
  return new Response(body, {
    headers: {
      "Content-Type": /^audio\/[\w.+-]+(?:;[\w ="'.,-]+)?$/.test(mime)
        ? mime
        : "audio/webm",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

// Split on base64 quartet boundaries so each D1 row can be decoded independently.
export function recordingWrites(token, id, audio) {
  const writes = [];
  const size = 1000000;
  for (let start = 0; start < audio.length; start += size) {
    writes.push([
      "INSERT INTO recording_chunks VALUES(?,?,?,?)",
      token,
      id,
      start / size,
      audio.slice(start, start + size),
    ]);
  }
  return writes;
}

export function streamRecording(db, token, id, parts, mime) {
  if (!parts) return audioResponse(null);
  let part = 0;
  return audioResponse(
    new ReadableStream({
      async pull(controller) {
        const chunk = await db.get(
          "SELECT data FROM recording_chunks WHERE token=? AND id=? AND part=?",
          token,
          id,
          part++,
        );
        if (!chunk) throw Error("Missing recording segment.");
        controller.enqueue(Buffer.from(chunk.data, "base64"));
        if (part === parts) controller.close();
      },
    }),
    mime,
  );
}
