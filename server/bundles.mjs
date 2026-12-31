import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { courseName } from '../src/world/course.mjs';
import { FINAL_WAVE, FREE_THROUGH, WAVES } from '../src/game/waves.js';

export async function buildGame(full) {
  // Labels are standard JS when running the Node simulation. esbuild removes
  // whole statements (including their dependencies) before serving a browser.
  const {outputFiles} = await build({
    entryPoints:[fileURLToPath(new URL('../src/main.js',import.meta.url))],
    bundle:true, write:false, format:'esm', platform:'browser', target:'es2022',
    minify:true, legalComments:'inline', sourcemap:false,
    dropLabels:full ? ['serverOnly'] : ['serverOnly','fullGame'],
    define:{__SKY_FULL__:String(full),__SKY_SITES__:'false'},
  });
  const code = outputFiles[0].text;
  for (let i=FREE_THROUGH+1;i<=FINAL_WAVE;i++) {
    if (code.includes(courseName(i)) !== full) throw new Error('Incorrect campaign bundle for wave '+i);
    const line = WAVES[i].events.find(e=>e.kind === 'say')?.args[1];
    if (line && code.includes(line)) throw new Error('Server wave scripts present in bundle');
  }
  return code;
}
