const NS='http://www.w3.org/2000/svg';
const finite=value=>typeof value==='number'&&Number.isFinite(value);
const point=value=>finite(value?.lon)&&finite(value?.lat)?{lon:value.lon,lat:value.lat}:null;
const clamp=value=>Math.max(0,Math.min(1,finite(value)?value:0));
const short=value=>Number(value.toFixed(1)).toString();
const resolution=value=>String(value||'').replace(/\s/g,'');
const coordinates=value=>`${Math.abs(value.lon)}°${value.lon<0?'W':'E'} / ${Math.abs(value.lat)}°${value.lat<0?'S':'N'}`;
function distanceKm(a,b){
  const rad=Math.PI/180,p=(b.lat-a.lat)*rad,q=(b.lon-a.lon)*rad;
  const h=clamp(Math.sin(p/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(q/2)**2);
  return 6371*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));
}

/** A local explanatory view of the existing evidence. Diagram dimensions are
 * references, never inferred field boundaries, root depths or new samples.
 * Selection and emphasis are reconstructed from the existing narration clock. */
export function resolveRegionalScaleDemo({scene={},region,observation}={}){
  if(!region||!observation||scene.view==='home'||scene.comparison||scene.teachingContext==='marine'||observation.marine)return null;
  const field=observation.field,phase=observation.phase||'',soil=region.soil||{},water=region.water||{};
  const climatePoint=point(region),soilPoint=finite(soil.sampleLon)&&finite(soil.sampleLat)?{lon:soil.sampleLon,lat:soil.sampleLat}:null;
  const soilAvailable=soil.status==='available',soil250=soilAvailable&&/^250m$/i.test(resolution(soil.resolution));
  const surface=observation.referenceFocused?water.referenceWaterSample:water.surfaceWaterSample;
  const waterPoint=point(surface),water30=waterPoint&&/(?:30|三十)/.test(resolution(surface?.resolution));
  const clock={currentTime:finite(observation.currentTime)?observation.currentTime:0,playing:observation.playing===true,progress:clamp(observation.progress)};
  let model=null;
  if(phase==='soil-location'&&soilAvailable){
    model={kind:'soil-grid',title:'先分清两个查询位置',soilPoint,climatePoint,soilMetres:soil250?250:null,distanceKm:climatePoint&&soilPoint?distanceKm(climatePoint,soilPoint):null,
      scope:'位置连线不按地图比例；方格仅说明数据分辨率，不是实际田块边界。',sourceUrl:soil.sourceUrl};
  }else if(field==='soil-depth'&&soilAvailable&&Array.isArray(soil.depthCm)&&soil.depthCm.length===2&&soil.depthCm.every(finite)&&soil.depthCm[0]>=0&&soil.depthCm[1]>soil.depthCm[0]){
    const [topCm,bottomCm]=soil.depthCm;
    model={kind:'soil-depth',title:'把表土放大，再看深度',topCm,bottomCm,referenceDepthCm:Math.max(50,bottomCm*4),soilPoint,
      scope:'纵向参照尺不是本地根深；高亮只对应模型土层，其余根层仍需调查。',sourceUrl:soil.sourceUrl};
  }else if(phase==='ph-definition'||phase==='ph-limits'||field==='ph'&&soilAvailable){
    // A definition must never pick up the local pH merely because that value is
    // present in the regional record. The neutral marker is a general reference.
    const local=field==='ph'&&soilAvailable&&finite(soil.ph)&&soil.ph>=0&&soil.ph<=14?soil.ph:null;
    model={kind:'ph',title:local===null?'pH的读数参照':'将表土pH放在参照尺上',neutral:7,local,
      scope:local===null?'通用酸碱度示意；7是中性参照，不是新增当地测量。':'本地值来自表土模型；酸碱度不能换算盐分或实际排水。',sourceUrl:observation.sourceUrl||soil.sourceUrl};
  }else if(phase==='texture-definition'||field==='texture'&&soilAvailable){
    const values=field==='texture'?(observation.values||[]).filter(value=>['sandPct','clayPct'].includes(value.field)&&finite(value.value)).map(value=>({field:value.field,value:value.value})):[];
    model={kind:'texture',title:'先看粗细，再读质量比例',values,
      scope:'颗粒粗细为识别示意，非真实粒径比例；质地比例不是排水测量。',sourceUrl:observation.sourceUrl||soil.sourceUrl};
  }else if(phase==='water-pixel'||['surface-water','reference-water'].includes(field)){
    if(!water30)return null;
    const local=['surface-water','reference-water'].includes(field)&&finite(surface.occurrencePct)&&surface.occurrencePct>=0&&surface.occurrencePct<=100?surface.occurrencePct:null;
    model={kind:'water-pixel',title:'地面大小与出现频率分开看',waterMetres:30,soilMetres:soil250?250:null,waterPoint,soilPoint,local,
      scope:'并排方格共用尺寸参照，位置互不重叠；约30米随纬度变化，不是田块边界。',sourceUrl:surface.sourceUrl};
  }
  if(!model)return null;
  return {...model,regionId:region.id,...clock,key:JSON.stringify([region.id,model])};
}

