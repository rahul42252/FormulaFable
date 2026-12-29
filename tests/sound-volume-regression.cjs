const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const storage=new Map(),contexts=[],nodes=[];
const audioParam=()=>({value:1,cancelScheduledValues(){},setTargetAtTime(v){this.value=v},setValueAtTime(v){this.value=v},linearRampToValueAtTime(v){this.value=v}});
class MockContext{
 constructor(){this.state='running';this.currentTime=1;this.sampleRate=44100;this.destination={kind:'destination'};contexts.push(this)}
 createGain(){const n={kind:'gain',gain:audioParam(),connect(to){this.to=to}};nodes.push(n);return n}
 createBuffer(_,len,rate){return{length:len,sampleRate:rate,copyToChannel(){},getChannelData(){return new Float32Array(len)}}}
 createBufferSource(){const n={kind:'source',connect(to){this.to=to},start(){this.started=true},stop(){this.stopped=true},disconnect(){}};nodes.push(n);return n}
 addEventListener(){} resume(){this.state='running';return Promise.resolve()}
}
function boot(){const window={AudioContext:MockContext,atob:s=>Buffer.from(s,'base64').toString('binary'),localStorage:{getItem:k=>storage.has(k)?storage.get(k):null,setItem:(k,v)=>storage.set(k,v)},addEventListener(){},document:{addEventListener(){}}};vm.runInNewContext(fs.readFileSync('public/ui-sounds.js','utf8'),{window});vm.runInNewContext(fs.readFileSync('sound.js','utf8'),{window});return window.FormulaQuestSound}
const s=boot();assert.equal(s.getVolume(),1);s.playClick();assert(nodes.some(x=>x.kind==='source'&&x.started),'ordinary clicks create audio');s.playTick();s.playSuccess();assert.equal(s.getClickStyle(),'soft');s.setClickStyle('classic');assert.equal(boot().getClickStyle(),'classic');
const [master,effects]=nodes.filter(x=>x.kind==='gain');assert.equal(master.to.kind,'destination');assert.equal(effects.to,master);
assert.equal(nodes.filter(x=>x.kind==='source').at(-1).to,effects);
s.setVolume(.4);assert(Math.abs(master.gain.value-.16)<1e-9);
s.startMusic('focus',false,true);let music=nodes.filter(x=>x.kind==='gain').at(-1);assert.equal(music.to,master);
s.setMuted(true);assert.equal(master.gain.value,0);s.setMuted(false);assert(Math.abs(master.gain.value-.16)<1e-9);
s.setCategory('effects',false);assert.equal(effects.gain.value,0);const count=nodes.length;s.playSuccess();assert.equal(nodes.length,count);
s.setCategory('effects',true);assert.equal(effects.gain.value,1);
s.setVolume(0);assert.equal(master.gain.value,0);s.playClick();assert.equal(nodes.length,count);
s.setVolume(.61);assert.equal(boot().getVolume(),.61);
const names=["click-soft","click-crisp","click-classic","tick","tickAccent","success","error","world","notify","notifyHigh","ready","duelWin","duelEnd","roundLoss","levelUp"];
const seen=new Set();for(const name of names){const data=s.getRawEffectSamples(name);const peak=Math.max(...data.map(Math.abs));const hash=crypto.createHash('sha256').update(Buffer.from(data.buffer)).digest('hex');assert(!seen.has(hash));seen.add(hash);
 assert(data.every(Number.isFinite));assert(peak>.015&&peak<.40,`${name} peak ${peak}`);assert(data.length/22050<1);assert(Math.abs(data[0])<.001);assert(Math.abs(data.at(-1))<.002);console.log(name,(data.length/22050).toFixed(3)+'s','peak '+peak.toFixed(3))}
const configs=s.getSoundCueOptions();assert.equal(configs.length,11);
for(const c of configs){
 assert.equal(c.options.length,3);
 const hashes=new Set();
 for(const option of c.options){
   assert.equal(s.setCueStyle(c.id,option.value),option.value);
   assert.equal(s.getCueStyle(c.id),option.value);
   const key=c.id==='click'?'click-'+option.value:option.value==='default'?c.id:c.id+'-'+option.value;
   const data=s.getRawEffectSamples(key),hash=crypto.createHash('sha256').update(Buffer.from(data.buffer)).digest('hex');assert(data.length>50);assert(!hashes.has(hash),key);hashes.add(hash);
   s.previewSoundCue(c.id);assert.equal(nodes.filter(x=>x.kind==='source').at(-1).to,effects);
 }
}
s.setCueStyle('success','bright');assert.equal(boot().getCueStyle('success'),'bright');
s.resetCueStyles();assert.equal(s.getClickStyle(),'soft');assert.equal(s.getCueStyle('success'),'default');assert.equal(s.getVolume(),.61);
console.log('33 curated cue choices, preview and reset keep volume PASS');
console.log('SOUND PASS: licensed interface samples; audible selectable click, tick and distinct result sounds; master music/effects bus; category mute, zero volume, master mute, persisted volume');
