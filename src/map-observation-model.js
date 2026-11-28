import {characterAtTime,captionAtTime} from './narration-clock.js';
import {countryLabel} from './country-label-data.js';

// Every focus belongs to the original recording and its existing source key.
// Country totals, botanical recording units and environmental knowledge remain
// different evidence types. None of them is a calculated suitability surface.
const finite=value=>typeof value==='number'&&Number.isFinite(value);
const list=value=>Array.isArray(value)?value:[];
const clamp=(value,min,max)=>Math.max(min,Math.min(max,finite(value)?value:min));
const FAO='https://www.fao.org/faostat/en/#data/QCL',WCVP='https://sftp.kew.org/pub/data-repositories/WCVP/wcvp.zip';
const cache=new WeakMap();
const TERMS=[
  ['commodity',/商品口径|合并统计|商品统计|干豆|商品|加工后的/g],
  ['world-production',/世界总产量|世界产量|全球产量|总产量|世界总量/g],
  ['positive-count',/有正产量记录|有数值记录|正产量/g],
  ['country-production',/产量最高|其产量|产量/g],
  ['area',/收获面积/g],['share',/占(?:世界|全球)(?:总量|产量)?|全球占比|世界占比/g],
  ['flag',/官方数值|官方值|来源标为|来源标记|估算|插补/g],
  ['native',/原生类|原生记录|原生范围|原生地理区/g],
  ['introduced',/引入类|引入野生|引入指/g],
  ['cold-month',/最冷月/g],['warm-month',/最暖月/g],
  ['climate',/气候|温度|降雨|生物群区|生物群系|温带|暖季/g],
  ['soil-ph',/土壤pH|土壤 pH|pH/g],['soil',/土壤|根区|根系空间|通气|排水|压实/g],
  ['surface-water',/地表水|开阔水面|水面频率|水面检出|像元|JRC/g],
  ['water',/水源|供水|灌排|灌溉|浇灌|积水|地下水|水分|水位/g],
  ['season',/季节|展叶|休眠|生长季|落叶/g],
  ['limits',/不表示|不能|不等于|不是|边界|缺少|没有可用|尚未接入|人为种植|全球适生/g]
];
const TITLES={overview:'先确认地图表示什么',location:'定位当前地区',commodity:'先核对商品口径','world-production':'全球产量原数','positive-count':'有正产量的统计地区','country-production':'国家／地区产量',area:'收获面积',share:'占来源全球总量的比例',flag:'统计值的来源标记',native:'原生类区域记录',introduced:'引入野生区域记录','cold-month':'最冷月平均温度','warm-month':'最暖月平均温度',climate:'气候与生活条件','soil-ph':'土壤模型 pH',soil:'土壤与根区条件','surface-water':'开阔水面像元证据',water:'水源与实际供水',season:'季节与生长窗口',limits:'这条证据能说明什么'};
function clause(text,at){let start=clamp(at,0,text.length),end=start;while(start>0&&!/[，,。！？!?；;：:\n]/.test(text[start-1]))start--;while(end<text.length&&!/[，,。！？!?；;：:\n]/.test(text[end]))end++;return {start,end,text:text.slice(start,end).trim()};}
function indexData(data){
  if(!data||typeof data!=='object')return {countries:new Map(),regions:new Map(),samples:[]};
  let value=cache.get(data);if(value)return value;
  value={countries:new Map(list(data.world?.features).map(f=>[f.properties?.id,f.properties])),regions:new Map(list(data.globalEvidence?.distribution?.regions?.features).map(f=>[f.properties?.code,f.properties])),samples:list(data.regionalEnvironment?.regions)};cache.set(data,value);return value;
}
function beatAt(chapter,offset){let start=0,index=0;for(const [i,beat]of list(chapter.beats).entries()){if(offset>=start)index=i;else break;start+=String(beat.text||'').length;}return index;}
function sampleAt(index,focus,plantId){if(!finite(focus?.lon)||!finite(focus?.lat))return null;return index.samples.find(r=>Math.abs(r.lon-focus.lon)<.00001&&Math.abs(r.lat-focus.lat)<.00001&&list(r.cropIds).includes(plantId))||null;}
function currentTopic(beat,text,at,locationName){
  const current=clause(text,at),raw=[];
  for(const [topic,regex]of TERMS){regex.lastIndex=0;for(const match of text.matchAll(regex))if(match.index<=at&&match.index>=current.start&&match.index<current.end)raw.push({topic,at:match.index,length:match[0].length});}
  raw.sort((a,b)=>a.at-b.at||b.length-a.length);const cues=[];for(const candidate of raw)if(!cues.some(cue=>candidate.at>=cue.at&&candidate.at<cue.at+cue.length))cues.push(candidate);
  if(locationName){const point=text.indexOf(locationName);if(point>=current.start&&point<=at)cues.push({topic:'location',at:point,length:locationName.length});}
  cues.sort((a,b)=>a.at-b.at||a.length-b.length);
  const topic=cues.at(-1)?.topic||'overview';
  return {topic:topic==='country-production'&&beat.action==='overview'?'world-production':topic,clause:current};
}
function compactNumber(value,unit=''){return finite(value)?value.toLocaleString('zh-CN',{maximumFractionDigits:2})+(unit?' '+unit:''):'缺项';}
function numeric(field,label,value,unit,dataset,period,sourceUrl,extra={}){return {field,label,value:finite(value)?value:null,unit,dataset,period,sourceUrl,status:finite(value)?'available':'missing',...extra};}
function documented(field,label,value,dataset,period,sourceUrl,status='documented'){return {field,label,value:typeof value==='string'&&value?value:null,unit:'',dataset,period,sourceUrl,status:value?status:'missing'};}

