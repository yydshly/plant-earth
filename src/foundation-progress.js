export const FOUNDATION_PROGRESS_VERSION=2;

// Version 1 stored only a numeric cursor in this seven-lesson order.
// Resolve that cursor once at the storage boundary, then persist a stable ID.
const LEGACY_FOUNDATION_IDS=Object.freeze([
  'landsea','equator','sunlight','water-cycle','forest','rainforest','check-pattern'
]);

export function normalizeFoundationLocation(location={},steps=[],{legacy=false}={}){
  const input=location&&typeof location==='object'&&!Array.isArray(location)?location:{};
  const savedId=input.foundationStepId;
  let index=steps.findIndex(step=>step.id===savedId);
  if(index<0){
    const savedIndex=input.foundationIndex;
    const validIndex=Number.isInteger(savedIndex)&&savedIndex>=0;
    if(legacy&&input.foundationVersion!==FOUNDATION_PROGRESS_VERSION&&validIndex){
      const legacyId=LEGACY_FOUNDATION_IDS[savedIndex];
      index=legacyId?steps.findIndex(step=>step.id===legacyId):-1;
    }else index=validIndex&&savedIndex<steps.length?savedIndex:-1;
  }
  if(index<0)index=0;
  const output={...input,foundationIndex:index,foundationStepId:steps[index]?.id||null,foundationVersion:FOUNDATION_PROGRESS_VERSION};
  if(typeof output.label==='string'){
    output.label=output.label.replace(/^基础\s+\d+\s*\/\s*\d+/,`基础 ${index+1} / ${steps.length}`);
  }
  return output;
}

export function restoreFoundationLocation(route={},legacyFoundation={},steps=[]){
  const hasRoute=route.foundationStepId!==undefined||route.foundationIndex!==undefined;
  const source=hasRoute?route:{
    foundationIndex:legacyFoundation.index,
    foundationStepId:legacyFoundation.stepId,
    foundationVersion:legacyFoundation.version
  };
  const version=hasRoute?route.version:legacyFoundation.version;
  return normalizeFoundationLocation(source,steps,{legacy:version!==FOUNDATION_PROGRESS_VERSION});
}
