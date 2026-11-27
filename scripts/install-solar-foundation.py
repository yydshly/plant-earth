"""Install four reviewed solar lessons from already-recorded audio.

This command performs no synthesis. Only public narration fields are exported.
Usage: python scripts/install-solar-foundation.py --recorded-dir PATH
"""
from pathlib import Path
import argparse
import copy
import hashlib
import json
import shutil
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[1]
NEW_IDS=['foundation-sun-earth','foundation-rotation-day','foundation-orbit-seasons','foundation-climate-bridge']
ORDER=['sun-earth','equator','rotation-day','orbit-seasons','landsea','sunlight','climate-bridge','water-cycle','forest','rainforest','check-pattern']
PUBLIC_RECORD_FIELDS=('id','file','duration','cues','textHash')

def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))

def write_json(path,value):
    temporary=path.with_suffix(path.suffix+'.pending')
    temporary.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n',encoding='utf-8',newline='\n')
    temporary.replace(path)

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--recorded-dir',type=Path,required=True)
    args=parser.parse_args()
    recorded=args.recorded_dir.resolve()
    chapters=read(recorded.parent/'segments.json')
    assert [c['id'] for c in chapters]==NEW_IDS
    source="import {SOLAR_FOUNDATION_STEPS} from './src/foundation-solar-content.js';console.log(JSON.stringify(SOLAR_FOUNDATION_STEPS));"
    steps=json.loads(subprocess.check_output(['node','--input-type=module','-e',source],cwd=ROOT,text=True,encoding='utf-8'))
    for chapter,step in zip(chapters,steps):
        assert chapter['id']=='foundation-'+step['id']
        assert chapter['text']==''.join(step['narration'])==''.join(b['text'] for b in chapter['beats'])

    records=[]
    audio_hashes={}
    probes=[]
    for chapter in chapters:
        sid=chapter['id']
        meta=read(recorded/(sid+'.json'))
        assert meta['status']=='ready' and meta['textHash']==hashlib.sha256(chapter['text'].encode()).hexdigest()
        assert ''.join(c['text'] for c in meta['cues'])==chapter['text']
        file=recorded/(sid+'.mp3')
        probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration,size','-show_entries','stream=codec_name,sample_rate,channels','-of','json',str(file)],text=True))
        stream=probe['streams'][0]
        assert stream['codec_name']=='mp3' and stream['sample_rate']=='32000' and stream['channels']==1
        assert abs(float(probe['format']['duration'])-meta['duration'])<.1
        last_end=0
        for cue in meta['cues']:
            assert chapter['text'][cue['textStart']:cue['textEnd']]==cue['text']
            assert last_end-.01<=cue['start']<cue['end']<=meta['duration']+.1
            last_end=cue['end']
        record={key:copy.deepcopy(meta[key]) for key in PUBLIC_RECORD_FIELDS}
        record.update(provider='MiniMax',model=meta['model'],voiceId=meta['voice'],speed=meta['speed'],normalization=meta['textNormalization'])
        records.append(record)
        audio_hashes[sid]=digest(file)
        probes.append(dict(id=sid,duration=meta['duration'],decodedDuration=float(probe['format']['duration']),cues=len(meta['cues']),bytes=file.stat().st_size))
        target=ROOT/record['file']
        if target.exists():
            assert digest(target)==audio_hashes[sid], 'Existing different MP3 cannot be overwritten'
        else:
            shutil.copy2(file,target)

    data_path=ROOT/'data.js'
    data=json.loads(data_path.read_text(encoding='utf-8').removeprefix('window.ATLAS_DATA=').strip().removesuffix(';'))
    before=copy.deepcopy(data)
    by_id={c['id']:c for c in data['chapters']}
    for chapter in chapters:
        if chapter['id'] in by_id:
            assert by_id[chapter['id']]==chapter
        else:
            by_id[chapter['id']]=chapter
    start=min(i for i,c in enumerate(data['chapters']) if c['id'].startswith('foundation-'))
    foundation=[by_id['foundation-'+sid] for sid in ORDER]
    other=[c for c in data['chapters'] if not c['id'].startswith('foundation-')]
    data['chapters']=other[:start]+foundation+other[start:]
    existing_records={r['id']:r for r in data['audioManifest']['chapters']}
    for record in records:
        if record['id'] in existing_records:
            assert existing_records[record['id']]==record
        else:
            data['audioManifest']['chapters'].append(record)
    data['audioManifest']['totalDuration']=round(sum(r['duration'] for r in data['audioManifest']['chapters']),3)

    # Every pre-existing chapter and recording retains its exact public fields.
    after_chapters={c['id']:c for c in data['chapters']}
    after_records={c['id']:c for c in data['audioManifest']['chapters']}
    assert all(after_chapters[c['id']]==c for c in before['chapters'])
    assert all(after_records[c['id']]==c for c in before['audioManifest']['chapters'])
    assert {k:v for k,v in data.items() if k not in {'chapters','audioManifest'}}=={k:v for k,v in before.items() if k not in {'chapters','audioManifest'}}

    sources=[
        dict(title='NASA — What Is Earth?',url='https://www.nasa.gov/learning-resources/for-kids-and-students/what-is-earth/',supports='地轴、南北极、赤道、自转与昼夜；平均太阳日采用约24小时的教学表述。'),
        dict(title='NASA — Reference Systems',url='https://science.nasa.gov/learn/basics-of-space-flight/chapter2-1/',supports='以24小时平均太阳时区分日常太阳日与恒星自转周期；一年内近似固定的轴向只作教学近似。'),
        dict(title='US Naval Observatory — The Seasons and the Earth’s Orbit',url='https://aa.usno.navy.mil/faq/seasons_orbit',supports='地轴与公转平面法线约23.4度；一年内轴向近似固定，南北半球季节相反。'),
        dict(title='NOAA/NWS — What Causes the Seasons?',url='https://www.weather.gov/fsd/season',supports='年内日照角度与昼长变化，六月与十二月的南北季节对照，以及分日附近直射位置。'),
        dict(title='NASA — Climate and Earth’s Energy Budget',url='https://science.nasa.gov/earth/earth-observatory/climate-and-earths-energy-budget/',supports='受光半球、日照角度、纬度与季节能量差异；能量参与蒸发、光合作用及海气过程。'),
        dict(title='NOAA — Global Atmospheric Circulations',url='https://www.noaa.gov/jetstream/global/global-atmospheric-circulations',supports='差异受热、地球自转和海陆分布共同影响大气环流及热量、水汽输送。'),
        dict(title='MiniMax — Synchronous Text to Speech',url='https://platform.minimax.cn/docs/api-reference/speech-t2a-http',supports='speech-2.8-hd 同步语音和服务方提供的句级时间戳。')
    ]
    package=dict(version=1,checkedAt='2026-11-28',routeOrder=ORDER,chapters=chapters,recordings=records,recordingAudioSha256=audio_hashes,verification=probes,sources=sources,boundaries=[
        '日地尺寸、距离与时间加速为教学简化，界面展示不表示实时天象或当地天气。',
        '地轴倾角以公转轨道面的法线为参照；赤道以自转轴为参照。',
        '字幕时间段来自MiniMax，句段内的场景位置沿共享文字时钟估算，不宣称逐词强制对齐。',
        '日照的能量背景与当地气温、降水和植物分布分别解释。',
        '本包新增四段录音，所有旧录音与原有地区资料保留原值。'
    ])
    write_json(ROOT/'sources/solar-foundation-package.json',package)
    write_json(ROOT/'sources/foundation-chapters.json',foundation)
    temporary=data_path.with_suffix('.pending')
    temporary.write_text('window.ATLAS_DATA='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf-8',newline='\n')
    temporary.replace(data_path)
    spec=read(ROOT/'site-files.json')
    packs=[data['audioManifest'],data['globalEvidence']['narration']['manifest'],*(data[k]['manifest'] for k in ['classroomNarration','biodiversityNarration','regionalNarration'])]
    active={r['file'] for manifest in packs for r in manifest['chapters']}
    spec['audioCount']=len(active)
    spec['audioReferenceCount']=sum(len(manifest['chapters']) for manifest in packs)
    spec['files']=sorted(set(spec['files'])|active|{'sources/solar-foundation-package.json'})
    write_json(ROOT/'site-files.json',spec)
    print(json.dumps(dict(installed=True,foundationLessons=len(foundation),newRecordings=len(records),newDuration=round(sum(r['duration'] for r in records),3),activeAudio=spec['audioCount'],audioReferences=spec['audioReferenceCount'],allExistingPublicContentPreserved=True)))

if __name__=='__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
