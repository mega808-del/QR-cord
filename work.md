# 📇 연락처 QR코드 생성기 — 작업 내역

> 마지막 업데이트: 2026-12-05
> 프로젝트 위치: `https://github.com/mega808-del/QR-cord` (저장소 루트 = 배포 사이트)

---

## 1. 프로젝트 개요

이름과 휴대폰 번호만 입력하면 **갤럭시/아이폰 공용 vCard 3.0 QR코드**를 생성하는 웹 프로그램.
생성된 QR은 **다운로드**하거나 **공유 링크**로 전달할 수 있고, 받은 사람은 모바일에서 원터치 저장이 가능하다.

- **11단계부터 서버리스 전환**: 서버(Flask) 없이 순수 HTML/CSS/JS만으로 동작하며
  GitHub Pages에 배포하면 노트북을 꺼도 24시간 무료 운영된다 (배포 방법은 `DEPLOY.md`).
- 기존 스택(기록용): Python 3.14.7 + Flask 3.1.3 + qrcode 8.2 + pillow 11.3.0 (검증: OpenCV 5.0.0)
- 현재 스택: 정적 사이트 (`docs/`) + [node-qrcode](https://github.com/soldair/node-qrcode) 1.5.4 번들

---

## 2. 파일 구성

| 파일 | 용도 | 상태 |
|---|---|---|
| `index.html` | **메인 페이지** (입력 → QR 생성 → 연락처/명함/공유/보관, 서버리스) | ✅ 완성 |
| `share.html` | **공유 링크 수신자 페이지** (`?p=` payload로 QR 재현, v1/v2 모두 지원) | ✅ 완성 |
| `qr-core.js` | **공용 코어**: vCard 3.0 생성, payload 인코딩/디코딩, .vcf, 명함 PNG, 복사/토스트 | ✅ 완성 |
| `qrcode.min.js` | node-qrcode 1.5.4 브라우저 번들 (esbuild IIFE, 전역 `QRCode`) | ✅ 검증 완료 |
| `manifest.json` | PWA 매니페스트 (연락처QR, standalone, 상대 경로) | ✅ 완성 |
| `sw.js` | 서비스 워커 (정적 자산 캐시 전용, 캐시 v3) | ✅ 완성 |
| `icon-192/512/maskable.png` | PWA 앱 아이콘 (기존 PIL 로직으로 사전 생성) | ✅ 완성 |
| `.nojekyll` | GitHub Pages Jekyll 처리 비활성 | ✅ 완성 |
| `DEPLOY.md` | **GitHub Pages 배포 가이드** | ✅ 완성 |
| `start.bat` | 더블클릭 시 **배포 사이트를 브라우저로 열기** (서버 실행 아님) | ✅ 수정 |
| `app.py` | 구 서버 버전 (레거시 보존, 배포에 미사용) | 보존 |
| `generate_contact_qr.py` | 초기 단발성 스크립트 (홍길동 고정) | 보존 |
| `verify_*.py` | 구 서버 자동 검증 테스트들 (서버 시절 기록) | 보존 |
| `saved_qrcodes/` | 구 서버 QR 백업 폴더 (레거시) | 보존 |

---

## 3. 작업 히스토리

### 1단계 — 초기 스크립트 실행
- 사용자가 제공한 vCard QR 생성 스크립트를 `generate_contact_qr.py`로 저장 후 실행
- `qrcode` 모듈 미설치 → `pip install qrcode pillow`로 해결
- `contact_qr_common.png` 생성 성공

### 2단계 — 정상 동작 분석
- OpenCV `QRCodeDetector`로 PNG 디코딩 → **데이터 무결성 100% 일치** 확인
- 발견 사항: `version=1`로 지정했지만 한글 UTF-8(90바이트) 때문에 실제로는 **QR 버전 6**으로 생성됨 (`fit=True`가 자동 승격)
- 개선 제안: `version` 인자 제거, 콘솔 UTF-8 출력 설정

### 3단계 — 웹 앱으로 업그레이드 (`app.py`)
- Flask 기반: 이름/번호 입력 → QR 생성 → 다운로드/공유
- 번호 자동 정규화 (`010-2345-6789`, `010 2345 6789`, `01023456789` 모두 허용 → `01023456789`로 저장)
- 서버 측 입력 검증 (빈 값, 잘못된 번호, 줄바꿈 주입/vCard 변조 차단, 이름 30자 제한)
- 다크모드 지원, 모바일 반응형 UI
- `verify_app.py` 작성 → Flask test client + OpenCV 디코딩 검증

### 4단계 — 공유 링크 기능 추가 (상대방 원터치 저장)
- QR 생성 시 서버 메모리에 등록(`QR_STORE`, 최대 100개 LRU) → 공유 링크 발급
- `GET /s/<id>` : 받은 사람용 모바일 저장 페이지
- `GET /qr/<id>` : PNG 다이렉트 다운로드
- 서버 시작 시 PC 내부 IP 자동 감지 → 스마트폰 접속용 주소 안내

### 5단계 — 더블클릭 실행 (`start.bat`), 6단계 — bat 인코딩 수정
- start.bat을 영문(ASCII) 전용 + CRLF로 재작성 (CP949 깨짐 방지)

### 7~9단계 — PWA 설치/복원 기능 (구 서버 버전)
- PWA 매니페스트/서비스 워커/동적 아이콘, 설치 안내 모달, 마지막 QR 복원(`last_qr.json`)
- 자세한 내용은 git 히스토리 참고

---

## 11단계 — 서버리스 전환 + GitHub Pages 배포 (2026-09-19) ⭐ 현재

**요구**: 노트북을 끄면 서버가 죽어 접속이 안 되는 문제 → 파이썬 서버 없이
HTML/CSS/JS만으로 브라우저에서 동작하게 하고, GitHub Pages로 무료 24시간 배포.

**접근**: 기존 Flask 기능을 하나씩 브라우저 JS로 대체. 기능·디자인은 그대로 유지.

| 구 서버 기능 | 서버리스 대체 |
|---|---|
| `POST /api/qr` (QR PNG 생성) | `QRCode.toDataURL()` — 브라우저 캔버스 생성 |
| `GET /s/<id>` 공유 페이지 | `share.html#1.<vCard>.<이름>.<번호>` (base64url payload, **만료 없음**) |
| `GET /qr/<id>` 다운로드 | `data:` URL + `download` 속성 |
| `GET /api/last-qr` 복원 | `localStorage` (기기별 복원) |
| `/manifest.webmanifest` | `manifest.json` (정적, 상대 경로) |
| `/icon-*.png` PIL 동적 생성 | 사전 생성 정적 파일 |
| `/sw.js` | 정적 `sw.js` (캐시 대상에 `qrcode.min.js` 추가) |

**작업 내용**:
1. **QR 라이브러리 확보**: `qrcode@1.5.4` npm 패키지를 esbuild로 IIFE 번들링
   (전역 `QRCode` 노출). jsdelivr 단일 파일은 CJS `require` 포함으로 브라우저 단독 실행 불가 → 자체 번들 채택
2. **QR 무결성 검증**: 번들이 생성한 QR을 **jsQR(독립 디코더)**로 교차 디코딩 → vCard 데이터 완전 일치 PASS
   - 참고: cv2.QRCodeDetector는 node-qrcode 특유의 반칸(stroke) 렌더링에서 탐지 실패하는 알려진 취약성.
     구 버전(qrcode.py)은 박스 채우기 방식이라 cv2가 잘 읽었을 뿐, 실제 스캔 호환성은 jsQR 검증이 더 실질적
   - Python(qrcode 8.2)과 JS(node-qrcode)는 버전 자동 승격 차이(각각 v6/v5)로 모듈 배치가 다를 수 있으나 스캔 데이터는 동일
3. **`docs/` 정적 사이트 구축**: `index.html`(메인), `share.html`(수신자), `manifest.json`, `sw.js`,
   `.nojekyll`, 아이콘 3종. 디자인(CSS)·버튼 배치·다크모드·설치 모달은 기존과 100% 동일
4. **입력 검증 클라이언트 이식**: 이름 30자/줄바꿈 차단, 번호 정규화(`^0\d{9,10}$`) — 기존 서버 로직과 동일 규칙
5. **`start.bat` 용도 변경**: 서버 실행 → **배포 사이트 열기** (APPURL 수정 필요)
6. **`DEPLOY.md`** 작성: 5분 배포 가이드

**유의사항**:
- 공유 링크에 이름/번호가 포함되므로 신뢰하는 상대에게만 공유 (링크 추정 불가능성은 base64url 수준)
- "마지막 QR 복원"은 서버 전역(`last_qr.json`) → **기기별(localStorage)**로 의미 변화
- PWA/클립보드/공유 API는 HTTPS 필요 → GitHub Pages 기본 HTTPS라 문제 없음
- 로컬 테스트: `cd docs && python -m http.server 8000` (단순 파일 서빙)

---

## 12. GitHub 업로드 참고

- 배포 대상은 **`docs/` 폴더만** (Settings → Pages → Branch: main, Folder: docs)
- `.gitignore`로 `__pycache__/`, `saved_qrcodes/`, `last_qr.json` 제외됨
- PWA 설치 프롬프트는 HTTPS에서 활성화 → Pages 배포 후 모바일에서 최종 확인 권장

## 13. 검증 방법 (재실행용)

```bash
# 번들 무결성 (jsQR 교차 디코딩) — 11단계에서 PASS 확인 완료
# 로컬 정적 서빙 후 브라우저 수동 테스트:
cd docs
python -m http.server 8000
# http://localhost:8000 에서 QR 생성 → 공유 링크 → share.html 복원 확인
```

---

## 14단계 — 표기 자유화 · 명함 기능 (2026-12-05) ⭐ 현재

**요구**: 이름·번호만 강제하던 입력을 "표시 이름(본명·닉네임·상호)"으로 자유롭게 바꾸고,
회사·직함·메모·계좌는 필요할 때만 추가. 받는 사람은 QR 스캔 없이도 연락처를 저장하고,
전화·문자·계좌 복사·명함 이미지까지 한 화면에서 처리. 기존 `p=1...` 링크는 그대로 동작.

**1) 데이터 구조 (공유 링크 v2)**

