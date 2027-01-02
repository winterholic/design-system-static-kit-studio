import type {Metadata} from 'next';
import {StudioApp} from '@/features/studio/StudioApp';
import {platformReady} from '@/features/platform/platform.server';
import {purposeSpecimens} from '@/features/studio/purpose-specimens';

export const metadata: Metadata = {title: 'Studio', description: '디자인을 고르고, 고친 내용이 규칙을 통과하는지 바로 확인하며 내려받습니다.'};

// Studio는 브라우저에서 문서를 편집하고 컴파일하는 화면이다. 서버는 껍데기와 제목만 낸다.
export default function StudioPage() {
  return (
    <>
      <h1 className="visually-hidden">Studio</h1>
      <noscript><p className="note">Studio는 JavaScript가 필요합니다.</p></noscript>
      <StudioApp assembleEnabled={platformReady()} purposeSpecimens={purposeSpecimens()} notice="작업 저장은 현재 Studio 주소에 한정됩니다. 기존 주소의 저장 문서는 그 주소에서 JSON으로 내려받아 이곳에서 가져오거나 공유 링크를 사용하세요." />
    </>
  );
}