const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node;};
const svg=(tag,attrs={})=>{const node=document.createElementNS(NS,tag);for(const [key,value]of Object.entries(attrs))node.setAttribute(key,String(value));return node;};
function text(image,x,y,value,extra={}){const node=svg('text',{x,y,fill:'#deebdf','font-size':12,...extra});node.textContent=value;image.append(node);return node;}
const line=(image,x1,y1,x2,y2,extra={})=>image.append(svg('line',{x1,y1,x2,y2,stroke:'#b1c7bc','stroke-width':1.3,...extra}));
function bracket(image,x,y,width,label){line(image,x,y,x+width,y);line(image,x,y-3,x,y+3);line(image,x+width,y-3,x+width,y+3);text(image,x+width/2,y+15,label,{'text-anchor':'middle','font-size':11});}
function buildDiagram(model){
  const image=svg('svg',{viewBox:'0 0 420 100',role:'img','aria-label':model.title+'。'+model.scope});
  if(model.kind==='soil-grid'){
    const same=model.distanceKm!==null&&model.distanceKm<.05;
    text(image,6,15,'气候查询位置',{'font-size':11});text(image,184,15,'土壤查询位置',{'font-size':11});
    line(image,32,37,210,37,{'stroke-dasharray':'4 4'});
    image.append(svg('circle',{cx:32,cy:37,r:5,fill:'#e8ce89'}),svg('circle',{cx:210,cy:37,r:5,fill:'#b8d697'}));
    if(model.distanceKm!==null)text(image,120,63,same?'查询坐标相同':`查询坐标相距约${short(model.distanceKm)} km`,{'text-anchor':'middle','font-size':11});
    if(model.climatePoint)text(image,6,84,coordinates(model.climatePoint),{'font-size':10});
    if(model.soilPoint)text(image,184,84,coordinates(model.soilPoint),{'font-size':10});
    image.append(svg('rect',{x:326,y:17,width:54,height:54,fill:'#9e8562','fill-opacity':.6,stroke:'#d7c294','data-reveal':'true'}));
    bracket(image,326,75,54,model.soilMetres?`${model.soilMetres} m`:'分辨率另查');
  }else if(model.kind==='soil-depth'){
    const y=value=>14+value/model.referenceDepthCm*64,top=y(model.topCm),bottom=y(model.bottomCm);
    image.append(svg('rect',{x:30,y:14,width:178,height:64,fill:'#765f49','fill-opacity':.55,stroke:'#ad9b78'}),svg('rect',{x:30,y:top,width:178,height:Math.max(1,bottom-top),fill:'#f0d59a','data-reveal':'true'}));
    let previousLabel=-Infinity;
    for(const value of [...new Set([0,model.bottomCm,model.referenceDepthCm])].sort((a,b)=>a-b)){
      const yy=y(value),baseline=Math.max(yy+4,previousLabel+15),offset=baseline>yy+4;
      line(image,211,yy,230,yy);if(offset)line(image,230,yy,245,baseline-4);
      text(image,offset?250:235,baseline,`${value} cm`,{'font-size':11});previousLabel=baseline;
    }
    text(image,34,10,'地表',{'font-size':10});
    text(image,296,28,`${model.topCm}–${model.bottomCm} cm`,{fill:'#f6deb0','font-size':16});
    text(image,296,46,'模型表土层',{'font-size':12});
    text(image,296,67,'全部根层？',{'font-size':12});text(image,296,83,'还需现场调查',{'font-size':11});
    text(image,32,97,`底端${model.referenceDepthCm}cm仅为参照尺，非本地根深`,{'font-size':10});
  }else if(model.kind==='ph'){
    const left=20,width=378,x=value=>left+width*value/14;
    image.append(svg('rect',{x:left,y:28,width:width/2,height:14,fill:'#bf9990'}),svg('rect',{x:x(7),y:28,width:width/2,height:14,fill:'#89b8c6'}));
    line(image,x(7),20,x(7),49,{stroke:'#eee3b4','stroke-width':2});
    for(const value of [0,7,14])text(image,x(value),62,String(value),{'text-anchor':'middle','font-size':12});
    text(image,80,85,'偏酸',{'text-anchor':'middle'});text(image,x(7),85,'中性参照',{'text-anchor':'middle',fill:'#f2ddb0'});text(image,335,85,'偏碱',{'text-anchor':'middle'});
    if(model.local!==null){image.append(svg('path',{d:`M ${x(model.local)} 25 l -5 -10 h 10 z`,fill:'#ffe1a0','data-reveal':'true'}));text(image,x(model.local)+9,13,`本模型 ${model.local}`,{fill:'#ffe1a0','font-size':11});}
    else text(image,20,13,'通用参照 · 无当地测量值',{'font-size':11});
  }else if(model.kind==='texture'){
    image.append(svg('circle',{cx:57,cy:44,r:14,fill:'#d0b58b','data-reveal':'true'}));
    for(let index=0;index<12;index++)image.append(svg('circle',{cx:166+(index%4)*8,cy:34+Math.floor(index/4)*8,r:2.1,fill:'#bd9979','data-reveal':'true'}));
    text(image,57,79,'砂粒较粗',{'text-anchor':'middle'});text(image,179,79,'黏粒较细',{'text-anchor':'middle'});
    const numbers=model.values.map(value=>(value.field==='sandPct'?'砂粒':'黏粒')+' '+value.value+'%');
    text(image,266,36,numbers[0]||'粒径组 → 土壤质地',{'font-size':12,fill:'#f0ddb2'});if(numbers[1])text(image,266,56,numbers[1],{'font-size':12,fill:'#f0ddb2'});text(image,266,80,'质量比例 ≠ 排水量',{'font-size':11});
  }else{
    // Squares are deliberately separated: putting the satellite pixel inside
    // the soil square would imply co-location that the preserved points lack.
    const side=model.soilMetres?66:56,waterSide=model.soilMetres?side*model.waterMetres/model.soilMetres:side;
    if(model.soilMetres){image.append(svg('rect',{x:24,y:9,width:side,height:side,fill:'#ad8f68','fill-opacity':.45,stroke:'#d6c298'}));bracket(image,24,79,side,'表土格 250 m');}
    image.append(svg('rect',{x:160,y:75-waterSide,width:waterSide,height:waterSide,fill:'#8ccada','fill-opacity':.72,stroke:'#c1dce2','data-reveal':'true'}));
    line(image,160+waterSide/2,75-waterSide,181,28);text(image,188,27,'水面像元约30 m',{'font-size':12});
    if(model.local!==null){text(image,270,49,`出现频率 ${model.local}%`,{fill:'#f0ddb2','font-size':14});text(image,270,69,'不是水深或供水量',{'font-size':11});}
    else{text(image,270,49,'这一格有多大？',{'font-size':13});text(image,270,69,'先认像元，再读频率',{'font-size':11});}
  }
  return image;
}

