import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {CROP_CLASSES} from '../src/crop-class-content.js';
import {resolveClassGlobeAnchors} from '../src/class-globe-anchor-model.js';
import {classRepresentativeCameraCue,resolveClassCameraPlan,classComparisonCameraFocus,CLASS_CAMERA_MIN_DWELL_SECONDS} from '../src/class-camera-plan.js';
import {timeAtCharacter} from '../src/narration-clock.js';

const data=JSON.parse((await readFile(new URL('../data.js',import.meta.url),'utf8')).replace(/^window\.ATLAS_DATA=/,'').replace(/;\s*$/,''));
const plants=new Map(data.crops.map(plant=>[plant.id,plant]));
const recordings=new Map(data.classroomNarration.manifest.chapters.map(record=>[record.id,record]));
const originalNarration=JSON.stringify(data.classroomNarration),originalPlacements=JSON.stringify(data.placements);
let clockChecks=0,spatialChecks=0,cameraChanges=0;
const radians=value=>value*Math.PI/180;
const margin=(point,focus)=>Math.sin(radians(point.lat))*Math.sin(radians(focus.lat))+Math.cos(radians(point.lat))*Math.cos(radians(focus.lat))*Math.cos(radians(point.lon-focus.lon));
const cueFor=(c,chapter,recording,step,time)=>classRepresentativeCameraCue({chapter,recording,step,currentTime:time,representativeIds:c.representativeIds,plants});

for(const c of CROP_CLASSES){
  const chapter=data.classroomNarration.chapters.find(item=>item.classId===c.id),recording=recordings.get(chapter.id);
  const anchors=resolveClassGlobeAnchors({scope:'agriculture',classId:c.id,representativeIds:c.representativeIds},data);
  assert(anchors.length,c.id);
  for(let step=0;step<3;step++){
    const offset=chapter.beats.slice(0,step).reduce((total,beat)=>total+beat.text.length,0),start=timeAtCharacter(chapter,recording,offset),end=step<2?timeAtCharacter(chapter,recording,offset+chapter.beats[step].text.length):recording.duration;
    const sampled=[];let previousKey=null,lastChange=start;
    for(let time=start;time<end-.01;time+=.2){
      const cue=cueFor(c,chapter,recording,step,time),plan=resolveClassCameraPlan({scene:{scope:'agriculture',classId:c.id,representativeIds:c.representativeIds,cameraCue:cue},anchors});
      assert(plan&&Number.isFinite(plan.lon)&&Number.isFinite(plan.lat));
      for(const anchor of anchors.filter(anchor=>plan.plantIds.includes(anchor.cropId))){assert(margin(anchor,plan)>.35,c.id+' must keep each compared plant on the visible hemisphere');spatialChecks++;}
      if(plan.key!==previousKey){
        if(previousKey!==null){assert(time-lastChange>=CLASS_CAMERA_MIN_DWELL_SECONDS-.21,c.id+' camera must not jump during a rapid list of representatives');cameraChanges++;}
        previousKey=plan.key;lastChange=time;
      }
      if(step<2)assert.deepEqual(plan.plantIds,c.representativeIds,'Uses and organ descriptions keep all regional examples in a stable common view');
      sampled.push([time,cue,plan]);clockChecks++;
    }
    for(const [time,cue,plan] of sampled.reverse()){
      const again=cueFor(c,chapter,recording,step,time);
      assert.deepEqual(again,cue,'Backwards seeks reconstruct the same camera group without timers or prior playback state');
      assert.deepEqual(resolveClassCameraPlan({scene:{scope:'agriculture',classId:c.id,representativeIds:c.representativeIds,cameraCue:again},anchors}),plan);clockChecks++;
    }
  }
}

const grains=CROP_CLASSES.find(c=>c.id==='grains'),chapter=data.classroomNarration.chapters.find(item=>item.classId==='grains'),recording=recordings.get(chapter.id),grainAnchors=resolveClassGlobeAnchors({scope:'agriculture',classId:'grains',representativeIds:grains.representativeIds},data);
const rapid=[40.3,43.2,45.2,47].map(time=>resolveClassCameraPlan({scene:{scope:'agriculture',classId:'grains',representativeIds:grains.representativeIds,cameraCue:cueFor(grains,chapter,recording,2,time)},anchors:grainAnchors}));
assert(rapid.every(plan=>plan.key===rapid[0].key),'Rice, wheat and maize in the recorded rapid comparison must not move the camera to three continents');
assert(rapid.every(plan=>['rice','wheat','maize'].every(id=>plan.plantIds.includes(id))));
assert(rapid[0].maxAngularDistance<52,'The maize example must remain visible in the shared view, rather than hiding behind China');
assert.equal(resolveClassCameraPlan({scene:{scope:'biodiversity'},anchors:grainAnchors}),null,'Independent botanical-region course views must remain owned by their original camera controller');
assert.equal(classComparisonCameraFocus([]),null);
const dateLine=classComparisonCameraFocus([{lon:170,lat:20},{lon:-170,lat:20}]);assert(Math.abs(dateLine.lon)>170&&dateLine.maxAngularDistance<10,'Do not take a long camera turn across the date line');
assert.equal(JSON.stringify(data.classroomNarration),originalNarration,'Camera grouping must not alter any audio, transcript or cue');
assert.equal(JSON.stringify(data.placements),originalPlacements,'Shared views must not move the real source coordinates');
console.log(JSON.stringify({classCameraPassed:true,classes:CROP_CLASSES.length,clockChecks,spatialChecks,cameraChanges,minimumDwellSeconds:CLASS_CAMERA_MIN_DWELL_SECONDS,grainsSharedView:rapid[0],pauseSeekDeterministic:true,recordingsAndCoordinatesUnchanged:true}));
