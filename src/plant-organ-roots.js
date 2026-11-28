import * as THREE from 'three';
import {tagPlantOrgan,getPlantOrganTargets} from './plant-organ-metadata.js';

// Opt-in only. These roots supply a plainly labelled functional illustration
// for root discussion in the preserved courses; they do not recover species
// architecture from above-ground appearance. Existing authored roots win.
const ROOT_MENTION_IDS=new Set(['maize','sunflower','chickpea','cocoa','eggplant','cucumber','melon','cabbage','carrot','garlic','lettuce','pea','sesame','mango','pineapple','avocado','blackpepper','vanilla','silverbirch','redmangrove','bamboo','pricklypear','agave','aloe','lotus','duckweed','lavender','rosemary','orchid','scotspine','norwayspruce','cycad','welwitschia','treefern','birdsnestfern','maidenhair','waterchestnut','mungbean','adzuki','pigeonpea','commonbean','lupin','taro','yam','yacon','okra','broccoli','cauliflower','beetroot','radish','almond','walnut','cashew','pistachio','hazelnut','chestnut','pear','peach','plum','cherry','apricot','strawberry','blueberry','raspberry','papaya','sisal','alfalfa','themeda','wangtianshu','arcticwillow','camphor','rice','wheat','barley','oats','rye','sorghum','foxtail','pearl','soybean','amaranth']);
const geometry=new THREE.CylinderGeometry(1,1,1,6);
const material=new THREE.MeshStandardMaterial({color:'#d8bd91',roughness:.95});
const up=new THREE.Vector3(0,1,0);
function segment(parent,a,b,radius){
  const start=new THREE.Vector3(...a),delta=new THREE.Vector3(...b).sub(start),length=delta.length();
  const mesh=tagPlantOrgan(new THREE.Mesh(geometry,material),'root','补充根系功能示意');
  mesh.position.copy(start).addScaledVector(delta,.5);mesh.scale.set(radius,length,radius);
  mesh.quaternion.setFromUnitVectors(up,delta.normalize());parent.add(mesh);
}
export function supplementTeachingRoots(model,id){
  if(!ROOT_MENTION_IDS.has(id)||getPlantOrganTargets(model,'root').length)return false;
  const group=new THREE.Group();group.name='teaching-root-supplement-'+id;tagPlantOrgan(group,'root');
  const epiphyte=id==='orchid',start=[0,epiphyte?.12:.025,.035];
  const ends=[[-.20,-.17,.02],[-.10,-.22,.035],[.015,-.25,.025],[.13,-.21,.01],[.21,-.15,.015]];
  for(const [index,end]of ends.entries()){
    const middle=[end[0]*.44,epiphyte?-.015:-.075,end[2]];
    segment(group,start,middle,.005);segment(group,middle,end,.004);
    if(!epiphyte)segment(group,middle,[end[0]+(index<2?-.055:.055),end[1]*.76,.035],.0025);
  }
  model.add(group);model.userData.teachingRoots=true;
  model.userData.rootSchematicNote=epiphyte?'附生根暴露在空气中的简化功能示意，未复原本种根型与尺度':'根系为简化功能示意，未复原本种根型与尺度';
  return true;
}
