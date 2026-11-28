import {plantCourseObservation} from './plant-course-clock.js';

const finite=value=>typeof value==='number'&&Number.isFinite(value);
const EVIDENCE=['climate','soil','water'];

// Region and evidence identity come from the existing recorded beat. The
// shared helper only localises the provider-cue character/caption clock.
export function regionalCourseObservation(position,recording,{region=null,cropId=null,comparison=false}={}){
  if(comparison)return null;
  const chapter=position?.chapter,beat=chapter?.beats?.[position?.step];
  if(!beat)return null;
  const action=beat.action||{},plantId=action.cropId||chapter.cropId||cropId||region?.cropIds?.[0]||null;
  const clock=plantCourseObservation(position,recording,{plantId});
  if(!clock)return null;
  return {...clock,regionId:action.regionId||chapter.regionId||region?.id||null,
    evidence:action.evidence||EVIDENCE[position.step]||null,
    lon:finite(action.lon)?action.lon:finite(region?.lon)?region.lon:null,
    lat:finite(action.lat)?action.lat:finite(region?.lat)?region.lat:null};
}
