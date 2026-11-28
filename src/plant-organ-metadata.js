// Tags describe constructor-authored mesh roles. No screen position, colour or
// material is used to guess an organ. Missing anatomy intentionally stays absent.
const ALIASES=Object.freeze({rhizome:['stem'],tuber:['stem'],corm:['stem'],'storage-root':['root'],frond:['leaf'],inflorescence:['flower']});
export function tagPlantOrgan(object,key,detail=null){
  if(!object)return object;
  object.userData.plantOrgan=key;
  object.userData.plantOrganAliases=[...(ALIASES[key]||[])];
  if(detail)object.userData.plantOrganDetail=detail;
  return object;
}
export function inheritPlantOrgan(object,parent){
  if(parent?.userData?.plantOrgan)tagPlantOrgan(object,parent.userData.plantOrgan,parent.userData.plantOrganDetail);
  return object;
}
export function getPlantOrganTargets(model,key){
  if(!model||!key)return [];
  const result=[];
  model.traverse(object=>{if(object.isMesh&&(object.userData.plantOrgan===key||object.userData.plantOrganAliases?.includes(key)))result.push(object);});
  return result;
}
export function getPlantOrganCoverage(model){
  const keys=new Set();
  model?.traverse(object=>{if(object.isMesh&&object.userData.plantOrgan){keys.add(object.userData.plantOrgan);for(const alias of object.userData.plantOrganAliases||[])keys.add(alias);}});
  return [...keys].sort();
}
