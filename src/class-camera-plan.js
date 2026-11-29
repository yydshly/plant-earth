import {timeAtCharacter} from './narration-clock.js';

// A camera move needs enough listening time to establish a place. Plant and
// organ highlights still follow every spoken name; only the geographic view
// groups rapid comparisons. These groups are rebuilt from the recording, not
// from elapsed wall time, so a backwards seek produces the same view.
export const CLASS_CAMERA_MIN_DWELL_SECONDS=8;

const idsInOrder=ids=>[...new Set(ids)].filter(id=>typeof id==='string'&&id.length);
const plantFor=(plants,id)=>plants?.get?.(id)||(Array.isArray(plants)?plants.find(plant=>plant.id===id):null);
const radians=value=>value*Math.PI/180;
const normalize=vector=>{const size=Math.hypot(...vector);return size>1e-9?vector.map(value=>value/size):null;};
const sum=(a,b)=>a.map((value,index)=>value+b[index]);
const subtract=(a,b)=>a.map((value,index)=>value-b[index]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a.reduce((value,part,index)=>value+part*b[index],0);

// A mean direction can be pulled towards two nearby examples and hide the
// third. The smallest spherical cap balances their angular distances instead.
// Existing classes contain at most three sourced examples. No anchor moves.
export function classComparisonCameraFocus(anchors=[]){
  const points=anchors.filter(point=>Number.isFinite(point.lon)&&Number.isFinite(point.lat)&&Math.abs(point.lon)<=180&&Math.abs(point.lat)<=90).slice(0,3);
  if(!points.length)return null;
  const vectors=points.map(point=>[Math.cos(radians(point.lat))*Math.cos(radians(point.lon)),Math.cos(radians(point.lat))*Math.sin(radians(point.lon)),Math.sin(radians(point.lat))]);
  const candidates=[normalize(vectors.reduce(sum,[0,0,0])),...vectors];
  for(let i=0;i<vectors.length;i++)for(let j=i+1;j<vectors.length;j++)candidates.push(normalize(sum(vectors[i],vectors[j])));
  if(vectors.length===3){const normal=normalize(cross(subtract(vectors[0],vectors[1]),subtract(vectors[0],vectors[2])));if(normal)candidates.push(normal,normal.map(value=>-value));}
  let best=null,score=-Infinity;
  for(const candidate of candidates.filter(Boolean)){const margin=Math.min(...vectors.map(vector=>dot(candidate,vector)));if(margin>score+1e-12){best=candidate;score=margin;}}
  return {lon:Math.atan2(best[1],best[0])*180/Math.PI,lat:Math.atan2(best[2],Math.hypot(best[0],best[1]))*180/Math.PI,maxAngularDistance:Math.acos(Math.max(-1,Math.min(1,score)))*180/Math.PI};
}

export function classRepresentativeCameraCue({chapter,recording,step=0,currentTime,representativeIds=[],plants,minDwellSeconds=CLASS_CAMERA_MIN_DWELL_SECONDS}={}){
  const ids=idsInOrder(representativeIds),beat=chapter?.beats?.[step];
  if(!beat||!ids.length)return null;
  const text=String(beat.text||''),startOffset=chapter.beats.slice(0,step).reduce((offset,part)=>offset+String(part.text||'').length,0);
  const start=timeAtCharacter(chapter,recording,startOffset),end=step<chapter.beats.length-1?timeAtCharacter(chapter,recording,startOffset+text.length):Number(recording?.duration)||start;
  const time=Number.isFinite(currentTime)?Math.max(start,Math.min(end,currentTime)):start;
  const dwell=Number.isFinite(minDwellSeconds)?Math.max(4,minDwellSeconds):CLASS_CAMERA_MIN_DWELL_SECONDS;
  const cue=(plantIds,kind,from,to)=>({
    kind,plantIds:[...plantIds],
    key:(chapter.id||chapter.classId||'class')+':camera:'+ids.filter(id=>plantIds.includes(id)).join('|'),
    startTime:from,endTime:to,minDwellSeconds:dwell,
    explanation:plantIds.length>1?'保持同一视角比较这些地区；当前植物随旁白突出。':'在这个地区停留观察；当前部位随旁白突出。',
    timing:'recording-clock-comparison-groups'
  });
  // Uses and organs introduce the whole class. A short list of plant names
  // must not trigger an intercontinental tour during either of these steps.
  if(step!==2||!recording?.cues?.length)return cue(ids,'comparison',start,end);
  const mentions=[];
  for(const id of ids){
    const name=plantFor(plants,id)?.name;if(typeof name!=='string'||!name.trim())continue;
    let at=text.indexOf(name);
    while(at>=0){mentions.push({id,at,end:at+name.length,time:timeAtCharacter(chapter,recording,startOffset+at+name.length)});at=text.indexOf(name,at+name.length);}
  }
  mentions.sort((a,b)=>a.at-b.at||b.end-a.end);
  const transitions=[];
  for(const mention of mentions){
    if(transitions.at(-1)?.id===mention.id)continue;
    transitions.push(mention);
  }
  if(!transitions.length)return cue(ids,'comparison',start,end);
  const groups=[];
  for(const mention of transitions){
    const previous=groups.at(-1);
    if(previous&&mention.time-previous.lastMentionTime<dwell){previous.plantIds=idsInOrder([...previous.plantIds,mention.id]);previous.lastMentionTime=mention.time;}
    else groups.push({plantIds:[mention.id],startTime:mention.time,lastMentionTime:mention.time});
  }
  const raw=[];
  if(groups[0].startTime>start+.005)raw.push({plantIds:ids,startTime:start,endTime:groups[0].startTime});
  groups.forEach((group,index)=>raw.push({plantIds:group.plantIds,startTime:group.startTime,endTime:groups[index+1]?.startTime??end}));
  const shots=[];
  for(const shot of raw){
    const previous=shots.at(-1);
    if(previous&&previous.endTime-previous.startTime<dwell){previous.plantIds=idsInOrder([...previous.plantIds,...shot.plantIds]);previous.endTime=shot.endTime;}
    else shots.push({...shot,plantIds:[...shot.plantIds]});
  }
  // Do not create a final two-second camera move, or a two-second overview
  // between longer observations. Merge it into the preceding shared view.
  if(shots.length>1&&shots.at(-1).endTime-shots.at(-1).startTime<dwell){const tail=shots.pop(),previous=shots.at(-1);previous.plantIds=idsInOrder([...previous.plantIds,...tail.plantIds]);previous.endTime=tail.endTime;}
  const shot=shots.findLast(item=>time+.005>=item.startTime)||shots[0];
  return cue(shot.plantIds,shot.plantIds.length>1?'comparison':'plant',shot.startTime,shot.endTime);
}

export function resolveClassCameraPlan({scene,anchors=[]}={}){
  if(scene?.scope!=='agriculture'||!anchors.length)return null;
  const wanted=idsInOrder(scene.cameraCue?.plantIds||scene.representativeIds||[]);
  const selected=anchors.filter(anchor=>wanted.includes(anchor.cropId));
  const points=selected.length?selected:anchors;
  const focus=classComparisonCameraFocus(points);if(!focus)return null;
  const plantIds=points.map(anchor=>anchor.cropId);
  return {...focus,key:scene.classId+':camera:'+plantIds.join('|'),kind:plantIds.length>1?'comparison':'plant',plantIds,
    label:plantIds.length>1?'同幕比较 '+plantIds.length+' 个地区示例':'停留观察当前地区',
    explanation:scene.cameraCue?.explanation||'保持地理参照，当前植物随旁白突出。',
    timing:'recording-clock-comparison-groups'};
}
