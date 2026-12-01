// Doska: vektor chiziqlarni chizish (o'qituvchi va o'quvchi uchun umumiy).
// Koordinatalar 0..10000 oralig'ida saqlanadi, shuning uchun har qanday ekranda bir xil ko'rinadi.
(function () {
  const SCALE = 10000;
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/lib/pdf.worker.min.js';
  const pdfCache = new Map();
  function loadPdf(src) {
    const key = typeof src === 'string' ? src : src.key;
    if (!pdfCache.has(key)) {
      const p = pdfjsLib.getDocument(typeof src === 'string' ? { url: src } : { data: src.data }).promise;
      pdfCache.set(key, p);
      p.catch(() => pdfCache.delete(key));
    }
    return pdfCache.get(key);
  }

  class Board {
    constructor(host) {
      this.host = host;
      this.stage = document.createElement('div');
      this.stage.className = 'stage';
      this.bg = document.createElement('canvas');
      this.bg.className = 'bg';
      this.ink = document.createElement('canvas');
      this.ink.className = 'ink';
      this.stage.append(this.bg, this.ink);
      host.appendChild(this.stage);
      // desynchronized: kechikishni kamaytiradi (brauzer qo'llasa)
      this.ctx = this.ink.getContext('2d', { desynchronized: true });
      this.bgCtx = this.bg.getContext('2d');
      this.strokes = [];
      this.byId = new Map();
      this.aspect = 16 / 9;
      this.pdf = null; // { src, page }
      this.renderToken = 0;
      new ResizeObserver(() => this.layout()).observe(host);
      this.layout();
    }

    layout() {
      const W = this.host.clientWidth, H = this.host.clientHeight;
      if (!W || !H) return;
      let w = W, h = W / this.aspect;
      if (h > H) { h = H; w = H * this.aspect; }
      w = Math.floor(w); h = Math.floor(h);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.stage.style.width = w + 'px';
      this.stage.style.height = h + 'px';
      const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
      if (this.ink.width !== pw || this.ink.height !== ph) {
        this.ink.width = this.bg.width = pw;
        this.ink.height = this.bg.height = ph;
        this.cssW = w; this.cssH = h;
        this.redraw();
        this.renderBackground();
      }
    }

    // Sahifani almashtirish
    async setPage({ aspect, pdf }) {
      this.pdf = pdf || null;
      this.strokes = [];
      this.byId.clear();
      if (this.pdf && !aspect) aspect = await this.pdfAspect(this.pdf);
      this.aspect = aspect || 16 / 9;
      this.ink.width = 0; // layout() ni majburlash
      this.layout();
      this.redraw();
      this.renderBackground();
    }

    async pdfAspect(pdf) {
      const doc = await loadPdf(pdf.src);
      const page = await doc.getPage(pdf.page);
      const v = page.getViewport({ scale: 1 });
      return v.width / v.height;
    }

    async renderBackground() {
      const token = ++this.renderToken;
      const c = this.bgCtx;
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, this.bg.width, this.bg.height);
      if (!this.pdf || !this.bg.width) return;
      try {
        const doc = await loadPdf(this.pdf.src);
        const page = await doc.getPage(this.pdf.page);
        if (token !== this.renderToken) return;
        const v1 = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: this.bg.width / v1.width });
        if (this.renderTask) { this.renderTask.cancel(); await this.renderTask.promise.catch(() => {}); }
        if (token !== this.renderToken) return;
        c.fillRect(0, 0, this.bg.width, this.bg.height);
        this.renderTask = page.render({ canvasContext: c, viewport });
        await this.renderTask.promise;
      } catch (e) { if (e && e.name !== 'RenderingCancelledException') console.warn('PDF chizilmadi', e); }
    }

    // ---- Chiziqlar ----
    toPx(v, axis) { return (v / SCALE) * (axis ? this.ink.height : this.ink.width); }

    styleFor(s) {
      const c = this.ctx;
      const lw = (s.w / 1000) * this.ink.width; // qalinlik doska kengligiga nisbatan
      c.lineCap = 'round';
      c.lineJoin = 'round';
      if (s.c === 'erase') {
        c.globalCompositeOperation = 'destination-out';
        c.strokeStyle = '#000';
      } else {
        c.globalCompositeOperation = 'source-over';
        c.strokeStyle = s.c;
      }
      c.lineWidth = Math.max(1, lw);
    }

    // s.p ichidagi nuqtalarni from-indeksdan boshlab chizadi (silliq egri chiziq)
    drawFrom(s, from) {
      const p = s.p, n = p.length / 2;
      if (!n) return;
      const c = this.ctx;
      this.styleFor(s);
      const X = (i) => this.toPx(p[2 * i], 0), Y = (i) => this.toPx(p[2 * i + 1], 1);
      if (n === 1) {
        c.beginPath();
        c.arc(X(0), Y(0), c.lineWidth / 2, 0, Math.PI * 2);
        c.fillStyle = s.c === 'erase' ? '#000' : s.c;
        c.fill();
        return;
      }
      c.beginPath();
      let i = Math.max(1, from);
      if (i === 1) c.moveTo(X(0), Y(0));
      else c.moveTo((X(i - 2) + X(i - 1)) / 2, (Y(i - 2) + Y(i - 1)) / 2);
      for (; i < n; i++) {
        const mx = (X(i - 1) + X(i)) / 2, my = (Y(i - 1) + Y(i)) / 2;
        c.quadraticCurveTo(X(i - 1), Y(i - 1), mx, my);
      }
      c.lineTo(X(n - 1), Y(n - 1));
      c.stroke();
    }

    redraw() {
      this.ctx.clearRect(0, 0, this.ink.width, this.ink.height);
      for (const s of this.strokes) this.drawFrom(s, 1);
      this.ctx.globalCompositeOperation = 'source-over';
    }

    addStroke(s) {
      s = { id: s.id, c: s.c, w: s.w, p: s.p ? s.p.slice() : [] };
      this.strokes.push(s);
      this.byId.set(s.id, s);
      if (s.p.length) this.drawFrom(s, 1);
      return s;
    }

    appendPoints(id, pts) {
      const s = this.byId.get(id);
      if (!s || !pts.length) return;
      const before = s.p.length / 2;
      s.p.push(...pts);
      this.drawFrom(s, Math.max(1, before));
    }

    removeStroke(id) {
      const i = this.strokes.findIndex((s) => s.id === id);
      if (i < 0) return;
      this.strokes.splice(i, 1);
      this.byId.delete(id);
      this.redraw();
    }

    clear() {
      this.strokes.length = 0;
      this.byId.clear();
      this.redraw();
    }

    // Ekran koordinatasini 0..10000 ga o'tkazish
    norm(e) {
      const r = this.ink.getBoundingClientRect();
      return [
        Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * SCALE),
        Math.round(Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) * SCALE),
      ];
    }
  }

  // Ma'lumot paketlari
  const enc = new TextEncoder(), dec = new TextDecoder();
  window.Wire = {
    pack: (o) => enc.encode(JSON.stringify(o)),
    unpack: (b) => { try { return JSON.parse(dec.decode(b)); } catch { return null; } },
  };
  window.Board = Board;
  window.loadPdf = loadPdf;
})();
