import { audioRecorder, transcribeAudio } from "./speech";

export function openVoiceChat({ el, html, api, me, token }) {
  const timeline = el("timeline");
  timeline.innerHTML = `<h2>Family conversation</h2>
    <section id="thread" aria-label="Conversation"></section>
    <p id="chatLoad" role="status"></p>
    <section id="voiceComposer" aria-label="Voice message">
      <audio id="voicePreview" controls hidden aria-label="Preview your voice message"></audio>
      <div class="voice-actions">
        <button class="btn primary" id="chatRecord">Record voice message</button>
        <button class="btn primary" id="chatSend" hidden>Send voice message</button>
        <button class="btn" id="chatDiscard" hidden>Discard</button>
      </div>
      <p id="chatStatus" role="status"></p>
    </section>`;
  const thread = el("thread"),
    loadStatus = el("chatLoad"),
    composer = el("voiceComposer");
  const record = el("chatRecord"),
    send = el("chatSend"),
    discard = el("chatDiscard");
  const preview = el("voicePreview"),
    status = el("chatStatus");
  // Keep every request for this conversation bound to its original group.
  const request = (path, options = {}) =>
    api(path, {
      ...options,
      headers: { ...options.headers, Authorization: "Bearer " + token },
    });
  let draft,
    recorder,
    previewURL,
    recordingClock,
    lastId = 0;

  async function refresh() {
    try {
      const rows = await (await request("chat")).json();
      if (!thread.isConnected) return;
      loadStatus.textContent = "";
      if (!rows.length && !lastId) {
        thread.textContent = "No messages yet. Record the first voice message.";
        return;
      }
      const additions = rows.filter((row) => row.id > lastId);
      if (!additions.length) return;
      const atEnd =
        !lastId ||
        thread.scrollHeight - thread.scrollTop - thread.clientHeight < 64;
      if (!lastId) thread.replaceChildren();
      for (const row of additions) {
        const article = document.createElement("article");
        article.className =
          "chatline" + (row.handle === me.handle ? " mine" : "");
        const voice = row.voiceId
          ? `<button class="btn" data-chat-audio="${html(row.voiceId)}" aria-pressed="false">▶ Play voice message</button>
          <div class="memory-player" role="status"></div>
          <p class="chat-transcript">${row.text ? "<small>Transcript</small>" + html(row.text) : "Transcript unavailable."}</p>`
          : `<p>${html(row.text)}</p>`;
        article.innerHTML = `<strong>${html(row.name)}</strong>${voice}<small>${html(new Date(row.created).toLocaleString())}</small>`;
        thread.append(article);
      }
      lastId = additions.at(-1).id;
      while (thread.childElementCount > 100) thread.firstElementChild.remove();
      if (atEnd) thread.scrollTop = thread.scrollHeight;
    } catch (error) {
      loadStatus.textContent = error.message;
    }
  }

  function reset(message = "") {
    draft = null;
    clearInterval(recordingClock);
    if (recorder && recorder.state !== "inactive") recorder.stop();
    recorder?.stream.getTracks().forEach((track) => track.stop());
    recorder = null;
    preview.pause();
    preview.removeAttribute("src");
    if (previewURL) URL.revokeObjectURL(previewURL);
    previewURL = null;
    preview.hidden = send.hidden = discard.hidden = true;
    record.hidden = record.disabled = send.disabled = discard.disabled = false;
    record.textContent = "Record voice message";
    delete composer.dataset.recording;
    status.textContent = message;
  }

  discard.onclick = () => reset();
  record.onclick = async () => {
    if (recorder?.state === "recording") {
      record.disabled = true;
      recorder.stop();
      return;
    }
    const current = {};
    draft = current;
    record.disabled = true;
    composer.dataset.recording = "true";
    discard.hidden = false;
    status.textContent = "Waiting for microphone access…";
    let stream;
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
        throw Error(
          "Open this page in a browser with microphone support to record.",
        );
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (draft !== current || !composer.isConnected) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const capture = audioRecorder(stream),
        parts = [];
      recorder = capture;
      capture.ondataavailable = (event) => {
        if (event.data.size) parts.push(event.data);
      };
      capture.onerror = () => {
        if (draft === current)
          reset("Recording interrupted. Please try again.");
      };
      capture.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        if (draft !== current || !composer.isConnected) return;
        clearInterval(recordingClock);
        recorder = null;
        current.audio = new Blob(parts, {
          type: capture.mimeType || parts[0]?.type,
        });
        if (!current.audio.size)
          return reset("No audio captured. Try recording again.");
        current.long = performance.now() - started > 25000;
        current.voiceId = crypto.randomUUID();
        previewURL = URL.createObjectURL(current.audio);
        preview.src = previewURL;
        preview.hidden = send.hidden = false;
        record.hidden = true;
        status.textContent =
          "Ready to send. Sarvam transcribes the recording when you send it.";
      };
      const started = performance.now();
      capture.start();
      record.disabled = false;
      record.textContent = "Stop recording";
      const elapsed = () => {
        const sec = Math.floor((performance.now() - started) / 1000);
        status.textContent =
          "Recording · " +
          Math.floor(sec / 60) +
          ":" +
          String(sec % 60).padStart(2, "0");
      };
      elapsed();
      recordingClock = setInterval(elapsed, 1000);
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      if (draft === current)
        reset(
          error.name === "NotAllowedError"
            ? "Allow microphone access in your browser to record a message."
            : error.message,
        );
    }
  };

  send.onclick = async () => {
    const current = draft;
    if (!current?.audio || send.disabled) return;
    send.disabled = discard.disabled = true;
    preview.pause();
    try {
      if (current.transcript === undefined) {
        status.textContent = "Transcribing voice message…";
        try {
          const result = await transcribeAudio(
            request,
            current.audio,
            "",
            current.long,
          );
          current.transcript = result.text || "";
        } catch {
          current.transcript = "";
        }
      }
      status.textContent = "Sending voice message…";
      const form = new FormData();
      form.append("voiceId", current.voiceId);
      form.append("audio", current.audio, "voice");
      form.append("transcript", current.transcript);
      await request("chat", { method: "POST", body: form });
      if (composer.isConnected) {
        reset(
          current.transcript
            ? "Voice message sent."
            : "Voice message sent. A transcript is unavailable.",
        );
        await refresh();
      }
    } catch (error) {
      if (composer.isConnected) {
        send.disabled = discard.disabled = false;
        status.textContent =
          error.message + " Your recording is ready to send again.";
      }
    }
  };
  refresh();
  const poll = setInterval(refresh, 3500);
  return () => {
    clearInterval(poll);
    reset();
  };
}
