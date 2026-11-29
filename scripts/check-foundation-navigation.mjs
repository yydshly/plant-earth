import assert from 'node:assert/strict';
import {FOUNDATION_STEPS} from '../src/foundation-content.js';
import {FOUNDATION_PROGRESS_VERSION,normalizeFoundationLocation,restoreFoundationLocation} from '../src/foundation-progress.js';
import {createGuidedJourneyState,sanitizeGuidedLocation} from '../src/guided-journey-model.js';
import {planLearningContinuation} from '../src/learning-continuation.js';
import {learningPlaybackInput,learningPlayerPreview} from '../src/learning-playback.js';
import {foundationTopicLink,ENVIRONMENT_BRIDGE_NARRATION} from '../src/foundation-links.js';
import {LEARNING_STOPS} from '../src/learning-content.js';
import {createLearningJourney} from '../src/learning.js';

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

const rainforestLink=foundationTopicLink('rainforest');
assert.equal(FOUNDATION_STEPS[rainforestLink.location.foundationIndex].id,'rainforest');
assert.equal(rainforestLink.label,`基础 ${expectedIds.indexOf('rainforest')+1} / ${FOUNDATION_STEPS.length}`);
const reordered=[FOUNDATION_STEPS.at(-1),FOUNDATION_STEPS.find(s=>s.id==='rainforest'),FOUNDATION_STEPS[0]];
assert.equal(foundationTopicLink('rainforest',reordered).location.foundationIndex,1,'A related-topic link follows identity when chapters are inserted or reordered');
assert.equal(foundationTopicLink('missing'),null,'A missing related topic must not silently open an unrelated first lesson');
const bridgeState={enabled:true,stage:'bridge'},bridgeEnd={chapterId:ENVIRONMENT_BRIDGE_NARRATION.chapterId,natural:true,allowContinue:true,autoContinue:true};
assert.deepEqual(planLearningContinuation(bridgeState,bridgeEnd),{type:'environment',index:0});
for(const change of [{natural:false},{allowContinue:false},{autoContinue:false},{chapterId:'foundation-check-pattern'},{chapterId:'learn-rainforest'}])assert.equal(planLearningContinuation(bridgeState,{...bridgeEnd,...change}),null,'Only the visible bridge recording may naturally continue to ecology');
assert.equal(planLearningContinuation({...bridgeState,enabled:false},bridgeEnd),null);
assert.deepEqual(learningPlaybackInput({mode:'route',playback:ENVIRONMENT_BRIDGE_NARRATION},()=>null),ENVIRONMENT_BRIDGE_NARRATION);
assert.equal(learningPlayerPreview({mode:'route',playbackLabel:'听环境观察方法导学'},new Map(),true).label,'听环境观察方法导学');

