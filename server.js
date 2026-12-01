// Onlayn dars serveri: kirish tokenlari, PDF yuklash va statik fayllar.
// Ovoz va doska ma'lumotlari LiveKit (WebRTC) orqali to'g'ridan-to'g'ri uzatiladi.
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { AccessToken, RoomServiceClient, TrackSource } = require('livekit-server-sdk');

const {
  LIVEKIT_URL,          // masalan: wss://mening-loyiham.livekit.cloud
  LIVEKIT_API_KEY,
  LIVEKIT_API_SECRET,
  TEACHER_PASSWORD,     // o'qituvchi paroli
  PORT = 3000,
} = process.env;

if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET || !TEACHER_PASSWORD) {
  console.error('XATO: LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET va TEACHER_PASSWORD sozlanishi kerak.');
  process.exit(1);
}

const TEACHER_ID = 'teacher';
const roomService = new RoomServiceClient(LIVEKIT_URL.replace(/^ws/, 'http'), LIVEKIT_API_KEY, LIVEKIT_API_SECRET);

const app = express();
app.use(express.json({ limit: '50kb' }));

const cleanRoom = (r) => String(r || 'dars').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40) || 'dars';

function safeEqual(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}
function isTeacher(req) {
  return safeEqual(req.get('x-teacher-password') || req.body?.password || '', TEACHER_PASSWORD);
}

// O'qituvchi tokeni
app.post('/api/teacher-token', async (req, res) => {
  if (!isTeacher(req)) return res.status(401).json({ error: "Parol noto'g'ri" });
  const room = cleanRoom(req.body.room);
  const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
    identity: TEACHER_ID, name: "O'qituvchi", ttl: '8h',
  });
  at.addGrant({ room, roomJoin: true, roomAdmin: true, canPublish: true, canSubscribe: true, canPublishData: true });
  res.json({ token: await at.toJwt(), url: LIVEKIT_URL, room });
});

// O'quvchi tokeni: faqat mikrofon yubora oladi, doskaga yoza olmaydi
app.post('/api/student-token', async (req, res) => {
  const first = String(req.body.firstName || '').trim().slice(0, 40);
  const last = String(req.body.lastName || '').trim().slice(0, 40);
  if (first.length < 2 || last.length < 2) return res.status(400).json({ error: 'Ism va familiyani kiriting' });
  const room = cleanRoom(req.body.room);
  const identity = 's-' + crypto.randomBytes(6).toString('hex');
  const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
    identity, name: `${first} ${last}`, ttl: '8h',
  });
  at.addGrant({
    room, roomJoin: true, canPublish: true, canPublishSources: [TrackSource.MICROPHONE],
    canSubscribe: true, canPublishData: false,
  });
  res.json({ token: await at.toJwt(), url: LIVEKIT_URL, room, identity, teacherId: TEACHER_ID });
});

// O'qituvchi o'quvchi mikrofonini o'chiradi
app.post('/api/mute', async (req, res) => {
  if (!isTeacher(req)) return res.status(401).json({ error: 'Ruxsat yo\'q' });
  try {
    await roomService.mutePublishedTrack(cleanRoom(req.body.room), String(req.body.identity), String(req.body.trackSid), true);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// O'quvchini darsdan chiqarish
app.post('/api/kick', async (req, res) => {
  if (!isTeacher(req)) return res.status(401).json({ error: 'Ruxsat yo\'q' });
  try {
    await roomService.removeParticipant(cleanRoom(req.body.room), String(req.body.identity));
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// PDF yuklash (faqat o'qituvchi). Fayllar vaqtinchalik papkada saqlanadi.
const PDF_DIR = path.join(require('os').tmpdir(), 'dars-pdf');
fs.mkdirSync(PDF_DIR, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({
    destination: PDF_DIR,
    filename: (_req, _f, cb) => cb(null, crypto.randomBytes(12).toString('hex') + '.pdf'),
  }),
  limits: { fileSize: 60 * 1024 * 1024 },
  fileFilter: (_req, f, cb) => cb(null, /pdf$/i.test(f.mimetype) || /\.pdf$/i.test(f.originalname)),
});
app.post('/api/pdf', (req, res, next) => (isTeacher(req) ? next() : res.status(401).json({ error: "Ruxsat yo'q" })),
  upload.single('file'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'PDF fayl tanlang' });
    res.json({ url: '/pdf/' + req.file.filename });
  });
app.get('/pdf/:name', (req, res) => {
  const name = path.basename(req.params.name);
  if (!/^[a-f0-9]{24}\.pdf$/.test(name)) return res.sendStatus(404);
  res.sendFile(path.join(PDF_DIR, name), { maxAge: '1d' });
});

// Kutubxonalar
const NM = path.join(__dirname, 'node_modules');
const lib = (file) => (_q, r) => r.sendFile(path.join(NM, file), { maxAge: '7d' });
app.get('/lib/livekit-client.js', lib('livekit-client/dist/livekit-client.umd.js'));
app.get('/lib/pdf.min.js', lib('pdfjs-dist/legacy/build/pdf.min.js'));
app.get('/lib/pdf.worker.min.js', lib('pdfjs-dist/legacy/build/pdf.worker.min.js'));

app.get('/teacher', (_q, r) => r.sendFile(path.join(__dirname, 'public', 'teacher.html')));
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

app.listen(PORT, () => console.log(`Server ishga tushdi: http://localhost:${PORT}`));
