// Process geometry is a narrated mechanism, never a local wind/elevation/soil
// measurement. The recording is its only clock; pause and seeks reconstruct it.
const TAU=Math.PI*2;
const clamp=(value,min=0,max=1)=>Math.max(min,Math.min(max,Number.isFinite(value)?value:min));
const wrap=value=>((value%1)+1)%1;
const smooth=value=>{const p=clamp(value);return p*p*(3-2*p);};

export const ENVIRONMENT_PROCESS_CHAPTERS=Object.freeze([
  'foundation-climate-bridge','foundation-water-cycle','foundation-forest',
  'foundation-rainforest','foundation-check-pattern','learn-rainforest',
  'learn-savanna','learn-desert','learn-temperate','learn-boreal','learn-wetland'
]);
const targetIds=new Set(ENVIRONMENT_PROCESS_CHAPTERS);
const chapterId=scene=>String(scene?.chapterId||scene?.id||'').replace(/-scene-\d+(?:-clip)?$/,'');

function infer(scene){
  if(!scene||scene.solar)return null;
  // Aerial orchid roots need their existing specialised branch model; a soil
  // cutaway here would turn an epiphyte into a terrestrial plant.
  if(scene.plantId==='orchid'||/附生根|气生根/.test(scene.organ||'')||scene.phase==='water-air')return null;
  if(scene.process)return {...scene.process};
  if(!targetIds.has(chapterId(scene)))return null;
  const effect=scene.effect,phase=String(scene.phase||'');
  if(effect==='wind')return {kind:'wind',phase:phase==='seasonal'?'seasonal':'transport'};
  if(effect==='terrain')return {kind:'terrain',phase:['contrast','leeward','descent'].includes(phase)?'descent':phase==='limits'?'terrain-context':'uplift'};
  if(effect==='evaporation')return {kind:'water-cycle',phase:phase==='transpiration'?'transpiration':'evaporation'};
  if(effect==='cloud')return {kind:'water-cycle',phase:phase==='uplift'?'uplift':phase==='cooling'?'cooling':'condensation'};
  if(effect==='rain')return {kind:'water-cycle',phase:phase==='growth'?'cloud-growth':'rainfall'};
  if(effect==='roots')return {kind:'roots',phase:phase==='uptake'?'uptake':phase==='drying'?'root-drying':'root-conditions'};
  if(effect==='water'){
    if(scene.plantId==='lotus'||phase==='shallow-water')return {kind:'water',phase:'shallow-water'};
    if(/scarce|drought|dry/.test(phase))return {kind:'water',phase:'drought'};
    if(phase==='waterlogging')return {kind:'water',phase:'waterlogging'};
    if(phase==='management')return {kind:'water',phase:'irrigation'};
    if(phase==='cycle')return {kind:'water-cycle',phase:'return'};
    if(phase==='infiltration')return {kind:'roots',phase:'infiltration'};
    if(phase==='uptake')return {kind:'roots',phase:'uptake'};
    if(phase==='limits')return {kind:'water',phase:'drought'};
    if(phase==='seasonal')return {kind:'water',phase:'seasonal-supply'};
    return {kind:'water',phase:'habitat'};
  }
  if(effect==='season'&&phase==='rain-dry')return {kind:'water',phase:'seasonal-supply'};
  return null;
}

