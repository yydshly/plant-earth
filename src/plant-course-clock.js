import {captionAtTime,timeAtCharacter} from './narration-clock.js';

const clamp=(value,min,max)=>Math.max(min,Math.min(max,Number.isFinite(value)?value:min));

// The player supplies the same provider-cue character estimate used by its
// caption. This view only makes that position local to the current recorded
// beat; it does not invent new speech or claim word-level forced alignment.
export function plantCourseObservation(position,recording,{plantId=null}={}){
  const chapter=position?.chapter,step=position?.step,beat=chapter?.beats?.[step];
  if(!beat||!Number.isFinite(position.characterOffset))return null;
  const text=String(beat.text||''),textStartOffset=chapter.beats.slice(0,step).reduce((n,part)=>n+part.text.length,0);
  const endOffset=textStartOffset+text.length,currentTime=Math.max(0,Number(position.currentTime)||0);
  return {
    chapterId:chapter.id,step,text,textStartOffset,
    characterOffset:clamp(position.characterOffset-textStartOffset,0,text.length),
    plantId,playing:position.playing===true,currentTime,
    sceneStartTime:timeAtCharacter(chapter,recording,textStartOffset),
    sceneEndTime:step<chapter.beats.length-1?timeAtCharacter(chapter,recording,endOffset):Number(recording?.duration)||currentTime,
    caption:captionAtTime(chapter,recording,currentTime,{startOffset:textStartOffset,endOffset}),
    positionKey:chapter.id+':'+step+':'+position.characterOffset,
    timing:'provider-cues-with-proportional-character-estimate'
  };
}
