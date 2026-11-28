import * as THREE from 'three';
import {getPlantOrganTargets,getPlantOrganCoverage} from './plant-miniatures.js';

// A focus is computed from explicitly tagged meshes, never from their height,
// colour or a guessed anatomical coordinate. Materials belong to this instance.
export function createPlantOrganHighlight(model){
  const originals=new Map(),owned=new Set(),meshes=[];
  model.traverse(object=>{
    if(!object.isMesh||object.userData.plantHighlight)return;
    meshes.push(object);originals.set(object,object.material);
    const clone=material=>{const result=material.clone();owned.add(result);return result;};
    object.material=Array.isArray(object.material)?object.material.map(clone):clone(object.material);
  });
  const bounds=new THREE.Box3(),frame=new THREE.Box3Helper(bounds,'#ffe09b');
  frame.name='narrated-plant-organ-focus';frame.userData.plantHighlight=true;frame.renderOrder=90;
  frame.material.depthTest=false;frame.material.depthWrite=false;frame.material.transparent=true;frame.material.opacity=.92;
  frame.visible=false;model.add(frame);
  const inverse=new THREE.Matrix4(),transform=new THREE.Matrix4(),box=new THREE.Box3(),center=new THREE.Vector3();
  let current=null,targets=[],key='',disposed=false;
  function setObservation(observation){
    if(disposed)return;
    const nextKey=observation?.key||JSON.stringify([observation?.kind,observation?.organKey,observation?.factor]);
    if(nextKey===key)return;key=nextKey;current=observation||null;
    targets=current?.organKey?getPlantOrganTargets(model,current.organKey):[];
    const selected=new Set(targets),focusing=selected.size>0;
    for(const object of meshes){
      const original=originals.get(object),before=Array.isArray(original)?original:[original],after=Array.isArray(object.material)?object.material:[object.material];
      after.forEach((material,index)=>{
        const source=before[index]||before[0];
        if(source.color)material.color.copy(source.color);
        if(source.emissive&&material.emissive)material.emissive.copy(source.emissive);
        if('emissiveIntensity' in source)material.emissiveIntensity=source.emissiveIntensity;
        material.opacity=source.opacity;
        if(focusing&&!selected.has(object)){
          material.color?.lerp(new THREE.Color('#4e6365'),.56);
          material.opacity=source.opacity*.62;material.transparent=true;
        }else{
          material.transparent=source.transparent;
          if(focusing&&material.emissive){material.emissive.set('#ddae49');material.emissiveIntensity=.48;}
        }
      });
    }
    bounds.makeEmpty();model.updateWorldMatrix(true,true);inverse.copy(model.matrixWorld).invert();
    for(const object of targets){
      if(!object.geometry.boundingBox)object.geometry.computeBoundingBox();
      if(!object.geometry.boundingBox)continue;
      transform.multiplyMatrices(inverse,object.matrixWorld);box.copy(object.geometry.boundingBox).applyMatrix4(transform);bounds.union(box);
    }
    if(!bounds.isEmpty()){bounds.expandByScalar(.025);bounds.getCenter(center);frame.visible=true;}
    else{center.set(0,.5,0);frame.visible=false;}
    model.userData.plantObservation={kind:current?.kind||'overview',organ:current?.organKey||null,targeted:focusing,targetCount:targets.length};
  }
  function setPlayback(clock={}){
    if(disposed||!current?.action||!targets.length)return;
    const start=clock.sceneStartTime||0,end=clock.sceneEndTime||start+1;
    const progress=Number.isFinite(clock.characterOffset)?Math.max(0,Math.min(1,(clock.characterOffset-current.anchorOffset)/Math.max(1,current.clauseEnd-current.anchorOffset))):Math.max(0,Math.min(1,((clock.currentTime||0)-start)/Math.max(.05,end-start)));
    for(const object of targets){const materials=Array.isArray(object.material)?object.material:[object.material],original=originals.get(object),sources=Array.isArray(original)?original:[original];for(const [index,material]of materials.entries()){
      if(current.action==='leaf-shed'){material.transparent=true;material.opacity=(sources[index]?.opacity??1)*(1-.76*progress);if(material.color&&sources[index]?.color)material.color.copy(sources[index].color).lerp(new THREE.Color('#bd9c5d'),progress*.6);}
      else if(current.action==='water-storage'||current.action==='water-uptake'){if(material.emissive){material.emissive.set('#439bb5');material.emissiveIntensity=.5+.12*Math.sin((clock.currentTime||0)*2.2);}}
    }}
  }
  return {setObservation,setPlayback,getFocusPoint:()=>center.clone(),getState:()=>({kind:current?.kind||'overview',organKey:current?.organKey||null,action:current?.action||null,targeted:targets.length>0,targetCount:targets.length,rootSchematicNote:current?.organKey==='root'?model.userData.rootSchematicNote||null:null,availableOrgans:getPlantOrganCoverage(model),bounds:bounds.isEmpty()?null:{min:bounds.min.toArray(),max:bounds.max.toArray()}}),
    destroy(){if(disposed)return;disposed=true;frame.removeFromParent();frame.geometry.dispose();frame.material.dispose();for(const [object,material]of originals)object.material=material;for(const material of owned)material.dispose();originals.clear();owned.clear();}
  };
}
