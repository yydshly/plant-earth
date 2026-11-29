import {FOUNDATION_STEPS} from './foundation-content.js';
import {FOUNDATION_PROGRESS_VERSION} from './foundation-progress.js';

// Reuse the recorded observation-method introduction as an explicit lesson,
// rather than relying on whichever recording a previous page left loaded.
export const ENVIRONMENT_BRIDGE_NARRATION=Object.freeze({chapterId:'learn-global',region:'环境观察方法',lon:35,lat:12,beatIndex:null});

export function foundationTopicLink(id,steps=FOUNDATION_STEPS){
  const index=steps.findIndex(step=>step.id===id);
  if(index<0)return null;
  const step=steps[index];
  return {title:step.title,label:`基础 ${index+1} / ${steps.length}`,location:{foundationStepId:step.id,foundationIndex:index,foundationVersion:FOUNDATION_PROGRESS_VERSION}};
}
