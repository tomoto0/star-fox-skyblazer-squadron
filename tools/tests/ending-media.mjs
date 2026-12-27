// node tools/tests/ending-media.mjs
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createEndingMedia, byteRange } from '../../server/ending-media.mjs';

const movie = await readFile(new URL('../../assets/video/skyblazer_ending_movie.mp4', import.meta.url));
const size = movie.length;
assert.equal(movie.toString('ascii', 4, 8), 'ftyp');
assert.ok(movie.indexOf('moov') > 0 && movie.indexOf('moov') < movie.indexOf('mdat'), 'MP4 needs fast start');
for (const value of ['items=1-4', 'bytes=-0', 'bytes=1-0', 'bytes=0-1,4-5', 'bytes=-', 'bytes=' + size + '-']) {
  assert.equal(byteRange(value, size), null);
}
assert.deepEqual(byteRange('bytes=-32', size), { start: size - 32, end: size - 1 });
assert.deepEqual(byteRange('bytes=3-9999999999', size), { start: 3, end: size - 1 });

let media = createEndingMedia({ api: '', key: '' });
const server = createServer((req, res) => media.serve(req, res));
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port + '/api/media';
async function check(range, start, end, from = 'bundled') {
  const response = await fetch(url, { headers: range ? { Range: range } : {} });
  assert.equal(response.status, range ? 206 : 200);
  const h = response.headers;
  assert.equal(h.get('accept-ranges'), 'bytes');
  assert.equal(h.get('content-type'), 'video/mp4');
  assert.equal(h.get('x-media-source'), from);
  assert.equal(h.get('content-length'), String(end - start + 1));
  assert.equal(h.get('content-range'), range ? `bytes ${start}-${end}/${size}` : null);
  assert.ok(movie.subarray(start, end + 1).equals(Buffer.from(await response.arrayBuffer())));
}

try {
  await check(null, 0, size - 1);
  await check('bytes=0-1', 0, 1);
  await check('bytes=148-748', 148, 748);
  await check('bytes=-91', size - 91, size - 1);
  await check(`bytes=${size - 91}-`, size - 91, size - 1);
  const invalid = await fetch(url, { headers: { Range: 'bytes=' + size + '-' } });
  assert.equal(invalid.status, 416);
  assert.equal(invalid.headers.get('content-range'), 'bytes */' + size);
  assert.equal((await fetch(url, { method: 'POST' })).status, 405);
  const head = await fetch(url, { method: 'HEAD', headers: { Range: 'bytes=-30' } });
  assert.equal(head.status, 206);
  assert.equal(head.headers.get('content-length'), '30');
  assert.equal((await head.text()).length, 0);

  // No credentials or network outside loopback. Simulate a missing object,
  // concurrent startup, signed upload, a seek and a broken CDN response.
  const api = 'https://api.example.test';
  let uploaded = false, putCount = 0, corrupt = false, offline = false;
  const request = async (input, opts) => {
    const target = new URL(input);
    if (target.origin === api) {
      assert.equal(opts.headers.Authorization, 'Bearer fake');
      assert.match(target.searchParams.get('path'), /^movies\/skyblazer-ending-[0-9a-f]{64}\.mp4$/);
      assert.match(target.pathname, /^\/v1\/storage\/presign\/(get|put)$/);
      return Response.json({ url: 'https://storage.example.test/' + target.pathname.split('/').pop() });
    }
    assert.equal(target.hostname, 'storage.example.test');
    assert.ok(!opts.headers.Authorization);
    if (target.pathname === '/put') {
      assert.equal(opts.method, 'PUT');
      assert.equal(opts.headers['Content-Type'], 'video/mp4');
      const data = [];
      for await (const chunk of opts.body) data.push(chunk);
      assert.ok(Buffer.concat(data).equals(movie));
      uploaded = true;
      putCount++;
      return new Response('', { status: 200 });
    }
    assert.equal(target.pathname, '/get');
    if (!uploaded) return new Response(null, { status: 404 });
    if (offline) throw new Error('Simulated outage');
    const { start, end } = byteRange(opts.headers.Range, size);
    return new Response(movie.subarray(start, end + 1), {
      status: 206, headers: {
        'Content-Range': corrupt ? 'bytes 0-1/2' : `bytes ${start}-${end}/${size}`,
        'Content-Length': String(end - start + 1),
      },
    });
  };
  media = createEndingMedia({ api, key: 'fake', request });
  await Promise.all([media.warm(), media.warm(), media.warm()]);
  assert.equal(putCount, 1);
  await check('bytes=512-8191', 512, 8191, 'manus');
  await check('bytes=-120', size - 120, size - 1, 'manus');
  corrupt = true;
  await check('bytes=512-8191', 512, 8191);
  offline = true;
  await check('bytes=94-110', 94, 110);
  assert.equal(putCount, 1);
  console.log('Verified MP4, GET/HEAD, 206, 405, 416, signed storage mock, and byte-identical fallback.');
} finally {
  server.close();
}
