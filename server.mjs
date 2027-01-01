import { createEndingMedia } from './server/ending-media.mjs';
import Stripe from 'stripe';
import { createAPI } from './server/api.mjs';
import { buildGame } from './server/bundles.mjs';
import { database, identify } from './server/store.mjs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'node:http';
import { gzip, deflate, gzipSync, deflateSync } from 'node:zlib';
import { promisify } from 'node:util';
import { readFile, readdir } from 'node:fs/promises';
import { extname, join } from 'node:path';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PORT = Number(process.env.PORT || 8747);
const PUBLIC_ORIGIN = (process.env.PUBLIC_ORIGIN || '').replace(/\/$/, '');
const IMAGE_PATH = join(ROOT, 'assets', 'og', 'skyblazer_og.jpg');
const CARD_PATH = join(ROOT, 'social-card.html');
const INDEX_PATH = join(ROOT, 'index.html');

const MIME = {
  '.gltf':'model/gltf+json', '.bin':'application/octet-stream', '.hdr':'image/vnd.radiance',
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.glb': 'model/gltf-binary',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
  '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
};

// Meta-owned consumers are explicit: Facebook shares, Instagram in-app/DM fetches,
// and Meta's external preview agents all receive the small static card document.
const CRAWLER_RE = /Twitterbot|TwitterPreview|facebookexternalhit|Facebot|Instagram|InstagramBot|Meta-ExternalAgent|Meta-ExternalFetcher|LinkedInBot|WhatsApp|Slackbot|Discordbot|TelegramBot|Line\/|LINE\/|Googlebot/i;
const TITLE = 'STAR FOX — SKYBLAZER SQUADRON';
const DESCRIPTION = '10の戦闘ゾーン、26 Wave、9ボスに挑む3Dレールシューティング。仲間とともに戦術飛行で空域を奪還せよ。';

function getOrigin(req) {
  if (PUBLIC_ORIGIN) return PUBLIC_ORIGIN;
  const host = String(req.headers.host || 'localhost').replace(/[^a-zA-Z0-9.:[\]-]/g, '');
  const forwarded = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host);
  const protocol = forwarded === 'https' || (!local && forwarded !== 'http') ? 'https' : 'http';
  return `${protocol}://${host}`;
}

function socialMeta(origin) {
  const canonical = `${origin}/`;
  const image = `${origin}/api/og-image.jpg`;
  const escapedTitle = TITLE.replace(/&/g, '&amp;');
  const escapedDescription = DESCRIPTION.replace(/&/g, '&amp;');
  return `
<meta name="description" content="${escapedDescription}">
<meta name="keywords" content="3Dレールシューティング, ブラウザゲーム, Three.js, 宇宙戦闘, STAR FOX">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="STAR FOX — SKYBLAZER SQUADRON">
<meta property="og:title" content="${escapedTitle}">
<meta property="og:description" content="${escapedDescription}">
<meta property="og:url" content="${canonical}">
<meta property="og:locale" content="ja_JP">
<meta property="og:image" content="${image}">
<meta property="og:image:secure_url" content="${image}">
<meta property="og:image:url" content="${image}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="STAR FOX — SKYBLAZER SQUADRONの高速3D空中戦">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapedTitle}">
<meta name="twitter:description" content="${escapedDescription}">
<meta name="twitter:image" content="${image}">
<meta name="twitter:image:src" content="${image}">
<meta name="twitter:image:alt" content="STAR FOX — SKYBLAZER SQUADRONの高速3D空中戦">
<meta name="twitter:domain" content="${origin.replace(/^https?:\/\//, '')}">`;
}

function renderSocialHtml(template, origin, normalPage = false) {
  const meta = socialMeta(origin);
  if (normalPage) return template.replace('<!-- SOCIAL_META: server.mjs injects absolute OGP and X Card tags for every HTML response. -->', meta);
  return template.replace('{{SOCIAL_META}}', meta);
}

function isCrawler(req) {
  return CRAWLER_RE.test(String(req.headers['user-agent'] || ''));
}

