(function () {
  const LK = window.LivekitClient;
  const $ = (id) => document.getElementById(id);
  let room, password, roomName;
  let board;
  const pages = [{ pdf: null, aspect: 16 / 9, strokes: [] }];
  let cur = 0;
  let color = '#111111', width = 4, erasing = false;
  const COLORS = ['#111111', '#d62828', '#1d4ed8', '#15803d', '#f59e0b', '#7c3aed'];

  // ---------- Kirish ----------
  $('pw').value = localStorage.getItem('tpw') || '';
  $('roomName').value = localStorage.getItem('troom') || 'dars';
  $('loginForm').onsubmit = async (e) => {
    e.preventDefault();
    $('loginErr').textContent = '';
    password = $('pw').value;
    roomName = $('roomName').value.trim().toLowerCase() || 'dars';
    try {
      const r = await fetch('/api/teacher-token', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password, room: roomName }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Xato');
      localStorage.setItem('tpw', password);
      localStorage.setItem('troom', roomName);
      roomName = j.room;
      $('login').hidden = true;
      $('lesson').hidden = false;
      setupBoard();
      const link = `${location.origin}/?r=${encodeURIComponent(roomName)}`;
      $('link').value = link;
      $('tg').href = 'https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent('Darsga qo\'shiling');
      connect(j.url, j.token).catch((err) => status('Ulanib bo\'lmadi: ' + err.message));
    } catch (err) {
      $('loginErr').textContent = err.message;
    }
  };

  // ---------- LiveKit ----------
  async function connect(url, token) {
    room = new LK.Room({
      adaptiveStream: false,
      dynacast: false,
      audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      publishDefaults: { audioPreset: LK.AudioPresets.speech, dtx: true, red: true },
    });
    room
      .on(LK.RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === 'audio') $('audio').appendChild(track.attach());
      })
      .on(LK.RoomEvent.TrackUnsubscribed, (track) => track.detach().forEach((el) => el.remove()))
      .on(LK.RoomEvent.ParticipantConnected, (p) => { renderPeople(); setTimeout(() => sendPage([p.identity]), 400); })
      .on(LK.RoomEvent.ParticipantDisconnected, renderPeople)
      .on(LK.RoomEvent.TrackMuted, renderPeople)
      .on(LK.RoomEvent.TrackUnmuted, renderPeople)
      .on(LK.RoomEvent.TrackPublished, renderPeople)
      .on(LK.RoomEvent.TrackUnpublished, renderPeople)
      .on(LK.RoomEvent.ActiveSpeakersChanged, renderPeople)
      .on(LK.RoomEvent.Reconnecting, () => status('Qayta ulanmoqda…'))
      .on(LK.RoomEvent.Reconnected, () => { status('Ulangan ✅'); sendPage(); })
      .on(LK.RoomEvent.Disconnected, () => status('Aloqa uzildi. Sahifani yangilang.'));

    status('Ulanmoqda…');
    await room.connect(url, token);
    status('Ulangan ✅');
    await room.startAudio().catch(() => {});
    try { await room.localParticipant.setMicrophoneEnabled(true); }
    catch (e) { setMic(false); alertMsg('Mikrofonga ruxsat bering: ' + e.message); }
    renderPeople();
  }

  function status(t) { $('status').textContent = t; }
  function alertMsg(t) { status(t); }

  function send(obj, to) {
    if (!room || room.state !== 'connected') return;
    const opts = { reliable: true };
    if (to) opts.destinationIdentities = to;
    room.localParticipant.publishData(Wire.pack(obj), opts).catch((e) => console.warn(e));
  }

  // Joriy sahifani butunlay yuborish (yangi qo'shilgan o'quvchiga yoki sahifa almashganda)
  function sendPage(to) {
    const pg = pages[cur];
    send({ t: 'page', i: cur, n: pages.length, a: pg.aspect, pdf: pg.pdf ? { url: pg.pdf.url, page: pg.pdf.page } : null }, to);
    for (const s of pg.strokes) {
      send({ t: 's', id: s.id, c: s.c, w: s.w, p: s.p.slice(0, 800) }, to);
      for (let k = 800; k < s.p.length; k += 800) send({ t: 'm', id: s.id, p: s.p.slice(k, k + 800) }, to);
    }
  }

  // ---------- Odamlar ro'yxati ----------
  function renderPeople() {
    if (!room) return;
    const list = [...room.remoteParticipants.values()].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    $('count').textContent = $('count2').textContent = list.length;
    const ul = $('people');
    ul.innerHTML = '';
    for (const p of list) {
      const li = document.createElement('li');
      const pub = p.getTrackPublication(LK.Track.Source.Microphone);
      const micOn = pub && !pub.isMuted;
      li.className = p.isSpeaking ? 'speaking' : '';
      li.innerHTML = `<span class="dot ${micOn ? 'on' : ''}" title="${micOn ? 'Mikrofon yoniq' : 'Mikrofon o\'chiq'}"></span>
        <span class="name"></span>
        ${micOn ? '<button class="small mute" title="Mikrofonini o\'chirish">🔇</button>' : ''}
        <button class="small kick" title="Darsdan chiqarish">✕</button>`;
      li.querySelector('.name').textContent = p.name || p.identity;
      const m = li.querySelector('.mute');
      if (m) m.onclick = () => api('/api/mute', { identity: p.identity, trackSid: pub.trackSid });
      li.querySelector('.kick').onclick = () => {
        if (confirm(`${p.name} darsdan chiqarilsinmi?`)) api('/api/kick', { identity: p.identity });
      };
      ul.appendChild(li);
    }
  }

  function api(path, body) {
    return fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-teacher-password': password },
      body: JSON.stringify({ ...body, room: roomName }),
    });
  }

  // ---------- Mikrofon ----------
  function setMic(on) {
    $('mic').classList.toggle('on', on);
    $('mic').textContent = on ? '🎤 Yoniq' : '🔇 O\'chiq';
  }
  $('mic').onclick = async () => {
    const on = !room.localParticipant.isMicrophoneEnabled;
    await room.localParticipant.setMicrophoneEnabled(on);
    setMic(on);
  };
  $('togglePanel').onclick = () => $('panel').classList.toggle('hidden');
  $('copy').onclick = () => {
    $('link').select();
    (navigator.clipboard ? navigator.clipboard.writeText($('link').value) : Promise.reject())
      .catch(() => document.execCommand('copy'));
    $('copy').textContent = 'Nusxa olindi ✓';
    setTimeout(() => ($('copy').textContent = 'Nusxa olish'), 1500);
  };

  // ---------- Doska ----------
  function setupBoard() {
    board = new Board($('boardHost'));
    pages[0].strokes = board.strokes;
    const box = $('colors');
    for (const c of COLORS) {
      const b = document.createElement('button');
      b.className = 'color' + (c === color ? ' on' : '');
      b.style.background = c;
      b.onclick = () => {
        color = c; erasing = false;
        document.querySelectorAll('.color').forEach((x) => x.classList.toggle('on', x === b));
        $('eraser').classList.remove('on');
      };
      box.appendChild(b);
    }
    document.querySelectorAll('.w').forEach((b) => (b.onclick = () => {
      width = +b.dataset.width;
      document.querySelectorAll('.w').forEach((x) => x.classList.toggle('on', x === b));
    }));
    $('eraser').onclick = () => { erasing = !erasing; $('eraser').classList.toggle('on', erasing); };
    $('undo').onclick = undo;
    $('clear').onclick = () => {
      if (!pages[cur].strokes.length || !confirm('Sahifa tozalansinmi?')) return;
      board.clear(); send({ t: 'c' });
    };
    $('prev').onclick = () => goto(cur - 1);
    $('next').onclick = () => goto(cur + 1);
    $('addPage').onclick = () => { pages.splice(cur + 1, 0, { pdf: null, aspect: 16 / 9, strokes: [] }); goto(cur + 1); };
    $('pdfInput').onchange = openPdf;
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') undo();
      if (e.target.tagName === 'INPUT') return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') goto(cur + 1);
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') goto(cur - 1);
    });
    bindPointer();
    updatePageInfo();
  }

  function updatePageInfo() { $('pageInfo').textContent = `${cur + 1} / ${pages.length}`; }

  async function goto(i) {
    if (i < 0 || i >= pages.length) return;
    cur = i;
    const pg = pages[cur];
    await board.setPage({ aspect: pg.aspect, pdf: pg.pdf ? { src: pg.pdf.local, page: pg.pdf.page } : null });
    pg.aspect = board.aspect;
    for (const s of pg.strokes) board.addStroke(s);
    pg.strokes = board.strokes; // bitta massivni ishlatamiz
    updatePageInfo();
    sendPage();
  }

  function undo() {
    const s = pages[cur].strokes[pages[cur].strokes.length - 1];
    if (!s) return;
    board.removeStroke(s.id);
    send({ t: 'u', id: s.id });
  }

  async function openPdf(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    status('PDF yuklanmoqda…');
    try {
      const data = new Uint8Array(await file.arrayBuffer());
      const fd = new FormData();
      fd.append('file', file);
      const up = fetch('/api/pdf', { method: 'POST', headers: { 'x-teacher-password': password }, body: fd })
        .then((r) => r.json());
      const local = { key: 'local-' + Date.now(), data };
      const doc = await loadPdf(local);
      const { url, error } = await up;
      if (!url) throw new Error(error || 'Yuklab bo\'lmadi');
      const newPages = [];
      for (let n = 1; n <= doc.numPages; n++) newPages.push({ pdf: { url, local, page: n }, aspect: null, strokes: [] });
      pages.splice(cur + 1, 0, ...newPages);
      // agar joriy sahifa bo'sh va toza bo'lsa, uni olib tashlaymiz
      if (!pages[cur].pdf && !pages[cur].strokes.length) { pages.splice(cur, 1); await goto(cur); }
      else await goto(cur + 1);
      status(room && room.state === 'connected' ? 'Ulangan ✅' : '');
    } catch (err) {
      status('PDF xatosi: ' + err.message);
    }
  }

  // ---------- Chizish (eng muhim qism: tez va silliq) ----------
  function bindPointer() {
    const el = board.ink;
    let active = null, pointerId = null, pending = [], timer = null;
    let seq = 0;
    const flush = () => {
      timer = null;
      if (active && pending.length) { send({ t: 'm', id: active.id, p: pending }); pending = []; }
    };

    el.addEventListener('pointerdown', (e) => {
      if (active) return;
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      pointerId = e.pointerId;
      const [x, y] = board.norm(e);
      const w = erasing ? width * 6 : width;
      active = board.addStroke({ id: `${Date.now().toString(36)}${(seq++).toString(36)}`, c: erasing ? 'erase' : color, w, p: [x, y] });
      send({ t: 's', id: active.id, c: active.c, w: active.w, p: [x, y] });
    });

    el.addEventListener('pointermove', (e) => {
      if (!active || e.pointerId !== pointerId) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      const pts = [];
      const last = active.p;
      let lx = last[last.length - 2], ly = last[last.length - 1];
      for (const ev of evs.length ? evs : [e]) {
        const [x, y] = board.norm(ev);
        if (Math.abs(x - lx) + Math.abs(y - ly) < 8) continue; // juda yaqin nuqtalarni tashlaymiz
        pts.push(x, y); lx = x; ly = y;
      }
      if (!pts.length) return;
      board.appendPoints(active.id, pts);
      pending.push(...pts);
      if (!timer) timer = setTimeout(flush, 30);
    });

    const end = (e) => {
      if (!active || e.pointerId !== pointerId) return;
      clearTimeout(timer); flush();
      send({ t: 'e', id: active.id });
      active = null; pointerId = null;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
})();
