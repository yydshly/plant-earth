import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {SOLAR_FOUNDATION_STEPS} from '../src/foundation-solar-content.js';
import {FOUNDATION_STEPS} from '../src/foundation-content.js';
import {getNarrationScenes} from '../src/narration-scenes.js';
import {captionAtTime,characterAtTime,sceneAtCharacter,timeAtCharacter,sceneSeekTime} from '../src/narration-clock.js';
import {narrationTeachingFocus,readOpenedTopics} from '../src/teaching-focus.js';
import {resolveSolarScene} from '../src/solar-earth-model.js';

const root=new URL('../',import.meta.url);
const source=await readFile(new URL('data.js',root),'utf8');
const data=JSON.parse(source.replace(/^window\.ATLAS_DATA=/,'').replace(/;\s*$/,''));
const spec=JSON.parse(await readFile(new URL('site-files.json',root),'utf8'));
const expectedScenes={'sun-earth':10,'rotation-day':6,'orbit-seasons':7,'climate-bridge':6};
let sceneChecks=0,cueChecks=0;

for(const step of SOLAR_FOUNDATION_STEPS){
  const chapter=data.chapters.find(item=>item.id==='foundation-'+step.id);
  const recording=data.audioManifest.chapters.find(item=>item.id===chapter?.id);
  assert(chapter&&recording,step.id+' needs its own narration and recording');
  assert.equal(chapter.text,step.narration.join(''));
  assert.equal(recording.textHash,createHash('sha256').update(chapter.text).digest('hex'));
  assert(spec.files.includes(recording.file));
  const bytes=await readFile(new URL(recording.file,root));
  assert(bytes.length>10000&&recording.duration>30,'Each lesson must have a complete audio asset');
  assert.equal(recording.cues.map(cue=>cue.text).join(''),chapter.text);
  for(const [index,cue] of recording.cues.entries()){
    assert(cue.end>cue.start&&cue.end<=recording.duration+.05);
    assert(cue.start>=(recording.cues[index-1]?.end||0)-.001);
    assert.equal(chapter.text.slice(cue.textStart,cue.textEnd),cue.text);
    cueChecks++;
  }
  const scenes=getNarrationScenes(chapter);
  assert.equal(scenes.length,expectedScenes[step.id],'Every planned observation must have a real spoken anchor');
  for(const [index,scene] of scenes.entries()){
    assert(index===0||scene.anchorOffset>scenes[index-1].anchorOffset);
    const start=timeAtCharacter(chapter,recording,scene.anchorOffset);
    const end=scenes[index+1]?timeAtCharacter(chapter,recording,scenes[index+1].anchorOffset):recording.duration;
    assert(end>start,'Scene boundaries must advance in the provider recording');
    const time=start+(end-start)/2;
    assert.equal(sceneAtCharacter(scenes,characterAtTime(chapter,recording,time)).id,scene.id);
    assert(chapter.text.includes(captionAtTime(chapter,recording,time)));
    const seekTime=Math.floor(sceneSeekTime(chapter,recording,scene.anchorOffset)*1e6)/1e6;
    assert.equal(sceneAtCharacter(scenes,characterAtTime(chapter,recording,seekTime)).id,scene.id,'A browser-rounded manual seek must enter the selected scene');
    if(scene.solar){
      const playback={currentTime:time,sceneStartTime:start,sceneEndTime:end};
      const expected=resolveSolarScene(scene,playback);
      resolveSolarScene(scene,{...playback,currentTime:end});
      assert.deepEqual(resolveSolarScene(scene,playback),expected,'Seeking backwards must reconstruct the same physical scene');
    }
    const focus=narrationTeachingFocus({...scene,id:scene.id+'-clip'});
    assert.equal(focus.target.location.foundationStepId,step.id,'Clipped narration must still link back to the same lesson');
    assert(focus.sources.length>0,'The recap must retain the foundation sources');
    sceneChecks++;
  }
}

// This real provider boundary sits 0.2s after the previous cue. Rounding its
// exact start down previously selected the preceding subtitle after a jump.
const firstChapter=data.chapters.find(chapter=>chapter.id==='foundation-sun-earth');
const firstRecording=data.audioManifest.chapters.find(record=>record.id===firstChapter.id);
const equatorScene=getNarrationScenes(firstChapter).find(scene=>scene.solar?.phase==='equator');
const equatorSeek=Math.floor(sceneSeekTime(firstChapter,firstRecording,equatorScene.anchorOffset)*1e6)/1e6;
assert(captionAtTime(firstChapter,firstRecording,equatorSeek).startsWith('经过地心'));

// Existing latitude narration gains diagrams without changing its audio/text.
const latitudeChapter=data.chapters.find(chapter=>chapter.id==='foundation-equator');
const latitudeRecording=data.audioManifest.chapters.find(record=>record.id===latitudeChapter.id);
const latitudeScenes=getNarrationScenes(latitudeChapter);
assert.equal(latitudeScenes.length,8);
assert.deepEqual(latitudeScenes.map(scene=>scene.solar.phase),['equator-circle','hemispheres','latitude-china','latitude-borneo','equator-trace','latitude-angle','latitude-bands','latitude-limits']);
for(const [index,scene] of latitudeScenes.entries()){
  const start=timeAtCharacter(latitudeChapter,latitudeRecording,scene.anchorOffset);
  const end=latitudeScenes[index+1]?timeAtCharacter(latitudeChapter,latitudeRecording,latitudeScenes[index+1].anchorOffset):latitudeRecording.duration;
  assert(end>start);
  const seek=Math.floor(sceneSeekTime(latitudeChapter,latitudeRecording,scene.anchorOffset)*1e6)/1e6;
  assert.equal(sceneAtCharacter(latitudeScenes,characterAtTime(latitudeChapter,latitudeRecording,seek)).id,scene.id);
  const atMiddle=resolveSolarScene(scene,{currentTime:(start+end)/2,sceneStartTime:start,sceneEndTime:end});
  assert(atMiddle.focusLabel&&atMiddle.focusHint,'Each latitude sentence needs one visible viewing task');
  if(scene.solar.phase.startsWith('latitude-')&&scene.solar.phase!=='latitude-limits')assert(atMiddle.showLatitudeAngle);
}

const previousStorage=globalThis.localStorage;
try{
  const oldTopics=[
    {key:'narration:foundation-sunlight',title:'日照',question:'为什么',conclusion:'同束光',target:{stage:'foundation',location:{foundationIndex:2}}},
    {key:'narration:foundation-water-cycle-scene-1-clip',title:'水',question:'怎样来',conclusion:'蒸发',target:null}
  ];
  globalThis.localStorage={getItem:()=>JSON.stringify(oldTopics)};
  const restored=readOpenedTopics();
  for(const [index,id] of ['sunlight','water-cycle'].entries()){
    assert.equal(restored[index].target.location.foundationStepId,id);
    assert.equal(restored[index].target.location.foundationIndex,FOUNDATION_STEPS.findIndex(step=>step.id===id));
  }
}finally{
  if(previousStorage===undefined)delete globalThis.localStorage;
  else globalThis.localStorage=previousStorage;
}

console.log(JSON.stringify({solarCoursePassed:true,newRecordings:4,foundationLessons:FOUNDATION_STEPS.length,sceneChecks,latitudeSceneChecks:latitudeScenes.length,cueChecks,oldRecapsPreserved:true,backwardsSeekDeterministic:true}));
