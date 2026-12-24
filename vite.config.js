import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// وضع التطوير فقط (start.bat): بيحفظ بيانات التطبيق وصور المستخدم كملفات حقيقية جوه المشروع
//  - public/content/       : كل البيانات في ملفات مقسّمة (أسئلة كل منطقة، مساعدين، إعدادات المناطق، أيقونات...)
//  - public/user-images/   : كل الصور اللي ترفعها (بأسمائها الأصلية، ومن غير تكرار)
// فبعد ما ترفع المشروع على GitHub، أي حد يفتح التطبيق يلاقيهم.
function seedSync() {
  const readBody = (req) =>
    new Promise((resolve, reject) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => resolve(Buffer.concat(chunks)));
      req.on('error', reject);
    });
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
  const safeCategory = (s) => String(s || '').replace(/[^a-zA-Z0-9_-]/g, '') || 'misc';
  // اسم الملف الأصلي: بنشيل بس الرموز الممنوعة في ويندوز/الروابط ونسيب الباقي (حتى العربي والمسافات)
  const cleanName = (s) =>
    String(s || '')
      .replace(/[<>:"/\\|?*#%\u0000-\u001f]/g, '_')
      .replace(/^[.\s]+|[.\s]+$/g, '')
      .slice(0, 100);
  const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg' };
  const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml' };
  const parseDataUrl = (d) => {
    const m = /^data:(image\/[a-z0-9.+-]+);base64,([\s\S]*)$/.exec(d || '');
    return m ? { ext: EXT[m[1]] || 'png', buf: Buffer.from(m[2], 'base64') } : null;
  };

  return {
    name: 'seed-sync',
    apply: 'serve',
    configureServer(server) {
      const root = server.config.root;
      const imgDir = path.resolve(root, 'public', 'user-images');
      const resolveUserPath = (p) => {
        if (typeof p !== 'string' || !p.startsWith('/user-images/') || p.includes('..')) return null;
        return path.resolve(root, 'public', p.slice(1));
      };
      const toRel = (abs) => '/' + path.relative(path.resolve(root, 'public'), abs).split(path.sep).join('/');
      const origOf = (p) => p.replace(/(\.[a-z0-9]+)$/i, '__orig$1');
      const isOrig = (p) => /__orig\.[a-z0-9]+$/i.test(p);
      const json = (res, code, obj) => {
        res.statusCode = code;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(obj));
      };

      // فهرس المحتوى: hash -> مسار (عشان نفس الصورة ماتتحفظش مرتين)
      let hashToPath = null;
      let pathToHash = null;
      const walkFiles = (dir, out = []) => {
        if (!fs.existsSync(dir)) return out;
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, e.name);
          if (e.isDirectory()) walkFiles(full, out);
          else out.push(full);
        }
        return out;
      };
      const ensureIndex = () => {
        if (hashToPath) return;
        hashToPath = new Map();
        pathToHash = new Map();
        for (const abs of walkFiles(imgDir)) {
          const rel = toRel(abs);
          const h = sha(fs.readFileSync(abs));
          if (!hashToPath.has(h)) hashToPath.set(h, rel);
          pathToHash.set(rel, h);
        }
      };
      const indexAdd = (rel, buf) => {
        ensureIndex();
        const h = sha(buf);
        if (!hashToPath.has(h)) hashToPath.set(h, rel);
        pathToHash.set(rel, h);
      };
      const indexRemove = (rel) => {
        if (!hashToPath) return;
        const h = pathToHash.get(rel);
        pathToHash.delete(rel);
        if (h && hashToPath.get(h) === rel) {
          hashToPath.delete(h);
          // لو فيه ملف تاني بنفس المحتوى
          for (const [p, hh] of pathToHash) if (hh === h) { hashToPath.set(h, p); break; }
        }
      };

      // بنقدّم ملفات الصور بنفسنا مباشرة من الديسك (من غير ما نستنى مراقب الملفات بتاع Vite
      // يلاحظ الملفات الجديدة — ده كان بيخلي صور جديدة تظهر مكسورة لحظيًا على ويندوز).
      server.middlewares.use('/user-images', (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        try {
          const rel = '/user-images' + decodeURIComponent((req.url || '').split('?')[0]);
          const abs = resolveUserPath(rel);
          if (!abs || !fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
            res.statusCode = 404;
            res.end();
            return;
          }
          const ext = path.extname(abs).slice(1).toLowerCase();
          res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
          res.setHeader('Cache-Control', 'no-cache');
          if (req.method === 'HEAD') {
            res.end();
            return;
          }
          fs.createReadStream(abs).pipe(res);
        } catch {
          next();
        }
      });

      // حفظ ملفات المحتوى: { files: { "content/AR_EGY/helpers.json": "نص JSON", ... } }
      // مسموح بس بملفات .json جوه public/content، وبتتكتب بس لو اتغيّرت.
      const CONTENT_PATH_RE = /^content\/[A-Za-z0-9_\-]+(\/[A-Za-z0-9_\-]+)*\.json$/;
      server.middlewares.use('/__save-content', async (req, res) => {
        if (req.method !== 'POST') return json(res, 405, {});
        try {
          const body = JSON.parse((await readBody(req)).toString('utf-8'));
          const entries = Object.entries(body.files || {});
          for (const [rel, text] of entries) {
            if (!CONTENT_PATH_RE.test(rel) || typeof text !== 'string') return json(res, 400, { error: 'bad path: ' + rel });
          }
          let written = 0;
          for (const [rel, text] of entries) {
            const file = path.resolve(root, 'public', rel);
            const next = Buffer.from(text, 'utf-8');
            if (fs.existsSync(file) && fs.readFileSync(file).equals(next)) continue;
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, next);
            written += 1;
          }
          json(res, 200, { ok: true, written });
        } catch (e) {
          json(res, 500, { error: String(e) });
        }
      });

      // حفظ صورة: بتحتفظ بالاسم الأصلي، ولو نفس الصورة (نفس المحتوى) محفوظة قبل كده بترجّع مسارها من غير تكرار
      server.middlewares.use('/__save-image', async (req, res) => {
        if (req.method !== 'POST') return json(res, 405, {});
        try {
          const body = JSON.parse((await readBody(req)).toString('utf-8'));
          const main = parseDataUrl(body.dataUrl);
          if (!main) return json(res, 400, { error: 'bad image' });
          const orig = body.orig ? parseDataUrl(body.orig) : null;
          ensureIndex();
          const hash = sha(main.buf);

          let rel = hashToPath.get(hash);
          let reused = Boolean(rel && fs.existsSync(resolveUserPath(rel)));
          if (!reused) {
            const category = safeCategory(body.category);
            const dir = path.join(imgDir, category);
            fs.mkdirSync(dir, { recursive: true });
            const base = cleanName(body.name) || `${category}-${hash.slice(0, 8)}`;
            let name = base;
            let n = 2;
            while (fs.existsSync(path.join(dir, `${name}.${main.ext}`)) || fs.existsSync(path.join(dir, `${name}__orig.${main.ext}`))) {
              name = `${base}-${n++}`;
            }
            rel = `/user-images/${category}/${name}.${main.ext}`;
            fs.writeFileSync(resolveUserPath(rel), main.buf);
            indexAdd(rel, main.buf);
          }
          if (orig) {
            const o = origOf(resolveUserPath(rel));
            if (!fs.existsSync(o)) fs.writeFileSync(o, orig.buf);
          }
          json(res, 200, { path: rel, reused });
        } catch (e) {
          json(res, 500, { error: String(e) });
        }
      });

      server.middlewares.use('/__list-images', (req, res) => {
        json(res, 200, { files: walkFiles(imgDir).map(toRel) });
      });

      // الأغاني: public/user-audio. شرط Content-Type بيمنع أي موقع تاني من الكتابة من غير preflight
      const audioDir = path.resolve(root, 'public', 'user-audio');
      server.middlewares.use('/user-audio', (req, res, next) => {
        const abs = path.join(audioDir, path.basename(decodeURIComponent(req.url.split('?')[0])));
        if (!fs.existsSync(abs)) return next();
        res.setHeader('Content-Type', 'audio/mpeg');
        fs.createReadStream(abs).pipe(res);
      });
      server.middlewares.use('/__save-audio', async (req, res) => {
        if (req.method !== 'POST' || !String(req.headers['content-type']).startsWith('audio/')) return json(res, 405, {});
        try {
          const buf = await readBody(req);
          if (buf.length > 10 * 1024 * 1024) return json(res, 413, { error: 'too large' });
          const raw = new URL(req.url, 'http://x').searchParams.get('name') || '';
          const ext = (raw.match(/\.(mp3|ogg|wav|m4a|aac|flac)$/i)?.[1] || 'mp3').toLowerCase();
          const name = `track-${sha(buf).slice(0, 12)}.${ext}`;
          fs.mkdirSync(audioDir, { recursive: true });
          fs.writeFileSync(path.join(audioDir, name), buf);
          json(res, 200, { path: `/user-audio/${name}` });
        } catch (e) {
          json(res, 500, { error: String(e) });
        }
      });
      server.middlewares.use('/__remove-audio', async (req, res) => {
        if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') return json(res, 405, {});
        try {
          const { path: p } = JSON.parse((await readBody(req)).toString('utf-8'));
          if (typeof p !== 'string' || !p.startsWith('/user-audio/')) return json(res, 400, {});
          fs.rmSync(path.join(audioDir, path.basename(p)), { force: true });
          json(res, 200, { ok: true });
        } catch (e) {
          json(res, 500, { error: String(e) });
        }
      });

      server.middlewares.use('/__write-file', async (req, res) => {
        if (req.method !== 'POST') return json(res, 405, {});
        try {
          const { path: p, dataUrl } = JSON.parse((await readBody(req)).toString('utf-8'));
          const abs = resolveUserPath(p);
          const data = parseDataUrl(dataUrl);
          if (!abs || !data) return json(res, 400, { error: 'bad request' });
          fs.mkdirSync(path.dirname(abs), { recursive: true });
          fs.writeFileSync(abs, data.buf);
          indexAdd(p, data.buf);
          json(res, 200, { ok: true });
        } catch (e) {
          json(res, 500, { error: String(e) });
        }
      });

      server.middlewares.use('/__remove-file', async (req, res) => {
        if (req.method !== 'POST') return json(res, 405, {});
        try {
          const { path: p } = JSON.parse((await readBody(req)).toString('utf-8'));
          const abs = resolveUserPath(p);
          if (!abs) return json(res, 400, { error: 'bad path' });
          if (fs.existsSync(abs)) fs.unlinkSync(abs);
          indexRemove(p);
          json(res, 200, { ok: true });
        } catch (e) {
          json(res, 500, { error: String(e) });
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), seedSync()],
  server: {
    host: true,
    port: 5173,
  },
});