// Manual steps describe the current map selection, independently of the old
// recording's mode, country and figures. A map label is only a geographic pointer.
function manualObservation({chapter,recording,currentTime,plant,production,distribution,profile,data,mode,metric,selected,previewStep}){
  const plantId=plant?.id||chapter.cropId,p=production??list(data?.globalEvidence?.production?.plants).find(r=>r.cropId===plantId),b=distribution??list(data?.globalEvidence?.distribution?.plants).find(r=>r.cropId===plantId),environment=profile??list(data?.environment?.profiles).find(r=>r.id===plantId),indices=indexData(data);
  const productionMode=mode==='production',viewMode=productionMode?'production':'botanical',area=metric==='area',field=area?'areaHa':'value',time=Math.max(0,finite(currentTime)?currentTime:0),step=Math.round(clamp(previewStep??beatAt(chapter,characterAtTime(chapter,recording,time)),0,2));
  const top=list(p?.records).filter(r=>finite(r[field])&&r[field]>0).slice().sort((a,b)=>b[field]-a[field]||String(a.iso3).localeCompare(String(b.iso3)))[0];
  const code=step===0?null:typeof selected==='string'?selected:selected===undefined?(productionMode?top?.iso3:b?.nativeCodes?.[0])||null:null,row=list(p?.records).find(r=>r.iso3===code),region=indices.regions.get(code),label=countryLabel(code),country=indices.countries.get(code)||indices.countries.get(label?.id);
  const metadata=productionMode?data?.globalEvidence?.production?.metadata:data?.globalEvidence?.distribution?.metadata,period=productionMode?String(p?.year??metadata?.year??'来源年份未载入'):'WCVP v'+(metadata?.version||'16')+' · '+(metadata?.sourceExtractedAt||'2026-06-04'),source=productionMode?metadata?.sourceUrl||FAO:b?.sourceUrl||WCVP;
  const unit=area?'公顷':'吨',dataset=productionMode?'FAOSTAT QCL':'Kew WCVP',available=b?.status==='available',plantName=plant?.name||b?.scientificName||p?.itemNameZh||'本植物';
  let target={kind:'global',code:null,lon:null,lat:null,label:'全球地图',countryCode:null,regionId:null,coordinateMeaning:'全局比较，不是植株或农田观测点'};
  if(code&&productionMode&&country&&label&&finite(label.lon)&&finite(label.lat))target={kind:'country',code,lon:label.lon,lat:label.lat,label:row?.nameZh||label.nameZh,countryCode:code,regionId:null,coordinateMeaning:'已有底图的国家／地区标签位置，不是农田、植株或气象观测点'};
  if(code&&!productionMode&&region&&finite(region.labelLon)&&finite(region.labelLat))target={kind:'botanical-region',code,lon:region.labelLon,lat:region.labelLat,label:region.nameZh||region.name||code,countryCode:null,regionId:null,coordinateMeaning:region.labelMeaning||'已有植物地理区的地图标签位置，不是植物观测坐标'};
  let values=[],topic=step===0?productionMode?'world-production':'overview':step===1?'location':'climate',title=step===2?'环境知识与证据边界':TITLES[topic],why='',scopeNote=productionMode?'国家／地区年度统计，非具体农田或野生分布；不能仅凭国家总量证明环境因果。':'植物地理区是记录单元，可能跨越国家；原生、引入野生和人工栽培分别理解，记录不表示整区连续覆盖。';
  if(step===0){
    if(productionMode){
      values=[numeric(area?'worldArea':'worldProduction',area?'来源全球收获面积':'来源全球总产量',p?.worldTotal?.[field],unit,dataset,period,source),numeric('positiveCountryCount',area?'有正收获面积的统计地区':'有正产量的统计地区',p?list(p.records).filter(r=>finite(r[field])&&r[field]>0).length:null,'个',dataset,period,source)];
      why=(p?.itemNameZh||plantName)+'：当前地图比较'+(area?'收获面积':'产量')+'。'+(p?.mappingNote||'来源全球总量与国家／地区记录分别保留。');
    }else{
      values=['native','introduced'].map(field=>numeric(field+'RegionCount',field==='native'?'原生类记录区':'引入野生记录区',available?list(b[field+'Codes']).length:null,'个植物地理区',dataset,period,source,{status:available?'available':b?.status||'missing'}));
      why=available?plantName+'的原生与引入野生记录分别着色；这是来源区域记录，不是农业产量。':'本条目没有接入可用的统一全球分布数据，地图不会补造范围。';
    }
  }else if(step===1){
    if(productionMode){
      values=[numeric(area?'countryArea':'countryProduction',(row?.nameZh||target.label)+(area?'收获面积':'产量'),row?.[field],unit,dataset,period,source,{geographyCode:code||null})];
      why=code?'核对当前选择的'+(row?.nameZh||target.label)+'与'+(area?'公顷':'吨')+'单位；这个国家／地区总量不能定位具体农田。':'当前没有选择可核对的国家／地区；不沿用录音中的旧地区。';
    }else{
      const status=!available?null:list(b.nativeCodes).includes(code)?'原生类记录':list(b.introducedCodes).includes(code)?'引入野生记录':list(b.extinctCodes).includes(code)?'已灭绝记录':list(b.doubtfulCodes).includes(code)?'存疑记录':code?'本快照未记录':null;
      values=[documented('botanicalRecord','当前区域',status,dataset,period,source,available?status==='本快照未记录'?'unrecorded':'available':b?.status||'missing')];
      why=code?'看'+target.label+'：'+(status||'当前记录缺项')+'。'+(b?.cultivatedOriginContext?'该植物存在驯化来源语境，应与今天的野生和栽培分布分开理解。':'引入野生不等同人工栽培；区域出现记录不代表处处生长。'):'当前缺少可用记录区，不沿用农业统计中的国家定位。';
    }
  }else{
    const profileSources=list(environment?.sources).map(s=>typeof s==='string'?s:s?.url).filter(Boolean),reference=profileSources[0]||list(plant?.sources)[0]||source,summary=environment?.summary||plant?.needs||b?.climateDescriptionZh;
    values=[documented('environmentSummary','植物环境知识',summary,'植物与环境文献','定性知识，非当前区域测量',reference)];
    if(environment?.soil)values.push(documented('rootzone','根区条件',environment.soil.drainage||environment.soil.texture,'根区与植物文献','定性解释，非当前区域土壤测量',profileSources[1]||reference));
    if(environment?.water?.summary)values.push(documented('waterSupply','供水线索',environment.water.summary,'水源与植物文献','定性解释，非实际灌溉量',profileSources[1]||reference));
    why=(environment?.misconception||plant?.limits||'需要进一步核对地点、品种与实际管理。')+' 这些是植物层面的环境解释，不能由'+(productionMode?'国家总量':'区域出现记录')+'直接证明当地土壤、水源或全部土地适生。';
    scopeNote='当前'+(target.kind==='global'?'全球图':target.label)+'只作地理参照；没有与本选择严格匹配的实测环境记录时，不借用录音中的气候格点、土壤或水面像元。';
  }
  const readout=values.map(v=>v.label+'：'+(typeof v.value==='number'?compactNumber(v.value,v.unit):v.value??(v.status==='unsupported'?'本数据集不覆盖':'缺项'))).join(' · '),status=values.some(v=>v.status==='unsupported')?'unsupported':values.some(v=>v.status==='missing')?'missing':'available';
  return {key:[chapter.id,'manual',step,viewMode,metric,code||'world'].join(':'),chapterId:chapter.id,beatIndex:step,mode:viewMode,metric,recordedMetric:'production',metricMismatch:false,preview:true,previewStep:step,topic,title,target,lookAt:target.kind==='global'?'先看当前图例与单位，再读全球证据。':'看'+target.label+'的边界与当前高亮，再核对数据单位。',why,caption:why,evidenceText:why,readout,values,scopeNote,dataNote:'静音步骤预览 · '+[values[0]?.dataset,values[0]?.period].filter(Boolean).join(' · '),status,characterOffset:null,beatCharacterOffset:null,currentTime:time,sourceLinks:[...new Set(values.map(v=>v.sourceUrl))].filter(url=>typeof url==='string'&&/^https?:/.test(url)).slice(0,4),timing:'manual-step-preview',suitabilityComputed:false};
}

