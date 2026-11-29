import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GUIDED_STAGES,createGuidedJourneyState} from '../src/guided-journey-model.js';
import {createCourseDirectoryGroups,createCourseDirectoryNavigator} from '../src/course-directory-model.js';

const ids=['foundation','environments','classes','regions','map','review'];
assert.deepEqual(GUIDED_STAGES.map(s=>s.id),ids);
const fresh=createGuidedJourneyState();
assert.equal(fresh.start().location.foundationStepId,'sun-earth');
assert.equal(fresh.move(1).location.bridge,true,'The default ecology entrance must show the existing causal bridge');
assert.equal(fresh.move(1).stage,'classes');
assert.deepEqual(fresh.move(1),{stage:'regions',location:{regionId:'punjab-india',cropId:'rice',step:0,example:true,view:'lesson',following:true}});
assert.equal(fresh.move(1).stage,'map');assert.equal(fresh.move(1).stage,'review');
assert.equal(fresh.move(1),null);
const legacy={version:2,resume:{stage:'map',location:{cropId:'almond',mode:'production',selected:'USA',tourIndex:1,fullMap:true}},locations:{environments:{index:4,view:'plants',selectedPlantId:'scotspine',bridge:false},classes:{classId:'nuts',step:2}},visited:['foundation','classes','map'],collapsed:true};
const before=structuredClone(legacy),restored=createGuidedJourneyState(legacy);
assert.equal(restored.getState().stage,'map','Adding a stage must not reinterpret a saved stage ID');
assert.deepEqual(restored.getState().location,legacy.resume.location);
assert.deepEqual(restored.getState().locations.environments,legacy.locations.environments);
assert.deepEqual(restored.getState().locations.classes,legacy.locations.classes);
assert.deepEqual(legacy,before);assert.equal(restored.getState().collapsed,true);
const oldEcology=legacy.locations.environments,fromFoundation=createGuidedJourneyState({...legacy,resume:{stage:'foundation',location:{foundationStepId:'check-pattern',foundationIndex:10}}});
assert.deepEqual(fromFoundation.move(1),{stage:'environments',location:{...oldEcology,bridge:true}},'Advancing from foundation must show the bridge without losing the old ecology cursor');
assert.deepEqual(createGuidedJourneyState({...legacy,resume:{stage:'environments',location:oldEcology}}).resume(),{stage:'environments',location:oldEcology},'Direct ecology resume must retain its lesson rather than forcing the bridge');
assert.equal(fromFoundation.navigate('environments',{index:2,view:'environment',bridge:false}).location.bridge,false,'A specific directory lesson remains directly accessible');
assert.equal(restored.move(-1).location.regionId,'punjab-india','Old routes acquire the new stage only when it is opened');
restored.report({stage:'regions',location:{regionId:'china-ginkgo',cropId:'ginkgo',step:2,example:false,following:false}});
assert.deepEqual(createGuidedJourneyState(restored.snapshot()).resume(),restored.getState().resume,'Regional step and example identity survive reload');

const data=JSON.parse((await readFile(new URL('../data.js',import.meta.url),'utf8')).replace(/^window\.ATLAS_DATA=/,'').replace(/;\s*$/,''));
const groups=createCourseDirectoryGroups(data),regions=groups.find(g=>g.id==='regions');
assert.deepEqual(regions.action,{kind:'stage',stage:'regions'});
assert.equal(regions.lessons.length,89);
assert(regions.lessons.every(l=>l.action.kind==='stage'&&l.action.stage==='regions'&&l.action.location.example===false));
assert.equal(groups.find(g=>g.id==='environments').action.location.bridge,true);
assert(groups.find(g=>g.id==='environments').lessons.every(l=>l.action.location.bridge===false),'A direct lesson choice must still bypass the introductory bridge');
const calls=[],directory=createCourseDirectoryNavigator({guidedCourse:{openModule(...args){calls.push(args);return true;}}});
directory(regions.action);directory(regions.lessons[0].action,{play:true});directory({kind:'regional',regionId:'punjab-india',cropId:'rice'});
assert.equal(calls[0][0],'regions');assert.equal(calls[1][2].play,true);assert.equal(calls[2][1].example,false);

