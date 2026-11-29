import {resolveRegionalObservation} from './regional-observation-model.js';

export const WORKED_EXAMPLE_ID='region-worked-punjab-v1';
export const WORKED_EXAMPLE_CLASS='regional-worked-punjab';
export const WORKED_EXAMPLE_REGION='punjab-india';
const USDA_PH='https://www.nrcs.usda.gov/sites/default/files/2022-10/National-Agronomy-Manual.pdf';
const USDA_TEXTURE='https://www.nrcs.usda.gov/sites/default/files/2022-09/SSM-ch3.pdf';
const EVIDENCE=['climate','soil','water'];
const finite=value=>typeof value==='number'&&Number.isFinite(value);
const list=value=>Array.isArray(value)?value:[];
const round=(value,digits=1)=>Math.round((value+Number.EPSILON)*10**digits)/10**digits;
const clone=value=>JSON.parse(JSON.stringify(value));
function spokenNumber(value,digits=1){
  const rounded=round(value,digits),parts=String(rounded).split('.'),n=Number(parts[0]),d='零一二三四五六七八九';
  if(n<0||n>=100)throw new RangeError('Worked-example spoken number must be between zero and 99');
  const whole=n<10?d[n]:(n<20?'十':d[Math.floor(n/10)]+'十')+(n%10?d[n%10]:'');
  return whole+(parts[1]?'点'+[...parts[1]].map(x=>d[Number(x)]).join(''):'');
}
function inputs(data){
  const region=data?.regionalEnvironment?.regions?.find(row=>row.id===WORKED_EXAMPLE_REGION);
  const original=data?.regionalNarration?.chapters?.find(row=>row.id==='region-course-punjab-india-v2');
  const month=n=>region?.climate?.monthly?.find(row=>row.month===n);
  if(!region||!original||![month(1)?.tMeanC,month(6)?.tMeanC,month(7)?.precipMmDay,region.soil?.ph,region.soil?.sandPct,region.soil?.clayPct,region.water?.surfaceWaterSample?.occurrencePct].every(finite))throw new TypeError('The frozen Punjab climate, soil and water evidence is required');
  if(region.soil.status!=='available'||region.soil.depthCm?.join(',')!=='0,5'||region.soil.ph<=7)throw new TypeError('This worked example requires the documented 0–5 cm alkaline soil layer');
  const water=region.water.surfaceWaterSample;if(water.occurrencePct<0||water.occurrencePct>100)throw new RangeError('Missing satellite water is not zero');
  return {region,original,month,water};
}
function sourcesFor(region,original){
  const all=[...list(original.sources),{title:'NASA POWER：旁遮普长期气候原数',url:region.climate.sourceUrl,supports:'2001–2025月平均空气温度与平均日降水率；非实时天气或农田观测。'},
    {title:'USDA NRCS：土壤酸碱度的中性、酸性与碱性参照',url:USDA_PH,supports:'pH 7为中性参照，较小为酸性、较大为碱性；非旁遮普当地测量。'},
    {title:'USDA NRCS：砂、粉、黏粒与土壤质地',url:USDA_TEXTURE,supports:'砂、粉、黏粒是不同粒径组；质地描述其质量比例，非排水实测。'}];
  const seen=new Set();return all.filter(row=>row?.url&&!seen.has(row.url)&&seen.add(row.url)).map(row=>({...row}));
}
function cue(beat,anchor,phase,field,extra={}){
  const anchorOffset=beat.text.indexOf(anchor);if(anchorOffset<0)throw new TypeError('Worked-example anchor is absent: '+anchor);
  return {anchor,anchorOffset,phase,field,...extra};
}

