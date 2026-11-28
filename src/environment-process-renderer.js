import * as THREE from 'three';
import {resolveEnvironmentProcess} from './environment-process-model.js';

const Y=new THREE.Vector3(0,1,0);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const wrap=n=>((n%1)+1)%1;
const v=point=>new THREE.Vector3(...point);

// One retained teaching section. Its position/scale belongs to the host globe;
// its motion belongs exclusively to the current recording time. This is not a
// sampled landscape, a forecast or a reconstruction of underground roots.
export function createEnvironmentProcessRenderer({parent,parentBillboard}={}){
  const host=parent||parentBillboard;
  const group=new THREE.Group();group.name='environment-process-section';group.visible=false;
  host?.add(group);
  const geometries=new Set(),materials=new Set();
  const geometry=g=>(geometries.add(g),g);
  const material=(color,opacity=1)=>{
    const m=new THREE.MeshBasicMaterial({color,opacity,transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide});
    materials.add(m);return m;
  };
  const layers=Object.fromEntries(['sea','land','mountain','air','vapour','cloud','rain','soil','roots','runoff','descent'].map(name=>{
    const layer=new THREE.Group();layer.name='process-'+name;layer.visible=false;group.add(layer);return [name,layer];
  }));
  const mesh=(g,m,position=[0,0,0],scale=[1,1,1],container=group)=>{
    const object=new THREE.Mesh(geometry(g),m);object.position.set(...position);object.scale.set(...scale);object.renderOrder=26;container.add(object);return object;
  };
  const ballGeometry=geometry(new THREE.SphereGeometry(1,12,8));
  const sphere=(position,scale,m,container)=>{
    const object=new THREE.Mesh(ballGeometry,m);object.position.set(...position);object.scale.set(...scale);object.renderOrder=29;container.add(object);return object;
  };
  const segment=(a,b,color,radius=.009,container=group)=>{
    const start=v(a),delta=v(b).sub(start),length=delta.length();
    const object=mesh(new THREE.CylinderGeometry(radius,radius,length,7),material(color),start.addScaledVector(delta,.5).toArray(),[1,1,1],container);
    object.quaternion.setFromUnitVectors(Y,delta.divideScalar(length));return object;
  };
  const profile=(points,color,sideColor,container,name)=>{
    const shape=new THREE.Shape();points.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));shape.closePath();
    const object=mesh(new THREE.ExtrudeGeometry(shape,{depth:.11,steps:1,bevelEnabled:true,bevelSegments:1,bevelSize:.012,bevelThickness:.008}),[material(color),material(sideColor)],[0,0,-.08],[1,1,1],container);
    object.name=name;return object;
  };
  profile([[-.92,-.11],[-.34,-.11],[-.34,.015],[-.92,.015]],'#367d9c','#245773',layers.sea,'process-sea-reservoir');
  for(let row=0;row<3;row++){
    const points=Array.from({length:30},(_,i)=>new THREE.Vector3(-.90+i*.55/29,.012+row*.025+Math.sin(i*.67)*.006,.06));
    const m=new THREE.LineBasicMaterial({color:'#b4dfe7',opacity:.8,transparent:true,depthTest:false,depthWrite:false});materials.add(m);
    const line=new THREE.Line(geometry(new THREE.BufferGeometry().setFromPoints(points)),m);line.renderOrder=28;layers.sea.add(line);
  }
  profile([[-.34,-.12],[.92,-.12],[.92,.015],[-.34,.015]],'#7b9b70','#4e6857',layers.land,'process-land-section');
  profile([[-.26,0],[.22,.66],[.22,0]],'#8c9d94','#516d67',layers.mountain,'process-windward-slope');
  profile([[.22,0],[.22,.66],[.52,.34],[.88,.01]],'#9eaaa1','#697b71',layers.mountain,'process-leeward-slope');
  segment([-.26,.015,.08],[.22,.66,.08],'#cdd8b8',.008,layers.mountain);
  segment([.22,.66,.08],[.52,.34,.08],'#e4d3ae',.008,layers.mountain);
  segment([.52,.34,.08],[.88,.015,.08],'#e4d3ae',.008,layers.mountain);

  // Root-zone cutaway: soil pores and roots remain visibly distinct. The leaf
  // shape is a generic physiological diagram, never a species identification.
  profile([[-.12,-.48],[.83,-.48],[.83,0],[-.12,0]],'#806b53','#5e5042',layers.soil,'process-soil-cutaway');
  const soilGrains=[];
  const grainMaterial=material('#aa9270',.75);
  const poreMaterial=material('#3d4a49',.9);
  const waterMaterial=material('#81d6ec',.92);
  const soilWater=[];
  for(let i=0;i<15;i++){
    const x=-.06+(i%5)*.17,y=-.075-Math.floor(i/5)*.135;
    soilGrains.push(sphere([x,y,.075],[.032,.023,.014],grainMaterial,layers.soil));
    sphere([x+.07,y-.045,.078],[.023,.019,.012],poreMaterial,layers.soil);
    soilWater.push(sphere([x+.07,y-.045,.095],[.018,.015,.012],waterMaterial,layers.soil));
  }
  const leafMaterial=material('#88ae78');
  const stem=segment([.32,-.055,.13],[.32,.38,.13],'#a0bc83',.019,layers.roots);
  const rootLines=[];
  for(const [endX,endY]of [[-.02,-.33],[.11,-.42],[.29,-.43],[.49,-.40],[.72,-.31]]){
    rootLines.push(segment([.32,-.035,.13],[endX,endY,.13],'#edcc9d',.012,layers.roots));
    const midX=.32+(endX-.32)*.65,midY=-.035+(endY+.035)*.65;
    segment([midX,midY,.13],[endX+(endX<.32?-.06:.06),midY-.055,.13],'#d4b88f',.006,layers.roots);
  }
  const leafLeft=sphere([.20,.28,.14],[.14,.055,.038],leafMaterial,layers.roots);leafLeft.rotation.z=-.55;
  const leafRight=sphere([.44,.36,.14],[.145,.056,.038],leafMaterial,layers.roots);leafRight.rotation.z=.5;
  const leafTop=sphere([.32,.45,.14],[.055,.115,.038],leafMaterial,layers.roots);
  const rootHalo=new THREE.LineLoop(geometry(new THREE.BufferGeometry().setFromPoints(Array.from({length:64},(_,i)=>new THREE.Vector3(.32+Math.cos(i*Math.PI/32)*.40,-.23+Math.sin(i*Math.PI/32)*.20,.18)))),new THREE.LineBasicMaterial({color:'#f0d493',transparent:true,opacity:.8,depthTest:false,depthWrite:false}));
  materials.add(rootHalo.material);rootHalo.renderOrder=32;layers.roots.add(rootHalo);
  const floodedWater=mesh(new THREE.BoxGeometry(.94,.40,.025),material('#479eb5',.34),[.355,-.235,.10],[1,1,1],layers.soil);
  const poolSurface=segment([-.10,.075,.15],[.81,.075,.15],'#b2e5ee',.011,layers.soil);poolSurface.visible=false;
  const irrigationPipe=segment([.85,.33,.12],[.64,.33,.12],'#adb7b1',.026,layers.land);
  const irrigationElbow=segment([.64,.33,.12],[.64,.18,.12],'#adb7b1',.026,layers.land);
  irrigationPipe.visible=irrigationElbow.visible=false;

  // White forms are visible condensed droplets. Vapour tracking uses separate
  // small ring symbols below and never masquerades as a permanent cloud.
  const cloudParts=[];
  const cloudMaterial=material('#e6f0f2',.96);
  for(const [x,y,s]of [[-.13,.78,.14],[.02,.83,.18],[.18,.79,.14],[.04,.72,.17]])cloudParts.push(sphere([x,y,.10],[s,s*.60,s*.48],cloudMaterial,layers.cloud));
  const cloudDrops=[];
  for(let i=0;i<5;i++)cloudDrops.push(sphere([-.08+i*.055,.76+(i%2)*.025,.21],[.012,.012,.012],waterMaterial,layers.cloud));
  const airMaterial=material('#8fcfe1',.16);
  const coolAirColor=new THREE.Color('#78c9e6'),coolAirOutline=new THREE.Color('#85cee6');
  const airParcel=sphere([-.50,.28,.12],[.12,.08,.06],airMaterial,layers.air);
  const airOutlineMaterial=new THREE.LineBasicMaterial({color:'#acd7df',transparent:true,opacity:.75,depthTest:false,depthWrite:false});materials.add(airOutlineMaterial);
  const airOutline=new THREE.LineLoop(geometry(new THREE.BufferGeometry().setFromPoints(Array.from({length:48},(_,i)=>new THREE.Vector3(Math.cos(i*Math.PI/24)*.13,Math.sin(i*Math.PI/24)*.083,0)))),airOutlineMaterial);airOutline.renderOrder=31;layers.air.add(airOutline);
  const vapourSymbolMaterial=new THREE.MeshBasicMaterial({color:'#a6dce6',transparent:true,opacity:.85,depthTest:false,depthWrite:false});materials.add(vapourSymbolMaterial);
  const vapourSymbols=Array.from({length:6},()=>mesh(new THREE.TorusGeometry(.018,.005,5,12),vapourSymbolMaterial,[0,0,.16],[1,1,1],layers.vapour));
  const fallingDrops=Array.from({length:7},()=>sphere([0,0,.18],[.013,.032,.013],waterMaterial,layers.rain));
  const dryCracks=[];
  for(const [a,b]of [[[-.04,-.005,.10],[.10,-.025,.10]],[[.10,-.025,.10],[.26,-.005,.10]],[[.10,-.025,.10],[.18,-.07,.10]],[[.42,-.005,.10],[.64,-.025,.10]],[[.64,-.025,.10],[.73,-.005,.10]]])dryCracks.push(segment(a,b,'#c4ab80',.008,layers.land));

  const ROUTES={
    transport:[[-.82,.28,.16],[-.48,.31,.16],[-.10,.34,.16],[.37,.35,.16],[.76,.34,.16]],
    evaporation:[[-.66,.04,.16],[-.65,.22,.16],[-.58,.42,.16],[-.55,.57,.16]],
    transpiration:[[.32,.40,.18],[.33,.57,.18],[.37,.70,.18],[.40,.83,.18]],
    uplift:[[-.78,.25,.17],[-.38,.29,.17],[-.19,.43,.17],[-.04,.66,.17],[.07,.79,.17]],
    descent:[[.27,.77,.17],[.45,.59,.17],[.62,.36,.17],[.84,.22,.17]],
    rain:[[.05,.68,.18],[.04,.44,.18],[.03,.20,.18],[.03,.04,.18]],
    infiltration:[[.60,.10,.18],[.60,-.10,.18],[.55,-.24,.18],[.46,-.33,.18]],
    uptake:[[-.02,-.28,.18],[.13,-.27,.18],[.26,-.12,.18],[.32,.03,.18],[.32,.32,.18]],
    runoff:[[.31,.18,.17],[.12,.08,.17],[-.09,.025,.17],[-.35,-.025,.17],[-.62,-.05,.17]],
    irrigation:[[.64,.18,.18],[.64,.07,.18],[.60,-.07,.18],[.54,-.22,.18]]
  };
  const curves=Object.fromEntries(Object.entries(ROUTES).map(([name,points])=>[name,new THREE.CatmullRomCurve3(points.map(v))]));
  const routeObjects={};
  for(const [name,curve]of Object.entries(curves)){
    const color=name==='descent'?'#edc394':name==='transport'||name==='uplift'?'#b2e3eb':'#8ed9ee';
    const pathGroup=new THREE.Group();pathGroup.name='process-path-'+name;group.add(pathGroup);
    const routeMaterial=material(color,.85),path=mesh(new THREE.TubeGeometry(curve,36,.009,6,false),routeMaterial,[0,0,0],[1,1,1],pathGroup);
    const head=mesh(new THREE.ConeGeometry(.027,.072,9),routeMaterial,curve.getPoint(1).toArray(),[1,1,1],pathGroup);
    head.quaternion.setFromUnitVectors(Y,curve.getTangent(1).normalize());
    const particles=Array.from({length:name==='transport'||name==='uplift'?6:4},()=>sphere([0,0,0],name==='evaporation'||name==='transpiration'?[.012,.012,.012]:[.017,.024,.016],material(color,.95),pathGroup));
    routeObjects[name]={group:pathGroup,path,head,material:routeMaterial,particles,curve};
  }
  const focusMaterial=material('#ffe4a8',.92);
  const focusHalo=mesh(new THREE.TorusGeometry(.095,.007,6,40),focusMaterial,[0,0,.24],[1,1,1]);focusHalo.name='process-current-focus';focusHalo.renderOrder=36;
  let current=null,clock={},model=null,destroyed=false,movingSamples=[];
  const focusLabels={sea:'海洋水源',transport:'空气向箭头方向流动',wind:'风输送水汽',vapour:'水汽路径 · 符号示意',evaporation:'蒸发进入空气',transpiration:'叶片蒸腾',uplift:'湿空气沿迎风坡上升',cooling:'上升、膨胀与冷却',condensation:'满足条件后凝结',cloud:'可见云滴',growth:'云滴继续长大',rain:'降水向地面落下',rainfall:'云滴长大后可能降水',descent:'背风侧下降、增温',runoff:'一部分水沿地表流走',return:'地表与地下回流',infiltration:'水进入土壤孔隙',uptake:'根从可用水中吸收',roots:'根区供水',root:'根区供水',drought:'水少，根区供水受限',waterlogging:'积水可能限制根区氧气',oxygen:'水多不等于根区条件合适',irrigation:'人为补充供水',habitat:'还要区分水深、盐度和底质',conditions:'水汽来源与上升冷却'};

  function update(nextClock={}){
    if(destroyed||!current)return false;
    clock={...clock,...nextClock};model=resolveEnvironmentProcess(current,clock);
    if(!model){clear();return false;}
    if(host&&group.parent!==host)host.add(group);
    group.visible=true;
    const flags=model.layers||{};
    for(const [name,layer]of Object.entries(layers))layer.visible=!!flags[name];
    const focus=model.focusKey||model.phase;
    const pulse=Number.isFinite(model.pulse)?model.pulse:1;
    const progress=clamp(Number(model.progress)||0,0,1),flow=wrap(Number(model.flow)||0);
    const cloudAmount=clamp(Number(model.cloudAmount)||0,0,1);
    layers.cloud.scale.setScalar(.35+.65*cloudAmount);
    layers.cloud.position.set(.02*(1-layers.cloud.scale.x),.80*(1-layers.cloud.scale.y),0);
    cloudMaterial.opacity=.20+.76*cloudAmount;
    const growth=Number.isFinite(model.dropletGrowth)?clamp(model.dropletGrowth,0,1):model.phase==='cloud-growth'?progress:0;
    cloudDrops.forEach((drop,i)=>{drop.visible=model.phase==='cloud-growth'||model.phase==='condensation';drop.scale.setScalar((.009+growth*.019)*(1+i*.04));});
    const availability=clamp(Number(model.waterAvailability)||0,0,1);
    focusHalo.position.copy(v(model.focusPoint||[.05,.35,.18]));focusHalo.position.z=Math.max(.24,focusHalo.position.z);
    focusHalo.scale.setScalar(.92+.12*pulse);focusMaterial.opacity=.65+.25*pulse;
    soilWater.forEach((drop,i)=>{drop.visible=i/soilWater.length<availability;drop.scale.set(.018,.015,.012);});
    floodedWater.visible=model.phase==='waterlogging';
    irrigationPipe.visible=irrigationElbow.visible=model.phase==='irrigation';
    dryCracks.forEach(line=>line.visible=model.phase==='drought'||model.phase==='root-drying');
    rootHalo.visible=flags.roots&&['roots','root','uptake','infiltration','drought','waterlogging','oxygen','conditions'].includes(focus);
    rootHalo.material.opacity=.48+.34*pulse;
    rootLines.forEach(line=>{line.material.opacity=model.phase==='waterlogging'?.50:.96;});
    leafMaterial.opacity=model.phase==='drought'?.57:.96;
    const parcelRoute=curves[model.activePath==='descent'?'descent':model.activePath==='uplift'?'uplift':'transport'];
    const parcel=parcelRoute.getPoint(model.activePath==='transport'&&model.windDirection===-1?1-flow:flow);airParcel.position.copy(parcel);airOutline.position.copy(parcel);airOutline.position.z+=.025;
    const expanded=Number.isFinite(model.airExpansion)?model.airExpansion:model.phase==='cooling'||model.phase==='uplift'?1+flow*.26:1;
    airParcel.scale.set(.12*expanded,.08*expanded,.06);airOutline.scale.setScalar(expanded);
    const cooling=clamp(Number(model.airCooling)||0,0,1);
    airMaterial.color.set('#d4dcbf').lerp(coolAirColor,cooling);
    airOutlineMaterial.color.set('#c8d7c9').lerp(coolAirOutline,cooling);
    const reverse=model.windDirection===-1;
    movingSamples=[];
    for(const [name,route]of Object.entries(routeObjects)){
      const active=model.activePath===name;
      const context=(name==='transport'&&flags.air)||(name==='uplift'&&flags.mountain&&flags.air)||(name==='descent'&&flags.descent)||(name==='uptake'&&flags.roots&&Number(model.rootSupply)>0)||(name==='infiltration'&&flags.soil&&model.phase==='return');
      route.group.visible=active||context;
      route.material.opacity=active?.95:.18;
      const direction=name==='transport'&&reverse?-1:1;
      const headT=direction===1?1:0;route.head.position.copy(route.curve.getPoint(headT));route.head.quaternion.setFromUnitVectors(Y,route.curve.getTangent(headT).multiplyScalar(direction).normalize());
      route.particles.forEach((particle,i)=>{
        const pathFlow=wrap(flow+i/route.particles.length);
        const t=direction===1?pathFlow:1-pathFlow;
        const supply=name==='uptake'?clamp(Number(model.rootSupply)||0,0,1):name==='rain'?clamp(Number(model.rainAmount)||0,0,1):1;
        // Gas transport is tracked by hollow rings, while filled particles
        // below ground or falling from clouds denote liquid-water paths.
        particle.visible=active&&!['transport','evaporation','transpiration','uplift','descent'].includes(name)&&i/route.particles.length<supply;
        particle.material.opacity=name==='uptake'?.25+.70*supply:.95;
        particle.position.copy(route.curve.getPoint(t));
        if(particle.visible)movingSamples.push({path:name,index:i,position:particle.position.toArray()});
      });
    }
    vapourSymbols.forEach((symbol,i)=>{
      const path=['transpiration','transport','uplift','descent'].includes(model.activePath)?model.activePath:'evaporation';
      const curve=curves[path],t=wrap(flow+i/vapourSymbols.length);
      symbol.position.copy(curve.getPoint(path==='transport'&&reverse?1-t:t));symbol.position.z=.20;
      symbol.scale.setScalar(.75+(i%2)*.15);
      if(layers.vapour.visible)movingSamples.push({path:'vapour-'+path,index:i,position:symbol.position.toArray()});
    });
    if(layers.air.visible)movingSamples.push({path:'air-'+(model.activePath||'transport'),index:0,position:airParcel.position.toArray()});
    fallingDrops.forEach((drop,i)=>{
      const t=wrap(flow+i/fallingDrops.length);
      drop.position.set(-.11+(i%4)*.082,.67-t*.62,.21);
      drop.visible=Number(model.rainAmount)>0&&i/fallingDrops.length<Number(model.rainAmount);
    });
    // Aquatic habitat comparisons do not use a generic land-plant uptake flux.
    poolSurface.visible=model.phase==='shallow-water';
    if(model.phase==='shallow-water'||model.phase==='habitat'){
      layers.mountain.visible=false;layers.roots.visible=false;layers.cloud.visible=false;layers.rain.visible=false;
      floodedWater.visible=model.phase==='shallow-water';
      if(floodedWater.visible){floodedWater.position.y=.035;floodedWater.scale.y=.28;floodedWater.material.opacity=.45;}
    }else{floodedWater.position.y=-.235;floodedWater.scale.y=1;floodedWater.material.opacity=.34;}
    return true;
  }

  function getFocusPoint(){return v(model?.focusPoint||[.05,.35,.18]);}
  function getLabels(){
    if(!model)return [];
    const key=model.focusKey||model.phase;
    const phaseText={seasonal:model.windDirection===-1?'风向改变：向海一侧':'风向改变：向陆一侧','rising-air':'含水汽的空气上升','cloud-growth':'云滴长大 · 放大示意','root-conditions':'根区：水、空气与土壤','root-drying':'浅层根区逐渐失水','shallow-water':'浅淡水与泥质根区'};
    const label=phaseText[model.phase]||focusLabels[key]||focusLabels[model.phase]||model.title;
    const result=[{label,title:label,position:getFocusPoint(),space:'miniature',role:'focus',active:true}];
    const context=(text,position)=>result.push({label:text,title:text,position:v(position),space:'miniature',role:'context',active:false});
    if(model.phase==='shallow-water'){
      context('浅淡水水面',[.66,.075,.18]);
      context('泥质根区',[.65,-.20,.18]);
    }else if(model.phase==='habitat'){
      // This comparison names water properties, not an invisible uptake flux.
    }else if(model.kind==='terrain'){
      if(!['uplift','cooling','condensation','cloud-growth','rainfall'].includes(model.phase))context('迎风侧',[-.20,.12,.16]);
      if(model.phase!=='descent')context('背风侧',[.68,.12,.16]);
    }else if(model.phase==='waterlogging')context('孔隙空气减少',[.68,-.16,.18]);
    else if(layers.roots.visible){
      if(!['uptake','root','roots'].includes(key))context('根系从可用水中吸收',[.34,-.39,.18]);
      if(model.phase!=='waterlogging')context('土壤孔隙中的水',[.68,-.16,.18]);
    }else if(layers.vapour.visible){
      context('水汽本身看不见',[-.63,.12,.18]);
    }else if(layers.sea.visible&&model.activePath==='transport')context('海洋水汽来源',[-.67,-.025,.14]);
    return result.slice(0,3);
  }
  function setScene(scene,nextClock={}){
    if(destroyed)return false;
    current=scene||null;clock={...nextClock};
    if(!current){clear();return false;}
    return update();
  }
  function clear(){current=null;model=null;clock={};movingSamples=[];group.visible=false;for(const layer of Object.values(layers))layer.visible=false;}
  function dispose(){if(destroyed)return;clear();destroyed=true;group.removeFromParent();for(const g of geometries)g.dispose();for(const m of materials)m.dispose();geometries.clear();materials.clear();}
  return {group,setScene,update,clear,dispose,destroy:dispose,getLabels,getFocusPoint,getBounds:()=>({left:-.94,right:.94,bottom:-.50,top:.98,width:1.88,height:1.48}),getState:()=>({enabled:!!model&&!destroyed,kind:model?.kind||null,phase:model?.phase||null,focusKey:model?.focusKey||null,currentTime:Number(clock.currentTime)||0,progress:model?.progress??0,flow:model?.flow??0,activePath:model?.activePath??null,windDirection:model?.windDirection??null,cloudAmount:model?.cloudAmount??0,rainAmount:model?.rainAmount??0,waterAvailability:model?.waterAvailability??null,rootSupply:model?.rootSupply??null,rootOxygen:model?.rootOxygen??null,visibleLayers:Object.entries(layers).filter(([,layer])=>layer.visible).map(([name])=>name),movingSamples:movingSamples.map(sample=>({...sample,position:[...sample.position]})),labels:getLabels().map(({label,role,position})=>({label,role,position:position.toArray()}))})};
}
