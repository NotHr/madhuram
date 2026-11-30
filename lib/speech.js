export function audioRecorder(stream) {
  const mimeType = [
    "audio/webm;codecs=opus",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ].find((type) => MediaRecorder.isTypeSupported(type));
  return mimeType
    ? new MediaRecorder(stream, { mimeType })
    : new MediaRecorder(stream);
}

// Saaras REST accepts short clips. Decode long recordings locally and send complete
// PCM WAV files (not byte slices of a compressed container). Keep original audio intact.
export async function transcribeAudio(api, audio, lang = "", long = false) {
  const send = async (blob, language) =>
    await (
      await api("transcribe", {
        method: "POST",
        headers: { "X-Language": language },
        body: blob,
      })
    ).json();
  if (!audio.size) throw Error("No audio captured. Try recording again.");
  if (!long && audio.type.split(";")[0] === "audio/wav")
    return send(audio, lang);
  let ctx, decoded;
  try {
    ctx = new AudioContext({ sampleRate: 16000 });
    decoded = await ctx.decodeAudioData(await audio.arrayBuffer());
  } catch (error) {
    // Some browsers can record a format their Web Audio decoder cannot read.
    if (!long) return send(audio, lang);
    throw error;
  } finally {
    if (ctx) await ctx.close();
  }
  const rate = decoded.sampleRate,
    channels = Array.from({ length: decoded.numberOfChannels }, (_, i) =>
      decoded.getChannelData(i),
    ),
    text = [];
  let language = "";
  for (let start = 0; start < decoded.length;) {
    let end = Math.min(start + rate * 26, decoded.length);
    if (end < decoded.length) {
      const limit = end;
      let quiet = Infinity;
      for (let i = limit - rate; i + 160 <= limit; i += 160) {
        let energy = 0;
        for (let j = i; j < i + 160; j++) energy += Math.abs(channels[0][j]);
        if (energy < quiet) {
          quiet = energy;
          end = Math.min(start + rate * 26, i + 160);
        }
      }
    }
    const n = end - start,
      buf = new ArrayBuffer(44 + n * 2),
      v = new DataView(buf);
    const tag = (at, s) =>
      [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
    tag(0, "RIFF");
    v.setUint32(4, 36 + n * 2, true);
    tag(8, "WAVE");
    tag(12, "fmt ");
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, rate, true);
    v.setUint32(28, rate * 2, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    tag(36, "data");
    v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
      const value =
        channels.reduce((sum, c) => sum + c[start + i], 0) / channels.length;
      v.setInt16(
        44 + i * 2,
        Math.round(Math.max(-1, Math.min(1, value)) * 32767),
        true,
      );
    }
    const r = await send(new Blob([buf], { type: "audio/wav" }), lang);
    text.push(r.text);
    language ||= r.language;
    start = end;
  }
  return { text: text.join(" ").trim(), language };
}
