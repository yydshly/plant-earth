import {layoutGeographyLabels} from './geography-label-layout.js';
const NS='http://www.w3.org/2000/svg',finite=Number.isFinite;
const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node;};
const svg=(tag,attributes={})=>{const node=document.createElementNS(NS,tag);for(const [key,value]of Object.entries(attributes))node.setAttribute(key,String(value));return node;};

// A country statistic is attached to its documented geographic reference. The
// screen marker is a pointer, not an observed field, plant or suitability range.
export function createMapEvidenceCues({globe,camera,globeRoot,vector,svgRoot,projection,requestDraw}){
  const root=el('section',null,'map-evidence-cues');root.hidden=true;root.setAttribute('aria-label','当前语音正在介绍的地图数据');globeRoot.append(root);
  const leader=svg('svg',{class:'map-evidence-leader','aria-hidden':'true'}),line=svg('line'),pin=svg('circle',{r:4.3}),ring=svg('circle',{r:8,fill:'none'});leader.append(line,ring,pin);root.append(leader);
  const label=el('div',null,'map-evidence-label'),title=el('strong'),value=el('span'),period=el('small');label.append(title,value,period);root.append(label);
  const flat=svg('g',{'class':'map-evidence-flat','aria-label':'当前语音的数据定位'});svgRoot.append(flat);
  let observation=null,fullMap=false,key='',flatSize='';
  const box=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height});
  function setScene(next,{fullMap:map=false}={}){
    observation=next||null;fullMap=map;const size=svgRoot.getBoundingClientRect();flatSize=size.width+'x'+size.height;
    const signature=next?[next.key,map,next.target?.code,next.readout,next.period,flatSize].join('|'):'';
    if(signature===key){requestDraw();return;}key=signature;flat.dataset.focusKey=signature;flat.replaceChildren();
    if(!next){root.hidden=true;flat.style.display='none';return;}
    root.dataset.topic=next.topic||'';root.dataset.target=next.target?.code||next.target?.regionId||'';
    title.textContent=next.target?.label||next.title;value.textContent=Array.isArray(next.readout)?next.readout.join(' · '):next.readout||'';
    period.textContent=next.period||next.values?.[0]?.period||'';
    const target=next.target;if(target&&finite(target.lon)&&finite(target.lat)){
      const point=projection([target.lon,target.lat]);if(point){
        flat.append(svg('circle',{cx:point[0],cy:point[1],r:7,fill:'none',stroke:'#ffe3a1','stroke-width':2}),svg('circle',{cx:point[0],cy:point[1],r:3,fill:'#ffe3a1'}));
        // Keep the geographical point precise and put its short reading in an
        // ocean-side callout. Full explanations stay in the measured dock.
        const scale=Math.max(.2,Math.min(size.width/960||1,size.height/480||1)),w=Math.min(570,(size.width<600?170:220)/scale),h=43/scale,pad=7/scale;
        const x=point[0]<480?Math.max(8,point[0]-w-35):Math.min(952-w,point[0]+35),y=Math.max(8,Math.min(472-h,point[1]+38));
        flat.append(svg('line',{x1:point[0],y1:point[1],x2:x+(point[0]<480?w:0),y2:y+14/scale,stroke:'#ffe3a1','stroke-width':1/scale}));
        flat.append(svg('rect',{class:'map-evidence-flat-box',x,y,width:w,height:h,rx:5/scale,fill:'#15333bf5',stroke:'#d8c88e','stroke-width':1/scale}));
        for(const [index,text]of [title.textContent,value.textContent].entries()){
          const node=svg('text',{x:x+pad,y:y+(16+index*17)/scale,fill:index?'#e1eddd':'#ffe3a1','font-size':(index?10:11)/scale});const limit=size.width<600?15:20;node.textContent=String(text).length>limit?String(text).slice(0,limit-1)+'…':text;flat.append(node);
        }
        svgRoot.append(flat);
      }
    }
    requestDraw();
  }
  function beforeRender(){
    if(fullMap&&observation){const size=svgRoot.getBoundingClientRect();if(flatSize!==size.width+'x'+size.height)setScene(observation,{fullMap});}
    const target=observation?.target,active=!!target&&finite(target.lon)&&finite(target.lat);
    flat.style.display=active&&fullMap?'':'none';root.hidden=!active||fullMap;label.hidden=true;leader.style.display='none';if(root.hidden)return;
    const point=vector(target.lon,target.lat,1.035).applyMatrix4(globe.matrixWorld),normal=point.clone().normalize(),toward=camera.position.clone().sub(point).normalize();if(normal.dot(toward)<.16)return;
    point.project(camera);const width=globeRoot.clientWidth,height=globeRoot.clientHeight,x=(point.x+1)*width/2,y=(1-point.y)*height/2;if(x<0||x>width||y<0||y>height)return;
    const origin=globeRoot.getBoundingClientRect(),blocked=['.global-header','.global-tour','#global-catalog','.global-panel','#regional-player-dock','#course-player-dock','#globe-appearance-controls','.global-plant-label','.regional-map-label'].map(selector=>{
      const node=document.querySelector(selector);if(!node||node.hidden||!node.getClientRects().length)return null;const style=getComputedStyle(node);if(style.display==='none'||style.visibility==='hidden')return null;const r=node.getBoundingClientRect();return box(r.left-origin.left,r.top-origin.top,r.width,r.height);
    }).filter(Boolean);
    label.hidden=false;const measured=label.getBoundingClientRect(),w=Math.min(width<=760?190:230,measured.width||210),h=measured.height||63;label.hidden=true;
    const placed=layoutGeographyLabels([{id:'spoken-data',x,y,width:w,height:h,priority:100,maxOffset:250,required:true,offsets:[[120,-15],[-120,-15],[0,80],[0,-100],[180,0],[-180,0]]}],{bounds:{left:6,top:6,width:width-12,height:height-12},obstacles:blocked,maxLabels:1,gap:6})[0];
    leader.setAttribute('viewBox',`0 0 ${width} ${height}`);for(const node of [pin,ring]){node.setAttribute('cx',x);node.setAttribute('cy',y);}leader.style.display='';
    if(!placed||placed.crowded){line.style.display='none';return;}
    label.hidden=false;label.style.left=placed.left+'px';label.style.top=placed.top+'px';line.style.display='';for(const [key,value]of Object.entries({x1:x,y1:y,x2:placed.leaderEndX,y2:placed.leaderEndY}))line.setAttribute(key,value);
  }
  return {setScene,beforeRender,clear:()=>setScene(null),getState:()=>({enabled:!!observation,fullMap,topic:observation?.topic||null,target:observation?.target||null}),destroy(){root.remove();flat.remove();}};
}
