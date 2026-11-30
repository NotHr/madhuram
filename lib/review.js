import {audioRecorder,transcribeAudio} from './speech';
export function dictated(button, input, api) {
  const label = button.textContent;
  const form = button.form;
  const submit = form.querySelector('button:not([type="button"])');
  const status = document.createElement('p');
  status.className = 'voice-status';
  status.setAttribute('role','status');
  form.after(status);
  let recorder, timer;

  function reset(message) {
    recorder = null;
    clearInterval(timer);
    delete button.dataset.recording;
    button.disabled = false;
    submit.disabled = false;
    button.textContent = label;
    status.textContent = message;
  }

  button.onclick = async () => {
    if (recorder?.state === 'recording') {
      button.disabled = true;
      recorder.stop();
      return;
    }
    button.disabled = submit.disabled = true;
    button.dataset.recording = 'true';
    status.textContent = 'Waiting for the microphone…';
    let stream;
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        throw Error('Microphone recording requires a supported browser on HTTPS or localhost.');
      }
      stream = await navigator.mediaDevices.getUserMedia({audio:true});
      if (!button.isConnected) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      recorder = audioRecorder(stream);
      const parts = [], start = performance.now();
      recorder.ondataavailable = event => { if (event.data.size) parts.push(event.data); };
      recorder.onstop = async () => {
        clearInterval(timer);
        stream.getTracks().forEach(track => track.stop());
        if (!button.isConnected) return;
        button.textContent = 'Transcribing…';
        button.disabled = true;
        status.textContent = 'Transcribing with Sarvam…';
        try {
          const {text} = await transcribeAudio(api,new Blob(parts,{type:recorder.mimeType||parts[0]?.type}),'',performance.now()-start>25000);
          if (!button.isConnected) return;
          if (!text?.trim()) throw Error('No speech detected. Try speaking again.');
          input.value = [input.value.trim(),text.trim()].filter(Boolean).join(' ');
          if (input.maxLength > 0) input.value = input.value.slice(0,input.maxLength);
          reset('Review your words before sending.');
          input.focus();
        } catch (error) { reset(error.message); }
      };
      recorder.start();
      button.disabled = false;
      button.textContent = 'Finish recording';
      status.textContent = 'Listening…';
      timer = setInterval(() => {
        if (!button.isConnected && recorder?.state === 'recording') recorder.stop();
      }, 250);
    } catch (error) {
      stream?.getTracks().forEach(track => track.stop());
      reset(error.name === 'NotAllowedError' ? 'Allow microphone access in your browser, or type your message.' : error.message);
    }
  };
}
export function enhancements({el,html,api,me,current,view}){let invited=new Set(),photo='';function selectUsers() {
  invited = new Set();
  const input = el('inviteSearch'), hits = el('inviteHits');
  input.oninput = async () => {
    const q = input.value.trim();
    hits.textContent = q ? 'Searching…' : '';
    if (!q) return;
    try {
      const rows = await (await api('lookup?q='+encodeURIComponent(q))).json();
      if (!input.isConnected || input.value.trim() !== q) return;
      hits.innerHTML = rows.map(p => `<button class="btn" data-pick="${html(p.handle)}" aria-pressed="${invited.has(p.handle)}">${html(p.name)} · @${html(p.handle)}</button>`).join('') || 'No matching profiles.';
    } catch (error) { if (input.value.trim() === q) hits.textContent = error.message; }
  };
}
 async function profile(){const p=await(await api('profile')).json();photo=p.photo||'';el('edit').innerHTML=`<h2>Your profile</h2><p>${html(p.name)} · @${html(p.handle)}</p><img id="portrait" alt="Profile photo" width="72" height="72" ${photo?'src="'+html(photo)+'"':'hidden'}><label>Choose photo (under 1 MB)<input type="file" id="photoFile" accept="image/png,image/jpeg,image/webp"></label><label>Private phone number<input id="profilePhone" type="tel" value="${html(p.phone||'')}"></label><label>About you<textarea id="profileAbout" maxlength="600">${html(p.about||'')}</textarea></label><button class="btn primary" id="saveProfile">Save profile</button><h3>Your contributions</h3>${p.history.map(m=>`<p>${html(m.title)} · ${html(m.space)} · ${html(m.date)}</p>`).join('')||'Your saved memories will appear here.'}`;el('editor').showModal();el('photoFile').onchange=e=>{const f=e.target.files[0];if(!f)return;if(f.size>1000000)return alert('Choose a smaller image.');const r=new FileReader();r.onload=()=>{photo=r.result;el('portrait').src=photo;el('portrait').hidden=false};r.readAsDataURL(f)}}document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;try{if(b.id==='myProfile')await profile();if(b.id==='saveProfile'){await api('profile',{method:'POST',body:JSON.stringify({phone:el('profilePhone').value,about:el('profileAbout').value,photo})});el('editor').close()}if(b.dataset.pick||b.dataset.remove){const h=b.dataset.pick||b.dataset.remove;invited.has(h)?invited.delete(h):invited.add(h);el('inviteHits').querySelectorAll('button').forEach(row=>row.setAttribute('aria-pressed',String(invited.has(row.dataset.pick))));el('picked').innerHTML=[...invited].map(n=>`<button class="kin" data-remove="${html(n)}" aria-label="Remove @${html(n)}">@${html(n)} ×</button>`).join('')}if(b.dataset.translate){const lang=b.parentElement.querySelector('select').value,out=b.parentElement.querySelector('output');b.disabled=true;try{const {text}=await(await api('translate',{method:'POST',body:JSON.stringify({id:b.dataset.translate,language:lang})})).json();out.innerHTML=`<p>${html(text)}</p><button class="btn" data-translated="${html(text)}" data-lang="${({English:'en',Hindi:'hi',Telugu:'te',Tamil:'ta'})[lang]}">▶ Listen in ${lang}</button>`}finally{b.disabled=false}}if(b.dataset.translated){const s=new SpeechSynthesisUtterance(b.dataset.translated),voice=speechSynthesis.getVoices().find(v=>v.lang.startsWith(b.dataset.lang));if(!voice)return alert('No voice for this language is installed. The translation is shown above.');s.voice=voice;s.lang=voice.lang;speechSynthesis.cancel();speechSynthesis.speak(s)}}catch(err){alert(err.message)}});return {selectUsers,invited:()=>[...invited]}}
