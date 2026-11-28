// Literal observation cues, not a trait-to-climate prediction engine. The
// recorded text supplies every claim; geometry supplies whether a target exists.
const SPORE_PLANTS=new Set(['treefern','birdsnestfern','maidenhair','horsetail','clubmoss','resurrection','sphagnum','liverwort','hornwort']);
const BRYOPHYTES=new Set(['sphagnum','liverwort','hornwort']);
const GYMNOSPERMS=new Set(['ginkgo','scotspine','norwayspruce','coastredwood','dawnredwood','cedar','cycad','welwitschia']);
const GRAINS=new Set(['rice','wheat','maize','barley','oats','rye','sorghum','foxtail','pearl','teff','fonio','proso']);
const FERN_LEAVES=new Set(['treefern','birdsnestfern','maidenhair']);
// These comparisons literally name a different plant or life form in the
// reviewed recordings. Keep its anatomy from being applied to the current one.
const COMPARISON_REFERENCES={ginkgo:['被子植物'],cassava:['马铃薯'],taro:['莲'],banana:['果树','木本'],waterlily:['莲'],norwayspruce:['赤松'],coastredwood:['巨杉','水杉'],clove:['木犀科丁香'],sugarcane:['玉米','高粱'],barley:['小麦'],beetroot:['糖用甜菜','莙荙菜']};
export const PLANT_OBSERVATION_ORGANS=Object.freeze(['root','storage-root','stem','rhizome','tuber','corm','pseudostem','leaf','frond','leaflike','stemlike','flower','fruit','seed','cone','spore','thallus','bulb','reproductive','propagule','fibre']);
const ORGAN_LABELS={root:'根', 'storage-root':'储藏根',stem:'茎与枝干',rhizome:'根茎（地下茎）',tuber:'块茎',corm:'球茎',pseudostem:'叶鞘组成的假茎',leaf:'叶',frond:'蕨叶',leaflike:'叶状结构',stemlike:'茎状结构',flower:'花与花序',fruit:'果实',seed:'种子',cone:'球果或球花',spore:'孢子相关结构',thallus:'叶状体',bulb:'鳞茎',reproductive:'生殖托',propagule:'繁殖体',fibre:'种子表面纤维'};
const TOKENS=[
  ['storage-root',/储藏根|贮藏根|块根|膨大直根|肥大直根|膨大根部|糖用根/g],
  ['rhizome',/根茎|竹鞭|地下匍匐茎/g],['tuber',/块茎|芽眼/g],['corm',/球茎/g],['bulb',/鳞茎|蒜瓣/g],['pseudostem',/假茎/g],
  ['propagule',/繁殖体/g],['thallus',/叶状体/g],['reproductive',/生殖托|胞芽杯/g],
  ['spore',/孢子囊穗|孢子囊群|孢子体|孢子囊|孢子/g],['cone',/球果|球花/g],
  ['root',/支柱根|附生根|气生根|纤维状根|根系|根冠|须根|直根|根部|根/g],
  ['seed',/种子纤维|肉质种皮|种皮|种仁|种子|豆粒|籽粒|谷粒|白果/g],['fibre',/棉絮|纤维/g],
  ['fruit',/聚花果|聚合小核果|蔷薇果|梨果|荚果|豆荚|短荚|角果|蒴果|浆果|瓠果|核果|坚果|橡实|棉铃|果穗|果串|果内|果实|果皮|果肉|果壳|果核|莲蓬|椰壳|瓜果/g],
  ['leaf',/捕虫叶|针叶|叶鞘|叶柄|叶脉|羽片|小叶|复叶|荷叶|苞片|叶片|叶丛|叶球|叶/g],
  ['flower',/雄穗|雌穗|小穗|穗轴|麦穗|稻穗|花盖|花球|花序|花蕾|花盘|花簇|花朵|花芽|花穗|花/g],
  ['stem',/树皮|树干|枝干|茎秆|竹秆|秆|藤蔓|瓜蔓|卷须|花梗|花茎|花葶|茎节|茎干|茎|侧臂|枝条|小枝|细枝|分枝|枝/g]
];
const FACTORS=[
  ['salinity','盐度与水体',/盐度|盐分|耐盐|海水|淡水/g],
  ['water','水分与供水',/供水|水分|水源|降雨|灌溉|地下水|水位|水深|干旱|耐旱|缺水|失水|储水|蓄水|蒸腾|积水|湿涝|雨季|干季/g],
  ['temperature','温度',/温度|气温|低温|高温|夜温|霜冻|严寒|寒冷|凉爽|炎热|冻土|热量|耐寒/g],
  ['light','光照',/光照|日照|阳光|遮阴|半阴|光合|强晒|光隙/g],
  ['soil','土壤与根区',/土壤|根区|排水|通气|缺氧|贫营养|矿质|养分/g],
  ['season','季节与生长节律',/越冬|休眠|落叶|展叶|季节|生长季|暖季|冷季|冬季|夏季|春季|秋季/g],
  ['management','人为管理',/栽培|种植|品种|播期|温室|修剪/g]
];
const punctuation=/[，,。！？!?；;：:\n]/;
const cueCache=new Map(),MAX_CACHED_TEXTS=160;
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
function clauseAt(text,at){
  let start=clamp(at,0,text.length),end=start;
  while(start>0&&!punctuation.test(text[start-1]))start--;
  while(end<text.length&&!punctuation.test(text[end]))end++;
  return {start,end,text:text.slice(start,end).trim()};
}
function comparisonRanges(plantId,text){
  const references=COMPARISON_REFERENCES[plantId]||[],ranges=[];
  for(const clause of text.matchAll(/[^，,。！？!?；;：:\n]+/g)){
    const marker=(plantId==='ginkgo'?/(?:不同于|区别于|与|和)/:/(?:不同于|区别于|与)/).exec(clause[0]);if(!marker)continue;
    const tail=clause[0].slice(marker.index);if(!references.some(name=>tail.includes(name)))continue;
    ranges.push({start:clause.index+marker.index,end:clause.index+clause[0].length,word:marker[0]});
  }
  return ranges;
}
function denied(text,at,word){
  const before=text.slice(Math.max(0,at-11),at);
  if(/(?:不是|并非|而非|不是真正的|没有真正的|没有|不具备|不长|不形成|不开|不结|无需)[^，。；、]{0,7}$/.test(before))return true;
  if(word==='根'&&/^(本|据|源)/.test(text.slice(at+1)))return true;
  if(word==='根'&&/^(针|柱|枝|茎|叶|竹|秆)/.test(text.slice(at+1)))return true;
  if(word==='花'&&/^(生|园|椒|椰菜|卉|费)/.test(text.slice(at+1)))return true;
  if(word==='花'&&/(?:棉|西兰)$/.test(before))return true;
  if(word==='枝'&&text.slice(at-1,at)==='分')return false;
  return false;
}
function canonical(plantId,key,word){
  if(key==='fibre'&&plantId!=='cotton')return null;
  if(plantId==='cotton'&&word==='种子纤维')return 'fibre';
  if(BRYOPHYTES.has(plantId)){
    if(['root','storage-root','rhizome','tuber','corm','bulb'].includes(key))return null;
    if(key==='leaf')return 'leaflike';if(key==='stem')return 'stemlike';
  }
  if(SPORE_PLANTS.has(plantId)&&['flower','fruit','seed','cone'].includes(key))return null;
  if(GYMNOSPERMS.has(plantId)&&['flower','fruit'].includes(key))return null;
  if(plantId==='ginkgo'&&word==='白果')return 'seed';
  if(word==='白果'&&plantId!=='ginkgo')return null;
  if(plantId==='cauliflower'&&key==='flower')return ['花球','花序'].includes(word)?'stem':null;
  if(key==='leaf'&&FERN_LEAVES.has(plantId))return 'frond';
  if(key==='seed'&&GRAINS.has(plantId)&&['籽粒','谷粒'].includes(word))return 'fruit';
  return key;
}
function organMatches(plantId,text,comparisons=[]){
  const raw=[];
  for(const [base,regex] of TOKENS){regex.lastIndex=0;for(const match of text.matchAll(regex)){
    const at=match.index,word=match[0];if(denied(text,at,word)||comparisons.some(range=>at>=range.start&&at<range.end))continue;
    // The vanilla disease sentence uses 根茎 collectively, rather than naming
    // a rhizome. Do not invent a subterranean rhizome (or its inner word 根).
    if(plantId==='vanilla'&&(/病害|腐烂/.test(clauseAt(text,at).text))&&(word==='根茎'||word==='根'&&text.slice(at,at+2)==='根茎'||word==='茎'&&text[at-1]==='根'))continue;
    const key=canonical(plantId,base,word);if(key)raw.push({anchorOffset:at,end:at+word.length,organKey:key,word});
  }}
  raw.sort((a,b)=>a.anchorOffset-b.anchorOffset||(b.end-b.anchorOffset)-(a.end-a.anchorOffset));
  const selected=[];for(const match of raw){if(selected.some(m=>match.anchorOffset>=m.anchorOffset&&match.anchorOffset<m.end))continue;selected.push(match);}
  return selected;
}
const scopeNote='器官与发育阶段为放大示意；高亮须由模型的已命名部位核对，形态不能单独证明某地适生。';
function actionFor(organKey,clause){
  if(!organKey||/(?:不能|不等于|不是|并非|没有|不落叶|不会|不进行|不再|不靠|不依靠|不需|不应)/.test(clause))return null;
  if(['leaf','frond','leaflike'].includes(organKey)&&/落叶/.test(clause))return 'leaf-shed';
  if(/储水|蓄水/.test(clause))return 'water-storage';
  if(['root','storage-root'].includes(organKey)&&/吸水|吸收(?:[^，。；]{0,5})水(?:分)?/.test(clause))return 'water-uptake';
  if(['leaf','frond','leaflike','stem','stemlike','pseudostem'].includes(organKey)&&/光合/.test(clause))return 'light-use';
  return null;
}
function describe(plantId,text,match,kind='organ',factor=null){
  const clause=clauseAt(text,match.anchorOffset),key=match.organKey||null,label=key?ORGAN_LABELS[key]:null;
  const factorName=FACTORS.find(row=>row[0]===factor)?.[1]||'';
  const title=kind==='environment'?(label?label+'：'+factorName:'把植物放回'+factorName):'看清'+label;
  return {kind,organKey:key,organLabel:label,factor,action:actionFor(key,clause.text),title,
    lookAt:key?'看当前植物的“'+label+'”标注，再对照这句讲解。':'先看当前植物和地区，再对照'+factorName+'提示。',
    why:clause.text,
    evidenceText:clause.text,scopeNote,key:plantId+':'+kind+':'+(key||'whole')+':'+(factor||'')+':'+clause.start,
    anchorOffset:match.anchorOffset,clauseStart:clause.start,clauseEnd:clause.end,matchedText:match.word};
}
/** All cues are offsets into the ORIGINAL text; no recorded text is rewritten. */
export function getPlantObservationCues({plantId='',text='',parts=[]}={}){
  text=String(text||'');const cacheKey=plantId+'\0'+text;if(cueCache.has(cacheKey))return cueCache.get(cacheKey);
  const comparisons=comparisonRanges(plantId,text),organs=organMatches(plantId,text,comparisons),cues=organs.map(match=>describe(plantId,text,match));
  // One environmental factor per clause keeps a short list from flashing
  // between several labels. The earliest actually spoken condition wins.
  const conditions=new Map();
  for(const [factor,,regex]of FACTORS){regex.lastIndex=0;for(const match of text.matchAll(regex)){
    if(comparisons.some(range=>match.index>=range.start&&match.index<range.end))continue;
    const clause=clauseAt(text,match.index);if(!clause.text)continue;
    const previous=conditions.get(clause.start);if(previous&&previous.anchorOffset<=match.index)continue;
    const named=organs.filter(organ=>organ.anchorOffset>=clause.start&&organ.anchorOffset<clause.end&&organ.anchorOffset<=match.index).at(-1);
    conditions.set(clause.start,describe(plantId,text,{anchorOffset:match.index,word:match[0],organKey:named?.organKey||null},'environment',factor));
  }}
  for(let index=0;index<cues.length;index++){
    const cue=cues[index],condition=conditions.get(cue.clauseStart);
    if(condition&&condition.anchorOffset<=cue.anchorOffset)cues[index]=describe(plantId,text,{anchorOffset:cue.anchorOffset,word:cue.matchedText,organKey:cue.organKey},'environment',condition.factor);
  }
  cues.push(...conditions.values());
  for(const range of comparisons){const clause=clauseAt(text,range.start);cues.push({kind:'overview',organKey:null,organLabel:null,factor:null,action:null,title:'正在对照另一种植物',lookAt:'本句是结构或生活方式的比较；当前植物只作观察参照。',why:clause.text,evidenceText:clause.text,scopeNote,key:plantId+':comparison:'+range.start,anchorOffset:range.start,clauseStart:clause.start,clauseEnd:clause.end,matchedText:range.word,comparisonOnly:true});}
  cues.sort((a,b)=>a.anchorOffset-b.anchorOffset||(a.kind==='environment'?-1:1));
  const result=[];for(const cue of cues){
    const previous=result.at(-1);if(previous?.anchorOffset===cue.anchorOffset)continue;
    if(previous&&cue.anchorOffset-previous.anchorOffset<2)continue;
    if(previous&&cue.anchorOffset-previous.anchorOffset<4&&cue.kind===previous.kind&&cue.organKey===previous.organKey)continue;
    if(previous&&cue.key===previous.key)continue;
    result.push(Object.freeze(cue));
  }
  const frozen=Object.freeze(result);cueCache.set(cacheKey,frozen);if(cueCache.size>MAX_CACHED_TEXTS)cueCache.delete(cueCache.keys().next().value);return frozen;
}
/** Select only a cue already reached by the supplied recording character clock. */
export function resolvePlantObservation({plantId='',text='',characterOffset=0,parts=[]}={}){
  text=String(text||'');const at=clamp(finite(characterOffset)?characterOffset:0,0,text.length),cues=getPlantObservationCues({plantId,text,parts});
  let cue=null;for(const candidate of cues){if(candidate.anchorOffset>at)break;cue=candidate;}
  if(cue)return cue;
  return Object.freeze({kind:'overview',organKey:null,organLabel:null,factor:null,action:null,title:'先看整株植物',lookAt:'先确认旁白正在介绍哪一种植物和哪个地区。',why:'器官或环境条件被讲到时，再突出对应部位与提示。',evidenceText:clauseAt(text,at).text,scopeNote,key:plantId+':overview',anchorOffset:0,clauseStart:0,clauseEnd:0,matchedText:''});
}
