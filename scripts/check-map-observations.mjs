import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolveMapObservation} from '../src/map-observation-model.js';
import {timeAtCharacter,captionAtTime} from '../src/narration-clock.js';

const data=JSON.parse((await readFile(new URL('../data.js',import.meta.url),'utf8')).replace(/^window\.ATLAS_DATA=/,'').replace(/;\s*$/,''));
const chapters=data.globalEvidence.narration.chapters,records=new Map(data.globalEvidence.narration.manifest.chapters.map(r=>[r.id,r]));
const sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const frozenNarration='5d4417b76f72cfc7525c0848f371bdd4b94bdbf1c080e7f600f471614d67aa27';
assert.equal(sha(data.globalEvidence.narration),frozenNarration,'Existing global scripts, source figures, coordinates and recording cues are immutable');
assert.equal(chapters.length,145);assert.equal(chapters.filter(c=>c.cropId).length,144);
let clockChecks=0,numericChecks=0,geographicChecks=0;
for(const chapter of chapters){
  const recording=records.get(chapter.id);assert(recording);assert.equal(recording.cues.map(c=>c.text).join(''),chapter.text);
  const plant=data.crops.find(p=>p.id===chapter.cropId);let start=0;
  for(const [beatIndex,beat]of chapter.beats.entries()){
    for(const fraction of [0,.2,.5,.8,.98]){
      const at=start+Math.floor(beat.text.length*fraction),currentTime=Math.min(recording.duration-.025,timeAtCharacter(chapter,recording,at)+.002);
      const input={chapter,recording,currentTime,plant,data},state=resolveMapObservation(input);
      assert(state&&state.title&&state.lookAt&&state.scopeNote&&state.dataNote);
      assert.equal(state.mode,chapter.beats[state.beatIndex].mode);assert.equal(state.suitabilityComputed,false);
      assert(state.why&&chapter.text.includes(state.why));
      const offset=chapter.beats.slice(0,state.beatIndex).reduce((n,b)=>n+b.text.length,0),currentBeat=chapter.beats[state.beatIndex];
      assert.equal(state.caption,captionAtTime(chapter,recording,currentTime,{startOffset:offset,endOffset:offset+currentBeat.text.length}));
      resolveMapObservation({...input,currentTime:recording.duration-.025});
      assert.deepEqual(resolveMapObservation(input),state,'A pause or backwards seek must reconstruct the same data observation');clockChecks++;
      if(state.target.kind!=='global'){
        assert.equal(state.target.code,currentBeat.regionKey);assert.deepEqual([state.target.lon,state.target.lat],[currentBeat.focus.lon,currentBeat.focus.lat]);
        if(state.target.kind==='country')assert.equal(state.mode,'production');
        if(state.target.kind==='botanical-region')assert.equal(state.mode,'botanical');
        if(state.target.kind==='teaching-point'){
          const region=data.regionalEnvironment.regions.find(r=>r.id===state.target.regionId);assert(region&&region.cropIds.includes(chapter.cropId));assert.deepEqual([region.lon,region.lat],[state.target.lon,state.target.lat]);
        }
        geographicChecks++;
      }else assert.equal(state.target.code,null);
      for(const value of state.values){
        assert(value.dataset&&value.period&&value.sourceUrl,value.field+' needs dataset, time and source');
        if(typeof value.value==='number')assert(Number.isFinite(value.value)&&value.unit);
        if(value.status==='missing')assert.equal(value.value,null,'Missing must never become a numeric zero');
        numericChecks++;
      }
    }
    start+=beat.text.length;
  }
}
const observe=(id,word,options={})=>{
  const chapter=chapters.find(c=>c.id===id),recording=records.get(id),offset=chapter.text.indexOf(word);assert(offset>=0,word);
  return resolveMapObservation({chapter,recording,currentTime:timeAtCharacter(chapter,recording,offset+Math.max(1,word.length-1))+.002,plant:data.crops.find(p=>p.id===chapter.cropId),data,...options});
};
const rice=data.globalEvidence.production.plants.find(p=>p.cropId==='rice'),india=rice.records.find(r=>r.iso3==='IND');
const world=observe('global-rice','世界总量');assert.equal(world.values[0].value,rice.worldTotal.value);assert.equal(world.values[0].unit,'吨');
const country=observe('global-rice','产量最高');assert.equal(country.target.kind,'country');assert.equal(country.target.code,'IND');assert.equal(country.values[0].value,india.value);
const share=observe('global-rice','占世界总量');assert.equal(share.topic,'share');assert.equal(share.values[0].value,india.value/rice.worldTotal.value*100);assert(share.values[0].derived);
const areaMismatch=observe('global-rice','产量最高',{metric:'area'});assert.equal(areaMismatch.values[0].unit,'吨');assert(areaMismatch.metricMismatch&&areaMismatch.dataNote.includes('录音讲产量'));
const riceChapter=chapters.find(c=>c.id==='global-rice'),riceRecord=records.get('global-rice'),countryStart=timeAtCharacter(riceChapter,riceRecord,riceChapter.beats[0].text.length);
const preview=resolveMapObservation({chapter:riceChapter,recording:riceRecord,currentTime:countryStart+.002,data,preview:true,previewStep:1,mode:'production',metric:'area',selected:'IND'});assert.equal(preview.target.code,'IND');assert.equal(preview.values[0].value,india.areaHa);assert.equal(preview.values[0].unit,'公顷');assert.equal(preview.metricMismatch,false);assert(preview.dataNote.includes('静音步骤预览'));
// Static steps are generated from the current controls, not the original audio.
// Wheat's production leader (China) and area leader (Russia) deliberately differ.
const wheat=data.globalEvidence.production.plants.find(p=>p.cropId==='wheat'),wheatChapter=chapters.find(c=>c.id==='global-wheat'),wheatRecord=records.get(wheatChapter.id);
const manual=(options={})=>resolveMapObservation({chapter:wheatChapter,recording:wheatRecord,data,preview:true,previewStep:1,mode:'production',...options});
const china=wheat.records.find(r=>r.iso3==='CHN'),russia=wheat.records.find(r=>r.iso3==='RUS');assert(china.value>russia.value&&russia.areaHa>china.areaHa);
for(const [selected,metric,value,unit]of [['CHN','production',china.value,'吨'],['RUS','area',russia.areaHa,'公顷'],['RUS','production',russia.value,'吨'],['CHN','area',china.areaHa,'公顷']]){
  const state=manual({selected,metric});assert.equal(state.target.kind,'country');assert.equal(state.target.code,selected);assert.equal(state.target.countryCode,selected);assert.equal(state.values[0].value,value);assert.equal(state.values[0].unit,unit);assert.equal(state.values[0].geographyCode,selected);assert.equal(state.timing,'manual-step-preview');assert(!state.metricMismatch);
}
const manualWorld=manual({previewStep:0,selected:'RUS',metric:'area'});assert.equal(manualWorld.target.kind,'global');assert.equal(manualWorld.values[0].value,wheat.worldTotal.areaHa);assert.equal(manualWorld.values[0].unit,'公顷');
const riceBotanical=data.globalEvidence.distribution.plants.find(p=>p.cropId==='rice');
const riceManualOptions={chapter:riceChapter,recording:riceRecord,data,preview:true,mode:'botanical',metric:'area',selected:'CHC'};
const riceManualWorld=resolveMapObservation({...riceManualOptions,previewStep:0});assert.equal(riceManualWorld.mode,'botanical');assert.equal(riceManualWorld.target.kind,'global');assert.equal(riceManualWorld.values[0].value,riceBotanical.nativeCodes.length);assert.equal(riceManualWorld.values[0].unit,'个植物地理区');assert(!riceManualWorld.values.some(v=>v.unit==='公顷'||v.unit==='吨'));
const riceManualRegion=resolveMapObservation({...riceManualOptions,previewStep:1});assert.equal(riceManualRegion.target.kind,'botanical-region');assert.equal(riceManualRegion.target.code,'CHC');assert.equal(riceManualRegion.target.countryCode,null);assert.equal(riceManualRegion.values[0].value,'原生类记录');
const riceManualIntroduced=resolveMapObservation({...riceManualOptions,selected:'IND',previewStep:1});assert.equal(riceManualIntroduced.target.kind,'botanical-region');assert.equal(riceManualIntroduced.values[0].value,'引入野生记录');
const riceManualEnvironment=resolveMapObservation({...riceManualOptions,previewStep:2});assert.equal(riceManualEnvironment.target.code,'CHC');assert.equal(riceManualEnvironment.target.kind,'botanical-region');assert(riceManualEnvironment.values.every(v=>typeof v.value!=='number'));assert(riceManualEnvironment.scopeNote.includes('不借用录音'));
const manualMissing=manual({selected:null});assert.equal(manualMissing.target.kind,'global');assert.equal(manualMissing.values[0].value,null);assert.equal(manualMissing.values[0].status,'missing');
const manualZero=manual({selected:'CHN',production:{...wheat,records:[{...china,value:0}]}});assert.equal(manualZero.values[0].value,0);assert.equal(manualZero.values[0].status,'available');
const preservedAudio=observe('global-wheat','产量最高',{mode:'botanical',selected:'RUS',metric:'area',previewStep:2});assert.equal(preservedAudio.mode,'production');assert.equal(preservedAudio.target.code,'CHN');assert.equal(preservedAudio.values[0].value,china.value);assert.equal(preservedAudio.values[0].unit,'吨');assert(preservedAudio.metricMismatch);
let manualChecks=0;
for(const chapter of chapters.filter(c=>c.cropId)){
  const p=data.globalEvidence.production.plants.find(p=>p.cropId===chapter.cropId),b=data.globalEvidence.distribution.plants.find(p=>p.cropId===chapter.cropId),plant=data.crops.find(p=>p.id===chapter.cropId);
  for(const mode of p?['production','botanical']:['botanical'])for(const metric of mode==='production'?['production','area']:['production'])for(const previewStep of [0,1,2]){
    const selected=mode==='production'?p.records.find(r=>r.iso3)?.iso3:b?.nativeCodes?.[0]||null,input={chapter,recording:records.get(chapter.id),plant,data,mode,metric,selected,preview:true,previewStep},state=resolveMapObservation(input);
    assert.equal(state.mode,mode);assert.equal(state.previewStep,previewStep);assert.equal(state.metricMismatch,false);assert.equal(state.timing,'manual-step-preview');assert.equal(state.target.kind==='teaching-point',false);
    if(previewStep===0)assert.equal(state.target.kind,'global');
    else if(state.target.kind!=='global')assert.equal(state.target.code,selected);
    if(previewStep===2)assert(state.values.every(v=>typeof v.value!=='number'),'Manual environment context must not borrow a recorded sample');
    for(const value of state.values){assert(value.dataset&&value.period&&value.sourceUrl);if(typeof value.value==='number')assert(value.unit);if(value.status==='missing')assert.equal(value.value,null);}
    assert.deepEqual(resolveMapObservation(input),state);manualChecks++;
  }
}
const noStats=observe('global-rice','世界总量',{data:{world:data.world,globalEvidence:{production:{plants:[]},distribution:{plants:[],regions:data.globalEvidence.distribution.regions}}}});assert.equal(noStats.values[0].value,null);assert.equal(noStats.values[0].status,'missing');
const zeroCountry=observe('global-rice','产量最高',{production:{...rice,records:[{...india,value:0}]}});assert.equal(zeroCountry.values[0].value,0);assert.equal(zeroCountry.values[0].status,'available');
const native=observe('global-ginkgo','一个原生类');assert.equal(native.values[0].value,1);assert.equal(native.values[0].unit,'个植物地理区');
const introduced=observe('global-welwitschia','零个引入类');assert.equal(introduced.values[0].value,0);assert.equal(introduced.values[0].status,'available');
const botanical=observe('global-ginkgo','中国东南部');assert.equal(botanical.target.kind,'botanical-region');assert.equal(botanical.target.code,'CHS');assert.equal(botanical.target.countryCode,null,'WCVP region codes must not be presented as ISO countries');
for(const id of ['global-sphagnum','global-liverwort','global-hornwort']){const missing=observe(id,'全球');assert.equal(missing.target.kind,'global');assert.equal(missing.status,'unsupported');assert(!missing.values.some(v=>v.value===0));}
const camphor=observe('global-camphor','最冷月');assert.equal(camphor.target.kind,'teaching-point');assert.equal(camphor.target.regionId,'hongkong-garden');assert.equal(camphor.values[0].value,16);assert.equal(camphor.values[0].dataset,'NASA POWER/MERRA-2');assert.equal(camphor.values[0].period,'2001–2025');
const intro=observe('global-intro-v3','原生与引入图');assert.equal(intro.values[0].value,137);assert.equal(intro.values[1].value,141);assert(intro.scopeNote.includes('分别标明'));
assert.equal(resolveMapObservation(),null);
assert.equal(sha(data.globalEvidence.narration),frozenNarration);
console.log(JSON.stringify({mapObservationsPassed:true,plantChapters:144,introChapters:1,clockChecks,valueMetadataChecks:numericChecks,geographicChecks,manualChecks,manualControlsIndependentOfRecording:true,recordedDataUnchanged:true,zeroMissingDistinct:true,botanicalUnitsNotCountries:true,climatePointIdentityPreserved:true,pauseSeekDeterministic:true}));
