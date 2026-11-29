import {FOUNDATION_STEPS} from './foundation-content.js';
import {FOUNDATION_PROGRESS_VERSION,normalizeFoundationLocation} from './foundation-progress.js';

// This cursor records where someone browsed. It is not an assessment of learning.
export const GUIDED_STAGES=Object.freeze([
  Object.freeze({id:'foundation',title:'地球基础',goal:'从太阳与地球开始，理解赤道、昼夜、四季和水循环。',short:'认识整体环境'}),
  Object.freeze({id:'environments',title:'生态环境',goal:'走进雨林、草原等环境，观察水热与生长条件。',short:'比较不同环境'}),
  Object.freeze({id:'classes',title:'植物课程',goal:'联系所处环境，辨认植物的形态、类群与用途。',short:'观察具体植物'}),
  Object.freeze({id:'regions',title:'地区课堂',goal:'跟着一个真实地区，读气候、土壤和水源怎样影响植物。',short:'把原因放回地区'}),
  Object.freeze({id:'map',title:'真实地图',goal:'回到国家与地区，核对分布记录和资料依据。',short:'核对真实地区'}),
  Object.freeze({id:'review',title:'综合回顾',goal:'通过作答与解释，检查哪些联系已经说得清。',short:'尝试自己解释'})
]);

const stageIds=new Set(GUIDED_STAGES.map(row=>row.id));
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const clone=value=>JSON.parse(JSON.stringify(value));
const safeKey=key=>/^[A-Za-z][\w-]{0,39}$/.test(key)&&!['constructor','prototype','__proto__'].includes(key);

// "From zero" starts a new route cursor, not a new learner history. Keep
// assessment answers, course records and audio preferences outside this model.
const startLocations={
  foundation:normalizeFoundationLocation({foundationIndex:0},FOUNDATION_STEPS),
  environments:{index:0,view:'environment',selectedPlantId:'',bridge:true},
  classes:{courseScope:'agriculture',view:'home',pathId:null,classId:null,step:0,cropId:'rice'},
  regions:{regionId:'punjab-india',cropId:'rice',step:0,example:true,view:'lesson',following:true},
  map:{cropId:'rice',mode:'production',metric:'production',selected:null,fullMap:false,tourIndex:-1,caseRegionId:null},
  review:{}
};

// Keep only small, JSON-safe location coordinates. Answers and course data stay
// in their original modules, outside this navigation snapshot.
export function sanitizeGuidedLocation(value){
  const output={};
  if(!record(value))return output;
  for(const key of Object.keys(value).filter(safeKey).slice(0,32)){
    const entry=value[key];
    if(typeof entry==='string')output[key]=entry.slice(0,240);
    else if(typeof entry==='number'&&Number.isFinite(entry))output[key]=entry;
    else if(typeof entry==='boolean'||entry===null)output[key]=entry;
  }
  return output;
}

export function createGuidedJourneyState(saved={}){
  const source=record(saved)&&(saved.version===undefined||saved.version===1||saved.version===FOUNDATION_PROGRESS_VERSION)?saved:{};
  const readLocation=(stage,value)=>stage==='foundation'?normalizeFoundationLocation(sanitizeGuidedLocation(value),FOUNDATION_STEPS,{legacy:source.version!==FOUNDATION_PROGRESS_VERSION}):sanitizeGuidedLocation(value);
  const locations={};
  for(const id of stageIds){
    if(record(source.locations)&&Object.hasOwn(source.locations,id))locations[id]=readLocation(id,source.locations[id]);
  }
  let resume=record(source.resume)&&stageIds.has(source.resume.stage)?{
    stage:source.resume.stage,location:readLocation(source.resume.stage,source.resume.location??locations[source.resume.stage])
  }:null;
  if(resume)locations[resume.stage]=clone(resume.location);
  const visited=new Set((Array.isArray(source.visited)?source.visited:[]).filter(id=>stageIds.has(id)));
  if(resume)visited.add(resume.stage);
  let active=false,collapsed=source.collapsed===true;
  function snapshot(){return clone({version:FOUNDATION_PROGRESS_VERSION,resume,locations,visited:[...visited],collapsed});}
  function getState(){return {...snapshot(),active,hasResume:!!resume,stage:resume?.stage||'foundation',location:clone(resume?.location||{})};}
  function navigate(stage,location){
    if(!stageIds.has(stage))return null;
    const rawLocation=location===undefined?clone(locations[stage]||startLocations[stage]):sanitizeGuidedLocation(location);
    const nextLocation=stage==='foundation'?normalizeFoundationLocation(rawLocation,FOUNDATION_STEPS):rawLocation;
    resume={stage,location:nextLocation};locations[stage]=clone(nextLocation);visited.add(stage);active=true;
    return clone(resume);
  }
  return {
    snapshot,getState,
    start(){
      for(const id of stageIds)locations[id]=clone(startLocations[id]);
      return navigate('foundation',locations.foundation);
    },
    resume(){return resume?navigate(resume.stage,resume.location):navigate('foundation',{foundationIndex:0});},
    navigate,
    move(delta){
      if(!Number.isInteger(delta)||!delta)return null;
      if(!resume)return delta>0?navigate('foundation',{foundationIndex:0}):null;
      const index=GUIDED_STAGES.findIndex(row=>row.id===resume.stage),next=index+delta;
      if(next<0||next>=GUIDED_STAGES.length)return null;
      // Enter the ecology bridge when advancing out of foundation, even if an
      // earlier session left an ecology lesson open. Keep that lesson cursor
      // for the bridge's explicit resume choice; direct resume stays direct.
      if(delta===1&&resume.stage==='foundation'&&GUIDED_STAGES[next].id==='environments')return navigate('environments',{...(locations.environments||startLocations.environments),bridge:true});
      return navigate(GUIDED_STAGES[next].id);
    },
    report(input){
      if(!active||!record(input)||!stageIds.has(input.stage))return false;
      navigate(input.stage,input.location===undefined?locations[input.stage]:input.location);
      return true;
    },
    pause(){active=false;return getState();},
    setCollapsed(value){collapsed=value===true;return collapsed;}
  };
}
