(function () {
  const LK = window.LivekitClient;
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const roomName = params.get('r') || 'dars';
  let room, board, teacherId = 'teacher';

  $('first').value = localStorage.getItem('first') || '';
  $('last').value = localStorage.getItem('last') || '';

  $('joinForm').onsubmit = async (e) => {
    e.preventDefault();
    $('joinErr').textContent = '';
    const firstName = $('first').value.trim(), lastName = $('last').value.trim();
    try {
      const r = await fetch('/api/student-token', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ firstName, lastName, room: roomName }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Xato');
      localStorage.setItem('first', firstName);
      localStorage.setItem('last', lastName);
      teacherId = j.teacherId;
      $('join').hidden = true;
      $('lesson').hidden = false;
      $('me').textContent = `${firstName} ${lastName}`;
      board = new Board($('boardHost'));
      await connect(j.url, j.token);
    } catch (err) {
      $('joinErr').textContent = err.message;
      $('join').hidden = false; $('lesson').hidden = true;
    }
  };

  function status(t) { $('status').textContent = t; $('status').hidden = !t; }

  // Faqat o'qituvchining ovoziga obuna bo'lamiz
  function maybeSubscribe(pub, p) {
    if (p.identity === teacherId && pub.kind === 'audio') pub.setSubscribed(true);
  }
  function teacherState() {
    const here = room && room.remoteParticipants.has(teacherId);
    $('teacherState').textContent = here ? "O'qituvchi darsda ✅" : "O'qituvchi kutilmoqda…";
    $('teacherState').classList.toggle('ok', !!here);
  }

  async function connect(url, token) {
    room = new LK.Room({
      adaptiveStream: false, dynacast: false,
      audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      publishDefaults: { audioPreset: LK.AudioPresets.speech, dtx: true, red: true },
    });
    room
      .on(LK.RoomEvent.TrackPublished, maybeSubscribe)
      .on(LK.RoomEvent.TrackSubscribed, (track, pub, p) => {
        if (p.identity !== teacherId) { pub.setSubscribed(false); return; }
        if (track.kind === 'audio') $('audio').appendChild(track.attach());
      })
      .on(LK.RoomEvent.TrackUnsubscribed, (track) => track.detach().forEach((el) => el.remove()))
      .on(LK.RoomEvent.ParticipantConnected, teacherState)
      .on(LK.RoomEvent.ParticipantDisconnected, teacherState)
      .on(LK.RoomEvent.AudioPlaybackStatusChanged, () => ($('sound').hidden = room.canPlaybackAudio))
      .on(LK.RoomEvent.DataReceived, (payload, p) => {
        if (!p || p.identity !== teacherId) return; // faqat o'qituvchidan
        const m = Wire.unpack(payload);
        if (m) queue = queue.then(() => handle(m)).catch((e) => console.warn(e));
      })
      .on(LK.RoomEvent.TrackMuted, (pub, p) => { if (p === room.localParticipant && pub.source === LK.Track.Source.Microphone) setMic(false); })
      .on(LK.RoomEvent.Reconnecting, () => status('Qayta ulanmoqda…'))
      .on(LK.RoomEvent.Reconnected, () => status(''))
      .on(LK.RoomEvent.Disconnected, (reason) => {
        status(reason === LK.DisconnectReason.PARTICIPANT_REMOVED ? 'Siz darsdan chiqarildingiz.' : 'Aloqa uzildi. Sahifani yangilang.');
      });

    status('Ulanmoqda…');
    await room.connect(url, token, { autoSubscribe: false });
    status('');
    // Boshqa o'quvchilar mening ovozimni eshita olmaydi: faqat o'qituvchiga ruxsat
    room.localParticipant.setTrackSubscriptionPermissions(false, [{ participantIdentity: teacherId, allowAll: true }]);
    for (const p of room.remoteParticipants.values()) p.trackPublications.forEach((pub) => maybeSubscribe(pub, p));
    teacherState();
    await room.startAudio().catch(() => {});
    $('sound').hidden = room.canPlaybackAudio;
  }

  let queue = Promise.resolve();
  async function handle(m) {
    switch (m.t) {
      case 'page':
        await board.setPage({ aspect: m.a, pdf: m.pdf ? { src: m.pdf.url, page: m.pdf.page } : null });
        $('pageInfo').textContent = `Sahifa ${m.i + 1} / ${m.n}`;
        break;
      case 's': board.addStroke(m); break;
      case 'm': board.appendPoints(m.id, m.p); break;
      case 'u': board.removeStroke(m.id); break;
      case 'c': board.clear(); break;
    }
  }

  function setMic(on) {
    $('mic').classList.toggle('on', on);
    $('mic').textContent = on ? '🎤 Mikrofon yoniq' : "🔇 Mikrofon o'chiq";
  }
  $('mic').onclick = async () => {
    try {
      const on = !room.localParticipant.isMicrophoneEnabled;
      await room.localParticipant.setMicrophoneEnabled(on);
      setMic(on);
    } catch (e) { status('Mikrofonga ruxsat bering'); }
  };
  $('sound').onclick = () => room.startAudio();
})();