// One additive recording, generated only from the atlas's frozen original
// evidence. Existing chapter text, audio and source coordinates are untouched.
export function buildRegionalWorkedExample(data){
  const {region,original,month,water}=inputs(data),soil=region.soil;
  const text=[
    `先在亚洲找到印度，再看北部的旁遮普平原。问题是：同一地区，稻麦为什么能轮换？看红色气温线：NASA二〇〇一年至二〇二五年气候格点中，一月月均温约${spokenNumber(month(1).tMeanC)}摄氏度，六月月均温约${spokenNumber(month(6).tMeanC)}摄氏度。月均温是多年同一月份的平均，不是今天的温度。再看蓝色降水柱：七月平均日降水约${spokenNumber(month(7).precipMmDay)}毫米，这是把长期雨量平均到每天，不是每天都下这么多，也不是月总量。水稻利用暖季，小麦利用较凉季节；温度与雨季提供生长窗口，但最热月份不一定最适合开花。`,
    `再看附近单独标出的土壤采样格。零到五厘米，只指地表下面这一薄层，不是全部根层。酸碱度用pH表示，七为中性，小于七偏酸，大于七偏碱。本模型的酸碱度约${spokenNumber(soil.ph)}，偏碱；这不是盐度。砂粒较粗，黏粒较细；本模型砂粒约百分之${spokenNumber(soil.sandPct,0)}，黏粒约百分之${spokenNumber(soil.clayPct,0)}。它们帮助描述土壤质地，却不能直接证明实际排水。稻田留水和小麦根区通气，要按季节管理；根也需要氧气。`,
    `最后看约三十米的卫星水面像元。一九八四年至二〇二四年的开阔水面出现频率为${spokenNumber(water.occurrencePct,0)}，只说明这个像元没检出开阔水面，不表示土里没水或井里没水。地区文献记载旁遮普稻麦系统有灌溉，也面临地下水压力。现在能作出的解释是：不同季节提供水热窗口，灌排改变根区，供水支持生产。仍未知的是具体田块的根层、盐分和持续供水情况。下一步回到印度国家产量图：国家统计能说明生产规模，不能证明这个点是稻田，更不能证明所有土地适宜。`
  ];
  // The final wording is specific to the preserved zero sample. Fail closed if
  // a future evidence revision changes its meaning instead of keeping old audio.
  if(water.occurrencePct!==0||region.climate.period!=='2001–2025'||water.period!=='1984–2024')throw new TypeError('Worked-example evidence period or zero-water interpretation has changed');
  const titles=['读懂冷暖与雨季，再解释稻麦轮换','先认表土、酸碱与质地，再看根区','区分水面与供水，再回到国家统计'];
  const explanations={climate:'冷暖与雨季提供不同生长窗口；水稻利用暖季，小麦利用较凉季节，仍需匹配生育阶段。',soil:'pH和质地是表土背景；实际留水、排水与根区通气仍受灌排、根层和季节影响。',water:'灌溉帮助解释稻麦生产；水面频率不测量实际供水，国家产量不证明本点是农田。'};
  const beats=text.map((value,index)=>({title:titles[index],lessonStep:index,text:value,action:{regionId:region.id,cropId:'rice',evidence:EVIDENCE[index],lon:region.lon,lat:region.lat,teachingContext:'terrestrial',teachingClaim:explanations[EVIDENCE[index]]}}));
  const anchors=[
    [['先在亚洲找到印度','location','location'],['一月月均温','january','temperature',{months:[1]}],['六月月均温','june','temperature',{months:[6]}],['月均温是多年','climate-definition','location'],['再看蓝色降水柱','rainfall','rainfall',{months:[7]}],['七月平均日降水','rainfall','rainfall',{months:[7]}],['这是把长期雨量平均到每天','rain-definition','location'],['水稻利用暖季','season','season',{months:[1,6]}]],
    [['再看附近单独标出的土壤采样格','soil-location','soil-depth'],['零到五厘米','soil-depth','soil-depth'],['酸碱度用pH表示','ph-definition','location'],['本模型的酸碱度','ph-local','ph'],['这不是盐度','ph-limits','location'],['砂粒较粗','texture-definition','location'],['本模型砂粒','sand-local','texture',{fields:['sandPct']}],['黏粒约百分之','clay-local','texture',{fields:['clayPct']}],['它们帮助描述土壤质地','texture-limits','location'],['稻田留水','root-mechanism','root-zone']],
    [['最后看约三十米','water-pixel','location'],['开阔水面出现频率为','water-zero','surface-water'],['只说明这个像元','water-zero-meaning','surface-water'],['地区文献记载','irrigation','water-supply'],['现在能作出的解释是','inference','water-supply'],['仍未知的是','unknown','water-limits'],['下一步回到印度国家产量图','national-scale','location']]
  ];
  const workedCues=beats.map((beat,index)=>anchors[index].map(([anchor,phase,field,extra])=>cue(beat,anchor,phase,field,extra)));
  return {id:WORKED_EXAMPLE_ID,classId:WORKED_EXAMPLE_CLASS,regionId:region.id,cropId:'rice',cropIds:['rice','wheat'],title:'跟着真实证据解释一次：印度旁遮普的稻麦轮换',text:text.join(''),beats,explanations,sources:sourcesFor(region,original),workedCues,
    spokenFacts:[{kind:'temperature-seasonality',months:[1,6],values:[month(1).tMeanC,month(6).tMeanC],spokenValues:[round(month(1).tMeanC),round(month(6).tMeanC)],unit:'°C',sourceUrl:region.climate.sourceUrl},
      {kind:'rainfall-seasonality',months:[7],values:[month(7).precipMmDay],spokenValues:[round(month(7).precipMmDay)],unit:'mm/天',sourceUrl:region.climate.sourceUrl},
      {kind:'soil-ph',values:[soil.ph],unit:'pH',sourceUrl:soil.sourceUrl},{kind:'soil-texture',fields:['sandPct','clayPct'],values:[soil.sandPct,soil.clayPct],spokenValues:[round(soil.sandPct,0),round(soil.clayPct,0)],unit:'%',sourceUrl:soil.sourceUrl},
      {kind:'soil-depth',values:[...soil.depthCm],unit:'cm',sourceUrl:soil.sourceUrl},{kind:'surface-water',values:[water.occurrencePct],unit:'%',period:water.period,sourceUrl:water.sourceUrl}],
    purpose:'示范如何把事实、机制解释和仍未知条件分开；不是新增物种分布记录或种植处方。',sourceChapterId:original.id,pointMeaning:region.pointMeaning};
}

