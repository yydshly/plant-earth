import assert from 'node:assert/strict';
import {FOUNDATION_STEPS} from '../src/foundation-content.js';
import {FOUNDATION_PROGRESS_VERSION,normalizeFoundationLocation,restoreFoundationLocation} from '../src/foundation-progress.js';
import {createGuidedJourneyState,sanitizeGuidedLocation} from '../src/guided-journey-model.js';
import {planLearningContinuation} from '../src/learning-continuation.js';
import {learningPlaybackInput} from '../src/learning-playback.js';

const expectedIds=['sun-earth','equator','rotation-day','orbit-seasons','landsea','sunlight','climate-bridge','water-cycle','forest','rainforest','check-pattern'];
const oldIds=['landsea','equator','sunlight','water-cycle','forest','rainforest','check-pattern'];
assert.deepEqual(FOUNDATION_STEPS.map(step=>step.id),expectedIds);

for(const [index,id] of oldIds.entries()){
  const route={version:1,stage:'foundation',foundationIndex:index,foundationViewed:[id]};
  const restored=restoreFoundationLocation(route,{},FOUNDATION_STEPS);
  assert.equal(restored.foundationStepId,id,'A saved seven-lesson route must resume the same topic');
  assert.equal(restored.foundationIndex,expectedIds.indexOf(id));
  assert.equal(restoreFoundationLocation({}, {index}, FOUNDATION_STEPS).foundationStepId,id,'The older standalone foundation cursor must also migrate');

  const saved={version:1,resume:{stage:'foundation',location:{foundationIndex:index,label:`基础 ${index+1} / 7`}},locations:{classes:{classId:'nuts',step:2}},visited:['foundation','classes'],collapsed:true};
  const before=structuredClone(saved),model=createGuidedJourneyState(saved),state=model.getState();
  assert.equal(state.location.foundationStepId,id,'The shared journey cursor must resume the original topic');
  assert.equal(state.location.label,`基础 ${expectedIds.indexOf(id)+1} / ${expectedIds.length}`);
  assert.deepEqual(state.locations.classes,{classId:'nuts',step:2});
  assert.deepEqual(state.visited,['foundation','classes']);
  assert.equal(state.collapsed,true);
  assert.deepEqual(saved,before,'Migration must not mutate the caller snapshot');
  assert.equal(state.version,FOUNDATION_PROGRESS_VERSION);
  assert.deepEqual(createGuidedJourneyState(model.snapshot()).snapshot(),model.snapshot(),'A migrated snapshot must survive another load without shifting again');
  assert.equal(model.navigate('foundation',{foundationIndex:2}).location.foundationStepId,'rotation-day','A current directory index must use the new sequence');
}

const newLocation={foundationIndex:2,foundationStepId:'orbit-seasons',foundationVersion:2};
assert.equal(normalizeFoundationLocation(newLocation,FOUNDATION_STEPS,{legacy:true}).foundationIndex,3,'A stable topic ID takes priority over a stale numeric cursor');
assert.equal(restoreFoundationLocation({version:2,foundationIndex:2},{index:4},FOUNDATION_STEPS).foundationStepId,'rotation-day');
assert.equal(restoreFoundationLocation({}, {version:2,index:3,stepId:'orbit-seasons'},FOUNDATION_STEPS).foundationStepId,'orbit-seasons');
for(const index of [-1,7,99,1.5,NaN,'2']){
  assert.equal(normalizeFoundationLocation({foundationIndex:index},FOUNDATION_STEPS,{legacy:true}).foundationStepId,'sun-earth','Invalid legacy data falls back to the new beginning');
}
assert.equal(restoreFoundationLocation({}, {}, FOUNDATION_STEPS).foundationStepId,'sun-earth');
assert.equal(createGuidedJourneyState({version:999,resume:{stage:'foundation',location:{foundationIndex:2}}}).getState().hasResume,false);
assert.deepEqual(sanitizeGuidedLocation({foundationStepId:'orbit-seasons',foundationVersion:2,foundationIndex:3}),{foundationStepId:'orbit-seasons',foundationVersion:2,foundationIndex:3});

const fresh=createGuidedJourneyState();
assert.equal(fresh.start().location.foundationStepId,'sun-earth');
const resumed=createGuidedJourneyState({version:2,resume:{stage:'foundation',location:newLocation}});
assert.equal(resumed.resume().location.foundationStepId,'orbit-seasons');
assert.equal(resumed.start().location.foundationStepId,'sun-earth');

for(const [index,step] of FOUNDATION_STEPS.entries()){
  const state={enabled:true,stage:'foundation',foundationIndex:index,foundationStepId:step.id};
  const playback={chapterId:'foundation-'+step.id,natural:true,allowContinue:true,autoContinue:true};
  const expected=index===FOUNDATION_STEPS.length-1?{type:'stage',stage:'foundation'}:{type:'foundation',index:index+1};
  assert.deepEqual(planLearningContinuation(state,playback),expected,'Every new and existing foundation lesson must continue in order');
  assert.equal(planLearningContinuation(state,{...playback,natural:false}),null,'A manual interruption must not advance');
  assert.equal(planLearningContinuation(state,{...playback,autoContinue:false}),null,'A disabled continuation preference must be respected');
  assert.equal(planLearningContinuation(state,{...playback,chapterId:'unrelated-recording'}),null,'A stale recording must not advance the visible lesson');
  assert.equal(learningPlaybackInput({mode:'foundation',stop:step},()=>null).chapterId,'foundation-'+step.id,'Playback follows the visible lesson');
}
const stageModel=createGuidedJourneyState();
assert.deepEqual(planLearningContinuation({enabled:true,stage:'foundation',foundationIndex:2,foundationStepId:'sunlight'},{chapterId:'foundation-sunlight',natural:true,allowContinue:true,autoContinue:true}),{type:'foundation',index:6},'Stable topic identity determines the continuation even if a numeric cursor is stale');
assert.equal(planLearningContinuation({enabled:true,stage:'foundation'},{chapterId:'foundation-sun-earth',natural:true,allowContinue:true,autoContinue:true}),null,'A missing visible cursor must not imply that the first lesson finished');
stageModel.navigate('foundation',{foundationStepId:'check-pattern'});
assert.equal(stageModel.move(1).stage,'environments','The final foundation lesson hands off to ecology');
assert.equal(stageModel.move(1).stage,'classes','Ecology then hands off to plants');

console.log(JSON.stringify({foundationNavigationPassed:true,foundationLessons:FOUNDATION_STEPS.length,legacyTopicsPreserved:oldIds.length,newDirectoryIndexes:true,stableIds:true,migrationIdempotent:true,playbackContinuationChecks:FOUNDATION_STEPS.length*5}));