| 형식 | payload | 상태 |
|---|---|---|
| v2 (신규) | `2.<base64url(UTF-8 JSON)>` — `{v,n,t,o,ti,m,a}` | ✅ |
| v1 짧은 링크 | `1.<이름 b64u>.<번호>` | ✅ 하위 호환 |
| v1 긴 링크 | `1.<vCard b64u>.<이름 b64u>.<번호 b64u>` (구형) | ✅ 하위 호환 |
| 해시 링크 | `share.html#1....` (구형) | ✅ 하위 호환 |

- 링크의 `?p=`를 먼저 읽고, 없으면 `#` 해시를 읽는다 (카카오톡이 `#` 뒤를 자르는 문제 회피).
- 구형 긴 링크는 원본 vCard 문자열을 그대로 QR로 복원해 화면이 100% 동일하다.

**2) vCard 3.0 (UTF-8, CRLF)** — `FN`, `N`, `ORG`, `TITLE`, `TEL;TYPE=CELL`, `NOTE`
- 아이폰·갤럭시 기본 카메라에서 표시 이름/회사/직함/메모가 그대로 저장됨
- 값 이스케이프(`\`, `;`, `,`, 줄바꿈) 처리. **계좌번호는 `NOTE:` 안에 `계좌: ...` 한 줄로 함께 저장**되어 QR만 찍어도 연락처에 남는다(15단계에서 변경)

**3) 기능**

| 기능 | 위치 | 구현 |
|---|---|---|
| 표시 이름 자유 입력 + 선택 정보 접기 | index | `＋ 회사·직함·메모·계좌 추가` 토글 |
| `.vcf` 연락처 바로 저장 | index·share | UTF-8 Blob → `이름.vcf` 다운로드 |
| 전화 / 문자 | share | `tel:`, `sms:` 링크 |
| 계좌번호 복사 + 토스트 | index·share | Clipboard API + `execCommand` 폴백 |
| 명함 이미지(PNG) 저장 | index·share | Canvas 1080×640, QR은 모듈을 정수 배로 직접 그려 선명 |
| 최근 보관한 내 QR | index | `localStorage['contactqr.recent']` 최대 12개, 불러오기/개별 삭제 |
| 설치 앱 화면 | index | 최근 QR 목록을 위로 올리고 마지막 QR 자동 표시, `＋ 새 QR 만들기` |

**4) 검증 (실제 모바일 360px 브라우저)**

- QR 디코딩 교차 검증: jsQR(독립 디코더)로 페이지 QR·명함 PNG의 QR을 읽어 vCard 문자열과 **완전 일치** 확인
- `.vcf` 다운로드 → `file` 명령이 `vCard visiting card, version 3.0`으로 인식, CRLF·UTF-8 확인
- v1 짧은/긴/해시 링크, v2 링크 왕복, 잘린 링크 오류 화면 모두 확인
- 생성→보관→새로고침 후 복원→불러오기→삭제 흐름 확인

**주의**: 공유 링크에는 입력한 정보가 base64url로 담긴다(암호화 아님). 신뢰하는 상대에게만 공유.

---

## 15단계 — 계좌 NOTE 포함 · 바로 공유 · 오프라인 PWA · 3D 아이콘 (2026-12-14)

사용자가 분석 카드의 `[보완 사항 모두 적용]`으로 4가지 개선을 한 번에 승인 → 모두 반영.

**1) vCard `NOTE`에 계좌 포함 (`qr-core.js` `buildVCard`)**

- 메모(`d.m`)와 계좌(`d.a`)를 줄바꿈으로 이어 `NOTE:` 한 칸에 넣는다. `계좌: 1002-345-678901`
  형태라 연락처 앱 메모에서 바로 읽힌다. 둘 중 하나만 있어도 동작하고, 둘 다 없으면 `NOTE` 줄을 뺀다.
- vCard 이스케이프(`\n`)를 거치므로 아이폰·갤럭시에서 두 줄로 저장된다.
- v1/v2 공유 링크 payload는 그대로 → 기존 링크·QR 100% 호환.

**2) 모바일 바로 공유 (`index.html` `#shareBtn`)**

- `navigator.share`(시스템 공유 시트: 카카오톡·문자·메일)를 먼저 띄우고 `title`/`text`/`url`을 넘긴다.
- 공유 취소(`AbortError`)는 조용히 안내만, 미지원·실패는 클립보드 복사로 폴백. 버튼 라벨은 `🔗 공유 / 링크 복사`.

**3) 오프라인 PWA (`sw.js`, 캐시 `contact-qr-static-v4`)**