export function buildWorkedExamplePack(data,recording=null){
  const chapter=buildRegionalWorkedExample(data);
  if(recording&&(recording.id!==chapter.id||!recording.file||!list(recording.cues).length||recording.cues.map(item=>item.text).join('')!==chapter.text))throw new TypeError('The additive recording must match this exact worked-example transcript');
  return {chapters:[chapter],manifest:{chapters:recording?[clone(recording)]:[]}};
}

export function getWorkedExampleSummary(data){
  const {region,month,water}=inputs(data);
  const fact=`${region.climate.period}格点：1月${month(1).tMeanC}°C、6月${month(6).tMeanC}°C；7月${month(7).precipMmDay}mm/天。表土pH ${region.soil.ph}；开阔水面频率${water.occurrencePct}%。`;
  const inference='冷暖与雨季提供不同生长窗口，灌排改变根区，额外供水帮助支撑稻麦生产。';
  const unknown='田块根层、盐分、实际灌溉量和持续供水未测，不能由国家产量确认本点种植或适生。';
  return {chapterId:WORKED_EXAMPLE_ID,classId:WORKED_EXAMPLE_CLASS,regionId:region.id,cropId:'rice',title:'用一条真实证据链解释旁遮普稻麦',question:'同一地区为什么能在不同季节安排水稻和小麦？',fact,inference,unknown,
    chain:[{title:'整体环境',text:'纬度和季节提供日照背景；相同地点一年里的冷热和雨量仍会变化。'},
      {title:'当地气候',text:`NASA ${region.climate.period}格点：1月${month(1).tMeanC}°C、6月${month(6).tMeanC}°C；7月平均日降水${month(7).precipMmDay}mm/天。`},
      {title:'表土与根区',text:`附近独立土壤格点的0–5cm预测：pH ${region.soil.ph}，砂粒${region.soil.sandPct}%、黏粒${region.soil.clayPct}%；实际根层与排水仍要另查。`},
      {title:'额外供水',text:`${water.period}卫星水面频率${water.occurrencePct}%不等于根区无水；地区文献提供灌溉与地下水压力的线索。`},
      {title:'国家分布证据',text:'印度国家稻谷产量说明生产规模，不证明旁遮普这个教学点就是稻田，也不代表全部土地适宜。'}],
    conclusion:inference,limits:[unknown,'气候格、表土格与约30米水面像元各有独立尺度；均不是现场植株记录。'],sources:sourcesFor(region,data.regionalNarration.chapters.find(row=>row.id==='region-course-punjab-india-v2')),
    returnTarget:{stage:'map',location:{cropId:'rice',mode:'production',metric:'production',selected:'IND',tourIndex:1,fullMap:false}}};
}

