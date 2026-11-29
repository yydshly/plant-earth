import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {getNarrationScenes} from '../src/narration-scenes.js';
import {captionAtTime,characterAtTime,sceneAtCharacter,sceneSeekTime,timeAtCharacter} from '../src/narration-clock.js';
import {getPlantObservationCues,resolvePlantObservation,PLANT_OBSERVATION_ORGANS} from '../src/plant-observation-model.js';
import {CROP_CLASSES} from '../src/crop-class-content.js';
import {createCropMiniature,disposeMiniature,getPlantOrganTargets,getPlantOrganCoverage} from '../src/plant-miniatures.js';
import {createPlantOrganHighlight} from '../src/plant-organ-highlight.js';

const root=new URL('../',import.meta.url);
const data=JSON.parse((await readFile(new URL('data.js',root),'utf8')).replace(/^window\.ATLAS_DATA=/,'').replace(/;\s*$/,''));
const crops=new Map(data.crops.map(crop=>[crop.id,crop]));
const chapters=data.chapters.filter(chapter=>crops.has(chapter.crop));
assert.equal(chapters.length,144);
const known=new Set(PLANT_OBSERVATION_ORGANS),counts={chapters:chapters.length,scenes:0,organTargets:0,environmentCues:0,clockChecks:0,classChapters:0,biodiversityChapters:0,classroomCues:0};
const kinds=new Set(),organs=new Set();
for(const chapter of chapters){
  const recording=data.audioManifest.chapters.find(record=>record.id===chapter.id);
  assert(recording&&recording.cues.map(cue=>cue.text).join('')===chapter.text,chapter.id);
  const scenes=getNarrationScenes(chapter,crops);assert(scenes.length>=4,chapter.id);
  let previous=-1;
  for(const [index,scene]of scenes.entries()){
    assert(scene.anchorOffset>previous);previous=scene.anchorOffset;
    const observation=scene.plantObservation;assert(observation&&Object.isFrozen(observation),scene.id);
    assert(observation.evidenceText&&chapter.text.includes(observation.evidenceText),scene.id);
    assert.equal(observation.why,observation.kind==='overview'?observation.why:observation.evidenceText,'Morphology and environment explanations must stay with the actual recorded clause');
    if(observation.matchedText)assert(chapter.text.slice(scene.anchorOffset).startsWith(observation.matchedText),scene.id+' must point to the literal spoken target');
    if(observation.organKey){assert(known.has(observation.organKey));counts.organTargets++;organs.add(observation.organKey);}
    if(observation.kind==='environment'){assert(observation.factor);counts.environmentCues++;}
    kinds.add(observation.kind);counts.scenes++;
    let beatStart=0,current=chapter.beats[0];
    for(const beat of chapter.beats){const at=chapter.text.indexOf(beat.text,beatStart);if(at>scene.anchorOffset)break;current=beat;beatStart=at+beat.text.length;}
    assert.deepEqual([scene.focus.lon,scene.focus.lat],[current.lon,current.lat],scene.id+' must keep the narrated region rather than infer a location from a trait');
    const start=timeAtCharacter(chapter,recording,scene.anchorOffset),end=scenes[index+1]?timeAtCharacter(chapter,recording,scenes[index+1].anchorOffset):recording.duration;
    assert(end>start,scene.id);const middle=(start+end)/2;
    assert.equal(sceneAtCharacter(scenes,characterAtTime(chapter,recording,middle)).id,scene.id);
    const seek=sceneSeekTime(chapter,recording,scene.anchorOffset);
    assert.equal(sceneAtCharacter(scenes,characterAtTime(chapter,recording,seek)).id,scene.id,'Manual jump must preserve the named organ/environment cue');
    assert(chapter.text.includes(captionAtTime(chapter,recording,middle)));counts.clockChecks+=2;
  }
}
assert(counts.organTargets>500&&counts.environmentCues>500);assert.deepEqual([...kinds].sort(),['environment','organ','overview']);
for(const key of ['root','stem','leaf','flower','fruit','seed','rhizome','tuber','corm','bulb','pseudostem','spore','cone','thallus','stemlike'])assert(organs.has(key),key+' must be represented by existing narrated courses');

