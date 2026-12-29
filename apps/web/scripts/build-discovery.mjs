// 재료 검색용 정적 색인을 public/discovery 에 쓴다(Core ./discovery-build 의 투영 + ./discovery 의 buildIndex). 파일 I/O는 Core 밖인 여기서 한다.
// sync-static 이 public 을 비운 뒤에 돌려야 하므로 predev/prebuild 에서 sync-static 다음에 부른다. 빌드 때만 돌고 런타임에는 읽기만 한다.
import {mkdir, rm, writeFile} from 'node:fs/promises';
import {dirname, join, resolve} from 'node:path';
import {projectCatalog} from '@winterholic/design-system-static-kit/discovery-build';
import {buildIndex} from '@winterholic/design-system-static-kit/discovery';

const out = join(resolve(import.meta.dirname, '..'), 'public', 'discovery');
await rm(out, {recursive: true, force: true});
const built = buildIndex(projectCatalog(), {koBigram: true});
for (const [path, text] of built.files) {
  const file = join(out, path);
  await mkdir(dirname(file), {recursive: true});
  await writeFile(file, text);
}
const bytes = built.manifest.shards.reduce((n, s) => n + s.bytes, 0);
console.log(`discovery index ${built.manifest.indexDigest.slice(0, 16)}: records ${built.manifest.recordCount}, shards ${built.manifest.shards.length}, ${bytes} bytes -> public/discovery`);
