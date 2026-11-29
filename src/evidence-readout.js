import {normalizedClimate} from './regional-evidence-view.js';

const NS='http://www.w3.org/2000/svg';
const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node;};
const svg=(tag,attributes)=>{const node=document.createElementNS(NS,tag);for(const [key,value]of Object.entries(attributes))node.setAttribute(key,String(value));return node;};

// A persistent reading strip in the measured player, never a floating full-screen
// explanation. The chart reads the same original regional series as the drawer.
export function createEvidenceReadout(container,{id,onLayout}={}){
  const root=el('section',null,'evidence-readout');root.id=id;root.hidden=true;root.setAttribute('aria-label','当前语音的数据看点');
  const heading=el('div',null,'evidence-readout-heading'),title=el('strong'),reading=el('span',null,'evidence-readout-value');heading.append(title,reading);
  const method=el('div',null,'worked-example-method'),methodSteps=['读事实','作解释','留未知'].map(text=>el('span',text));method.append(el('strong','完整示范'),...methodSteps);method.hidden=true;
  const reasoning=el('details',null,'worked-example-reasoning'),reasoningBody=el('div');reasoning.append(el('summary','查看本幕的完整推理'),reasoningBody);reasoning.hidden=true;
  const why=el('p',null,'evidence-readout-why'),metadata=el('div',null,'evidence-readout-meta'),period=el('small'),source=el('a','核对来源 ↗');source.target='_blank';source.rel='noopener noreferrer';metadata.append(period,source);
  const chart=el('figure',null,'evidence-mini-chart');chart.hidden=true;root.append(method,heading,why,chart,metadata,reasoning);container.prepend(root);let last='';
  function update(observation,{region=null,active=true}={}){
    const visible=!!observation&&active;if(!visible){if(!root.hidden){root.hidden=true;last='';onLayout?.();}return;}
    const signature=JSON.stringify([observation.key,observation.readout,observation.why,observation.period,observation.dataNote,region?.id,observation.months]);if(signature===last)return;last=signature;
    root.hidden=false;root.dataset.field=observation.field||observation.topic||'';root.dataset.focusKey=observation.key||'';
    const worked=!!observation.fact&&!!observation.inference&&!!observation.unknown,phase=['unknown','national-scale'].includes(observation.phase)?2:['season','root-mechanism','irrigation','inference'].includes(observation.phase)?1:0;
    method.hidden=reasoning.hidden=!worked;root.dataset.reasoningStep=worked?String(phase):'';
    methodSteps.forEach((step,index)=>{step.classList.toggle('is-current',index===phase);if(index===phase)step.setAttribute('aria-current','step');else step.removeAttribute('aria-current');});
    if(worked){reasoningBody.replaceChildren();for(const [label,text]of [['事实',observation.fact],['解释',observation.inference],['还需核实',observation.unknown]]){const row=el('p');row.append(el('strong',label+'：'),document.createTextNode(text));reasoningBody.append(row);}}
    title.textContent=observation.title||'当前证据';reading.textContent=Array.isArray(observation.readout)?observation.readout.join(' · '):observation.readout||'';
    if(worked&&phase===2)reading.textContent=observation.unknown;
    why.textContent=observation.why||observation.lookAt||observation.evidenceText||'';
    const note=observation.dataNote||'',date=observation.period||'';
    period.textContent=[note,date&&!note.includes(date)?date:''].filter(Boolean).join(' · ');
    source.hidden=!/^https?:\/\//.test(observation.sourceUrl||'');if(!source.hidden)source.href=observation.sourceUrl;
    chart.replaceChildren();chart.hidden=true;
    if(region&&['temperature','rainfall','season'].includes(observation.field)){
      const rows=normalizedClimate(region.climate),rain=observation.field==='rainfall',key=rain?'p':'t',values=rows.map(row=>row[key]).filter(Number.isFinite);
      if(values.length){
        chart.hidden=false;const width=480,height=67,left=18,right=462,top=4,bottom=47;
        const low=rain?0:Math.min(0,...values),high=Math.max(low+1,...values),x=index=>left+(right-left)*(index+.5)/12,y=value=>bottom-(value-low)/(high-low)*(bottom-top);
        const months=new Set((observation.months||[]).map(month=>Number(month.month||month))),image=svg('svg',{viewBox:`0 0 ${width} ${height}`,role:'img','aria-label':rain?'当前地区十二个月的月均日降水，单位毫米每天':'当前地区十二个月的月平均气温，单位摄氏度'});
        let path='';for(const [index,row]of rows.entries()){
          const value=row[key],activeMonth=months.has(index+1),color=rain?'#8ecce7':'#f0b99e';
          if(Number.isFinite(value)){
            if(rain)image.append(svg('rect',{x:x(index)-9,y:y(value),width:18,height:Math.max(1,bottom-y(value)),fill:color,opacity:months.size&&!activeMonth ? .35 : .85}));
            else{path+=(path?'L':'M')+x(index)+','+y(value)+' ';image.append(svg('circle',{cx:x(index),cy:y(value),r:activeMonth?4:2.2,fill:color}));}
            const tip=svg('title',{});tip.textContent=(index+1)+'月：'+value+(rain?' mm/天':' °C');image.lastElementChild?.append(tip);
          }
          const label=svg('text',{x:x(index),y:62,'text-anchor':'middle','font-size':11,fill:activeMonth?'#fff0b7':'#c3d4cf'});label.textContent=index+1;image.append(label);
        }
        if(path)image.prepend(svg('path',{d:path,fill:'none',stroke:'#f0b99e','stroke-width':1.8}));
        chart.append(image,el('figcaption',rain?'蓝柱：月均日降水 mm/天；月份为1—12月，非月总量':'红线：月平均气温 °C；月份为1—12月，非每日最高最低温'));
      }
    }
    onLayout?.();
  }
  return {element:root,update,clear:()=>update(null),destroy(){root.remove();}};
}
