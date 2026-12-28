'use client';
import {useStudio} from '../context';
import styles from '../studio.module.css';
import {Button} from '@/ui';
import {Select} from '@/ui';
import Link from 'next/link';
import {useState} from 'react';
import {PURPOSES} from '@/features/platform/labels';

export function StartScreen({assembleEnabled = false}: {assembleEnabled?: boolean}) {
  const api = useStudio();
  const [profile, setProfile] = useState('');
  const [showcases,setShowcases]=useState<{id:string;label:string;domain:string;signature:string}[]|null>(null);
  const [showcaseId,setShowcaseId]=useState('');
  const [showcaseError,setShowcaseError]=useState('');
  const openShowcases=()=>api.withCore(core=>{
    if(!core.service.getShowcase){setShowcaseError('현재 Core에서는 신규 디자인 견본을 지원하지 않습니다.');return;}
    const r=core.service.listCatalog({kind:'showcase',limit:200});
    if(!r.ok||r.value.nextCursor){setShowcaseError('디자인 목록을 완전히 읽지 못했습니다.');return;}
    setShowcases(r.value.items);
    setShowcaseId(r.value.items[0]?.id??'');
    setShowcaseError('');
  });
  const openShowcase=()=>api.withCore(core=>{
    const r=core.service.getShowcase?.({id:showcaseId});
    if(!r?.ok){setShowcaseError('선택한 디자인을 불러오지 못했습니다.');return;}
    api.requestAction({kind:'import',text:JSON.stringify(r.value),upgrade:false});
  });
  const selectedShowcase=showcases?.find(row=>row.id===showcaseId);
  const [choosingProfile, setChoosingProfile] = useState(false);
  const profileSchema = api.core?.service.getSchema({target: 'blueprint', fields: ['profile']});
  const profiles = profileSchema?.ok ? profileSchema.value.properties.profile?.enum ?? [] : [];
  return (
    <section className={styles.start} aria-labelledby="start-title">
      <h2 id="start-title" className={styles.startTitle}>무엇을 만들까요?</h2>
      {assembleEnabled ? <section className={styles.startSection} aria-labelledby="assembly-start-title">
      <h3 id="assembly-start-title" className={styles.startSub}>새 디자인 조립</h3>
      <p className={styles.startLead}>페이지 유형을 고르면 디자인 후보를 비교하고 재료를 바꾼 뒤 HTML·CSS·Blueprint로 내보낼 수 있습니다.</p>
      <ul className={styles.startPurposes} aria-label="페이지 유형으로 조립 시작" data-testid="start-purposes">
        {PURPOSES.map(p => <li key={p.id}><Link href={`/studio/assemble?purpose=${p.id}&step=direction`} prefetch={false} className={styles.startPurpose}><strong>{p.label}</strong><span>{p.blurb}</span></Link></li>)}
      </ul>
      </section> : null}
      <section className={styles.startSection} aria-labelledby="document-start-title">
      <h3 id="document-start-title" className={styles.startSub}>문서와 템플릿 편집</h3>
      <p className={styles.startLead}>템플릿의 구조와 내용을 직접 고치거나 Blueprint JSON을 가져옵니다. 편집 내용은 이 브라우저에 자동 저장됩니다.</p>
      <div className="btn-row">
        <Button variant="primary" onClick={() => api.withCore(() => api.edit({kind: 'start', request: {}}))}>기본 템플릿으로 시작</Button>
        <Button variant="secondary" onClick={() => api.withCore(() => api.openDialog({kind: 'template'}))}>템플릿 고르기</Button>
        <Button variant="secondary" onClick={() => api.withCore(() => api.openDialog({kind: 'import'}))}>JSON 가져오기</Button>
      </div>
      <section aria-labelledby="start-showcase-title">
        <h3 id="start-showcase-title" className={styles.startSub}>완성 디자인에서 시작</h3>
        <p className={styles.startLead}>카탈로그 2.8.0의 완성된 페이지를 원본 그대로 열고 내용을 직접 편집합니다.</p>
        {showcases===null?<Button variant="secondary" onClick={openShowcases}>완성 디자인 고르기</Button>:<div className="btn-row">
          <Select id="start-showcase" label="완성 디자인" value={showcaseId} options={showcases.map(row=>({value:row.id,label:row.label}))} onChange={setShowcaseId}/>
          <Button disabled={!selectedShowcase} onClick={openShowcase}>이 디자인으로 편집 시작</Button>
        </div>}
        {selectedShowcase?<p className={styles.startLead}>{selectedShowcase.domain} · {selectedShowcase.signature}</p>:null}
        {showcaseError?<p role="status">{showcaseError}</p>:null}
      </section>
      <details className={styles.startAdvanced}><summary>고급 시작 옵션</summary><p className={styles.startLead}>특정 문서 계약이나 등록된 Design Profile이 필요할 때 씁니다.</p>
      <div className="btn-row"><Button variant="secondary" onClick={() => api.withCore(() => api.edit({kind: 'start', request: {catalogVersion: '2.6.0'}}))}>2.6.0 템플릿으로 시작</Button></div>
      {!choosingProfile ? <Button onClick={() => api.withCore(() => setChoosingProfile(true))}>Design Profile로 시작</Button> : profiles.length ? <div className="btn-row">
        <Select id="start-profile" label="Design Profile" value={profile} placeholder="프로파일 고르기"
          options={profiles.map(id => ({value: id, label: id}))} onChange={setProfile} />
        <Button disabled={!profile} onClick={() => api.withCore(() => api.edit({kind: 'start', request: {profile}}))}>프로파일 적용</Button>
      </div> : <p role="status">Design Profile 목록을 불러오는 중입니다.</p>}
      </details>
      </section>
    </section>
  );
}