/** Pure narrated map observation. Call on the existing audio timeupdate/seek
 * events. `data` is the current atlas, while production/distribution/profile
 * are the current plant records already used by the map. No network or timer. */
export function resolveMapObservation({chapter,recording,currentTime=0,plant,production,distribution,profile,data,mode='botanical',metric='production',selected,preview=false,previewStep}={}){
  if(!chapter?.text||!list(chapter.beats).length)return null;
  if(preview)return manualObservation({chapter,recording,currentTime,plant,production,distribution,profile,data,mode,metric,selected,previewStep});
  const time=Math.max(0,finite(currentTime)?currentTime:0),offset=characterAtTime(chapter,recording,time),beatIndex=beatAt(chapter,offset),beat=chapter.beats[beatIndex],text=String(beat.text||''),startOffset=chapter.beats.slice(0,beatIndex).reduce((sum,b)=>sum+String(b.text||'').length,0),local=clamp(offset-startOffset,0,text.length),viewMode=beat.mode||mode,indices=indexData(data),plantId=chapter.cropId||plant?.id||null;
  const p=production??list(data?.globalEvidence?.production?.plants).find(p=>p.cropId===plantId),b=distribution??list(data?.globalEvidence?.distribution?.plants).find(p=>p.cropId===plantId),row=list(p?.records).find(r=>r.iso3===beat.regionKey),region=indices.regions.get(beat.regionKey),sample=sampleAt(indices,beat.focus,plantId),country=indices.countries.get(sample?.countryIso3||beat.regionKey);
  const locationName=sample?.name|| (viewMode==='production'?row?.nameZh:region?.nameZh)||beat.evidence?.regionName||'',mentionAliases=[locationName,row?.nameZh,region?.nameZh,sample?.name,sample?.countryIso3==='CHN'?'中国':null].filter(Boolean);
  const mention=mentionAliases.map(name=>({name,at:text.indexOf(name)})).filter(hit=>hit.at>=0).sort((a,b)=>a.at-b.at)[0];
  let target={kind:'global',code:null,lon:null,lat:null,label:'全球地图',countryCode:null,regionId:null,coordinateMeaning:'全局比较，不是植株或农田观测点'};
  const previous=chapter.beats[beatIndex-1],inherited=previous?.regionKey===beat.regionKey&&previous?.focus?.lon===beat.focus?.lon&&previous?.focus?.lat===beat.focus?.lat;
  const located=preview&&beat.action==='region'||inherited||beat.action==='environment'||beatIndex>0&&beat.action!=='region'||mention&&local>=mention.at;
  if(beat.regionKey&&finite(beat.focus?.lon)&&finite(beat.focus?.lat)&&located){
    target={kind:sample?'teaching-point':viewMode==='production'?'country':'botanical-region',code:beat.regionKey,lon:beat.focus.lon,lat:beat.focus.lat,label:sample?.name||locationName||beat.title||beat.regionKey,countryCode:sample?.countryIso3||(viewMode==='production'?beat.regionKey:null),regionId:sample?.id||null,coordinateMeaning:sample?.pointMeaning||beat.evidence?.labelMeaning||'有来源地区内的教学定位，不是植株、标本或农田观测坐标'};
  }
  const cue=currentTopic(beat,text,local,mention?.name),topic=preview&&beat.action==='region'&&beat.regionKey?'location':cue.topic,current=cue.clause,evidenceText=current.text||text;
  const productionMeta=data?.globalEvidence?.production?.metadata||{},botanicalMeta=data?.globalEvidence?.distribution?.metadata||{},year=p?.year??beat.evidence?.year??productionMeta.year??null,period=String(year??'来源年份未载入'),fao=beat.sources?.find(s=>String(s).includes('fao.org/faostat'))||productionMeta.sourceUrl||FAO,wcvpPeriod='WCVP v'+(botanicalMeta.version||beat.evidence?.version||'16')+' · '+(botanicalMeta.sourceExtractedAt||'2026-06-04'),wcvp=b?.sourceUrl||WCVP;
  let values=[],scopeNote='分布、统计与环境解释使用不同证据；不能由着色或出现记录直接推出全部土地适生。';
  const hasBotanical=b?.status==='available';
  if(viewMode==='production'&&['world-production','positive-count','country-production','area','share','flag','commodity','overview','location'].includes(topic)){
    const worldValue=p?.worldTotal?.value,countryValue=row?.value;
    const previewArea=preview&&metric==='area';
    if(topic==='world-production'||topic==='overview'&&beat.action==='overview')values=[numeric(previewArea?'worldArea':'worldProduction',previewArea?'来源全球收获面积':'来源全球总产量',previewArea?p?.worldTotal?.areaHa:worldValue,previewArea?'公顷':'吨','FAOSTAT QCL',period,fao)];
    if(topic==='positive-count')values=[numeric('positiveCountryCount',previewArea?'有正收获面积的统计地区':'有正产量的统计地区',p?list(p.records).filter(r=>finite(previewArea?r.areaHa:r.value)&&(previewArea?r.areaHa:r.value)>0).length:null,'个','FAOSTAT QCL',period,fao)];
    if(topic==='country-production'||topic==='location')values=[numeric(previewArea?'countryArea':'countryProduction',(row?.nameZh||target.label)+(previewArea?'收获面积':'产量'),previewArea?row?.areaHa:countryValue,previewArea?'公顷':'吨','FAOSTAT QCL',period,fao,{geographyCode:row?.iso3||null})];
    if(topic==='area')values=[numeric('harvestedArea','收获面积',target.kind==='country'?row?.areaHa:p?.worldTotal?.areaHa,'公顷','FAOSTAT QCL',period,fao)];
    if(topic==='share')values=[numeric('sharePercent','占来源全球产量',finite(countryValue)&&finite(worldValue)&&worldValue>0?countryValue/worldValue*100:null,'%','FAOSTAT QCL',period,fao,{derived:true,formula:'countryProduction / sourceWorldProduction * 100'})];
    if(topic==='flag')values=[documented('flag','来源标记',row?.flag?row.flag+' · '+(productionMeta.flags?.[row.flag]||'见来源标记说明'):null,'FAOSTAT QCL',period,fao,row?.flag?'available':'missing')];
    if(topic==='commodity')values=[documented('commodity','统计商品',p?.itemNameZh||p?.itemName||null,'FAOSTAT QCL',period,fao),documented('mapping','条目与商品关系',p?.mappingNote||null,'FAOSTAT QCL',period,fao)];
    scopeNote='国家／地区年度统计，非具体农田或野生分布。图卡保留来源原数，旁白数值经过四舍五入；合并商品不能单独代表其中一个物种。';
  }else if(['native','introduced'].includes(topic)||viewMode==='botanical'&&topic==='overview'&&beat.action==='overview'){
    const fields=topic==='native'?['native']:topic==='introduced'?['introduced']:['native','introduced'];
    values=fields.map(field=>numeric(field+'RegionCount',field==='native'?'原生类记录区':'引入野生记录区',hasBotanical?list(b[field+'Codes']).length:null,'个植物地理区','Kew WCVP',wcvpPeriod,wcvp,{status:hasBotanical?'available':b?.status||'missing'}));
    scopeNote='植物地理区是记录单元，可能跨越国家；原生、引入野生和人工园艺栽培分别理解。没有记录与资料尚未接入都不能当作零分布。';
  }else if(topic==='location'&&viewMode==='botanical'){
    const status=b?.nativeCodes?.includes(beat.regionKey)?'原生类记录':b?.introducedCodes?.includes(beat.regionKey)?'引入野生记录':'该记录状态需核对';
    values=[documented('botanicalRecord','当前区域',status,'Kew WCVP',wcvpPeriod,wcvp,hasBotanical?'available':b?.status||'missing')];
  }
  const monthly=list(sample?.climate?.monthly).filter(m=>finite(m.tMeanC));
  if(['climate','cold-month','warm-month'].includes(topic)){
    if(monthly.length===12){
      const cold=monthly.reduce((a,m)=>m.tMeanC<a.tMeanC?m:a),warm=monthly.reduce((a,m)=>m.tMeanC>a.tMeanC?m:a),source=sample.climate.sourceUrl,epoch=sample.climate.period||'来源时期未载入';
      values=(topic==='cold-month'?[['coldMonth','最冷月平均',cold]]:topic==='warm-month'?[['warmMonth','最暖月平均',warm]]:[['coldMonth','最冷月平均',cold],['warmMonth','最暖月平均',warm]]).map(([field,label,month])=>numeric(field,label,month.tMeanC,'°C','NASA POWER/MERRA-2',epoch,source,{month:month.month,regionId:sample.id,datasetKind:'reanalysis-grid'}));
      scopeNote='对应原讲解地点的长期格点平均，不是当前天气、现场气象站或霜冻日期；也不等于该地区全部地块。';
    }else values=[documented('climateDescription','已审核环境说明',beat.evidence?.climateDescriptionZh||b?.climateDescriptionZh||profile?.temperatureNote||plant?.needs||evidenceText,'植物与环境文献','定性知识，非本地点气候测量',beat.sources?.[0]||wcvp)];
  }
  if(['soil','soil-ph'].includes(topic)){
    if(topic==='soil-ph'&&sample)values=[numeric('soilPh','表土模型 pH',sample.soil?.ph,'pH','ISRIC SoilGrids',sample.soil?.depthCm?'深度 '+sample.soil.depthCm.join('–')+' cm':'0–5 cm 表土模型',sample.soil?.sourceUrl,{regionId:sample.id,datasetKind:sample.soil?.datasetKind,sourceStatus:sample.soil?.status,evidenceLocation:{lon:sample.soil?.sampleLon??sample.lon,lat:sample.soil?.sampleLat??sample.lat}})];
    else values=[documented('rootzone','根区解释',sample?.soil?.summary||profile?.soil?.drainage||profile?.soil?.texture||evidenceText,'根区与植物文献','定性解释，非根旁测量',sample?.soil?.sourceUrl||beat.sources?.[0])];
    scopeNote='表土 pH、质地与实际根层、排水、盐度、通气不是同一指标；缺项保留，不从外观补造土壤数值。';
  }
  if(['water','surface-water'].includes(topic)){
    const water=sample?.water?.surfaceWaterSample;
    if(topic==='surface-water'&&sample)values=[numeric('surfaceWaterOccurrence','开阔水面检出频率',water?.occurrencePct,'%','JRC Global Surface Water',water?.period||'来源时期未载入',water?.sourceUrl,{regionId:sample.id,evidenceLocation:{lon:water?.lon??sample.lon,lat:water?.lat??sample.lat}})];
    else values=[documented('waterSupply','实际供水线索',sample?.water?.type||profile?.water?.summary||evidenceText,'水源与植物文献','定性解释，非实际灌溉量',sample?.water?.sourceUrl||beat.sources?.[0])];
    scopeNote='降雨、开阔水面、地下水、根区可用水和人工灌溉是不同证据；水面检出为零不代表植物没有水源。';
  }
  if(topic==='season')values=[documented('season','生长季线索',profile?.season?.explanation||evidenceText,'植物与环境文献','定性解释，非播期处方',beat.sources?.[0])];
  if(chapter.cropId===null){
    values=[];if(finite(beat.evidence?.availablePlants))values.push(numeric('recordedEditionCount','录音版本接入条目',beat.evidence.availablePlants,'个',viewMode==='production'?'FAOSTAT QCL':'Kew WCVP','录音冻结版本',viewMode==='production'?FAO:WCVP));
    const current=viewMode==='production'?data?.globalEvidence?.production?.plants?.length:data?.globalEvidence?.distribution?.plants?.filter(p=>p.status==='available').length;
    if(finite(current))values.push(numeric('currentAvailableCount','当前已接入条目',current,'个',viewMode==='production'?'FAOSTAT QCL':'Kew WCVP','当前站点数据版本',viewMode==='production'?FAO:WCVP));
    scopeNote='导览录音保留原始版本统计，当前目录可能已扩展；两种数量分别标明，不能把条目数当作独立物种总数。';
  }
  const readout=values.map(v=>v.label+'：'+(typeof v.value==='number'?compactNumber(v.value,v.unit):v.value??(v.status==='unsupported'?'本数据集不覆盖':'缺项'))).join(' · ')||evidenceText;
  const status=viewMode==='botanical'&&b?.status==='unsupported'?'unsupported':values.some(v=>v.status==='missing')?'missing':values.some(v=>v.status==='unsupported')?'unsupported':'available',recordedMetric='production',metricMismatch=!preview&&viewMode==='production'&&metric==='area';
  const dataNote=(preview?'静音步骤预览 · ':'')+(values[0]?[values[0].dataset,values[0].period].filter(Boolean).join(' · '):'原文解释 · 不补造数值')+(metricMismatch?' · 录音讲产量，当前面积图层需另行对照':'');
  return {key:[chapter.id,beatIndex,topic,current.start,target.kind,target.code||'world',preview?'preview-'+metric:'recording'].join(':'),chapterId:chapter.id,beatIndex,mode:viewMode,metric,recordedMetric,metricMismatch,preview:preview===true,topic,title:TITLES[topic]||TITLES.overview,target,
    lookAt:target.kind==='global'?'先看全球图例，再读当前证据。':'看'+target.label+'的边界与当前高亮，再核对数据单位。',why:evidenceText,caption:captionAtTime(chapter,recording,time,{startOffset,endOffset:startOffset+text.length}),evidenceText,readout,values,scopeNote,dataNote,status,characterOffset:offset,beatCharacterOffset:local,currentTime:time,sourceLinks:[...new Set([...values.map(v=>v.sourceUrl),...list(beat.sources)])].filter(url=>typeof url==='string'&&/^https?:/.test(url)).slice(0,4),timing:'provider-cues-with-proportional-character-estimate',suitabilityComputed:false};
}
