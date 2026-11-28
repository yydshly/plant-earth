import * as THREE from 'three';
import {resolveRegionalGlobeCuePosition,resolveRegionalGlobeCues} from './regional-globe-cue-model.js';
import {layoutGeographyLabels} from './geography-label-layout.js';
export {resolveRegionalGlobeCuePosition,resolveRegionalGlobeCues};
const NS='http://www.w3.org/2000/svg',Y=new THREE.Vector3(0,1,0);
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
const svg=(tag,attrs={})=>{const e=document.createElementNS(NS,tag);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,String(v));return e;};
const rect=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height});
const overlap=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;

/** A source-labelled teaching symbol attached to the exact evidence location.
 * It has no player/timer and cannot invent weather or plant occurrences. */
export function createRegionalGlobeCues({globe,camera,globeRoot,vector,requestDraw,onDetails}={}){
  const root=new THREE.Group();root.name='regional-evidence-globe-cues';root.visible=false;globe.add(root);
  const layer=el('section',null,'regional-globe-cues');layer.hidden=true;layer.setAttribute('aria-label','当前地区的气候、土壤与水源证据');globeRoot.append(layer);
  const leaders=svg('svg',{class:'regional-globe-cue-leaders','aria-hidden':'true'});leaders.hidden=true;leaders.style.display='none';globeRoot.append(leaders);
  const materials=new Set(),geometries=new Set();let model=null,fullMap=false,key='',entries=[],destroyed=false;
  const origin=new THREE.Vector3(),cameraPosition=new THREE.Vector3(),inverse=new THREE.Quaternion();
  const own=g=>{geometries.add(g);return g;};
  function mat(color,opacity=1){const m=new THREE.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthTest:false,depthWrite:false,side:THREE.DoubleSide});materials.add(m);return m;}
  function mesh(parent,g,color,at=[0,0,0],scale=[1,1,1],opacity=1){const m=new THREE.Mesh(own(g),mat(color,opacity));m.position.set(...at);m.scale.set(...scale);m.renderOrder=35;parent.add(m);return m;}
  const ball=(p,at,scale,color)=>mesh(p,new THREE.SphereGeometry(1,12,8),color,at,scale);
  function line(parent,a,b,color,radius=.012){const p=new THREE.Vector3(...a),delta=new THREE.Vector3(...b).sub(p),length=delta.length();if(!length)return;const tube=mesh(parent,new THREE.CylinderGeometry(radius,radius,length,7),color,p.addScaledVector(delta,.5).toArray());tube.quaternion.setFromUnitVectors(Y,delta.divideScalar(length));return tube;}
  function arrow(parent,a,b,color){line(parent,a,b,color,.014);const delta=new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize(),head=mesh(parent,new THREE.ConeGeometry(.04,.09,8),color,b);head.quaternion.setFromUnitVectors(Y,delta);}
  function buildSymbol(group){
    const parts={},part=name=>{const child=new THREE.Group();child.name='regional-cue-'+name;group.add(child);parts[name]=child;return child;};
    const location=part('location');for(const [a,b]of [[[-.25,.3,0],[.25,.3,0]],[[0,.05,0],[0,.55,0]]])line(location,a,b,'#e7d5a0',.012);
    if(model.kind==='climate'){
      const temperature=part('temperature');line(temperature,[0,.17,0],[0,.70,0],'#9acddd',.045);ball(temperature,[0,.12,.02],[.12,.12,.05],'#e4c779');for(const y of [.3,.45,.6])line(temperature,[.10,y,0],[.19,y,0],'#e1d4b3',.008);
      const rainfall=part('rainfall'),series=model.observation?.series||[],maximum=Math.max(.001,...series.map(row=>Number(row.precipMmDay)||0));parts.rainBars=[];
      line(rainfall,[-.48,.05,0],[.48,.05,0],'#b6c6bb',.008);
      for(const row of series){if(!Number.isFinite(row.precipMmDay))continue;const h=.58*row.precipMmDay/maximum,bar=mesh(rainfall,new THREE.BoxGeometry(.052,Math.max(.008,h),.04),'#90cce0',[-.44+(row.month-1)*.08,.055+h/2,.025]);parts.rainBars.push({month:row.month,bar});}
    }
    if(model.kind==='soil'){
      const ph=part('ph');line(ph,[-.43,.3,0],[.43,.3,0],'#c9c8aa',.018);for(const x of [-.43,0,.43])line(ph,[x,.24,0],[x,.36,0],'#c9c8aa',.007);const value=model.values.find(value=>value.field==='ph')?.value;if(Number.isFinite(value))ball(ph,[-.43+.86*value/14,.3,.04],[.07,.07,.035],'#e7c77d');
      const texture=part('texture');for(const [index,field]of ['sandPct','clayPct'].entries()){const value=model.values.find(value=>value.field===field)?.value;if(!Number.isFinite(value))continue;const h=.58*value/100;mesh(texture,new THREE.BoxGeometry(.24,Math.max(.008,h),.05),index?'#b7956f':'#d6c29a',[-.22+index*.44,.08+h/2,0]);}line(texture,[-.42,.06,0],[.42,.06,0],'#c9c8aa',.01);
      const depth=part('depth');mesh(depth,new THREE.BoxGeometry(.7,.26,.06),'#9d8260',[0,.25,0]);for(const y of [.12,.38])line(depth,[.42,y,0],[.54,y,0],'#e0d0a8',.01);line(depth,[.49,.12,0],[.49,.38,0],'#e0d0a8',.01);
      const missing=part('missing');for(const [a,b]of [[[-.3,.12,0],[.3,.6,0]],[[-.3,.6,0],[.3,.12,0]]])line(missing,a,b,'#d4cba7',.024);
    }
    if(model.kind!=='climate'){
      const roots=part('roots');line(roots,[0,.68,0],[0,.31,0],'#a8c38d',.022);line(roots,[-.42,.31,0],[.42,.31,0],'#c6b18c',.01);for(const x of[-.28,-.12,.12,.28])line(roots,[0,.3,.05],[x,.04,.05],'#dec59e',.012);ball(roots,[-.30,.2,.07],[.035,.035,.025],'#94cde0');ball(roots,[.30,.20,.07],[.035,.035,.025],'#dbe5be');
      const epiphyte=part('epiphyte');line(epiphyte,[-.43,.44,0],[.43,.44,0],'#b59a77',.035);for(const x of[-.24,-.08,.08,.24]){line(epiphyte,[x,.44,.04],[x+.04,.17,.04],'#ddc59d',.011);line(epiphyte,[x+.04,.17,.04],[x-.03,.08,.04],'#ddc59d',.009);}line(epiphyte,[0,.44,.04],[.18,.72,.04],'#b5cd9e',.035);
      const benthic=part('benthic');mesh(benthic,new THREE.BoxGeometry(.86,.11,.06),'#a58c6d',[0,.09,0]);line(benthic,[-.43,.64,0],[.43,.64,0],'#9bcddd',.01);for(const x of[-.20,0,.20]){line(benthic,[x,.16,.04],[x+.08,.53,.04],'#a5c58f',.02);line(benthic,[x,.16,.04],[x-.06,.06,.04],'#ddc59d',.011);}
    }
    if(model.kind==='water'){
      const surface=part('surface');for(const [a,b]of [[[-.3,.1,0],[.3,.1,0]],[[.3,.1,0],[.3,.67,0]],[[.3,.67,0],[-.3,.67,0]],[[-.3,.67,0],[-.3,.1,0]]])line(surface,a,b,'#a7c7ce',.012);
      const value=(model.observation?.values.find(value=>value.field==='occurrencePct')||model.values.find(value=>value.field==='occurrencePct'))?.value;if(Number.isFinite(value)){const h=.5*value/100;mesh(surface,new THREE.BoxGeometry(.13,Math.max(.006,h),.04),value===0?'#b8b8a4':'#91ccde',[.44,.12+h/2,.025]);line(surface,[.33,.12,0],[.54,.12,0],'#d5d8bf',.01);}
    }
    if(model.teachingContext==='marine'){
      for(const name of ['marine-light','marine-bed','marine-water']){
        const underwater=part(name);for(let i=0;i<6;i++)line(underwater,[-.4+i*.14,.67,0],[-.26+i*.14,.67+(i%2?.02:-.02),0],'#9bcddf',.009);for(const x of[-.18,0,.18])line(underwater,[x,.1,0],[x+.07,.46,0],'#a3c691',.02);
        if(name==='marine-light')for(const x of[-.32,0,.32])arrow(underwater,[x,.91,.05],[x+.05,.51,.05],'#e3ce8d');
        if(name==='marine-bed'){mesh(underwater,new THREE.BoxGeometry(.85,.10,.04),'#b4956f',[0,.06,-.01]);for(const x of[-.2,0,.2])line(underwater,[x,.13,.04],[x-.06,.03,.04],'#d5c09a',.01);}
        if(name==='marine-water'){arrow(underwater,[-.4,.2,.04],[-.4,.56,.04],'#91c9df');arrow(underwater,[.4,.56,.04],[.4,.2,.04],'#91c9df');}
      }
    }
    return parts;
  }
  function updateSymbol(entry){
    if(entry.reference)return;const observation=model.observation,visual=observation?.visual||'location';
    for(const [name,part]of Object.entries(entry.parts))if(part?.isObject3D)part.visible=name===visual;
    for(const {month,bar}of entry.parts.rainBars||[]){const active=observation?.months?.includes(month);bar.material.color.set(active?'#f0d899':'#85c0d3');bar.material.opacity=active?1:.56;bar.material.transparent=!active;}
  }
  function release(){for(const e of entries){e.label.remove();e.leader.remove();e.screenDot.remove();}entries=[];root.clear();for(const g of geometries)g.dispose();for(const m of materials)m.dispose();geometries.clear();materials.clear();}
  function makeEntry(point,reference=false){
    const group=new THREE.Group();root.add(group);const pin=mesh(group,new THREE.SphereGeometry(.009,10,7),reference?'#9cd9ef':'#ffe5a1');pin.position.copy(vector(point.lon,point.lat,1.027));
    const symbol=new THREE.Group();group.add(symbol);const parts=reference?{}:buildSymbol(symbol);
    const tetherGeometry=own(new THREE.BufferGeometry());tetherGeometry.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(6),3));const tetherMaterial=new THREE.LineBasicMaterial({color:reference?'#9cd9ef':'#c8d7ad',depthTest:false,depthWrite:false,transparent:true,opacity:.85});materials.add(tetherMaterial);const tether=new THREE.Line(tetherGeometry,tetherMaterial);tether.renderOrder=34;tether.frustumCulled=false;group.add(tether);
    const label=el(onDetails?'button':'div',null,'regional-globe-cue'+(reference?' is-reference':''));if(onDetails){label.type='button';label.onclick=()=>onDetails?.({kind:model.kind,point:{...point}});}label.title=reference?point.note:model.scopeNote+' '+model.coordinateMeaning;label.dataset.kind=model.kind;const title=el('strong'),readout=el('span',null,'regional-cue-values'),period=el('small');label.append(title,readout,period);layer.append(label);
    const leader=svg('line'),screenDot=svg('circle',{r:2.6});leaders.append(leader,screenDot);const e={point,reference,group,pin,symbol,parts,tether,label,title,readout,period,leader,screenDot,visible:false,labelVisible:false,modelOffset:{x:0,y:0},labelRect:null};entries.push(e);return e;
  }
  function refreshText(){for(const e of entries){
    const observation=model.observation;e.title.textContent=e.reference?e.point.label:observation?.title||model.title;
    e.readout.textContent=e.reference?'参照像元 '+e.point.value+'% · 独立证据':observation?.readout||model.lines.join('；');
    e.period.textContent=e.reference?e.point.period+' · 独立水面参照':observation?.dataNote||model.dataNote;
    e.label.title=e.reference?e.point.note:(observation?.scopeNote||model.scopeNote)+' '+model.coordinateMeaning;e.label.style.maxHeight='80px';e.label.style.overflow='hidden';e.readout.style.display='-webkit-box';e.readout.style.webkitBoxOrient='vertical';e.readout.style.webkitLineClamp='2';e.readout.style.overflow='hidden';updateSymbol(e);
  }}
  function setScene(input={}){
    if(destroyed)return null;model=resolveRegionalGlobeCues(input);fullMap=input.fullMap===true;if(!model){clear();return null;}
    const nextKey=[model.kind,model.teachingContext,JSON.stringify(model.values),model.focus.lon,model.focus.lat,model.missing,...model.references.flatMap(p=>[p.lon,p.lat,p.value])].join(':');if(nextKey!==key){release();key=nextKey;makeEntry(model.focus);for(const p of model.references)makeEntry(p,true);}entries[0].point=model.focus;model.references.forEach((p,i)=>{entries[i+1].point=p;});refreshText();layer.dataset.field=model.focusField||'';layer.dataset.time=String(model.observation?.currentTime||0);layer.dataset.values=JSON.stringify(model.activeValues);layer.dataset.coordinateSource=model.focus.positionSource;root.visible=!fullMap;layer.hidden=leaders.hidden=fullMap;leaders.style.display=fullMap?'none':'';if(fullMap)for(const e of entries){e.visible=e.labelVisible=false;e.label.hidden=true;e.leader.style.display=e.screenDot.style.display='none';}requestDraw?.();return {...model.focus};
  }
  function projected(point){const p=point.clone().applyMatrix4(globe.matrixWorld),normal=p.clone().sub(origin).normalize(),front=normal.dot(cameraPosition.clone().sub(p).normalize());p.project(camera);return {x:(p.x+1)*globeRoot.clientWidth/2,y:(1-p.y)*globeRoot.clientHeight/2,front};}
  function hardBlocks(){const base=globeRoot.getBoundingClientRect();return ['.global-header','#regional-classroom','#regional-scene-card','#course-player-dock','#regional-player-dock','.regional-compact-cue','#globe-data-controls','.global-tour','.regional-map-label','#global-catalog','.class-globe-companion','.guided-route-bar','#globe-guide-controls','#globe-appearance-controls','.course-directory'].map(selector=>{const e=document.querySelector(selector);if(!e||e.hidden||!e.getClientRects?.().length)return null;const style=getComputedStyle(e);if(style.display==='none'||style.visibility==='hidden')return null;const r=e.getBoundingClientRect();return r.width&&r.height?rect(r.left-base.left,r.top-base.top,r.width,r.height):null;}).filter(Boolean);}
  function beforeRender(){
    const active=!!model&&!fullMap&&!destroyed;root.visible=active;layer.hidden=leaders.hidden=!active;leaders.style.display=active?'':'none';for(const e of entries){e.label.hidden=true;e.leader.style.display=e.screenDot.style.display='none';e.visible=e.labelVisible=false;e.labelRect=null;}if(!active)return;
    const width=globeRoot.clientWidth,height=globeRoot.clientHeight;if(!width||!height)return;globe.getWorldPosition(origin);camera.getWorldPosition(cameraPosition);globe.getWorldQuaternion(inverse).invert();const pixels=(camera.top-camera.bottom)/height,small=width<=760,size=small?56:70,blocked=hardBlocks(),occupied=[],items=[];leaders.setAttribute('viewBox',`0 0 ${width} ${height}`);
    for(const e of entries){const anchor=vector(e.point.lon,e.point.lat,1.03),p=projected(anchor);e.group.visible=p.front>.15&&p.x>4&&p.x<width-4&&p.y>4&&p.y<height-4;if(!e.group.visible)continue;
      let dx=0,dy=0;const offsets=[[82,-5],[-82,-5],[78,-53],[-78,-53],[0,-82],[110,13],[-110,13]];
      // An independent reference has only a small geographic pin, no 70px
      // illustration. A nearby sample's label may cover its pin on screen;
      // still offer a separately placed, led label at the unchanged coordinate.
      // Testing an imaginary symbol footprint here could hide it permanently.
      const place=e.reference?[0,0]:offsets.find(([x,y])=>{const box=rect(p.x+x-size*.48,p.y+y-size,size*.96,size+4);return box.left>=4&&box.right<width-4&&box.top>=4&&box.bottom<height-4&&![...blocked,...occupied].some(b=>overlap(box,b));});
      if(!place){e.group.visible=false;continue;}[dx,dy]=place;const position=vector(e.point.lon,e.point.lat,1.046).add(new THREE.Vector3(dx*pixels,-dy*pixels,0).applyQuaternion(inverse));e.symbol.position.copy(position);e.symbol.quaternion.copy(inverse);e.symbol.scale.setScalar(size*pixels);e.visible=true;e.modelOffset={x:dx,y:dy};
      if(!e.reference)occupied.push(rect(p.x+dx-size*.48,p.y+dy-size,size*.96,size+4));const array=e.tether.geometry.attributes.position;array.setXYZ(0,anchor.x,anchor.y,anchor.z);array.setXYZ(1,position.x,position.y,position.z);array.needsUpdate=true;e.tether.visible=!e.reference;
      // These are the current two evidence readouts, rather than optional
      // background place names. Search bounded free space beyond the preferred
      // offsets when neighbouring regional labels occupy all eight positions.
      // Primary remains first; an infeasible/crowded result is still hidden.
      e.label.hidden=false;const measured=e.label.getBoundingClientRect(),w=Math.min(small?205:244,measured.width||220),h=measured.height||(e.reference?61:88);e.label.hidden=true;items.push({id:e.reference?'reference':'primary',x:p.x,y:p.y,width:w,height:h,priority:e.reference?50:100,maxOffset:small?220:265,required:true,offsets:[[112,32],[-112,32],[110,-95],[-110,-95],[0,70],[0,-130],[160,-20],[-160,-20]]});
    }
    const placed=layoutGeographyLabels(items,{bounds:{left:6,top:6,width:width-12,height:height-12},obstacles:[...blocked,...occupied],maxLabels:2,gap:5});
    for(const p of placed){const e=entries.find(e=>(e.reference?'reference':'primary')===p.id);if(!e||p.crowded)continue;e.label.hidden=false;e.labelVisible=true;e.label.style.left=p.left+'px';e.label.style.top=p.top+'px';e.labelRect=rect(p.left,p.top,p.width,p.height);for(const [k,v]of Object.entries({x1:p.anchorX,y1:p.anchorY,x2:p.leaderEndX,y2:p.leaderEndY}))e.leader.setAttribute(k,String(v));e.screenDot.setAttribute('cx',String(p.anchorX));e.screenDot.setAttribute('cy',String(p.anchorY));e.leader.style.display=e.screenDot.style.display='';}
  }
  function clear(){model=null;key='';release();root.visible=false;layer.hidden=leaders.hidden=true;leaders.style.display='none';requestDraw?.();}
  return {setScene,beforeRender,clear,getState:()=>({enabled:!!model,fullMap,kind:model?.kind||null,focus:model?.focus?{...model.focus}:null,values:model?.values.map(v=>({...v}))||[],observation:model?.observation?{...model.observation,values:model.observation.values.map(v=>({...v})),months:[...model.observation.months]}:null,focusField:model?.focusField||null,scopeNote:model?.scopeNote||'',anchors:entries.map(e=>({lon:e.point.lon,lat:e.point.lat,reference:e.reference,visible:e.visible,labelVisible:e.labelVisible,modelOffset:{...e.modelOffset},labelRect:e.labelRect?{...e.labelRect}:null}))}),destroy(){if(destroyed)return;clear();destroyed=true;root.removeFromParent();layer.remove();leaders.remove();}};
}
