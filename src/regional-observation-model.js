// These cues select existing evidence. They do not predict suitability, local
// weather, root-zone moisture or the presence of a plant at a teaching point.
const finite=value=>typeof value==='number'&&Number.isFinite(value);
const list=value=>Array.isArray(value)?value:[];
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const format=value=>Number(value.toFixed(1)).toString();
const cache=new Map(),LIMIT=180;
const MONTHS={一:1,二:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10,十一:11,十二:12};
const FIELDS=[
  ['reference-water',/参照水面|附近水库|独立水面|水库参照/g],
  ['surface-water',/卫星水面|开阔水面|水面出现频率|水面频率|水面检出|教学像元|采样像元|水面像元|像元/g],
  ['soil-depth',/零到五厘米|零至五厘米|0[—–-]5\s*(?:cm|厘米)|表土模型/g],
  ['ph',/酸碱度|酸碱|pH|ＰＨ/g],
  ['texture',/砂粒|沙粒|黏粒|粘粒|质地/g],
  ['soil-missing',/实际根区不能|不套用陆地|陆地表土不能|数值缺项|缺少土壤|表土数值尚缺|实际基质/g],
  ['marine-light',/水下光|透明度|水变浑|浑浊|到达叶面的光/g],
  ['marine-bed',/海床|底质|草床|锚链/g],
  ['marine-water',/潮汐|盐度|水温|淹没|暴露/g],
  ['temperature',/(?:十一|十二|[一二三四五六七八九十]|1[0-2]|[1-9])月(?=月均温)|月均温|空气温度|气温|最冷|最暖|低温|高温|霜冻|严寒|温度/g],
  ['rainfall',/日降水率|日降水|降水|少雨|雨多|降雨|雨量|雨季|干季/g],
  ['season',/生长季|季节|展叶|落叶|越冬|休眠|暖季|凉季|融雪|冻土/g],
  ['root-zone',/根区|根层|根旁|根系|排水|通气|缺氧|基质|底泥|树皮|岩缝|养分/g],
  ['water-supply',/水从哪里来|供水|灌溉|地下水|雾露|雾水|雾是|入渗|水源|融雪水|淡水水体|根区水|水位/g],
  ['water-limits',/不等于|不能据此|不证明|不能直接证明|缺少.*实测|还要结合/g]
];
function clauses(text){return [...String(text||'').matchAll(/[^，,。！？!?；;：:\n]+/g)].map(match=>{const value=match[0].trim(),start=match.index+match[0].search(/\S|$/);return {start,end:start+value.length,text:value};});}
function literalCues(text,kind){
  const key=kind+'|'+text;if(cache.has(key))return cache.get(key);
  const candidates=[];
  for(const clause of clauses(text)){
    const matches=[];
    for(const [field,pattern]of FIELDS){pattern.lastIndex=0;for(const match of clause.text.matchAll(pattern)){
      if(kind==='climate'&&['ph','texture','soil-depth','soil-missing','surface-water','reference-water'].includes(field))continue;
      if(kind==='soil'&&['temperature','rainfall','season','surface-water','reference-water','water-supply'].includes(field))continue;
      if(kind==='water'&&['ph','texture','soil-depth','temperature'].includes(field))continue;
      matches.push({field,anchorOffset:clause.start+match.index,matchedText:match[0]});
    }}
    matches.sort((a,b)=>a.anchorOffset-b.anchorOffset||FIELDS.findIndex(row=>row[0]===a.field)-FIELDS.findIndex(row=>row[0]===b.field));
    // Several explicit metrics in a sentence are separate observations. Long
    // compound aliases at the same offset are not separate camera movements.
    for(const match of matches){const previous=candidates.at(-1);if(previous&&match.anchorOffset-previous.anchorOffset<4)continue;candidates.push({...match,clauseStart:clause.start,clauseEnd:clause.end,evidenceText:clause.text});}
  }
  const value=Object.freeze(candidates.map(cue=>Object.freeze(cue)));cache.set(key,value);if(cache.size>LIMIT)cache.delete(cache.keys().next().value);return value;
}
export function getRegionalObservationCues({scene={},region,chapter}={}){
  const kind=['climate','soil','water'].includes(scene.evidence)?scene.evidence:['climate','soil','water'][scene.step||0];
  const text=scene.observation?.text||scene.text||chapter?.beats?.[scene.step||0]?.text||'';
  return literalCues(text,kind);
}
function namedMonths(text){return [...text.matchAll(/(十一|十二|[一二三四五六七八九十]|1[0-2]|[1-9])月/g)].map(match=>MONTHS[match[1]]||Number(match[1])).filter((month,index,array)=>month>=1&&month<=12&&array.indexOf(month)===index);}
function point(source){return finite(source?.lon)&&finite(source?.lat)&&source.lon>=-180&&source.lon<=180&&source.lat>=-90&&source.lat<=90?{lon:source.lon,lat:source.lat}:null;}
const SCOPE='地区数据提供有尺度与年代的环境背景，不是现场植株、天气预报或地块适宜性结论。';
export function resolveRegionalObservation({scene={},region,plant,chapter}={}){
  if(!region||scene.view==='home')return null;
  const kind=['climate','soil','water'].includes(scene.evidence)?scene.evidence:['climate','soil','water'][scene.step||0],clock=scene.observation||{};
  const text=clock.text||scene.text||chapter?.beats?.[scene.step||0]?.text||'',at=clamp(finite(clock.characterOffset)?clock.characterOffset:0,0,text.length);
  let cue=null;for(const candidate of literalCues(text,kind)){if(candidate.anchorOffset>at)break;cue=candidate;}
  // A new provider caption is authoritative: never leave an old sentence's
  // numerical claim attached to it before the new observation word is spoken.
  if(cue&&clock.caption&&!clock.caption.includes(cue.evidenceText))cue=null;
  const field=cue?.field||'location',evidenceText=cue?.evidenceText||clock.caption||clauses(text).find(clause=>clause.start<=at&&at<=clause.end)?.text||region.name;
  const climate=region.climate||{},soil=region.soil||{},water=region.water||{},monthly=list(climate.monthly),values=[];
  const marine=scene.teachingContext==='marine'||chapter?.beats?.[scene.step||0]?.action?.teachingContext==='marine';
  let sourceUrl=null,period='',dataNote='',readout='',title='',lookAt='',scopeNote=SCOPE,months=[],referenceFocused=false;
  const add=(field,name,value,unit,source,month)=>{if(finite(value))values.push({field,name,value,unit,...month?{month}:{},sourceUrl:source||null});};
  const soilNote=soil.status==='available'?'0–5 cm · SoilGrids 250 m预测':soil.status==='documented'?'地区文献 · 本点表土数值缺项':'陆地表土模型不适用或缺项';
  if(field==='temperature'||field==='rainfall'||field==='season'){
    sourceUrl=climate.sourceUrl||null;period=climate.period||'';dataNote=[period,'NASA POWER/MERRA-2格点'].filter(Boolean).join(' · ');
    const metric=field==='rainfall'?'precipMmDay':'tMeanC',facts=list(chapter?.spokenFacts).find(f=>f.kind===(field==='rainfall'?'rainfall-seasonality':'temperature-seasonality'));
    months=namedMonths(evidenceText);if(!months.length)months=list(facts?.months);
    if(!months.length){const sorted=monthly.filter(row=>finite(row[metric])).sort((a,b)=>a[metric]-b[metric]);months=[sorted[0]?.month,sorted.at(-1)?.month].filter(finite);}
    months=[...new Set(months)].slice(0,2);
    for(const month of months){const row=monthly.find(row=>row.month===month);add(metric,month+'月'+(metric==='tMeanC'?'均温':'平均日降水'),row?.[metric],metric==='tMeanC'?'°C':'mm/天',sourceUrl,month);}
    title=field==='rainfall'?'雨季与少雨季':field==='season'?'一年中的生长窗口':'冷暖月份';readout=values.map(value=>value.month+'月 '+format(value.value)+value.unit).join(' · ')||'逐月气候数值缺项';
    lookAt='看球上'+region.name+'的'+title+'数据；月份与单位保持对应。';
    scopeNote=(metric==='precipMmDay'?'月平均日降水率，不是月总雨量、根区水分或灌溉量。':'月均空气温度，不是霜冻日、土温、水温或实时天气。')+' '+SCOPE;
    if(marine){title='周边空气气候背景';dataNote+=' · 非水下监测';lookAt='看周边空气格点的长期背景，不把它当作海湾水温、透明度或水下光实测。';}
  }else if(['ph','texture','soil-depth'].includes(field)){
    sourceUrl=soil.sourceUrl||null;period=soil.period||'';dataNote=soilNote;
    if(soil.status==='available'){
      if(field==='ph')add('ph','表土 pH',soil.ph,'',sourceUrl);
      else if(field==='texture'){const mentioned=/黏粒|粘粒/.test(evidenceText)?['clayPct']: /砂粒|沙粒/.test(evidenceText)?['sandPct']:['sandPct','clayPct'];for(const name of mentioned)add(name,name==='sandPct'?'砂粒质量比':'黏粒质量比',soil[name],'%',sourceUrl);}
      else if(list(soil.depthCm).length===2){add('depthMinCm','模型层上界',soil.depthCm[0],'cm',sourceUrl);add('depthMaxCm','模型层下界',soil.depthCm[1],'cm',sourceUrl);}
    }
    title=field==='ph'?'土壤酸碱背景':field==='texture'?'砂粒与黏粒':'先认模型的表土深度';
    readout=field==='soil-depth'&&values.length===2?values[0].value+'–'+values[1].value+' cm · 模型表层':values.map(value=>value.name+' '+format(value.value)+value.unit).join(' · ')||soilNote;
    lookAt='看'+region.name+'的'+title+'；这是表土模型背景。';scopeNote='0–5 cm预测不能代替全部根层、实际排水、盐度或现场土样。 '+SCOPE;
  }else if(field==='surface-water'||field==='reference-water'){
    referenceFocused=field==='reference-water'&&point(water.referenceWaterSample)!==null;
    const sample=referenceFocused?water.referenceWaterSample:water.surfaceWaterSample;
    sourceUrl=sample?.sourceUrl||water.sourceUrl||null;period=sample?.period||'';dataNote=[period,'JRC GSW · 约30 m像元'].filter(Boolean).join(' · ');
    if(finite(sample?.occurrencePct)&&sample.occurrencePct>=0&&sample.occurrencePct<=100)add('occurrencePct','开阔水面出现频率',sample.occurrencePct,'%',sourceUrl);
    title=referenceFocused?'独立参照水面':'卫星像元记录';readout=values.length?'开阔水面 '+format(values[0].value)+'%':'水面像元数值缺项';lookAt='看'+(referenceFocused?water.referenceWaterName||'独立水面参照':region.name+'的卫星取样点')+'，核对频率而非水量。';
    scopeNote='0%表示该像元未检出开阔水面，不等于根区无水；频率不是水深、地下水或可灌溉量。独立参照也不证明给本区植物供水。';
  }else if(['marine-light','marine-bed','marine-water'].includes(field)&&marine){
    title={['marine-light']:'水下光能否到达叶片',['marine-bed']:'海床与根茎固定',['marine-water']:'潮汐、盐度与水温'}[field];readout='机制线索 · 本点专项实测缺项';lookAt='看海湾位置及水下生境符号；不要把周边空气格点当作水下监测。';dataNote='有来源的海洋生境解释，非水下测量';sourceUrl=chapter?.sources?.find(source=>/noaa|nps\.gov/.test(source.url||''))?.url||null;scopeNote='水深、透明度、盐度和潮汐仍需独立监测；不由水面频率推算海草适生范围。';
  }else if(field==='soil-missing'){
    title='实际基质与数据缺项';readout=soilNote;lookAt='看缺项或不适用标识，再核对真实根区属于土壤、底泥、岩缝还是附生基质。';sourceUrl=soil.sourceUrl||null;dataNote=soilNote;
  }else if(field==='root-zone'){
    title='根区的水、空气与基质';readout='根区机制 · 不是含水率或根深实测';lookAt='看根区功能示意，再读本句关于排水、基质或通气的说明。';sourceUrl=chapter?.sources?.find(source=>/fao\.org/.test(source.url||''))?.url||null;dataNote='功能机制示意 · 根区含水率与根深未测量';scopeNote='根和孔隙仅示意功能，不按模型表土预测出根深、实际排水或可用水。';
  }else if(field==='water-supply'||field==='marine-water'){
    title='实际供水来自哪里';readout=String(water.type||'查看地区水文资料').slice(0,38);lookAt='先看该地区，再区分降雨、地下水、灌溉、雾露与水体。';sourceUrl=water.sources?.find(source=>!/(surface-water|cloudferro|\.tif|isric|power\.larc)/.test(source.url||''))?.url||chapter?.sources?.find(source=>/fao\.org/.test(source.url||''))?.url||null;dataNote='地区水文与生境文献 · 非供水量测量';scopeNote='水源说明来自地区资料；没有当地井深、灌溉量或根区供水测量时不填数值。';
  }else if(field==='water-limits'){
    title='这份证据能说明什么';readout='记录、环境线索与适生判断分开';lookAt='保留地区定位，核对本句对资料边界的解释。';dataNote=kind==='soil'?soilNote:kind==='water'?'水文资料与卫星像元是不同证据':'长期格点气候背景';
  }else{
    title='先定位国家与地区';readout=region.name;lookAt='先在球上确认'+region.name+'，再跟随讲解看数据。';dataNote='地区教学位置 · 非植株观测点';
  }
  const rootVisual=marine?(field==='water-supply'?'marine-water':'marine-bed'):/附生|树皮|树枝/.test(evidenceText)?'epiphyte':/水底|底泥|水下基质/.test(evidenceText)?'benthic':'roots';
  let visual=marine&&['marine-light','marine-bed','marine-water'].includes(field)?field:field==='temperature'||field==='season'?'temperature':field==='rainfall'?'rainfall':field==='ph'?'ph':field==='texture'?'texture':field==='soil-depth'?'depth':field==='root-zone'||field==='water-supply'?rootVisual:field==='soil-missing'?'missing':field==='surface-water'||field==='reference-water'?'surface':'location';
  if(['ph','texture','soil-depth'].includes(field)&&values.length===0)visual='missing';
  const target=referenceFocused?point(water.referenceWaterSample):null;
  return {key:region.id+':'+field+':'+(cue?.clauseStart??'context')+':'+evidenceText,field,title,lookAt,why:evidenceText,evidenceText,readout,values,months,sourceUrl,period,dataNote,scopeNote,referenceFocused,target,visual,kind,marine,anchorOffset:cue?.anchorOffset??0,clauseStart:cue?.clauseStart??0,clauseEnd:cue?.clauseEnd??0,currentTime:finite(clock.currentTime)?clock.currentTime:0,playing:clock.playing===true,progress:cue?clamp((at-cue.anchorOffset)/Math.max(1,cue.clauseEnd-cue.anchorOffset),0,1):0,series:monthly.map(row=>({month:row.month,tMeanC:row.tMeanC,precipMmDay:row.precipMmDay})),numeric:values.length>0,schematic:true};
}
