# 보안 v2: 비밀번호 해시와 비공개 체크리스트 숨기기 (2026-12-17)

## 왜
v1에서는 모든 글의 비밀번호 해시와 비공개 체크리스트 내용이 공개 문서에 있어,
사이트 주소만 알면 누구나 받아 갈 수 있었다. 해시가 있으면 짧은 비밀번호는 컴퓨터로 맞혀 볼 수 있다.

## 어떻게 (서버·유료 기능 없이 규칙만으로)
- `pwVault/{collection}/h/{id}`: 해시 금고. 누구도 읽을 수 없다.
- `pwProofs/{collection}/p/{id}`: 비밀번호 증명. 브라우저가 입력한 비밀번호로 계산한 해시를 쓴다.
  규칙은 금고 해시(또는 관리자 해시)와 같을 때만 쓰기를 허용한다. 읽기 불가.
- 수정·삭제는 같은 일괄쓰기 안에 증명이 함께 써져야만 통과한다(`at == request.time`).
- `privateItems/{id}`: 비공개 체크리스트 내용. 방금(2분 안) 증명이 써진 경우에만 읽힌다.
- `securityMode/v2`: 읽기만 허용(문서 없음). 사이트는 이 주소가 404면 v2, 403이면 예전 규칙으로 판단한다.
- 관리자 해시는 규칙 안에만 둔다. 저장소의 `firestore.rules`는 `ADMIN_HASH_PLACEHOLDER` 자리만 있다.

코드: `web/src/security/secure-rest.js`, `web/src/ui/modal.js`(verify), `web/src/data/collection-repository.js`.

## 적용 순서
1. 백업 (`/mnt/project-files/thenew-hub-backup/2026-12-17_before-security/`, sha256 확인 완료)
2. 사이트 코드 배포: 예전 규칙에서는 예전처럼 동작하고, v2 규칙이 보이면 새 방식으로 동작한다.
3. Firebase 콘솔에 v2 규칙 게시 (관리자 해시를 채운 버전)
4. `node scripts/migrate-security-v2.mjs --dry-run` 후 `--apply` (문서마다 updateTime 조건, 원본은 백업에 보관)
5. 공개 읽기에 pwHash·비공개 내용이 없는지, 등록·수정·삭제·비공개 열기·관리자 비밀번호가 되는지 확인
6. 확인 후 클라이언트에서 ADMIN_PW_HASH와 예전 경로 제거, 관리자 비밀번호 변경 권장(예전 해시는 이미 공개됐었음)

## 시험
- `npm test`: 분리 규칙, 증명 계산, 규칙 파일 자리표시자 등
- 에뮬레이터: `tests/emulator/README.md`