function write(res, status, headers, body) {
  res.writeHead(status, headers);
  res.end(body);
}

// Both editions are immutable until restart. Compress each once off the
// request path. Access is checked per request, before selecting an edition.
async function prepareGame(full) {
  const source = Buffer.from(await buildGame(full));
  const [gz, zlib] = await Promise.all([promisify(gzip)(source), promisify(deflate)(source)]);
  return { source, gz, zlib };
}

function writeText(req, res, status, headers, body) {
  const source = typeof body === 'string' ? Buffer.from(body) : body.source;
  const accept = String(req.headers['accept-encoding'] || '').toLowerCase();
  const vary = headers.Vary ? `${headers.Vary}, Accept-Encoding` : 'Accept-Encoding';
  if (accept.includes('gzip')) {
    const compressed = body.gz ?? gzipSync(source);
    return write(res, status, { ...headers, Vary: vary, 'Content-Encoding': 'gzip', 'Content-Length': compressed.length }, compressed);
  }
  if (accept.includes('deflate')) {
    const compressed = body.zlib ?? deflateSync(source);
    return write(res, status, { ...headers, Vary: vary, 'Content-Encoding': 'deflate', 'Content-Length': compressed.length }, compressed);
  }
  return write(res, status, { ...headers, Vary: vary, 'Content-Length': source.length }, source);
}

// Exact file names matter on case-insensitive volumes. Only the runtime
// asset tree is public. Never fall back to arbitrary paths in the repository.
async function runtimeFiles() {
  const files = new Set(['/css/style.css','/css/duel.css','/css/career.css','/css/access.css','/opening.js','/assets/video/squadron-flight.jpg']);
  for (const entry of await readdir(join(ROOT,'assets'),{recursive:true,withFileTypes:true})) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath,entry.name).slice(ROOT.length-1);
    if (/^\/assets\/(audio|concept|fonts|models|particles|ui|og|skyboxes|textures)\/[^\\]+[.](?:hdr|woff2|glb|gltf|bin|png|jpg|jpeg|svg|mp3|m4a|wav|ogg)$/i.test(path)) files.add(path);
  }
  return files;
}
const restricted = /^\/assets\/(?:concept\/(?:zone_(?:ice|syzygy)|ending_debrief)\.|audio\/(?:music\/(?:canopy|umbra|ending_majestic|victory)\.|squad\/\w+-(?:finale|(?:live-|polar-)?(?:wave)?(?:1[3-9]|2[0-6])\b)))/;
const video = '/assets/video/skyblazer_ending_movie.mp4';

