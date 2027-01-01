// Standalone edition. Never copy this output into the store's document root.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile, readdir, copyFile, mkdir, stat, unlink } from 'node:fs/promises';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WAVES, FINAL_WAVE } from '../src/game/waves.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const dist=resolve(process.argv[2] || 'dist');
if (dist===resolve(root)) throw Error('Choose a separate output folder.');
const read=path=>readFile(join(root,path),'utf8');
const files=await readdir(dist).catch(e=>{if(e.code==='ENOENT')return [];throw e;});
if (files.length) throw Error('Build into an empty directory to avoid publishing unrelated files.');
await mkdir(dist,{recursive:true});

// The store drops serverOnly in both builds. Only this offline client can
// include the late wave scripts and omit the account and checkout UI.
const {outputFiles}=await build({
  entryPoints:[join(root,'src/main.js')], bundle:true, write:false, format:'esm',
  minify:true, platform:'browser',target:'es2022',legalComments:'inline',
  define:{__SKY_FULL__:'true',__SKY_SITES__:'true'},
});
// Compact only the in-game soundtrack for this standalone edition.
// Keep both MP4s intact, including the 83 MB, 26-wave opening.
const code=outputFiles[0].text.replace(/(assets\/audio\/music\/[\w-]+)\.mp3/g,'$1.m4a');
if (/\/api\/(?:media|account|waves|checkout)|Stripe Checkout|access-pay|<form class="hq-checkout"|fighterPrices|with Stripe/.test(code)) throw Error('Store dependency in static game');
for(let i=13;i<=FINAL_WAVE;i++){
  const message=WAVES[i].events.find(e=>e.kind==='say')?.args[1];
  if(message && !code.includes(message)) throw Error('Missing local wave '+i);
}
const html=(await read('index.html')).split('\n')
  .filter(line=>!/(?:css\/access\.css|id="(?:access-button|access-panel|wave-loading)")/.test(line))
  .join('\n').replace('./api/play.js','./play.js')
  .replace(/<!-- SOCIAL_META:.*-->/,'<meta name="description" content="Fly all 26 waves of Skyblazer Squadron with Vega, Nova and Kit. Play for free in your browser.">')
  .replace('Start at Wave 1 with a fresh loadout.', 'Fly all 26 waves for free. Start at Wave 1.');
await writeFile(join(dist,'index.html'),html);
await writeFile(join(dist,'play.js'),code);

// Keep the source-quality artwork in GitHub. Seven ships use embedded
// opaque PNGs. Re-encode only the final image view and keep every mesh byte.
async function ship(source,target) {
  const model=JSON.parse(await readFile(source,'utf8'));
  const image=model.images[0], view=model.bufferViews[image.bufferView], buffer=model.buffers[0];
  if (model.buffers.length!==1 || model.images.length!==1 || image.mimeType!=='image/png' ||
      model.materials.some(m=>m.alphaMode && m.alphaMode!=='OPAQUE') ||
      image.bufferView!==model.bufferViews.length-1 || view.buffer!==0 ||
      !buffer.uri.startsWith('data:') || Math.abs(buffer.byteLength-view.byteOffset-view.byteLength)>3)
    return copyFile(source,target);
  const old=Buffer.from(buffer.uri.split(',')[1],'base64');
  // FFmpeg can block while probing a large, single-frame PNG on stdin.
  // Give it a seekable input and remove the intermediate even on failure.
  const temp=target+'.source.png';
  await writeFile(temp,old.subarray(view.byteOffset,view.byteOffset+view.byteLength),{flag:'wx'});
  let jpeg;
  try {
    jpeg=execFileSync('ffmpeg',['-nostdin','-v','error','-i',temp,'-vf','scale=1024:1024:flags=lanczos',
      '-frames:v','1','-q:v','3','-c:v','mjpeg','-f','image2pipe','pipe:1'],
      {maxBuffer:4*1024*1024,timeout:30000});
  } finally { await unlink(temp); }
  const data=Buffer.concat([old.subarray(0,view.byteOffset),jpeg,Buffer.alloc((4-jpeg.length%4)%4)]);
  view.byteLength=jpeg.length;
  image.mimeType='image/jpeg';
  buffer.byteLength=data.length;
  buffer.uri='data:application/octet-stream;base64,'+data.toString('base64');
  await writeFile(target,JSON.stringify(model));
}

const paths=['css/style.css','css/duel.css','css/career.css','opening.js','THIRD_PARTY_ASSETS.md','assets/CREDITS_ASSETPACK.txt'];
for(const name of await readdir(join(root,'assets'),{recursive:true})){
  if (/^(?:audio|models|particles|ui|fonts|skyboxes|textures|video)\/.*\.(?:svg|mp3|m4a|wav|ogg|png|jpg|glb|gltf|woff2|hdr|mp4|txt)$/i.test(name)
      || /^(?:kenney_[^/]+\/License\.txt|concept\/[^/]+\.jpg|og\/skyblazer_og\.jpg)$/.test(name)) paths.push('assets/'+name);
}
let total=0;
for(const path of paths){
  const music=path.startsWith('assets/audio/music/') && path.endsWith('.mp3');
  const output=music ? path.slice(0,-4)+'.m4a' : path;
  const target=join(dist,output), src=join(root,path);
  await mkdir(dirname(target),{recursive:true});
  if (path.startsWith('assets/models/ships/') && path.endsWith('.gltf')) await ship(src,target);
  else if (music) {
    if (!code.includes(output)) throw Error('Missing soundtrack reference '+output);
    execFileSync('ffmpeg',['-nostdin','-v','error','-i',src,'-vn','-map_metadata','-1',
      '-ar','32000','-ac','2','-codec:a','aac','-b:a','64k','-movflags','+faststart',target]);
  } else await copyFile(src,target);
  total+=(await stat(target)).size;
}
console.log(`Static campaign ready: ${FINAL_WAVE} waves, ${paths.length} files plus HTML and JS, ${Math.ceil(total/1e6)} MB of assets.`);