for(const [pack,type]of [[data.classroomNarration,'classChapters'],[data.biodiversityNarration,'biodiversityChapters']]){
  for(const chapter of pack.chapters){
    counts[type]++;const plantId=chapter.cropId||CROP_CLASSES.find(row=>row.id===chapter.classId)?.representativeIds[0];assert(crops.has(plantId));
    for(const beat of chapter.beats){
      const cues=getPlantObservationCues({plantId,text:beat.text});counts.classroomCues+=cues.length;
      for(const cue of cues){
        assert(beat.text.slice(cue.anchorOffset).startsWith(cue.matchedText));assert(beat.text.includes(cue.evidenceText));
        const first=resolvePlantObservation({plantId,text:beat.text,characterOffset:cue.anchorOffset});
        resolvePlantObservation({plantId,text:beat.text,characterOffset:beat.text.length});
        assert.deepEqual(resolvePlantObservation({plantId,text:beat.text,characterOffset:cue.anchorOffset}),first,'Backward seek must reconstruct the same classroom observation');
      }
    }
  }
}
assert.equal(counts.classChapters,13);assert.equal(counts.biodiversityChapters,44);
const cueKeys=(plantId,text)=>getPlantObservationCues({plantId,text}).map(cue=>cue.organKey).filter(Boolean);
assert.deepEqual(cueKeys('ginkgo','白果是种子，不是真正的果实。'),['seed']);
assert(!cueKeys('potato','块茎是膨大的茎，不是根。').includes('root'));
assert(cueKeys('potato','块茎上的芽眼能发芽。').includes('tuber'));
assert(cueKeys('ginger','地下根茎储藏养分。').includes('rhizome'));
assert(cueKeys('banana','假茎由叶鞘组成。').includes('pseudostem'));
assert(!cueKeys('scotspine','两根针叶成束，球果中有种子。').includes('root'));
assert(!cueKeys('sphagnum','没有真正的根，叶状结构与茎状结构可放大辨认。').some(key=>['root','leaf','stem'].includes(key)));
assert(cueKeys('sphagnum','叶状结构与茎状结构可放大辨认。').includes('leaflike'));
assert(cueKeys('liverwort','扁平叶状体上有生殖托。').includes('thallus'));
assert(!cueKeys('maidenhair','孢子囊群在叶缘下，不开花，也不结种子。').some(key=>['flower','fruit','seed'].includes(key)));
assert(!cueKeys('peanut','花生在地下形成荚果。').includes('flower'),'The plant name 花生 is not a flower cue');
assert(cueKeys('cauliflower','紧密花球与短缩花梗。').includes('stem'));
assert(!cueKeys('cauliflower','紧密花球与短缩花梗。').includes('flower'));
assert(cueKeys('rice','谷粒是颖果。').includes('fruit'));
assert(!cueKeys('cassava','块根属于膨大的根，与马铃薯的块茎不同。').includes('tuber'),'A compared potato tuber must not be highlighted as a cassava organ');
assert(!cueKeys('taro','球茎也不同于莲的根茎。').includes('rhizome'));
assert(!cueKeys('norwayspruce','这与针叶两枚成束的欧洲赤松不同。').includes('leaf'));
const ginkgoComparison=resolvePlantObservation({plantId:'ginkgo',text:'它属于裸子植物，和会结被果皮包裹种子的被子植物不同。',characterOffset:27});
assert.equal(ginkgoComparison.organKey,null,'A compared angiosperm seed must not be highlighted as a ginkgo organ');
assert.equal(ginkgoComparison.action,null);assert.equal(ginkgoComparison.comparisonOnly,true);
assert.equal(resolvePlantObservation({plantId:'coastredwood',text:'也不同于冬季落叶的中国水杉。',characterOffset:16}).action,null,'Do not shed current redwood leaves for a compared dawn redwood');
const vanilla=resolvePlantObservation({plantId:'vanilla',text:'积水会加重根茎病害风险。',characterOffset:12});
assert.equal(vanilla.factor,'water');assert.equal(vanilla.organKey,null,'A collective disease phrase must not invent a vanilla rhizome');
const text='储水叶能保留水分，却不能无限忍受缺水。';
const water=resolvePlantObservation({plantId:'aloe',text,characterOffset:3});
assert.equal(water.kind,'environment');assert.equal(water.organKey,'leaf');assert.equal(water.factor,'water');assert.equal(water.why,'储水叶能保留水分');
const shape=resolvePlantObservation({plantId:'ginkgo',text:'扇形叶很特别。',characterOffset:4});
assert.equal(shape.kind,'organ');assert.equal(shape.factor,null,'Leaf shape alone must not invent a climatic cause');
assert.equal(resolvePlantObservation({plantId:'ginkgo',text:'先认识银杏，扇形叶很特别。',characterOffset:0}).kind,'overview','Do not highlight a future word');
for(const [plantId,text,action]of [
  ['ginkgo','冷季落叶休眠。','leaf-shed'],['aloe','肉质叶储水。','water-storage'],
  ['orchid','根系吸水并向上输送。','water-uptake'],['saguaro','绿色茎承担光合作用。','light-use'],
  ['ginkgo','叶片不能始终进行光合。',null],['ginkgo','叶片不会在冷季落叶。',null],
  ['aloe','厚叶不等于具有储水能力。',null],['orchid','不是靠根系吸水。',null],
  ['ginkgo','扇形叶形态很特别。',null],['aloe','水分供给有限。',null]
])assert.equal(resolvePlantObservation({plantId,text,characterOffset:text.length}).action,action,text);