// Exercise the real controller and its button callbacks without starting a
// browser, WebGL renderer, server or extra process. Only the DOM operations
// needed for the foundation / bridge / environment pages are represented.
class TestNode{
  constructor(tag,owner){this.tagName=tag.toUpperCase();this.owner=owner;this.children=[];this.dataset={};this.attrs={};this.className='';this.ownText='';this.scrollTop=0;}
  append(...nodes){for(let node of nodes){if(typeof node==='string')node=this.owner.createTextNode(node);node.parentElement=this;this.children.push(node);}}
  replaceChildren(...nodes){for(const child of this.children)child.parentElement=null;this.children=[];this.ownText='';this.append(...nodes);}
  insertBefore(node,before){const i=this.children.indexOf(before);if(i<0)this.append(node);else{node.parentElement=this;this.children.splice(i,0,node);}}
  set textContent(value){this.replaceChildren();this.ownText=String(value);}
  get textContent(){return this.ownText+this.children.map(n=>n.textContent).join('');}
  setAttribute(key,value){this.attrs[key]=String(value);if(key==='id')this.id=String(value);if(key==='class')this.className=String(value);if(key.startsWith('data-'))this.dataset[key.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=String(value);}
  get classList(){const node=this,has=name=>node.className.split(/\s+/).includes(name),toggle=(name,force)=>{const add=force??!has(name);node.className=node.className.split(/\s+/).filter(c=>c&&c!==name).concat(add?[name]:[]).join(' ');return add;};return {contains:has,toggle,add:(...names)=>names.forEach(n=>toggle(n,true)),remove:(...names)=>names.forEach(n=>toggle(n,false))};}
  set innerHTML(html){this.replaceChildren();const stack=[this];for(const token of html.matchAll(/<\/?[^>]+>|[^<]+/g)){const text=token[0];if(text.startsWith('</')){stack.pop();continue;}if(text.startsWith('<')){const match=text.match(/^<([\w-]+)([^>]*)>/),node=this.owner.createElement(match[1]);for(const a of match[2].matchAll(/([\w:-]+)(?:="([^"]*)")?/g))node.setAttribute(a[1],a[2]??'');stack.at(-1).append(node);if(!['input','img','br','hr'].includes(match[1]))stack.push(node);}else stack.at(-1).append(this.owner.createTextNode(text));}}
  matches(selector){if(selector.startsWith('#'))return this.id===selector.slice(1);if(selector.startsWith('.'))return this.classList.contains(selector.slice(1));if(selector.startsWith('['))return Object.hasOwn(this.dataset,selector.slice(6,-1).replace(/-([a-z])/g,(_,c)=>c.toUpperCase()));return this.tagName===selector.toUpperCase();}
  querySelectorAll(selector){const found=[];for(const child of this.children){if(child.matches(selector))found.push(child);found.push(...child.querySelectorAll(selector));}return found;}
  querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
  addEventListener(){}
  focus(){this.owner.activeElement=this;}
  get isConnected(){return this===this.owner.body||!!this.parentElement?.isConnected;}
}
const priorGlobals={document:globalThis.document,localStorage:globalThis.localStorage,window:globalThis.window};
const testDocument={createElement(tag){return new TestNode(tag,this);},createTextNode(text){const n=new TestNode('#text',this);n.ownText=text;return n;},getElementById(id){return this.body.querySelector('#'+id);},querySelector(selector){return this.body.querySelector(selector);}};
testDocument.body=testDocument.createElement('body');
const storage=new Map([['plant-earth-learning-v2',JSON.stringify({stopId:'desert',visited:['desert'],answers:{}})]]);globalThis.document=testDocument;globalThis.localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)};globalThis.window={innerWidth:1280,innerHeight:800,addEventListener(){}};
let controllerChecks=0;
try{
  const heard=[],contexts=[],progress=[];let overviewCalls=0,pauses=0;
  const crops=new Map(LEARNING_STOPS.flatMap(s=>s.plants).map(p=>[p.id,{id:p.id,name:p.id}]));
  const learning=createLearningJourney({data:{chapters:[...FOUNDATION_STEPS.map(s=>({id:'foundation-'+s.id})),{id:'learn-global'},...LEARNING_STOPS.map(s=>({id:'learn-'+s.id}))]},crops,distribution:{setEnabled(){}},onPause:()=>pauses++,onListen:input=>heard.push(input),onLessonContext:context=>contexts.push(context),onOverview:()=>overviewCalls++,onProgress:state=>progress.push(state)});
  const click=id=>{const button=testDocument.getElementById(id);assert.ok(button,'The actual page must render '+id);button.onclick();controllerChecks++;};
  learning.openStage('environments',{bridge:true,index:2,view:'question',selectedPlantId:'agave'});
  assert.equal(learning.getState().stage,'bridge');assert.equal(learning.getState().index,2);assert.equal(contexts.at(-1).mode,'route');assert.equal(overviewCalls,0,'The bridge must not use a legacy overview hook that overwrites its explicit playback context');
  assert.deepEqual(learning.visibleNarrationInput(),ENVIRONMENT_BRIDGE_NARRATION);
  click('learn-bridge-listen');assert.equal(heard.at(-1).chapterId,'learn-global');
  click('learn-env-resume');assert.equal(learning.getState().index,2);assert.equal(learning.getState().view,'question');assert.equal(learning.getState().selectedPlantId,'agave');
  learning.openStage('environments',{bridge:true});click('learn-env-start');assert.equal(learning.getState().stopId,'rainforest');assert.equal(learning.getState().view,'environment');
  const shortcut=testDocument.getElementById('learn-view').querySelectorAll('button').find(b=>b.dataset.foundationStepId==='rainforest');assert.ok(shortcut);assert.ok(shortcut.textContent.includes(rainforestLink.title));assert.ok(shortcut.textContent.includes(rainforestLink.label));shortcut.onclick();controllerChecks++;
  assert.equal(learning.getState().foundationStepId,'rainforest');assert.equal(learning.getState().stage,'foundation');assert.equal(learning.visibleNarrationInput().chapterId,'foundation-rainforest');
  assert.equal(testDocument.getElementById('learning-journey').classList.contains('learn-collapsed'),true);
  assert.equal(testDocument.getElementById('learning-globe-actions').hidden,false,'The return action stays in the visible lesson controls while the explanation is collapsed');
  assert.equal(testDocument.getElementById('learn-foundation-return-top').textContent,'返回生态课堂');
  assert.notEqual(testDocument.getElementById('learn-foundation-return').textContent,'返回生态课堂','The detailed body button keeps a distinct accessible name');
  click('learn-foundation-return-top');assert.equal(learning.getState().stopId,'rainforest');assert.equal(progress.at(-1).stage,'environments');
  testDocument.getElementById('learn-view').querySelectorAll('button').find(b=>b.dataset.foundationStepId==='rainforest').onclick();controllerChecks++;
  click('learn-foundation-return');assert.equal(learning.getState().stopId,'rainforest');assert.equal(progress.at(-1).stage,'environments','Returning from a foundation reference reports the visible ecology stage to the shared entry');
  learning.openStage('foundation',{foundationStepId:'check-pattern'});assert.equal(learning.onNarrationFinished({chapterId:'foundation-check-pattern',natural:true,allowContinue:true}),true);assert.equal(learning.getState().stage,'bridge');assert.equal(heard.at(-1).chapterId,'learn-global','The last foundation recording continues to the explicit bridge, not a stale recording or the first ecology directly');
  assert.equal(learning.onNarrationFinished({chapterId:'foundation-check-pattern',natural:true,allowContinue:true}),false,'A duplicated ended event cannot skip the bridge');
  assert.equal(learning.onNarrationFinished({chapterId:'learn-global',natural:false,allowContinue:true}),false);assert.equal(learning.getState().stage,'bridge');
  assert.equal(learning.onNarrationFinished({chapterId:'learn-global',natural:true,allowContinue:true}),true);assert.equal(learning.getState().stage,'environments');assert.equal(learning.getState().stopId,'rainforest');assert.equal(heard.at(-1).chapterId,'learn-rainforest');
  assert.equal(learning.onNarrationFinished({chapterId:'learn-global',natural:true,allowContinue:true}),false,'A duplicated bridge ended event cannot advance the newly opened ecology lesson');
  learning.openStage('environments',{bridge:true});click('learn-route-home');assert.equal(learning.getState().stage,'home');assert.equal(learning.getState().resumeStage,'bridge');assert.equal(learning.visibleNarrationInput(),null);assert.ok(pauses>0);
  assert.ok(!testDocument.getElementById('learn-view').textContent.includes('第6步'));
}finally{for(const [key,value] of Object.entries(priorGlobals)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}}

console.log(JSON.stringify({foundationNavigationPassed:true,foundationLessons:FOUNDATION_STEPS.length,legacyTopicsPreserved:oldIds.length,newDirectoryIndexes:true,stableIds:true,migrationIdempotent:true,playbackContinuationChecks:FOUNDATION_STEPS.length*5,bridgeRecording:'learn-global',bridgePlaybackGuards:true,relatedTopicStable:true,controllerButtonChecks:controllerChecks}));