export async function createFlightServer(options={}) {
  const [files,trial,full] = await Promise.all([runtimeFiles(),prepareGame(false),prepareGame(true)]);
  const api = createAPI(options);
  const opening = '/assets/video/squadron-flight.mp4';
  const introMedia = createEndingMedia({ file: join(ROOT,opening), api: '', key: '' });
  const endingMedia = createEndingMedia();
  const bundledMedia = createEndingMedia({ api: '', key: '' });
  return createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url,'http://request.local').pathname);
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' blob: data:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    if (pathname === opening) return await introMedia.serve(req,res);
    const gated = pathname === '/api/media' || pathname === video || restricted.test(pathname);
    if (pathname.startsWith('/api/') && pathname !== '/api/og-image.jpg' || gated) {
      res.setHeader('Cache-Control','private, no-store');
      res.setHeader('Vary','Cookie');
      if (pathname === '/api/play.js' || gated) {
        if (!['GET','HEAD'].includes(req.method)) return write(res,405,{},'');
        const pilot = await identify(options.db,req);
        if (pathname === '/api/play.js') {
          return writeText(req,res,200,{'Content-Type':'text/javascript; charset=utf-8',Vary:'Cookie'},pilot?.unlocked ? full : trial);
        }
        if (!pilot?.unlocked) return write(res,pilot ? 403 : 401,{},'Full game required.');
        if (pathname === '/api/media') return await endingMedia.serve(req,res);
        if (pathname === video) return await bundledMedia.serve(req,res);
      } else return await api(req,res,pathname);
    }
    if (!['GET','HEAD'].includes(req.method)) return write(res,405,{},'');
    const origin = options.origin || getOrigin(req);

    // Stable, same-origin, non-redirecting OGP image route. Its source asset is
    // deliberately served as image/jpeg rather than a storage or signed URL.
    if (pathname === '/api/og-image.jpg') {
      const data = await readFile(IMAGE_PATH);
      return write(res, 200, {
        'Content-Type': 'image/jpeg',
        'Content-Length': data.length,
        'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
        'X-Content-Type-Options': 'nosniff',
      }, data);
    }

    if (pathname === '/robots.txt') {
      return write(res, 200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=86400, s-maxage=604800',
      }, 'User-agent: *\nAllow: /\n');
    }

    const isLocal = /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(origin);
    const htmlCache = isLocal
      ? 'no-store, must-revalidate'
      : 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400';

    // The root keeps the full Canvas game for people, but crawler user agents
    // receive a compact static document so they never have to parse game assets.
    if (pathname === '/' || pathname === '/index.html') {
      if (isCrawler(req)) {
        const card = await readFile(CARD_PATH, 'utf8');
        return writeText(req, res, 200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': htmlCache,
          'X-Robots-Tag': 'all',
          'Vary': 'User-Agent',
        }, renderSocialHtml(card, origin));
      }
      const index = await readFile(INDEX_PATH, 'utf8');
      return writeText(req, res, 200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': htmlCache,
        'X-Robots-Tag': 'all',
        'Vary': 'User-Agent',
      }, renderSocialHtml(index, origin, true));
    }

    if (!files.has(pathname)) return write(res,404,{'Cache-Control':'no-store'},'not found');
    const file = join(ROOT,pathname);
    const data = await readFile(file);
    const ext = extname(file).toLowerCase();
    const isCode = /\.(?:html|js|mjs|css)$/i.test(file);
    const cache = gated ? 'private, no-store' : (isLocal && isCode)
      ? 'no-store, must-revalidate'
      : /\.(?:js|mjs|css|png|jpe?g|svg|woff2|ico|mp3|m4a|ogg|wav|glb|gltf|bin)$/i.test(file)
        ? 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400'
        : 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400';
    return write(res, 200, {
      'Content-Type': MIME[ext] ?? 'application/octet-stream',
      'Content-Length': data.length,
      'Cache-Control': cache,
      'X-Content-Type-Options': 'nosniff',
    }, data);
  } catch (error) {
    if (res.headersSent) return res.destroy();
    const status = error.code === 'ENOENT' ? 404 : error instanceof URIError ? 400 : 503;
    return write(res,status,{'Cache-Control':'no-store'},'Request unavailable');
  }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const {DATABASE_URL,STRIPE_SECRET_KEY,STRIPE_WEBHOOK_SECRET} = process.env;
  const origin = PUBLIC_ORIGIN || 'http://127.0.0.1:'+PORT;
  const live = /^(sk|rk)_live_/.test(STRIPE_SECRET_KEY || '');
  if (new URL(origin).origin !== origin || (!origin.startsWith('https://') &&
      (live || process.env.NODE_ENV === 'production' || !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)))) {
    throw new Error('Set PUBLIC_ORIGIN to the exact public HTTPS origin.');
  }
  const db = DATABASE_URL ? await database(DATABASE_URL) : null;
  const stripe = STRIPE_SECRET_KEY ? new Stripe(STRIPE_SECRET_KEY,{timeout:10000,maxNetworkRetries:1}) : null;
  if (!db || !stripe || !STRIPE_WEBHOOK_SECRET) console.warn('Checkout inactive. Free campaign available.');
  const server = await createFlightServer({origin,db,stripe,secret:STRIPE_WEBHOOK_SECRET,live});
  server.listen(PORT,process.env.HOST || (PUBLIC_ORIGIN?'0.0.0.0':'127.0.0.1'),()=>console.log('Serving on port '+PORT));
}