const packs=[[data.chapters,data.audioManifest],[data.globalEvidence.narration.chapters,data.globalEvidence.narration.manifest],...['classroomNarration','biodiversityNarration','regionalNarration'].map(key=>[data[key].chapters,data[key].manifest])];
const audioRows=packs.flatMap(([chapters,manifest])=>chapters.map(chapter=>({id:chapter.id,text:chapter.text,record:manifest.chapters.find(record=>record.id===chapter.id)})));
assert.equal(createHash('sha256').update(JSON.stringify(audioRows)).digest('hex'),'04a5af1d24f9f651bbd06ea2ab3b570c02bb5735e044de461c50d3270a04c298','Visual edition must preserve every existing recording, transcript and provider clock');
assert.equal(new Set(audioRows.map(row=>row.record.file)).size,449);
const provenance=JSON.parse(await readFile(new URL('sources/plant-observation-provenance.json',root),'utf8')).scope;
for(const [documented,measured]of [['plantChapterCount','chapters'],['mainNarrationSceneCount','scenes'],['namedOrganSceneCount','organTargets'],['environmentCueSceneCount','environmentCues'],['agricultureClassChapterCount','classChapters'],['biodiversityClassChapterCount','biodiversityChapters'],['classroomLiteralCueCount','classroomCues'],['mainClockChecks','clockChecks']])assert.equal(provenance[documented],counts[measured],'Published scope must agree with actual recorded-text coverage: '+documented);
const undergroundChecks=[];
for(const [plantId,seconds,organKey]of [['bamboo',17.5,'rhizome'],['lotus',17.5,'rhizome'],['tulip',21.5,'bulb']]){
  const chapter=data.biodiversityNarration.chapters.find(chapter=>chapter.cropId===plantId);
  const recording=data.biodiversityNarration.manifest.chapters.find(recording=>recording.id===chapter.id);
  const observation=resolvePlantObservation({plantId,text:chapter.text,characterOffset:characterAtTime(chapter,recording,seconds)});
  assert.equal(observation.organKey,organKey,plantId+' must follow the existing spoken underground-organ cue');
  const model=createCropMiniature(plantId,{teachingRoots:true}),targets=getPlantOrganTargets(model,organKey),roots=getPlantOrganTargets(model,'root');
  assert(getPlantOrganCoverage(model).includes(organKey)&&targets.length>0,plantId+' must draw the named organ rather than retain only a missing-organ message');
  assert(roots.length>0&&roots.every(root=>!targets.includes(root)),plantId+' roots and storage/underground stems must remain distinct targets');
  assert(!model.userData.teachingRoots,plantId+' uses its authored node/basal roots, not an unrelated root supplement');
  assert(model.userData.morphologyNote.includes('剖')&&model.userData.morphologyNote.includes('不按真实深度与比例'),plantId+' must disclose the enlarged cutaway');
  if(organKey==='rhizome')assert(targets.every(target=>target.userData.plantOrganAliases.includes('stem')&&!target.userData.plantOrganAliases.includes('root')),plantId+' rhizomes are underground stems');
  if(plantId==='tulip'){
    const basal=model.getObjectByName('tulip-basal-plate');
    assert(targets.includes(basal)&&getPlantOrganTargets(model,'stem').includes(basal),'A tulip bulb must include the short-stem basal plate');
    assert(targets.some(target=>target.userData.plantOrganDetail?.includes('肉质鳞叶')),'A tulip bulb must show its fleshy scales');
  }
  const focus=createPlantOrganHighlight(model);focus.setObservation(observation);const initial=focus.getState();
  assert(initial.targeted&&initial.targetCount===targets.length&&initial.bounds,plantId+' spoken cue must yield a visible highlight and focus bounds');
  focus.setPlayback({currentTime:seconds,playing:true});
  focus.setObservation({key:plantId+':other-organ',kind:'organ',organKey:'leaf'});
  focus.setObservation(observation);
  assert.deepEqual(focus.getState(),initial,plantId+' backward seek must restore exactly the same underground target and bounds');
  const rootCenter=roots.reduce((sum,root)=>sum+root.position.y,0)/roots.length;
  const organCenter=targets.reduce((sum,target)=>sum+target.position.y,0)/targets.length;
  assert(rootCenter<organCenter,plantId+' true roots should descend from the depicted rhizome or basal plate');
  undergroundChecks.push({plantId,seconds,organKey,targetCount:targets.length,roots:roots.length});
  focus.destroy();disposeMiniature(model);
}
console.log(JSON.stringify({plantObservationsPassed:true,...counts,literalClaimsOnly:true,reviewedCoordinatesPreserved:true,recordingsUnchanged:449,pauseSeekDeterministic:true,undergroundChecks,organs:[...organs].sort()}));