const DEFINITIONS={
  transport:['transport','风把水汽送向哪里？','沿箭头看空气的去向','水汽随空气输送；有水汽还需要合适过程才可能降雨。',[-.30,.30,.15],'transport'],
  seasonal:['transport','先看本季的输送方向','比较两个季节示意中的空气去向','季风会随季节显著改变；A、B两种方向仅作原理比较，不是当地实测风向。',[-.30,.30,.15],'transport'],
  evaporation:['evaporation','看水从海面进入空气','沿海面向上的符号追踪水分','液态水蒸发成水汽；水汽本身看不见，亮点只是追踪符号。',[-.65,.17,.12],'evaporation'],
  transpiration:['transpiration','水还可以经叶片返回空气','从根部供水看向叶片上方','植物把吸收的一部分水经叶片蒸腾回空气；不是植物制造了水。',[.32,.47,.12],'transpiration'],
  'rising-air':['uplift','先看含水汽的空气上升','沿空气向上的路径观察','上升只是过程的一步；还要观察冷却与能否凝结，不能直接画成降雨。',[-.22,.48,.15],'uplift'],
  uplift:['uplift','空气遇山，沿迎风侧抬升','沿来风侧向上的箭头看','空气被山体迫使上升；迎风、背风随来风方向确定，不固定等于东西两侧。',[-.15,.44,.15],'uplift'],
  cooling:['cooling','空气上升时膨胀、冷却','看上升路径，不急着找雨','上升气压降低，空气膨胀冷却；这一步还没有保证形成云雨。',[-.06,.63,.15],'uplift'],
  condensation:['cloud','条件合适，水汽才凝结','看高处逐渐聚集的小云滴','空气冷却到合适条件，一部分水汽凝结成液态小云滴；云中也可有冰粒，它们都不是可见的水汽。',[.06,.80,.08],null],
  'cloud-growth':['cloud-growth','先让云滴或冰粒长大','看云中小粒子逐渐增大','有云不一定下雨；粒子还需要长大，才可能成为降水。',[.06,.80,.08],null],
  rainfall:['rain','再看降水落向地面','沿云下向下的雨线看','云中的水滴或冰粒长到能落下的条件，才可能形成降水。',[.04,.35,.16],'rain'],
  descent:['descent','越山后，空气可能下降变暖','对照背风侧向下的路径','下降空气可增温、相对湿度降低，背风侧可能较干；不是每座山两侧都必然如此。',[.60,.36,.15],'descent'],
  'terrain-context':['mountain','把风、水汽与山地放在一起','先找地形和来风的参照','地形会影响抬升与供水，但只看山形不能推出当地降雨。',[.22,.58,.08],null],
  return:['runoff','水落地后，有不止一种去向','先看地表流动，再看根区','一部分水沿地表流动，一部分进入土壤；并不是所有雨水都被植物吸收。',[.23,-.03,.15],'runoff'],
  infiltration:['infiltration','水进入土壤中的孔隙','沿地面向下看渗入路径','进入土壤的水才可能补给根区，多少还取决于土壤、地形与降雨条件。',[.18,-.13,.15],'infiltration'],
  uptake:['roots','根区有可用水，根才能吸收','从根旁水分追踪到根和茎','根利用根区中可获得的水；水流符号不是实际吸收量或地下实测。',[.32,-.22,.15],'uptake'],
  'root-conditions':['roots','生长还需要合适的根区','看根、水分与孔隙的关系','根区需同时具备可用水及合适的空气、温度等条件；湿润不等于所有条件都合适。',[.32,-.22,.15],'uptake'],
  'root-drying':['roots','浅层根区也会失水','看根旁水分逐渐减少','有根不等于随时有水可用；浅层根区的水分仍可因条件变化而减少。',[.32,-.22,.15],'uptake'],
  drought:['drought','耐旱仍然需要水','对照根区水分减少的状态','缺水会限制植物；耐旱不等于不需水，也不能从长期干旱推出所有植物都一样。',[.32,-.20,.15],'uptake'],
  waterlogging:['oxygen','水太多，也可能成为限制','看水占据根区孔隙的状态','对本例不耐长期湿涝的植物，积水会限制根区供氧；这不是所有湿地植物的统一结论。',[.32,-.20,.15],null],
  irrigation:['supply','有些景观依赖人为供水','沿外来水源到根区的路径看','地下水或灌溉可改变可用水；这只是供水机制对照，不证明相邻地图点存在该作物。',[.60,-.12,.15],'irrigation'],
  'seasonal-supply':['supply','把供水放进一年中看','先看雨季，再比较干季','降雨集中的季节与少雨季节有不同供水；这里不代表某年的实测雨量。',[.32,-.10,.15],'infiltration'],
  'shallow-water':['habitat','莲的生境：浅淡水与泥质根区','把水面、泥与地上叶片分开看','这是莲的生境条件示意；不把藕误画成根，也不把积水对陆生植物的限制套给莲。',[.32,.05,.15],null],
  habitat:['habitat','有水，还要问水的性质','看水深、盐度、底质等条件','蓝色水面不能独立说明适生；海水、浅淡水与湿润地面的生境不能互换。',[-.45,.05,.15],null],
  conditions:['conditions','把降雨所需的条件接起来','依次找水汽来源和上升冷却','只有热量不够，还要有水汽及适合的空气过程；这里停下自动落雨。',[-.25,.39,.15],null]
};