/** Mount inside the measured evidence readout, so explanation never floats over
 * the globe. One shared observation drives selection, time and emphasis. */
export function createRegionalScaleDemo(parent,{onLayout}={}){
  const element=el('figure',null,'regional-scale-demo');element.hidden=true;element.setAttribute('aria-label','当前地区的局部尺度与土壤示意');
  const heading=el('strong'),graphic=el('div',null,'regional-scale-diagram'),caption=el('figcaption');element.append(heading,graphic,caption);parent.append(element);let signature='',model=null;
  function clear(){model=null;signature='';if(!element.hidden){element.hidden=true;onLayout?.();}}
  function update(input={}){
    model=resolveRegionalScaleDemo(input);if(!model){clear();return null;}
    element.dataset.kind=model.kind;element.dataset.time=String(model.currentTime);element.dataset.playing=String(model.playing);element.dataset.progress=String(model.progress);
    if(model.key!==signature){signature=model.key;element.hidden=false;heading.textContent=model.title;caption.textContent=model.scope;graphic.replaceChildren(buildDiagram(model));onLayout?.();}
    for(const part of graphic.querySelectorAll('[data-reveal]'))part.setAttribute('opacity',String(.62+.38*model.progress));
    return model;
  }
  return {element,update,clear,getState:()=>model?{...model}:null,destroy(){element.remove();model=null;signature='';}};
}
