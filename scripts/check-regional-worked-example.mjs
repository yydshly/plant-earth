import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {buildRegionalWorkedExample,buildWorkedExamplePack,getWorkedExampleSummary,resolveWorkedExampleReadout,WORKED_EXAMPLE_ID} from '../src/regional-worked-example.js';
import {regionalCourseObservation} from '../src/regional-course-clock.js';
import {characterAtTime,timeAtCharacter,captionAtTime} from '../src/narration-clock.js';

const data=JSON.parse((await readFile(new URL('../data.js',import.meta.url),'utf8')).replace(/^window\.ATLAS_DATA=/,'').replace(/;\s*$/,''));
const hash=value=>createHash('sha256').update(typeof value==='string'?value:JSON.stringify(value)).digest('hex');
const originalHash=hash(data),chapter=buildRegionalWorkedExample(data),region=data.regionalEnvironment.regions.find(row=>row.id===chapter.regionId),summary=getWorkedExampleSummary(data);
assert.equal(hash({regions:data.regionalEnvironment,narration:data.regionalNarration}),'2deec8be8a1f34115b75c639f6a59ed2c7d9a7716c641a635c5b86f7ac5e80ad','The original 89-region package and 90 recordings remain frozen');
assert.equal(hash(chapter.text),'aa7124fd4a984e399f4373c840af2b1e54133cc7a4fbe3f52b238fd3ae4284e5');
assert.equal(chapter.text,chapter.beats.map(beat=>beat.text).join(''));assert.equal(chapter.beats.length,3);assert.equal(chapter.text.length,575);assert.equal(chapter.regionId,'punjab-india');assert.equal(chapter.cropId,'rice');
assert.equal(summary.chain.length,5);assert.equal(summary.returnTarget.location.selected,'IND');assert.equal(summary.returnTarget.location.mode,'production');assert(summary.unknown.includes('不能由国家产量'));
assert(chapter.sources.some(row=>/National-Agronomy-Manual/.test(row.url)));assert(chapter.sources.some(row=>/SSM-ch3/.test(row.url)));
assert.deepEqual(chapter.spokenFacts[0].values,[12.45,36.03]);assert.deepEqual(chapter.spokenFacts[0].spokenValues,[12.5,36]);assert.deepEqual(chapter.spokenFacts[1].values,[5.39]);assert.equal(chapter.spokenFacts[1].unit,'mm/天');
assert.deepEqual(chapter.beats.map(beat=>beat.action.evidence),['climate','soil','water']);for(const beat of chapter.beats)assert.deepEqual([beat.action.lon,beat.action.lat],[region.lon,region.lat]);
assert.notDeepEqual([region.soil.sampleLon,region.soil.sampleLat],[region.lon,region.lat],'Independent soil grid coordinates must not be moved onto the climate point');
assert.deepEqual([region.soil.sampleLon,region.soil.sampleLat],[75.75,30.85]);assert.deepEqual([region.water.surfaceWaterSample.lon,region.water.surfaceWaterSample.lat],[75.8,30.9]);
let start=0;const mockCues=[...chapter.text.matchAll(/[^。！？]+[。！？]?/gu)].map(match=>{const cue={text:match[0],textStart:match.index,textEnd:match.index+match[0].length,start:match.index/chapter.text.length*125,end:(match.index+match[0].length)/chapter.text.length*125};start=cue.end;return cue;});
const installed=data.regionalWorkedExample?.manifest?.chapters?.find(row=>row.id===chapter.id);
let recording=installed||{id:chapter.id,classId:chapter.classId,regionId:chapter.regionId,cropId:'rice',file:'audio/teaching-example.mp3',duration:start,cues:mockCues};
let verifiedRealRecording=!!installed;
if(process.argv[2]){
  const input=JSON.parse(await readFile(process.argv[2],'utf8'));recording=(Array.isArray(input)?input:input.chapters||input.manifest?.chapters||[input]).find(row=>row.id===chapter.id);assert(recording,'Requested manifest must contain the additive worked-example recording');verifiedRealRecording=true;
}
const pack=buildWorkedExamplePack(data,recording);assert.equal(pack.chapters.length,1);assert.equal(pack.manifest.chapters.length,1);assert.equal(pack.manifest.chapters[0].cues.map(cue=>cue.text).join(''),chapter.text);
if(installed){assert.deepEqual(data.regionalWorkedExample.chapters[0],chapter);assert.equal(recording.duration,125.1);const bytes=await readFile(new URL('../'+recording.file,import.meta.url));assert.equal(bytes.length,2003316);assert.equal(createHash('sha256').update(bytes).digest('hex'),'8b3ae26f4001c0ca9150bfe2d879473d73bb6c97339dd983730b8a58e8ff0275');}
assert.equal(buildWorkedExamplePack(data).manifest.chapters.length,0);assert.throws(()=>buildWorkedExamplePack(data,{...recording,id:'original-audio'}));assert.throws(()=>buildWorkedExamplePack(data,{...recording,cues:[{text:'stale transcript'}]}));
let cueChecks=0,clockChecks=0,scalarChecks=0;const phases=new Set();
function verify(state){
  assert(state.fact&&state.inference&&state.unknown&&state.readout&&state.key&&state.phase);assert(state.sourceUrl&&/^https:/.test(state.sourceUrl));
  if(/definition|limits/.test(state.phase)){assert.equal(state.values.length,0);assert.equal(state.field,'location');assert.equal(state.visual,'location');}
  for(const value of state.values){
    if(['tMeanC','precipMmDay'].includes(value.field)){assert.equal(value.value,region.climate.monthly.find(row=>row.month===value.month)[value.field]);assert.equal(value.unit,value.field==='tMeanC'?'°C':'mm/天');}
    else if(['ph','sandPct','clayPct'].includes(value.field))assert.equal(value.value,region.soil[value.field]);
    else if(value.field==='occurrencePct')assert.equal(value.value,region.water.surfaceWaterSample.occurrencePct);
    else if(value.field==='depthMinCm'||value.field==='depthMaxCm')assert.equal(value.value,region.soil.depthCm[value.field==='depthMinCm'?0:1]);
    else assert.fail('Unrecognised local evidence '+value.field);scalarChecks++;
  }
  assert(!('suitabilityScore' in state)&&!('groundwaterDepth' in state));phases.add(state.phase);
}
let offset=0;
for(const [step,beat]of chapter.beats.entries()){
  const scene={view:'lesson',regionId:region.id,cropId:'rice',step,evidence:beat.action.evidence,text:beat.text};
  for(const cue of chapter.workedCues[step]){
    assert.equal(beat.text.slice(cue.anchorOffset,cue.anchorOffset+cue.anchor.length),cue.anchor);
    const clock={text:beat.text,characterOffset:cue.anchorOffset+1,caption:beat.text,currentTime:step*40+cue.anchorOffset/5,playing:true},input={scene:{...scene,observation:clock},region,chapter},state=resolveWorkedExampleReadout(input);verify(state);assert.equal(state.phase,cue.phase);assert.equal(state.field,cue.field);
    const paused=resolveWorkedExampleReadout({...input,scene:{...input.scene,observation:{...clock,playing:false}}});assert.deepEqual(paused,{...state,playing:false});
    resolveWorkedExampleReadout({...input,scene:{...input.scene,observation:{...clock,characterOffset:beat.text.length,currentTime:125}}});assert.deepEqual(resolveWorkedExampleReadout(input),state);clockChecks+=2;cueChecks++;
    if(cue.phase==='ph-definition'){assert.equal(state.values.length,0);assert(state.readout.includes('pH7'));assert(!state.readout.includes('7.8'));}
    if(cue.phase==='ph-local')assert.deepEqual(state.values.map(value=>value.value),[7.8]);
    if(cue.phase==='january')assert.deepEqual(state.months,[1]);if(cue.phase==='june')assert.deepEqual(state.months,[6]);if(cue.phase==='rainfall')assert.deepEqual(state.months,[7]);
  }
  for(const fraction of [0,.1,.25,.5,.75,.99]){
    const currentTime=timeAtCharacter(chapter,recording,offset+Math.floor(beat.text.length*fraction));
    const position={chapter,step,currentTime,characterOffset:characterAtTime(chapter,recording,currentTime),playing:false},observation=regionalCourseObservation(position,recording,{region}),state=resolveWorkedExampleReadout({scene:{...scene,observation},region,chapter});verify(state);
    assert.equal(state.currentTime,currentTime);assert.equal(state.playing,false);assert.equal(observation.caption,captionAtTime(chapter,recording,currentTime,{startOffset:offset,endOffset:offset+beat.text.length}));clockChecks++;
  }
  offset+=beat.text.length;
}
const soil=chapter.beats[1],stale=resolveWorkedExampleReadout({scene:{view:'lesson',step:1,evidence:'soil',observation:{text:soil.text,characterOffset:soil.text.indexOf('本模型的酸碱度')+1,caption:'还要看别的条件。'}},region,chapter});assert.equal(stale.phase,'overview');assert.equal(stale.values.length,0);
for(const phase of ['ph-definition','ph-local','sand-local','clay-local','water-zero','irrigation','inference','unknown','national-scale'])assert(phases.has(phase),phase);
for(let time=0;time<recording.duration;time+=.25){
  const offset=characterAtTime(chapter,recording,time),starts=[0,chapter.beats[0].text.length,chapter.beats[0].text.length+chapter.beats[1].text.length],step=starts.findLastIndex(start=>start<=offset),beat=chapter.beats[step];
  const observation=regionalCourseObservation({chapter,step,currentTime:time,characterOffset:offset,playing:true},recording,{region}),state=resolveWorkedExampleReadout({scene:{view:'lesson',step,evidence:beat.action.evidence,observation},region,chapter});verify(state);
  if(state.phase==='ph-definition'){assert.equal(state.values.length,0);assert.equal(state.visual,'location');}
  const rebuilt=resolveWorkedExampleReadout({scene:{view:'lesson',step,evidence:beat.action.evidence,observation:{...observation,playing:false}},region,chapter});assert.deepEqual(rebuilt,{...state,playing:false});clockChecks++;
}
assert.equal(resolveWorkedExampleReadout({scene:{view:'home'},region,chapter}),null);assert.equal(resolveWorkedExampleReadout({scene:{},region,chapter:{...chapter,id:'original-chapter'}}),null);
const altered=structuredClone(data);altered.regionalEnvironment.regions.find(row=>row.id===region.id).water.surfaceWaterSample.occurrencePct=255;assert.throws(()=>buildRegionalWorkedExample(altered));
const missing=structuredClone(data);missing.regionalEnvironment.regions.find(row=>row.id===region.id).soil.ph=null;assert.throws(()=>buildRegionalWorkedExample(missing));
assert.equal(hash(data),originalHash,'Builders and observations must never mutate the original data or audio');
console.log(JSON.stringify({workedExamplePassed:true,id:WORKED_EXAMPLE_ID,characters:chapter.text.length,beats:chapter.beats.length,cueChecks,clockChecks,scalarChecks,phNeutralIsConceptNotLocalMeasurement:true,independentSoilCoordinatesPreserved:true,zeroWaterIsNotZeroSupply:true,originalDataUnchanged:true,verifiedRealRecording}));
