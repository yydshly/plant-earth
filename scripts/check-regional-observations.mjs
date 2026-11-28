import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {getRegionalObservationCues,resolveRegionalObservation} from '../src/regional-observation-model.js';
import {resolveRegionalGlobeCues,resolveRegionalGlobeCuePosition} from '../src/regional-globe-cue-model.js';
import {characterAtTime,timeAtCharacter,captionAtTime} from '../src/narration-clock.js';
import {regionalCourseObservation} from '../src/regional-course-clock.js';
const data=JSON.parse((await readFile(new URL('../data.js',import.meta.url),'utf8')).replace(/^window\.ATLAS_DATA=/,'').replace(/;\s*$/,''));
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
assert.equal(hash({regions:data.regionalEnvironment,narration:data.regionalNarration}),'2deec8be8a1f34115b75c639f6a59ed2c7d9a7716c641a635c5b86f7ac5e80ad','Original region values, coordinates, source text, recording and provider cue manifest must remain unchanged');
const regions=new Map(data.regionalEnvironment.regions.map(region=>[region.id,region])),records=new Map(data.regionalNarration.manifest.chapters.map(record=>[record.id,record]));
assert.equal(regions.size,89);assert.equal(records.size,90);
let beats=0,cueChecks=0,valueChecks=0,clockChecks=0,bridgeChecks=0;const fields=new Set();
function verifyValue(value,model,region){
  assert(Number.isFinite(value.value));assert(value.sourceUrl&&/^https:/.test(value.sourceUrl));
  if(['tMeanC','precipMmDay'].includes(value.field)){assert.equal(value.value,region.climate.monthly.find(row=>row.month===value.month)[value.field]);assert.equal(value.unit,value.field==='tMeanC'?'°C':'mm/天');}
  else if(['ph','sandPct','clayPct'].includes(value.field)){assert.equal(region.soil.status,'available');assert.equal(value.value,region.soil[value.field]);}
  else if(value.field==='depthMinCm'||value.field==='depthMaxCm')assert.equal(value.value,region.soil.depthCm[value.field==='depthMinCm'?0:1]);
  else if(value.field==='occurrencePct')assert.equal(value.value,(model.referenceFocused?region.water.referenceWaterSample:region.water.surfaceWaterSample).occurrencePct);
  else assert.fail('Unexpected numeric evidence '+value.field);
  valueChecks++;
}
for(const chapter of data.regionalNarration.chapters){
  const recording=records.get(chapter.id);assert(recording?.file&&recording.cues.length);assert.equal(recording.cues.map(cue=>cue.text).join(''),chapter.text);
  let startOffset=0;
  for(const [step,beat]of chapter.beats.entries()){
    const region=regions.get(beat.action.regionId||chapter.regionId);assert(region);const scene={view:chapter.classId==='regional-overview'?'overview':'lesson',step,evidence:beat.action.evidence,teachingContext:beat.action.teachingContext,text:beat.text};
    const start=timeAtCharacter(chapter,recording,startOffset),end=step+1<chapter.beats.length?timeAtCharacter(chapter,recording,startOffset+beat.text.length):recording.duration;
    assert(end>start);const cues=getRegionalObservationCues({scene,region,chapter});
    for(const cue of cues){
      assert.equal(beat.text.slice(cue.anchorOffset,cue.anchorOffset+cue.matchedText.length),cue.matchedText);
      const offset=Math.min(beat.text.length-1,cue.anchorOffset+1),time=timeAtCharacter(chapter,recording,startOffset+offset),clock={text:beat.text,characterOffset:offset,currentTime:time,playing:true,caption:cue.evidenceText};
      const input={scene:{...scene,observation:clock},region,chapter},model=resolveRegionalObservation(input),globe=resolveRegionalGlobeCues(input);
      assert(model.title&&model.lookAt&&model.why&&model.readout&&model.scopeNote);assert.equal(model.why,model.evidenceText);assert(beat.text.includes(model.evidenceText));
      assert.equal(model.field,cue.field);assert.equal(globe.focusField,model.field);assert.deepEqual(resolveRegionalGlobeCuePosition(input.scene,region),globe.focus);
      for(const value of model.values)verifyValue(value,model,region);
      if(['ph','texture','soil-depth'].includes(model.field)&&region.soil.status!=='available')assert.equal(model.values.length,0,'Missing soil is not zero or a neighbouring sample');
      if(model.marine&&['marine-light','marine-bed','marine-water'].includes(model.field)){assert.equal(model.values.length,0);assert(model.scopeNote.includes('独立监测'));}
      assert(!('rootWaterPct' in model)&&!('groundwaterDepth' in model)&&!('suitabilityScore' in model));
      fields.add(model.field);cueChecks++;
      const paused=resolveRegionalObservation({...input,scene:{...input.scene,observation:{...clock,playing:false}}});
      resolveRegionalObservation({...input,scene:{...input.scene,observation:{...clock,characterOffset:beat.text.length,currentTime:end}}});
      assert.deepEqual(paused,{...model,playing:false});assert.deepEqual(resolveRegionalObservation(input),model);clockChecks+=2;
    }
    for(const ratio of [0,.25,.5,.75,.999]){
      const currentTime=start+(end-start)*ratio,characterOffset=Math.max(0,characterAtTime(chapter,recording,currentTime)-startOffset),caption=captionAtTime(chapter,recording,currentTime,{startOffset,endOffset:startOffset+beat.text.length});
      const position={chapter,step,currentTime,characterOffset:characterAtTime(chapter,recording,currentTime),playing:true};
      const observation=regionalCourseObservation(position,recording,{region});
      assert.equal(observation.text,beat.text);assert.equal(observation.characterOffset,characterOffset);assert.equal(observation.caption,caption);
      assert.equal(observation.regionId,beat.action.regionId||chapter.regionId);assert.equal(observation.evidence,beat.action.evidence);
      assert.deepEqual([observation.lon,observation.lat],[beat.action.lon??region.lon,beat.action.lat??region.lat]);
      assert.equal(regionalCourseObservation(position,recording,{region,comparison:true}),null);
      assert.deepEqual(regionalCourseObservation({...position,playing:false},recording,{region}),{...observation,playing:false});bridgeChecks++;
      const model=resolveRegionalObservation({scene:{...scene,observation:{text:beat.text,characterOffset,currentTime,caption}},region,chapter});
      assert(caption.includes(model.evidenceText)||model.field==='location');for(const value of model.values)verifyValue(value,model,region);clockChecks++;
    }
    beats++;startOffset+=beat.text.length;
  }
}
assert.equal(beats,270);for(const field of ['temperature','rainfall','ph','texture','soil-depth','root-zone','soil-missing','surface-water','water-supply','marine-light','marine-bed','marine-water'])assert(fields.has(field),field);
const uk=regions.get('uk-lowland'),sampleScene={view:'lesson',evidence:'water',step:2,text:'看附近水库的参照水面。',observation:{text:'看附近水库的参照水面。',characterOffset:5,caption:'看附近水库的参照水面。'}};
const reference=resolveRegionalGlobeCues({scene:sampleScene,region:uk});assert(reference.observation.referenceFocused);assert.deepEqual([reference.focus.lon,reference.focus.lat],[uk.water.referenceWaterSample.lon,uk.water.referenceWaterSample.lat]);assert.equal(reference.activeValues[0].value,95);assert(!reference.references.some(point=>point.lon===reference.focus.lon&&point.lat===reference.focus.lat));
const zero=resolveRegionalObservation({scene:{...sampleScene,text:'看教学像元的开阔水面。',observation:{text:'看教学像元的开阔水面。',characterOffset:4,caption:'看教学像元的开阔水面。'}},region:uk});assert.equal(zero.values[0].value,0);assert(zero.scopeNote.includes('不等于根区无水'));
const reset=resolveRegionalObservation({scene:{...sampleScene,observation:{text:'先看开阔水面频率。再看植被。',characterOffset:12,caption:'再看植被。'}},region:uk});assert.equal(reset.field,'location');assert.equal(reset.values.length,0);
console.log(JSON.stringify({regionalObservationsPassed:true,regions:regions.size,recordingsUnchanged:records.size,beats,cueChecks,valueChecks,clockChecks,bridgeChecks,fields:[...fields].sort(),sourceCoordinatesPreserved:true,zeroMissingAndMarineSeparated:true,pauseSeekDeterministic:true}));
