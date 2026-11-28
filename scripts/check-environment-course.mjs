import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {getNarrationScenes} from '../src/narration-scenes.js';
import {captionAtTime,characterAtTime,sceneAtCharacter,sceneSeekTime,timeAtCharacter} from '../src/narration-clock.js';
import {ENVIRONMENT_PROCESS_CHAPTERS,resolveEnvironmentProcess} from '../src/environment-process-model.js';

const root=new URL('../',import.meta.url);
const data=JSON.parse((await readFile(new URL('data.js',root),'utf8')).replace(/^window\.ATLAS_DATA=/,'').replace(/;\s*$/,''));
const expectedCounts={
  'foundation-climate-bridge':8,'foundation-water-cycle':10,'foundation-forest':6,
  'foundation-rainforest':10,'foundation-check-pattern':8,'learn-rainforest':6,
  'learn-savanna':8,'learn-desert':7,'learn-temperate':7,'learn-boreal':8,'learn-wetland':6
};
const packs=[[data.chapters,data.audioManifest],[data.globalEvidence.narration.chapters,data.globalEvidence.narration.manifest],...['classroomNarration','biodiversityNarration','regionalNarration'].map(key=>[data[key].chapters,data[key].manifest])];
const audioRows=packs.flatMap(([chapters,manifest])=>chapters.map(chapter=>({id:chapter.id,text:chapter.text,record:manifest.chapters.find(record=>record.id===chapter.id)})));
// This visual-only edition must preserve every reviewed transcript, provider
// cue, duration, voice setting and file reference. A future audio/content
// edition must deliberately review and refresh this snapshot.
const reviewedNarrationHash='04a5af1d24f9f651bbd06ea2ab3b570c02bb5735e044de461c50d3270a04c298';
assert.equal(createHash('sha256').update(JSON.stringify(audioRows)).digest('hex'),reviewedNarrationHash,'A visual-only release must not silently change an existing recording or its clock');
assert.equal(audioRows.length,457);
const uniqueAudio=new Set(audioRows.map(row=>row.record.file));assert.equal(uniqueAudio.size,449);
for(const file of uniqueAudio)assert((await stat(new URL(file,root))).size>1000,file);

let sceneChecks=0,processChecks=0,processChapters=0;
const reviewed=[];
for(const id of ENVIRONMENT_PROCESS_CHAPTERS){
  const chapter=data.chapters.find(chapter=>chapter.id===id);
  const recording=data.audioManifest.chapters.find(record=>record.id===id);
  assert(chapter&&recording,id);
  assert.equal(recording.cues.map(cue=>cue.text).join(''),chapter.text);
  const scenes=getNarrationScenes(chapter);
  assert.equal(scenes.length,expectedCounts[id],id+' must retain all reviewed literal anchors');
  let active=0;
  for(const [index,scene] of scenes.entries()){
    assert(index===0||scene.anchorOffset>scenes[index-1].anchorOffset,id);
    const start=timeAtCharacter(chapter,recording,scene.anchorOffset);
    const end=scenes[index+1]?timeAtCharacter(chapter,recording,scenes[index+1].anchorOffset):recording.duration;
    assert(end>start,scene.id);
    const middle=(start+end)/2;
    const seek=Math.floor(sceneSeekTime(chapter,recording,scene.anchorOffset)*1e6)/1e6;
    assert.equal(sceneAtCharacter(scenes,characterAtTime(chapter,recording,seek)).id,scene.id,'Manual jump must enter the selected narrated observation');
    assert.equal(sceneAtCharacter(scenes,characterAtTime(chapter,recording,middle)).id,scene.id);
    assert(chapter.text.includes(captionAtTime(chapter,recording,middle)));
    const clock={currentTime:middle,sceneStartTime:start,sceneEndTime:end,playing:true};
    const model=resolveEnvironmentProcess(scene,clock);
    if(model){
      active++;processChecks++;
      assert(model.title&&model.lookAt&&model.why,'Every process needs where/what/why guidance');
      assert.deepEqual(model.geographicFocus,scene.focus,'Process animation must not invent a new geographic location');
      assert.equal(model.realTimeWind,false);assert.equal(model.actualElevation,false);assert.equal(model.actualRootWater,false);
      assert.equal(model.schematic,true);
      assert(model.scopeNote.includes('不按实测比例')&&model.scopeNote.includes('去向'));
      assert(Math.abs(model.progress-.5)<1e-10);
      resolveEnvironmentProcess(scene,{...clock,currentTime:end});
      assert.deepEqual(resolveEnvironmentProcess(scene,{...clock,playing:false}),model,'Pause/backward seek must reconstruct the same scene without a second clock');
      for(const value of [...model.focusPoint,model.flow,model.pulse,model.cloudAmount,model.rainAmount,model.waterAvailability,model.rootSupply])assert(Number.isFinite(value),scene.id);
      if(scene.comparisonOnly)assert(model.scopeNote.includes('不证明植物在该点出现'));
      reviewed.push({chapter:id,phase:model.phase,start,end,focus:model.focusKey});
    }
    sceneChecks++;
  }
  if(active)processChapters++;
}
assert.equal(sceneChecks,84);assert.equal(processChecks,39);assert.equal(processChapters,10);

