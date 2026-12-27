import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const movie = new URL('../assets/video/skyblazer_ending_movie.mp4', import.meta.url);
const type = 'video/mp4';

// A client may request a bounded interval, an open end, or a suffix.
// Deliberately reject multiple ranges instead of merging them into a full GET.
export function byteRange(header, size) {
  if (!header) return { start: 0, end: size - 1 };
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim());
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (start > end || start >= size) return null;
  return { start, end };
}

// Only this packaged, content-addressed asset may be uploaded or served.
// Neither a URL nor an object key is taken from the incoming HTTP request.
export function createEndingMedia({
  file = movie, api = process.env.MANUS_API_URL, key = process.env.MANUS_API_KEY,
  request = fetch,
} = {}) {
  let url, refreshAt = 0, pending, objectPath;

  async function presign(action) {
    const endpoint = new URL(api.replace(/\/+$/, '') + '/v1/storage/presign/' + action);
    if (endpoint.protocol !== 'https:') throw new Error('HTTPS required');
    endpoint.searchParams.set('path', objectPath);
    const result = await request(endpoint, {
      headers: { Authorization: 'Bearer ' + key }, redirect: 'error', signal: AbortSignal.timeout(4000),
    });
    if (!result.ok) throw new Error('Storage authorization unavailable');
    const signed = new URL((await result.json()).url);
    if (signed.protocol !== 'https:') throw new Error('HTTPS required');
    return signed.href;
  }

  async function prepare() {
    if (!objectPath) {
      const hash = createHash('sha256');
      for await (const bytes of createReadStream(file)) hash.update(bytes);
      objectPath = 'movies/skyblazer-ending-' + hash.digest('hex') + '.mp4';
    }
    const download = await presign('get');
    // Use a one-byte GET because a signed GET may not authorize HEAD.
    const probe = await request(download, {
      headers: { Range: 'bytes=0-0' }, signal: AbortSignal.timeout(4000),
    });
    await probe.body?.cancel();
    if (probe.status === 404 || probe.status === 403) {
      // A private object store can report a missing key as 403. The key
      // includes the hash, so all writers put identical bytes at this path.
      const upload = await presign('put');
      const result = await request(upload, {
        method: 'PUT', headers: { 'Content-Type': type, 'Content-Length': String((await stat(file)).size) },
        body: createReadStream(file), duplex: 'half', redirect: 'error', signal: AbortSignal.timeout(60000),
      });
      await result.body?.cancel();
      if (!result.ok) throw new Error('Storage upload failed');
      return presign('get');
    }
    if (!probe.ok) throw new Error('Storage check failed');
    return download;
  }

  function warm() {
    if (!api || !key || Date.now() < refreshAt) return;
    pending ??= prepare().then(result => {
      url = result;
      refreshAt = Date.now() + 50 * 60_000;
    }).catch(() => {
      url = null;
      refreshAt = Date.now() + 60_000;
      console.warn('[ending] Storage unavailable, serving the packaged movie.');
    }).finally(() => { pending = null; });
    return pending;
  }

  async function serve(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    const { size } = await stat(file);
    const range = byteRange(req.headers.range, size);
    const headers = {
      'Content-Type': type, 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=3600, no-transform',
    };
    if (!range) {
      res.writeHead(416, { ...headers, 'Content-Range': 'bytes */' + size, 'Cache-Control': 'no-store' }).end();
      return;
    }
    const { start, end } = range;
    const length = end - start + 1;
    const partial = !!req.headers.range;
    const status = partial ? 206 : 200;
    headers['Content-Length'] = length;
    if (partial) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
    if (req.method === 'HEAD') {
      res.writeHead(status, headers).end();
      return;
    }

    // Warming never blocks playback. If the object isn't ready or a CDN
    // ignores Range, stream exactly the requested bytes from the same file.
    warm();
    let stream;
    if (url) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3200);
      res.once('close', () => controller.abort());
      try {
        const source = await request(url, {
          headers: partial ? { Range: `bytes=${start}-${end}` } : {},
          signal: controller.signal,
        });
        if (source.status === status && source.body &&
            Number(source.headers.get('content-length')) === length &&
            (!partial || source.headers.get('content-range') === headers['Content-Range'])) {
          stream = Readable.fromWeb(source.body);
        } else {
          await source.body?.cancel();
          if (source.status === 403 || source.status === 401) { url = null; refreshAt = 0; }
        }
      } catch { /* Local fallback, including expired links and CDN timeouts. */ }
      finally { clearTimeout(timeout); }
    }
    if (res.destroyed) { stream?.destroy(); return; }
    headers['X-Media-Source'] = stream ? 'manus' : 'bundled';
    res.writeHead(status, headers);
    try {
      await pipeline(stream ?? createReadStream(file, range), res);
    } catch {
      // Browsers cancel old ranges when seeking. Never send a second status.
      res.destroy();
    }
  }
  return { warm, serve };
}