- `index.html`, `share.html`, `qr-core.js`, `qrcode.min.js`, `manifest.json`, 아이콘 3종을 설치 시 캐시.
- 페이지 이동은 **네트워크 우선 → 캐시 폴백**(모르는 경로는 앱 첫 화면), 정적 자산은 **stale-while-revalidate**.
- 캐시 키를 파일 경로 기준으로 통일해 `?p=`가 붙은 share.html도 오프라인에서 열린다.
- 결과: 비행기 모드에서도 앱이 열리고, 새 QR 생성·최근 보관 QR 열람이 그대로 된다.

**4) 3D 아이콘**

- `images`로 파란 배경(#3b6cf6 계열, 네 모서리까지 꽉 참)에 세워둔 흰 3D 명함 + QR 패턴 + 사람 실루엣을 생성.
- 원본에서 피사체 영역만 정수 비율로 잘라 `icon-512.png`(피사체 70%), `icon-192.png`, `icon-maskable.png`(피사체 60%, 안전 여백) 생성.
- 검증: 세 파일 모두 네 모서리 픽셀이 파란색(검은 틈 없음).

**5) share.html 보조 링크**

- 카드 맨 아래 `📇 나도 내 연락처 QR 만들기` → `./index.html` (받은 사람이 바로 자기 QR을 만들 수 있음).