const at=(kind,phase,progress=.5,extra={})=>resolveEnvironmentProcess({id:'foundation-water-cycle-scene-1',process:{kind,phase},focus:{lon:114,lat:2,label:'婆罗洲 · 地理参照'},...extra},{currentTime:10+progress*10,sceneStartTime:10,sceneEndTime:20});
for(const phase of ['uplift','cooling']){
  const model=at('terrain',phase);
  assert(model.layers.mountain&&model.layers.air);
  assert(!model.layers.cloud&&!model.layers.rain&&model.rainAmount===0,'Upward air must not automatically become rain');
}
for(const phase of ['rising-air','cooling'])assert.equal(at('water-cycle',phase).layers.mountain,false,'Generic rising air must not require a mountain');
assert(at('water-cycle','cooling',.9).airExpansion>at('water-cycle','cooling',.1).airExpansion);
assert(at('water-cycle','cooling',.9).airCooling>at('water-cycle','cooling',.1).airCooling);
const cloud=at('water-cycle','condensation');assert(cloud.layers.cloud&&!cloud.layers.rain);
assert(at('water-cycle','condensation',.9).cloudAmount>at('water-cycle','condensation',.1).cloudAmount);
const growing=at('water-cycle','cloud-growth');assert(growing.layers.cloud&&!growing.layers.rain&&growing.rainAmount===0);
assert(at('water-cycle','cloud-growth',.9).dropletGrowth>at('water-cycle','cloud-growth',.1).dropletGrowth);
const rainfall=at('water-cycle','rainfall');assert(rainfall.layers.cloud&&rainfall.layers.rain&&rainfall.activePath==='rain');
assert(!at('water-cycle','conditions').layers.rain,'Reviewing necessary conditions must stop automatic rain');
for(const phase of ['condensation','cloud-growth','rainfall','descent'])assert(at('terrain',phase).layers.mountain,'A terrain sequence must retain its mountain reference');
assert.equal(at('wind','seasonal',.2).windDirection,1);assert.equal(at('wind','seasonal',.8).windDirection,-1);
assert(at('wind','seasonal').lookAt.includes('不把A、B当作当地实测'));
assert.equal(at('water-cycle','return',.2).activePath,'runoff');
assert.equal(at('water-cycle','return',.8).activePath,'infiltration');
assert.equal(at('roots','uptake').activePath,'uptake');
assert(at('roots','root-drying',.9).rootSupply<at('roots','root-drying',.1).rootSupply);
assert(at('water','drought',.9).waterAvailability<at('water','drought',.1).waterAvailability);
assert(at('water','waterlogging').rootOxygen<at('roots','root-conditions').rootOxygen);
assert.equal(at('water','shallow-water').rootOxygen,null,'Do not impose a terrestrial waterlogging claim on lotus');
assert.equal(at('water','habitat').activePath,null,'Habitat comparison must not simulate arbitrary salt-water uptake');
assert.equal(resolveEnvironmentProcess({id:'learn-rainforest-scene-4',effect:'roots',phase:'water-air',plantId:'orchid'}),null,'Epiphytic orchid roots must keep their aerial context');
assert.equal(resolveEnvironmentProcess({id:'rice-scene-1',effect:'roots',phase:'root-zone'}),null,'Do not route unrelated plant courses into generic ecology cutaways');
assert.equal(at('unknown','uptake'),null);

const coordinates={birdsnestfern:[114,2],orchid:[110,-7],baobab:[30,-22.5],saguaro:[-111,32.4],agave:[-102,23],englishoak:[-1.5,52],scotspine:[26,63],norwayspruce:[10,61],lotus:[117,30.5]};
for(const id of ENVIRONMENT_PROCESS_CHAPTERS){
  const chapter=data.chapters.find(chapter=>chapter.id===id);
  for(const scene of getNarrationScenes(chapter))if(scene.plantId&&coordinates[scene.plantId])assert.deepEqual([scene.focus.lon,scene.focus.lat],coordinates[scene.plantId],scene.plantId+' must retain its own reviewed region');
}
const desert=getNarrationScenes(data.chapters.find(chapter=>chapter.id==='learn-desert'));
const irrigation=desert.find(scene=>scene.phase==='management');
assert(irrigation.comparisonOnly&&!irrigation.plantId,'Date-palm supply must remain a mechanism comparison, not an invented occurrence at the agave point');

console.log(JSON.stringify({environmentCoursePassed:true,reviewedChapters:ENVIRONMENT_PROCESS_CHAPTERS.length,processChapters,sceneChecks,processChecks,existingRecordingReferences:audioRows.length,uniqueAudioUnchanged:uniqueAudio.size,conditionalCloudRain:true,geographicIdentityPreserved:true,epiphyteAndWetlandContextsPreserved:true,pauseSeekDeterministic:true}));