export function resolveEnvironmentProcess(scene,clock={}){
  const descriptor=infer(scene);if(!descriptor)return null;
  if(!['wind','terrain','water-cycle','roots','water'].includes(descriptor.kind))return null;
  const phase=descriptor.phase||'transport',definition=DEFINITIONS[phase];if(!definition)return null;
  const start=Number.isFinite(clock.sceneStartTime)?clock.sceneStartTime:0;
  const end=Number.isFinite(clock.sceneEndTime)?clock.sceneEndTime:start+1;
  const time=Math.max(0,Number.isFinite(clock.currentTime)?clock.currentTime:start);
  const progress=end>start?clamp((time-start)/(end-start)):0;
  const [baseFocusKey,baseTitle,baseLook,baseWhy,baseFocusPoint,path]=definition;
  let focusKey=baseFocusKey,focusPoint=[...baseFocusPoint];
  const layers={sea:false,land:true,mountain:false,air:false,vapour:false,cloud:false,rain:false,soil:false,roots:false,runoff:false,descent:false};
  const rootPhase=['infiltration','uptake','root-conditions','root-drying','drought','waterlogging','irrigation','seasonal-supply','shallow-water'].includes(phase);
  if(['transport','seasonal','evaporation','rising-air','uplift','cooling','condensation','cloud-growth','rainfall','descent','terrain-context','return','habitat','conditions'].includes(phase))layers.sea=true;
  if(['transport','seasonal','rising-air','uplift','cooling','descent','terrain-context','conditions'].includes(phase))layers.air=true;
  if(descriptor.kind==='terrain'&&['uplift','cooling','condensation','cloud-growth','rainfall','descent','terrain-context'].includes(phase))layers.mountain=true;
  if(['transport','seasonal','evaporation','transpiration','rising-air','uplift','cooling','conditions'].includes(phase))layers.vapour=true;
  if(['condensation','cloud-growth','rainfall'].includes(phase))layers.cloud=true;
  if(phase==='rainfall')layers.rain=true;
  if(phase==='descent')layers.descent=true;
  if(rootPhase||phase==='return'){layers.soil=true;layers.roots=true;}
  if(phase==='transpiration'){layers.soil=true;layers.roots=true;}
  if(phase==='return')layers.runoff=true;
  if(phase==='shallow-water'||phase==='habitat')layers.sea=true;
  let windDirection=1,cloudAmount=layers.cloud?1:0,rainAmount=phase==='rainfall'?smooth(progress):0;
  let waterAvailability=.65,rootSupply=layers.roots ? .65 : 0,rootOxygen=rootPhase ? .65 : null,activePath=path;
  let title=baseTitle,lookAt=baseLook,why=baseWhy;
  if(phase==='seasonal'){
    windDirection=progress<.5?1:-1;
    title=windDirection===1?'示意季节A：空气向陆地输送':'示意季节B：比较反向的空气输送';
    lookAt='比较箭头所指的空气去向；不把A、B当作当地实测季风';
  }
  if(phase==='condensation')cloudAmount=.12+.88*smooth(progress);
  if(phase==='drought'||phase==='root-drying'){waterAvailability=.68-.60*smooth(progress);rootSupply=waterAvailability*.55;}
  if(phase==='waterlogging'){waterAvailability=.9;rootSupply=.32;rootOxygen=.18;}
  if(phase==='shallow-water'){waterAvailability=.9;rootSupply=0;rootOxygen=null;}
  if(phase==='seasonal-supply'){
    waterAvailability=progress<.5?.35+.5*smooth(progress*2):.85-.73*smooth((progress-.5)*2);
    rootSupply=waterAvailability*.8;
    activePath=progress<.5?'infiltration':'uptake';
    title=progress<.5?'雨季：根区得到补给':'干季：可用水减少';
  }
  if(phase==='return'){
    activePath=progress<.5?'runoff':'infiltration';
    if(progress>=.5){focusKey='infiltration';focusPoint=[.18,-.13,.15];title='另一部分水进入土壤';lookAt='从地表分支转向根区孔隙';}
  }
  if(phase==='habitat'){rootSupply=0;rootOxygen=null;}
  const comparison=scene.comparisonOnly===true;
  const scopeNote=(comparison?'当前地图位置仅作讲解参照；本幕比较机制，不证明植物在该点出现。':'地图点定位本课案例；局部过程为原理放大。')+' 山形、距离、根系和流速不按实测比例；箭头表示空气或水的去向，不是当地风场、降雨或地下水观测。';
  return {
    kind:descriptor.kind,phase,progress,flow:wrap(time/2.6),pulse:.9+.1*(.5-.5*Math.cos(time*TAU/3.2)),
    focusKey,activeProcess:focusKey,title,focusTitle:title,lookAt,why,
    scopeNote,focusPoint:[...focusPoint],layers,visibleParts:{...layers},activePath,
    windDirection,cloudAmount,rainAmount,dropletGrowth:phase==='cloud-growth'?smooth(progress):phase==='rainfall'?1:0,
    airExpansion:phase==='cooling'?1+.45*smooth(progress):1,
    airCooling:['condensation','cloud-growth','rainfall'].includes(phase)?1:phase==='cooling'?smooth(progress):0,
    waterAvailability,rootSupply,rootOxygen,
    realTimeWind:false,actualElevation:false,actualRootWater:false,schematic:true,
    geographicFocus:scene.focus?{...scene.focus}:null
  };
}
