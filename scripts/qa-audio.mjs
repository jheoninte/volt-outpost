import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
process.env.PLAYWRIGHT_BROWSERS_PATH ??= path.join(root, '.qa', 'browsers');
const { chromium } = await import('playwright');
const base = new URL(process.env.QA_URL || 'http://127.0.0.1:5173/');
if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) throw Error('Loopback QA only');
const browser = await chromium.launch();
const results = [], errors = [];
try {
  const page = await browser.newPage();
  // Test-only instrumentation of real native nodes. No instrumentation ships in the game.
  await page.addInitScript(() => {
    const Native = window.AudioContext;
    const qa = window.__audioQA = { contexts: [], gains: [], filters: [], compressors: [], sources: [], ramps: [], decoded: [] };
    window.AudioContext = class extends Native {
      constructor(...args) {
        super(...args); qa.contexts.push(this);
        for (const [method, list] of [['createGain','gains'],['createBiquadFilter','filters'],['createDynamicsCompressor','compressors'],['createBufferSource','sources']]) {
          const create = this[method].bind(this);
          this[method] = (...args) => {
            const node = create(...args); qa[list].push(node);
            if (method === 'createGain') {
              const ramp = node.gain.linearRampToValueAtTime.bind(node.gain);
              node.gain.linearRampToValueAtTime = (value, time) => { qa.ramps.push({ value, duration: time-this.currentTime }); return ramp(value,time); };
            }
            return node;
          };
        }
        const decode = this.decodeAudioData.bind(this);
        this.decodeAudioData = async buffer => { const result = await decode(buffer); qa.decoded.push(result); return result; };
      }
    };
  });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base.href);
  await page.waitForFunction(() => document.querySelector('#platform-status').textContent === 'DEV MOCK ADS');
  assert.equal(await page.evaluate(() => window.__audioQA.contexts.length), 0);
  await page.locator('canvas').click({ position: { x: 600, y: 400 } });
  await page.waitForFunction(() => window.__audioQA.decoded.length === 2 && document.querySelector('canvas').dataset.bgmState === 'playing');
  const decoded = await page.evaluate(() => {
    const q = window.__audioQA;
    return { contexts: q.contexts.length, sampleRate: q.contexts[0].sampleRate,
      buffers: q.decoded.map(b => ({ duration: b.duration, channels: b.numberOfChannels, pcmBytes: b.length*b.numberOfChannels*4 })),
      sources: q.sources.filter(s=>s.loop).map(s => ({ loop: s.loop, duration: s.buffer.duration })),
      audioElements: document.querySelectorAll('audio').length,
      gains: q.gains.slice(0,3).map(n => n.gain.value), compressors: q.compressors.length };
  });
  assert.equal(decoded.contexts, 1); assert.equal(decoded.audioElements, 0); assert.equal(decoded.compressors, 1);
  assert.deepEqual(decoded.gains.map(x => +x.toFixed(2)), [.7,.35,.8]);
  assert.ok(decoded.sources.every(s => s.loop));
  results.push({ name: 'Real MP3 fetch/decode, one context, zero audio elements, two native loops', ...decoded });
  console.log('Native decode and bus checks passed');
  const mix = await page.evaluate(async () => {
    const { createAudioGraph } = await import('/src/audio/audioEngine.ts');
    const offline = new OfflineAudioContext(2, 44100 * 2, 44100);
    const graph = createAudioGraph(offline, false);
    // Both tracks at full individual gain plus 24 aligned loud SFX envelopes.
    for (const buffer of window.__audioQA.decoded) {
      const source = offline.createBufferSource(); source.buffer = buffer;
      source.connect(graph.bgmBus); source.start(0, Math.min(60, buffer.duration / 2));
    }
    for (let i = 0; i < 24; i++) {
      const source = offline.createOscillator(), gain = offline.createGain();
      source.type = 'square'; source.frequency.value = 150;
      gain.gain.setValueAtTime(.001,0); gain.gain.linearRampToValueAtTime(.5,.004);
      gain.gain.exponentialRampToValueAtTime(.001,.26);
      source.connect(gain); gain.connect(graph.sfxBus); source.start(); source.stop(.27);
    }
    const buffer = await offline.startRendering(); let peak = 0;
    for (let channel = 0; channel < buffer.numberOfChannels; channel++)
      for (const sample of buffer.getChannelData(channel)) peak = Math.max(peak, Math.abs(sample));
    return { peak, seconds: buffer.duration, voices: 24 };
  });
  assert.ok(mix.peak < 1, `Offline mix clipped: ${mix.peak}`);
  results.push({ name: 'Shipping audio graph worst-case overlap offline render', ...mix });
  const impacts = await page.evaluate(async () => {
    const { Sfx } = await import('/src/audio/sfx.ts');
    const { CombatSound } = await import('/src/systems/craft.ts');
    const { createAudioGraph } = await import('/src/audio/audioEngine.ts');
    const offline = new OfflineAudioContext(2, 44100 * 6, 44100);
    const graph = createAudioGraph(offline, false);
    let clock = 0;
    const context = new Proxy(offline, { get(target,key) {
      if(key==='state')return 'running';if(key==='currentTime')return clock;
      const value=Reflect.get(target,key,target);return typeof value==='function'?value.bind(target):value;
    }});
    const engine={context,sfxBus:graph.sfxBus,userMuted:false,systemMuted:false};
    const sfx=new Sfx(undefined,undefined,engine);
    // Native offline QA only: inject the same cached noise length without starting BGM.
    sfx.noise=offline.createBuffer(1,44100*.6,44100);
    const noise=sfx.noise.getChannelData(0);let seed=417;
    for(let i=0;i<noise.length;i++){seed=Math.imul(seed,1664525)+1013904223|0;noise[i]=(seed>>>0)/2147483648-1;}
    const kinds=Object.entries(CombatSound);
    for(let i=0;i<kinds.length;i++){clock=.1+i*.9;sfx.impact(kinds[i][1]);}
    const rendered=await offline.startRendering();const data=rendered.getChannelData(0);
    return kinds.map(([name],i)=>{
      let peak=0,energy=0;const from=Math.floor((.1+i*.9)*44100),to=Math.floor((.9+i*.9)*44100);
      for(let index=from;index<to;index++){peak=Math.max(peak,Math.abs(data[index]));energy+=data[index]**2;}
      return {name,peak,rms:Math.sqrt(energy/(to-from))};
    });
  });
  assert.equal(impacts.length,6);
  assert.ok(impacts.every(cue=>cue.peak>.001&&cue.peak<1));
  results.push({name:'Six shipping impact/explosion synths render audible non-clipping native envelopes',cues:impacts});


  await page.bringToFront();
  if(await page.locator('#overlay').isVisible())await page.locator('#resume').click();
  await page.locator('#pause').click();
  await page.waitForFunction(()=>Math.round(window.__audioQA.filters[0].frequency.value)===600);
  assert.equal(await page.evaluate(() => Math.round(window.__audioQA.filters[0].frequency.value)), 600);
  assert.ok(await page.evaluate(() => window.__audioQA.gains[0].gain.value > .69));
  await page.locator('#resume').click(); await page.waitForTimeout(250);
  assert.equal(await page.evaluate(() => Math.round(window.__audioQA.filters[0].frequency.value)), 20000);
  results.push('Manual pause keeps filtered BGM; resume opens to 20kHz');

  await page.keyboard.press('Backquote');
  await page.getByRole('button', { name: 'Wave 5 Boss · T2×2', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('canvas').dataset.bgmTrack === 'boss');
  assert.ok(await page.evaluate(() => window.__audioQA.ramps.some(r => r.value === 1 && Math.abs(r.duration-1.5) < .03)));
  await page.getByRole('button', { name: 'Force Card Draft', exact: true }).click();
  await page.keyboard.press('Backquote');
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => Math.round(window.__audioQA.filters[0].frequency.value)), 600);
  await page.keyboard.press('m');
  await page.keyboard.press('1');
  await page.waitForFunction(() => document.querySelector('#draft').hidden);
  await page.waitForTimeout(250);
  assert.equal(await page.evaluate(() => Math.round(window.__audioQA.filters[0].frequency.value)), 20000);
  results.push('Boss gain automation lasts 1.5s; draft stays filtered and selection reopens');
  console.log('Pause, boss crossfade and card filter checks passed');

  assert.equal(await page.evaluate(() => localStorage.getItem('volt-outpost.userMuted')), 'true');
  await page.locator('#scrap-boost').click();
  await page.waitForFunction(() => document.querySelector('#ad-status').hidden);
  assert.equal(await page.evaluate(() => window.__audioQA.gains[0].gain.value), 0);
  await page.evaluate(() => { window.dispatchEvent(new Event('blur')); window.dispatchEvent(new Event('focus')); });
  assert.equal(await page.evaluate(() => window.__audioQA.gains[0].gain.value), 0);
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#platform-status').textContent === 'DEV MOCK ADS');
  assert.equal(await page.locator('#mute').getAttribute('aria-pressed'), 'true');
  await page.locator('canvas').click({ position: { x: 600, y: 400 } });
  assert.equal(await page.evaluate(() => window.__audioQA.gains[0].gain.value), 0);
  results.push('M mute survives rewarded ad, blur/focus and reload without reopening output');

  // Broken deployment files must leave SFX, controls and the game usable.
  await page.route('**/audio/*.mp3', route => route.fulfill({ status: 200, body: 'not an MP3', contentType: 'audio/mpeg' }));
  await page.goto(new URL('?qaScene=cards', base).href);
  await page.waitForFunction(() => document.querySelector('canvas').dataset.qaReady === 'cards');
  await page.keyboard.press('m');
  await page.waitForFunction(() => document.querySelector('canvas').dataset.bgmState === 'unavailable');
  await page.keyboard.press('1'); await page.waitForFunction(() => document.querySelector('#draft').hidden);
  results.push('Corrupt MP3s handled without runtime errors; card/game flow continues');
  assert.deepEqual(errors, []);
  await fs.mkdir(path.join(root,'.qa'), { recursive: true });
  await fs.writeFile(path.join(root,'.qa','audio-report.json'), JSON.stringify({ results, errors },null,2));
  console.log(JSON.stringify({ results, errors },null,2));
} finally { await browser.close(); }