// Small DOM host for navigation contracts, without a browser, renderer or audio
// process. Players below are fakes; the actual integration and route shell run.
class Node {
  constructor(tag){this.tagName=tag.toUpperCase();this.nodeType=1;this.children=[];this.dataset={};this.attributes={};this.className='';this.textContent='';this.style={setProperty(){}};this.classList={add:(...names)=>{this.className=[...new Set([...this.className.split(/\s+/).filter(Boolean),...names])].join(' ');},toggle:(name,force)=>{const names=new Set(this.className.split(/\s+/).filter(Boolean)),on=force===undefined?!names.has(name):force;if(on)names.add(name);else names.delete(name);this.className=[...names].join(' ');return on;}};}
  append(...nodes){this.children.push(...nodes);}
  prepend(...nodes){this.children.unshift(...nodes);}
  replaceChildren(...nodes){this.children=[...nodes];}
  setAttribute(key,value){this.attributes[key]=value;}
  removeAttribute(key){delete this.attributes[key];}
  addEventListener(type,fn){this['on'+type]=fn;}
  focus(){document.activeElement=this;}
  contains(node){return node===this||this.children.some(c=>c.contains?.(node));}
  querySelector(selector){for(const node of this.children){const matches=selector.split(',').some(s=>s.startsWith('.')?node.className?.split(' ').includes(s.slice(1)):s.startsWith('#')?node.id===s.slice(1):node.tagName===s.toUpperCase());if(matches)return node;const found=node.querySelector?.(selector);if(found)return found;}return null;}
}
const storage=new Map([['plant-earth-self-explanation-v1','existing personal explanation']]);
globalThis.localStorage={getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)};
globalThis.document={body:new Node('body'),createElement:tag=>new Node(tag),createTextNode:text=>({textContent:text}),querySelector:()=>null,getElementById:()=>null};
let frame=0;globalThis.requestAnimationFrame=fn=>{queueMicrotask(fn);return ++frame;};globalThis.cancelAnimationFrame=()=>{};
globalThis.ATLAS_DATA=data;
const {connectGuidedLearning}=await import('../src/guided-integration.js');
let api,learningState={stage:'home',resumeStage:null,foundationIndex:0,foundationViewed:[],answered:0,correct:0},globalState={cropId:'rice'},regionalState={},classState={},regionalPlays=0,mapPlays=0,reviewReference=null;
const learning={getState:()=>learningState,close(){},openStage(stage,point){learningState={...learningState,...point,stage:stage==='environments'&&point.bridge?'bridge':stage};},playVisibleNarration:()=>true};
const globalEvidence={pause(){},getState:()=>globalState,getClassUI:()=>classState,getRegionalState:()=>regionalState,getRegionalCount:()=>89,setGuidedStage(){},close(){},open(cropId,mode){globalState={cropId,mode};},openClassroom(classId,point){classState={...point,classId:classId||point?.classId};},openRegionalCourse(point){regionalState={...point};api?.pauseForExplore({regional:true});api?.onRegionalProgress(point);},restoreMap(point){globalState={...point};},playRegionalCourse(){regionalPlays++;return true;},playGlobalNarration(){mapPlays++;return true;},playCurrentCourse:()=>true,setReviewContext(active,reference){if(active)reviewReference=reference;},openCatalogue(){}};
api=connectGuidedLearning({learning,globalEvidence,audio:{pause(){}}});
assert.equal(api.openModule('foundation'),true);api.onStageNext('foundation');await Promise.resolve();
assert.equal(api.getState().stage,'environments');assert.equal(learningState.stage,'bridge');assert.equal(api.getState().location.label,'环境观察方法');
api.onLearningProgress({stage:'environments',index:0,view:'environment',selectedPlantId:'birdsnestfern'});
assert.equal(api.getState().location.bridge,false);
api.onStageNext('environments');await Promise.resolve();
api.onCourseNext({courseScope:'agriculture',classId:'grains',autoplay:true});await Promise.resolve();
assert.equal(api.getState().stage,'regions');assert.equal(api.isActive(),true,'The global regional-open callback must not detach the guided stage');
assert.equal(regionalState.example,true);assert.equal(regionalPlays,1);
regionalState={...regionalState,step:1};api.onRegionalProgress(regionalState);
assert.equal(api.getState().location.step,1);
assert.equal(api.onRegionalNarrationEnded({regionId:'punjab-india',example:true,natural:false,allowContinue:true}),false);
assert.equal(api.onRegionalNarrationEnded({regionId:'punjab-india',example:true,natural:true,allowContinue:false}),false);
assert.equal(api.onRegionalNarrationEnded({regionId:'other',example:true,natural:true,allowContinue:true}),false);
assert.equal(api.onRegionalNarrationEnded({regionId:'punjab-india',example:false,natural:true,allowContinue:true}),false);
assert.equal(api.getState().stage,'regions');
assert.equal(api.onRegionalNarrationEnded({regionId:'punjab-india',example:true,natural:true,allowContinue:true}),true);await Promise.resolve();
assert.equal(api.getState().stage,'map');assert.equal(globalState.cropId,'rice');assert.equal(globalState.mode,'production');assert.equal(mapPlays,1);
assert.equal(api.onRegionalNarrationEnded({regionId:'punjab-india',example:true,natural:true,allowContinue:true}),false,'A duplicate old ending cannot advance the map');
api.openModule('classes',{courseScope:'biodiversity',cropId:'ginkgo',view:'lesson',step:0});
api.onCourseNext({courseScope:'biodiversity',cropId:'ginkgo',regionId:'zhejiang'});
assert.equal(api.getState().stage,'regions');assert.equal(regionalState.cropId,'ginkgo');assert.equal(regionalState.example,false);
regionalState={regionId:'zhejiang',cropId:'bamboo',example:false,step:2};api.onRegionalProgress(regionalState);
assert.equal(api.getState().location.mapCropId,'ginkgo','A shared regional recording must not overwrite the source-course plant');
assert.equal(api.getState().location.cropId,'bamboo','The regional scene must retain its actual recorded plant');
assert.equal(api.onRegionalNarrationEnded({regionId:'zhejiang',example:false,natural:true,allowContinue:true}),true);await Promise.resolve();
assert.equal(globalState.cropId,'ginkgo');assert.equal(globalState.mode,'botanical');
api.onCourseNext();
assert.equal(api.getState().stage,'review');
assert.equal(globalState.mode,'production','The fixed rice review must not inherit the previous botanical layer');
assert.deepEqual(reviewReference,{cropId:'rice',regionId:'punjab-india'},'The fixed Punjab review must anchor its actual rice case rather than the previous plant or default China location');
const summary=document.body.querySelector('.course-review-takeaways');assert(summary,'Review must include the permanent causal example');
assert.equal(summary.dataset.workedExample,'regional-worked-punjab');
assert.equal(storage.get('plant-earth-self-explanation-v1'),'existing personal explanation','Route updates must preserve independent explanations');
assert.equal(storage.has('plant-earth-class-checks-v1'),false,'Navigation must not create assessment answers');
api.openModule('regions');api.pauseForExplore();
assert.equal(api.isActive(),false);assert.equal(api.onRegionalNarrationEnded({regionId:'punjab-india',example:true,natural:true,allowContinue:true}),false);
console.log(JSON.stringify({guidedRoutePassed:true,stages:ids,legacyStageIdsPreserved:true,bridgeDefault:true,regionsInRoute:true,regionalDirectLessons:regions.lessons.length,regionalPlaybackHandoff:true,staleAndInterruptedEndingsRejected:true,biodiversityContextPreserved:true,fixedCausalReview:true,assessmentStorageUntouched:true}));