**6) `share.html`이 `contactqr.lastQR`를 덮어쓰던 버그 제거**

- 남에게 보낼 링크를 확인하려고 `share.html?p=...`를 한 번 열어보기만 해도 설치된 앱의 `lastQR`이
  상대방 정보로 바뀌어 첫 화면이 달라지던 문제 → `share.html`은 이제 `localStorage`에 **아무것도 쓰지 않는다**.
- 설치 앱의 첫 화면은 아래 `pinned` → `recent[0]` → `lastQR` 순으로만 결정된다.

**7) ⭐ 내 기본 명함 고정 (`index.html`, `localStorage['contactqr.pinned']`)**

- 결과 화면 `☆ 내 기본 명함으로 고정` 버튼, 최근 목록의 `☆/★` 버튼으로 지정/해제.
- 설치 앱(standalone) 시작 순서: ① 고정한 명함(`pinned`) → ② 최근 보관 1번(`recent[0]`) → ③ `lastQR`.
- 새 QR을 만들어도 `pinned`는 건드리지 않으므로 내 명함이 유지된다. 고정한 명함을 목록에서 지우면 고정도 함께 풀린다.

**검증(360×740 모바일, Playwright 38/38 통과)**

| 항목 | 결과 |
|---|---|
| vCard `NOTE:` = 메모 + `\n계좌: ...` | ✅ |
| QR 실제 디코딩(jsQR) = vCard, 계좌 포함 | ✅ |
| `.vcf` 다운로드 NOTE 계좌 / 명함 PNG 1080×640 + 내부 QR 일치 | ✅ |
| QR 이미지 저장 · 공유 시트(title/text/url) · 취소 · 미지원→복사 | ✅ |
| 최근 목록 저장/불러오기/삭제 | ✅ |
| share.html v2 / v1 짧은 / v1 긴 링크 + 손상 링크 오류 화면 | ✅ |
| 서비스워커 제어 + 8개 자산 캐시 + 오프라인 index/share/새 QR 생성 | ✅ |
| share.html 방문 후 `contactqr.lastQR` 덮어쓰기 없음 | ✅ |
| ⭐ 고정 → 다른 QR 생성 → 재접속 시 고정 명함 첫 화면 / 최근 1번 폴백 / 삭제 시 고정 해제 | ✅ |
| JS 오류 0건 | ✅ |