// The optional observation override is consumed by the same globe renderer.
// Definitions carry no local numeric values: pH 7 is a general reference, not
// a second Punjab measurement. All cue state is reconstructed from the clock.
export function resolveWorkedExampleReadout({scene={},region,chapter}={}){
  if(!region||chapter?.id!==WORKED_EXAMPLE_ID||scene.view==='home')return null;
  const step=Math.max(0,Math.min(2,Number(scene.step)||0)),clock=scene.observation||{},beat=chapter.beats[step],text=clock.text||beat.text,at=Math.max(0,Math.min(text.length,Number(clock.characterOffset)||0));
  const base=resolveRegionalObservation({scene,region,chapter});if(!base)return null;
  let selected=null;for(const item of chapter.workedCues[step])if(item.anchorOffset<=at)selected=item;else break;
  if(selected&&clock.caption&&!clock.caption.includes(selected.anchor))selected=null;
  const phase=selected?.phase||'overview',field=selected?.field||'location',values=[],months=selected?.months||[];
  let sourceUrl=base.sourceUrl,period=base.period,dataNote=base.dataNote,readout='',fact='',inference='',unknown='',title=beat.title;
  const add=(field,name,value,unit,sourceUrl,month)=>{if(finite(value))values.push({field,name,value,unit,sourceUrl,...month?{month}:{}});};
  if(field==='temperature'||field==='rainfall'||field==='season'){
    const metric=field==='rainfall'?'precipMmDay':'tMeanC';sourceUrl=region.climate.sourceUrl;period=region.climate.period;dataNote='NASA POWER/MERRA-2 · 长期格点平均';
    for(const month of months){const row=region.climate.monthly.find(row=>row.month===month);add(metric,month+'月'+(metric==='tMeanC'?'月均温':'平均日降水'),row?.[metric],metric==='tMeanC'?'°C':'mm/天',sourceUrl,month);}
    fact=values.map(value=>value.name+' '+value.value+value.unit).join('；');inference=field==='rainfall'?'较多雨水出现在暖季，但日平均不能说明每天降雨或根区实际供水。':'水稻与小麦可利用不同季节，月均温不能排除关键阶段热害或霜冻。';unknown='还需品种、生育期和实际供水资料。';
  }else if(field==='ph'||field==='texture'||field==='soil-depth'){
    sourceUrl=region.soil.sourceUrl;period=region.soil.period;dataNote='独立土壤格点 · 250m预测 · 0–5cm';
    if(field==='ph')add('ph','表土pH',region.soil.ph,'',sourceUrl);
    if(field==='texture')for(const name of selected?.fields||['sandPct','clayPct'])add(name,name==='sandPct'?'砂粒质量比':'黏粒质量比',region.soil[name],'%',sourceUrl);
    if(field==='soil-depth'){add('depthMinCm','模型层上界',region.soil.depthCm[0],'cm',sourceUrl);add('depthMaxCm','模型层下界',region.soil.depthCm[1],'cm',sourceUrl);}
    fact=field==='soil-depth'?'0–5cm是模型的表土深度，不是全部根层。':values.map(value=>value.name+' '+value.value+value.unit).join('；');inference=field==='ph'?'以pH7为参照，本模型偏碱；pH不是盐度。':field==='texture'?'颗粒粗细比例描述质地，不能单独证明实际排水。':'先分清模型深度，再检查植物真正利用的根区。';unknown='根层厚度、盐分和田间排水尚未测量。';
  }else if(field==='surface-water'){
    const water=region.water.surfaceWaterSample;sourceUrl=water.sourceUrl;period=water.period;dataNote='JRC GSW · 约30m独立像元';add('occurrencePct','开阔水面出现频率',water.occurrencePct,'%',sourceUrl);fact='这一像元的开阔水面出现频率为'+water.occurrencePct+'%。';inference='零表示没检出开阔水面，不表示土壤、井水或灌溉没有供水。';unknown='该像元不测地下水、根区含水率或灌溉量。';
  }else{
    const definitions={
      'ph-definition':['pH7是中性参照；小于7偏酸，大于7偏碱。','这是通用读数规则，不是当地pH测量。',USDA_PH],
      'ph-limits':['pH与盐度是不同指标。','土壤偏碱不能直接换算成含盐量。',USDA_PH],
      'texture-definition':['砂粒较粗，黏粒较细。','质量比例描述颗粒组成，实际水气条件还受结构和管理影响。',USDA_TEXTURE],
      'texture-limits':['质地比例与实际排水分开理解。','根区的水与空气需要另看结构、土层和灌排。',USDA_TEXTURE],
      'climate-definition':['月均温是多年同一月份的平均。','长期平均不等于今天的天气，也不能排除一次极端天气。',region.climate.sourceUrl],
      'rain-definition':['平均日降水单位为mm/天，非月总量。','平均到每天不等于每天都下相同的雨。',region.climate.sourceUrl],
      'water-pixel':['这里观察的是约30米水面像元。','水面记录与土壤水、地下水、灌溉量分别理解。',region.water.surfaceWaterSample.sourceUrl]
    };
    if(definitions[phase]){[fact,inference,sourceUrl]=definitions[phase];period='通用概念与数据单位';dataNote='读数方法 · 非新增当地测量';unknown='仍需回到对应来源、时期和实际生长位置。';}
    else if(phase==='root-mechanism'){fact='稻田留水与小麦根区通气需要按季节管理。';inference='根也需要氧气，孔隙长期满水会限制气体交换。';unknown='本项目没有这块田的根区含水率和氧气实测。';sourceUrl=chapter.sources.find(row=>/ricetoday.irri.org/.test(row.url))?.url||null;period='植物与灌排机制';dataNote='机制示意 · 非根区测量';}
    else if(phase==='irrigation'||phase==='inference'){fact='地区文献描述稻麦灌溉系统及地下水压力。';inference='冷热季节提供窗口，灌排改变根区，额外供水支持生产。';unknown='尚不清楚具体田块的抽水量、盐分和持续供水。';sourceUrl=region.water.sourceUrl;period='地区农业与水文文献';dataNote='文献证据 · 非本田灌溉量';}
    else if(phase==='unknown'||phase==='national-scale'){fact='印度国家产量是国家年度汇总；这里是环境教学点。';inference='国家生产规模不能缩成这个点的农田记录或地块适生结论。';unknown='仍需当地根层、盐分、水源持续性及田间调查。';sourceUrl=region.relations.find(row=>row.cropId==='rice')?.sourceUrl||null;period=String(region.relations.find(row=>row.cropId==='rice')?.year||'');dataNote='国家统计与田块条件分开';}
    else{fact=step===0?'先定位亚洲、印度和旁遮普。':'先认清当前地区与这一组证据的尺度。';inference=chapter.explanations[EVIDENCE[step]];unknown='教学位置不是植株记录，也不代表全部田块。';
      sourceUrl=step===0?region.climate.sourceUrl:step===1?region.soil.sourceUrl:region.water.sourceUrl;
      period=step===0?region.climate.period:step===1?region.soil.period:'';
      dataNote=step===0?'地区环境教学定位':step===1?'表土模型背景 · 非本点测量':'地区水文与农业文献 · 非本田供水测量';}
  }
  title={location:'定位印度旁遮普',january:'一月月均温',june:'六月月均温',rainfall:'七月平均日降水','climate-definition':'怎么读月均温','rain-definition':'怎么读日降水',season:'稻麦的不同生长季','soil-location':'独立土壤采样格','soil-depth':'表土有多深','ph-definition':'pH中性参照','ph-local':'当地表土酸碱度','ph-limits':'酸碱度不是盐度','texture-definition':'认清砂粒与黏粒','sand-local':'砂粒质量比例','clay-local':'黏粒质量比例','texture-limits':'质地与实际排水','root-mechanism':'根区也需要空气','water-pixel':'认清水面像元','water-zero':'水面像元频率','water-zero-meaning':'零不等于没有供水',irrigation:'实际供水依据',inference:'连起稻麦轮换',unknown:'还需核实什么','national-scale':'回到国家统计'}[phase]||['先定位地区气候','先看表土与根区','先分清水面与供水'][step];
  readout=fact;
  const visual={temperature:'temperature',rainfall:'rainfall',season:'temperature',ph:'ph',texture:'texture','soil-depth':'depth','root-zone':'roots','surface-water':'surface','water-supply':'roots'}[field]||'location';
  return {...base,key:[chapter.id,step,phase,selected?.anchorOffset??'caption'].join(':'),field,phase,title,readout,fact,inference,unknown,why:inference,values,months:[...months],sourceUrl,period,dataNote,visual,numeric:values.length>0,
    evidenceText:clock.caption||base.evidenceText,caption:clock.caption||base.evidenceText,lookAt:field==='ph'||field==='texture'||field==='soil-depth'?'看单独标出的土壤采样格；不移动气候点。':field==='surface-water'?'看卫星水面像元；零不是没有可用水。':'看当前地区、植物和对应证据；完整解释在底部。'};
}
