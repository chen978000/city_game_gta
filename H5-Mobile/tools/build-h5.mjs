// The browser can parse the game directly. No second compressed copy of
// the whole game, decompression step or script.textContent on this path.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { dirname, resolve } from 'node:path';
import { sourceHtml, version } from '../build.mjs';

const { transformSync } = createRequire(import.meta.url)('esbuild');
const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const platform = process.argv[2] === '--platform';
const dir = resolve(platform ? 'web-233' : process.argv[2] || 'web');
const single = process.argv[3] || (!process.argv[2] && 'Play.html');
const html = sourceHtml();
const [boot, game] = html.matchAll(/<script>([\s\S]*?)<\/script>/g);
const target = ['chrome80', 'ios15'];
const compile = code => transformSync(code, {
  target, charset: 'utf8', minifySyntax: true,
  minifyWhitespace: true, legalComments: 'inline'
}).code;
const flag='const platformTextChecks=false;';
if(platform && game[1].split(flag).length!==2)throw Error('Missing platform input validation flag');
const gameBody=platform?game[1].replace(flag,'const platformTextChecks=true;'):game[1];
const js = '/*!\n' + read('vendor/three.LICENSE') + '*/\n' + compile(gameBody);
const start = read('vendor/h5-compat.min.js') + ';' + compile(read('tools/h5-boot-state.js')) + ';' + compile(boot[1]);
// Older WebViews require longhand inset and a fallback for dynamic viewport units.
// Never duplicate CSS custom properties (--*) in the same block: older Chromium
// accepts the second declaration at parse time and fails var() as IACVT.
function phoneCSS(_, css) {
  const scalable = css.replace(/(^|[;{])\s*([a-zA-Z][\w-]*\s*:[^{};]*?\d[dsl]vh\b[^{};]*)/g,
    (_, lead, rule) => lead + rule.replace(/(\d)[dsl]vh\b/g, '$1vh') + ';' + rule);
  return '<style>' + transformSync(scalable, { loader: 'css', target, charset: 'utf8',
    minifyWhitespace: true }).code + '</style>';
}
const shell = html.slice(0, boot.index)
  .replace('<title>天府 GTA</title>', '<title>GTA行动：丧尸+1</title>')
  .replace(/<style>([\s\S]*?)<\/style>/, phoneCSS) + '<script>' + start + '</script>\n';
const loader = compile(`(function(){
  function load(){
    const script=document.createElement('script');
    script.src="game.js"+(location.protocol==="http:"?"?v=${version()}":"");
    script.onerror=()=>window.siegeFail();
    script.onload=window.siegeWatch;
    document.body.appendChild(script)
  }
  if(window.parkResumeBoot)window.parkResumeBoot.then(load);
  else load()
})()`);
const textGuard=platform?'<script src="https://wstatic-01-ali.233leyuan.com/common/skills/sensitive-word/sdk.js"></script>\n':'';
// 233DS login bridge and IAP bridge are injected only into the 233 platform build. Official SDKs
// stay on their online URLs and are never downloaded or bundled.
function platformConfig(){
  const config=JSON.parse(read('233.local.json'));
  const {gameId, appKey, cpId, gamePackageName}=config;
  if(!Number.isSafeInteger(gameId)||gameId<=0)throw new Error('Invalid 233.local.json field: gameId');
  for(const key of ['appKey','cpId','gamePackageName']){
    if(typeof config[key]!=='string'||!config[key].trim())throw new Error('Invalid 233.local.json field: '+key);
  }
  return {gameId,appKey,cpId,gamePackageName};
}
function platformBridge(){
  const cfg=JSON.stringify(platformConfig());
  return read('tools/h5-233ds.js').replace('/*@platform-config*/null',()=>cfg)
    +'\n;'+read('tools/h5-iap.js')
    +'\n;'+read('tools/h5-rewards.js');
}
const dsBridge=platform?compile(platformBridge()):'';
const career=compile(read('tools/h5-career.js'));
new Script(career,{filename:'h5-career.js'});
const index = shell + textGuard + '<script>'+career+'</script>'+ (platform?'<script>'+dsBridge+'</script>\n':'') + '<script>' + loader + '</script>\n</body></html>\n';
if(platform && (!['233-ds/sdk.js','metah5ad_v1.min.js','window.parkIap','window.parkRewards'].every(x=>index.includes(x))
  || index.includes('mta-h5-api.js')))throw Error('Missing 233 SDK or conflicting payment SDK');
new Script(start, { filename: 'boot.js' });
new Script(js, { filename: 'game.js' });
if (platform) new Script(dsBridge, { filename: 'h5-233ds.js' });
mkdirSync(dir, { recursive: true });
writeFileSync(resolve(dir, 'game.js'), js);
writeFileSync(resolve(dir, 'index.html'), index);
console.log('H5', dir, Buffer.byteLength(index) + Buffer.byteLength(js), 'bytes');
if (single) {
  if (!single.endsWith('.html') || resolve(single) === resolve(dir, 'index.html')) throw Error('Invalid standalone path');
  if (/<\/script/i.test(js)) throw Error('Unsafe inline game script');
  const page = shell + '<script>' + js + '</script><script>window.siegeWatch()</script>\n</body></html>\n';
  mkdirSync(dirname(resolve(single)), { recursive: true });
  writeFileSync(single, page);
  console.log('Standalone', resolve(single), Buffer.byteLength(page), 'bytes');
}
