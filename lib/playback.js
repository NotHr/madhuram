// A card keeps both action labels visible while a single player owns the audio.
export function memoryPlayback(api) {
  let active;
  function stop() {
    if (!active) return;
    const {audio, url, output, button, abort} = active;
    active = null;
    abort.abort();
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    if (url) URL.revokeObjectURL(url);
    window.speechSynthesis?.cancel();
    output.replaceChildren();
    button.setAttribute('aria-pressed', 'false');
  }

  async function play(button, draft) {
    const same = active?.button === button;
    stop();
    if (same) return;
    const output = button.closest('article, #reviewArea').querySelector('.memory-player');
    const audio = document.createElement('audio');
    const abort = new AbortController();
    const summary = button.hasAttribute('data-narrate') || Boolean(draft);
    const session = {audio, output, button, abort};
    active = session;
    button.setAttribute('aria-pressed', 'true');
    output.textContent = 'Preparing audio…';
    audio.controls = true;
    audio.setAttribute('aria-label', summary ? 'Summary read by Sarvam' : 'Original voice recording');

    async function loadPart(part = 0) {
      try {
        const response = summary
          ? await api('narrate', {method:'POST', signal:abort.signal, body:JSON.stringify({...draft, id:button.dataset.narrate, part})})
          : await api(button.dataset.chatAudio ? 'chat-audio/'+button.dataset.chatAudio : 'audio/'+button.dataset.play, {signal:abort.signal});
        const blob = await response.blob();
        if (active !== session || !button.isConnected) return;
        if (session.url) URL.revokeObjectURL(session.url);
        session.url = URL.createObjectURL(blob);
        audio.src = session.url;
        output.replaceChildren(audio);
        const total = Number(response.headers.get('X-Narration-Parts')) || 1;
        audio.onended = () => part + 1 < total ? loadPart(part + 1) : stop();
        audio.onerror = () => {
          if (active === session) output.textContent = 'This audio format could not be played on this device.';
        };
        await audio.play().catch(() => {}); // Native controls remain available if autoplay is blocked.
      } catch (error) {
        if (active !== session || !button.isConnected) return;
        stop();
        output.textContent = error.message;
      }
    }
    await loadPart();
  }
  return {play, stop};
}
