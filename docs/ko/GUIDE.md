# Context Monitor 상세 가이드·작동 원리 및 문제 해결 (`v3.6.0`)

[← 개요 및 빠른 시작](./README.md) | [English Technical Guide](../HOW_IT_WORKS.md) | [Tiếng Việt](../vi/HUONG_DAN_CHI_TIET.md)

이 문서는 **Context Monitor**가 Google Antigravity 내부에서 토큰을 정확히 계산하는 방식, UI 4개 영역의 상세 사용법, 15개 언어 자동 동기화 체계, 그리고 자주 발생하는 문제의 해결 절차를 알기 쉽고 기술적으로 정확하게 설명합니다.

---

## 1. 정확한 토큰 읽기 및 계산 방식

Context Monitor는 **네트워크 트래픽을 가로채지 않으며**, **API 연결에 개입하지 않고**, **백그라운드에서 AI를 호출하지 않습니다**. Google Antigravity가 로컬 디스크에 기록하는 구조화 로그(`transcript.jsonl`)를 읽기 전용으로만 관찰합니다.

1. **3개 brain 디렉터리 제한 및 `realpathSync` 경로 경계 검증:**
   - 다음 3개 Google Antigravity 로컬 로그 루트만 읽도록 엄격히 제한됩니다.
     - `~/.gemini/antigravity/brain/` (Antigravity App)
     - `~/.gemini/antigravity-ide/brain/` (Antigravity IDE)
     - `~/.gemini/antigravity-cli/brain/` (Antigravity CLI)
   - 용량이 2–3배 작은 `transcript.jsonl`을 우선 읽으며, 파일이 없을 때만 `transcript_full.jsonl`로 폴백합니다.
   - 모든 후보 경로는 **최종 해석된 실제 파일**에 대해 `fs.realpathSync()` 포함 검사를 수행해 3개 디렉터리 외부로 벗어나는 심볼릭 링크나 Windows 정션(junction)을 즉시 거부합니다.
2. **고속 증분 바이트 오프셋 파서 (Incremental Byte-Offset Parser):**
   - 긴 대화 로그(예: 8.6 MB / 14,000줄)를 2초마다 처음부터 다시 읽지 않습니다. 상주 MCP 및 IDE 프로세스의 `parseTranscriptCached`는 `(mtimeMs, size, ino)`와 끝·중간 바이트 지문을 캐싱하고 마지막 확정 개행 바이트 오프셋을 기억합니다.
   - 파일이 변하지 않았으면 디스크 읽기를 생략하고(`~3.5–4.7 ms`), 새 턴이 추가되어도 끝부분의 신규 바이트만 디코딩합니다(`~4.1–6.4 ms`). 파일이 잘리거나 덮어씌워진 경우에는 자동으로 감지해 전체를 새로 파싱합니다.
3. **실제 컨텍스트 점유량 및 캐시 적중률 공식 (`PLANNER_RESPONSE`):**
   - 컨텍스트가 `0`보다 큰 가장 최근 `PLANNER_RESPONSE` 단계를 기준으로 계산합니다(오류나 전송 중 발생한 일시적 `0` 토큰 단계를 무시해 게이지가 0으로 깜빡이지 않도록 방지).
     - **현재 컨텍스트 사용량:** `currentContextTokens = input_tokens + cache_read_tokens`
     - **프롬프트 캐시 적중률:** `(cache_read_tokens / currentContextTokens) × 100%`
     - **사용률:** `(currentContextTokens / 유효 한도) × 100%`
   - `analyzeConversation()`은 100% 읽기 전용으로, 2초 간격 폴링 시 **디스크 쓰기 0회**·**AI 토큰 0 소모**를 유지합니다.
4. **정확한 합계 일치 분류표 및 `CHECKPOINT` 주기 초기화:**
   - 정적 환경 오버헤드(`GEMINI.md` / `AGENTS.md` / `.agents/rules/`를 Antigravity의 `20K` 예산까지 1:1 측정한 `메모리 / Rules 파일`, `Skills`, `사용자 지정 에이전트`, `시스템 프롬프트`, `MCP 도구` 정의)는 실제 측정값을 그대로 유지합니다.
   - 동적 대화 항목(`메시지`, `MCP 도구`, `시스템 도구`, `Checkpoint 요약`, `마지막 업데이트 이후`)은 모든 활성 항목의 합계가 정수 1토큰 단위까지 `currentContextTokens`와 일치하도록 비례 조정됩니다.
   - 모델 기본 한도를 사용할 때(사용자 지정 한도 미설정)는 남은 공간 범위 내에서 **8% 압축 예약 버퍼(`압축 예약 버퍼`)**를 표시해 막대가 `100%`를 넘지 않도록 합니다.
   - 네이티브 `CHECKPOINT`가 기록되면 동적 누적기가 초기화되고 새 주기의 첫 유효 모델 응답이 올 때까지 `awaitingPostCheckpoint` 상태가 활성화되어, 압축 전 수치로 오경보가 울리는 것을 방지합니다.

---

## 2. UI 4개 영역 상세 안내

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Context Monitor 사이드 패널 다크 및 라이트 전체 화면" width="100%" />
</p>

### 영역 1 — 환경 및 로컬 누적 통계 (`환경`)
- **Meta Mind 로고 및 격리 배지:** **`🔒 이 채팅`** 배지는 현재 사이드 패널이 이 채팅 창에 독립 고정되어 다른 프로젝트에 영향을 받지 않음을 뜻합니다. 자동 추적 모드에서는 **`모든 프로젝트`**로 표시됩니다.
- **언어 선택기 (`EN ▾` / `KO ▾`):** 클릭하거나 키보드 화살표 키로 `자동 (Antigravity 동기화)`과 15개 언어 사이를 즉시 전환할 수 있으며, App·IDE·CLI 전체에 동기화됩니다.
- **`⚡ Orchestrator` 카드:** Antigravity가 멀티 모델 협업(`Planner → Executor`)으로 실행 중일 때 자동으로 나타나며, 모델 전환 횟수·역할별 턴 수·공통 한도를 보여줍니다.
- **`로컬 사용량 (모든 프로젝트)` (최근 7일 & 최근 5시간):** 이 컴퓨터의 모든 프로젝트 세션 로그 토큰(`새 입력 + 출력` 및 캐시 읽기)을 합산하고 **`프로젝트 및 모델별 내역`**을 펼쳐볼 수 있습니다. *(투명성 안내: 로컬 로그 기반 합계이며 Google AI 공식 계정 `%` 할당량이 아닙니다. 계정 할당량은 채팅창 기본 **Usage**에서 확인하세요.)*
- **2가지 빠른 스위치:**
  - `채팅에 토큰 줄 표시`: 모델에 전송하지 않고 채팅 흐름에 간결한 상태 줄을 표시합니다(**`0` 토큰**).
  - `새 채팅 시 자동 열기`: 전역 설정으로, Antigravity App의 모든 프로젝트에서 새 채팅 1턴에 사이드 패널을 자동으로 엽니다(Subagent 및 `/swarm` 제외).

### 영역 2 — Subagent 및 `/swarm` 팀 보드 (`Subagent 팀 (이 채팅)`)
- 현재 채팅에서 Subagent나 `/swarm`이 실행 중일 때만 자동으로 표시되며 다른 프로젝트와 완전히 격리됩니다.
- 해당 채팅 디렉터리의 `.system_generated/swarm/members.json`, `.system_generated/subagents/*.json`, 하위 에이전트 로그를 직접 읽습니다.
- 각 구성원의 실시간 상태(`실행 중` / `대기 중` / `완료` / `중지됨`), 역할과 최근 활동, 모델, 턴 수, 경과 시간, 개별 컨텍스트 바, 하위 합계 및 팀 전체 합계를 표시합니다.
- **안전 면제 보장:** 대화 내용을 검사하기 전에 부모-자식 등록 메타데이터를 먼저 확인하므로, Subagent나 `/swarm` 워커가 사용자 임계값으로 인해 중지되는 일이 없습니다.

### 영역 3 — 현재 세션 컨텍스트 (`현재 세션 컨텍스트`)
- **다색 진행 막대 및 속도 예측 (`+X/턴 · 압축까지 약 N턴`):** 현재 주기의 최근 단계들을 중앙값 블렌딩으로 분석해 평균 증가 속도와 한도·압축까지 남은 예상 턴 수를 계산합니다.
- **임계 한도 및 도달 시 동작 (`임계 한도` & `한도 도달 시`):**
  - 채팅마다 개별 한도와 동작을 지정할 수 있으며, **`새 채팅 기본값으로 저장`**으로 이후 새 채팅의 기본값으로 저장할 수 있습니다.
  - 기본 동작인 **`간결 힌트 & /compact 안내 (자동 압축 안 함)`**(`auto_compact`)은 채팅을 잠그지 않고 간결한 응답을 유도합니다.
  - 선택형 **`한도에서 루프 자동 일시정지`**(`pause_at_limit`)는 에이전트 내부 도구 루프(`invocationNum >= 1`)에서만 압축 주기당 1회 일시정지하며, 사용자가 직접 입력하는 메시지(`invocationNum === 0`)는 **절대 차단하지 않습니다**.
- **핵심 KPI 카드 3종:** `새 입력`(마지막 턴의 비캐시 신규 토큰), `캐시 읽기`(마지막 턴 캐시량·적중률·세션 평균 및 캐시 급락 알림), `출력 (채팅)`(최근 턴 출력 및 세션 누적 출력).
- **`/compact 복사 후 계속` 및 `Compact /중지`:**
  - **`/compact 복사 후 계속`**을 클릭하면 정확한 8글자 `/compact`(끝 공백 없음)를 복사하고 15분간 유효한 1회성 자동 계속 플래그를 활성화합니다. 채팅 입력창에 붙여넣기(Windows/Linux: `Ctrl+V`, macOS: `⌘V`) → `Enter`로 파란색 `compact` 칩 선택 → 다시 `Enter`로 전송하면 네이티브 `CHECKPOINT` 압축이 실행되며, 완료 직후 `Stop` 훅이 AI에게 진행 중인 작업을 계속하도록 자동으로 안내합니다.
  - **`Compact /중지`**는 `/compact`를 복사하면서 자동 계속 플래그를 해제합니다(압축 후 일시정지하여 사용자 지시를 대기).

### 영역 4 — 8종 심층 진단 서랍

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Context Monitor 8종 심층 진단 서랍 펼침 화면" width="460" />
</p>

1. **토큰 소모가 큰 단계:** 현재 주기에서 컨텍스트가 가장 많이 늘어난 상위 5개 단계와 원인(읽은 파일, 실행한 명령, 편집 내역).
2. **MCP 도구:** 활성 MCP 서버 목록과 로드 방식(`즉시 로드` 또는 `필요 시`).
3. **메모리 / Rules 파일:** `GEMINI.md`, `AGENTS.md`, `.agents/rules/` 파일별 크기와 `20K` 예산 대비 비중(잘림 여부 포함).
4. **감지된 Skills:** 메타데이터가 로드된 Skills 목록.
5. **사용자 지정 에이전트:** 워크스페이스에서 감지된 사용자 지정 에이전트 목록.
6. **압축 기록 (Checkpoint):** 이전 압축 내역(`압축 전 → 압축 후`).
7. **모델 턴별 증가 추이:** 최근 모델 턴별 컨텍스트 변화 그래프 및 도구 호출 요약.
8. **임계값 이벤트 (이 채팅):** 현재 채팅 창에서만 발생한 힌트·일시정지 이력.

---

## 3. 15개 언어 자동 동기화 시스템 및 우선순위

<p align="center">
  <img src="../assets/widget-multilingual-showcase.png" alt="Context Monitor 15개 언어 선택기 및 다국어 인터페이스 예시" width="100%" />
</p>

15개 언어 팩 전체가 외부 의존성 없는 단일 모듈 `plugin/lib/i18n.mjs`에 담겨 있으며, **App 사이드 패널**, **IDE 상태 표시줄 및 사이드바**, **채팅 내 토큰 줄**, **임계값 알림**, **`/compact` 계속 안내**, **`/context` 요약**, **리포트 복사**, **터미널 CLI (`--lang`)**가 동일한 사전을 사용합니다.

언어 결정 우선순위는 다음 4단계입니다.
1. **명시적 CLI 플래그:** 터미널 CLI 실행 시 전달한 `--lang <코드>`(예: `--lang ko`).
2. **저장된 사용자 설정:** 헤더 언어 선택기에서 직접 골라 `prefs.json`에 저장된 언어 코드.
3. **`Auto` 자동 동기화 모드(기본값):** Antigravity App의 `hostContext.locale` 또는 Antigravity IDE의 `vscode.env.language`를 읽어 BCP-47 태그를 정규화합니다(`zh-TW` / `zh-HK` / `zh-MO` / `zh-Hant` → `zh-TW`, 그 외 `zh*` → `zh-CN`).
4. **기본 폴백:** 지원 목록에 없는 로캘은 **English (`EN`)**로 자동 폴백됩니다.

숫자 표기 규칙: 베트남어(`VI`)만 쉼표 소수점과 `N / Tr / Tỷ`를 사용하며, 한국어(`KO`)를 포함한 나머지 14개 언어는 소수점(`.`)과 **`K / M / B`**를 통일해 사용합니다(툴팁의 정확한 정수는 `ko-KR` 등 각 로캘의 기본 `Intl.NumberFormat` 적용).

---

## 4. 문제 해결 가이드 (Troubleshooting)

### 1. 업데이트 후에도 사이드 패널에 이전 버전 화면이 표시됨
- **원인:** 사이드 패널 탭이 열린 상태에서는 Antigravity가 기존 `ui.html`을 캐시합니다.
- **해결 방법:** **Context Monitor** 탭의 **`×`**를 눌러 닫은 뒤, 채팅에 `/context`를 입력(또는 **`+` → Context Monitor** 클릭)해 최신 UI를 다시 불러오세요.

### 2. macOS에서 `node: command not found` 오류 발생
- **원인:** Finder, Dock, Spotlight에서 실행된 macOS GUI 앱은 최소 `PATH`(`/usr/bin:/bin:/usr/sbin:/sbin`)만 가지므로 Homebrew, `nvm`, `fnm`, `volta`, `mise`, `asdf` 경로가 포함되지 않습니다.
- **해결 방법:** 수동 복사 대신 반드시 `node "./install.mjs"`로 설치하세요. 설치 스크립트가 `bin/run-node.sh` 런처를 생성하고 검증된 Node.js 18+ 경로를 설치본에 연결합니다.

### 3. Antigravity IDE에서 상태 표시줄이나 사이드바 아이콘이 보이지 않음
- **방법 1:** 명령 팔레트(Windows/Linux: `Ctrl+Shift+P`, macOS: `Cmd+Shift+P`)에서 **Developer: Reload Window**를 실행합니다.
- **방법 2:** **View → Appearance → Status Bar**가 켜져 있는지 확인합니다.
- **방법 3 (`.vsix` 수동 설치):** **Extensions → `...` → Install from VSIX...**에서 `ide-extension/dist/context-monitor-ide.vsix`를 선택하고 창을 다시 로드합니다.

### 4. `+ → Context Monitor`로 열었을 때 다른 프로젝트 채팅이 표시됨
- **원인:** `+` 버튼으로 수동 실행할 때는 Antigravity가 `conversationId`를 전달하지 않습니다.
- **해결 방법:** `v3.5.0`부터 미연결 실행(`bindingSource: 'fallback'`)을 감지해 다른 프로젝트에 잘못 고정하지 않고 `최신 활성 채팅 자동 추적`으로 전환하며 최근 채팅 목록을 미리 불러옵니다. 상단 드롭다운에서 원하는 채팅을 클릭하거나 해당 채팅에 `/context`를 입력해 즉시 고정하세요.

### 5. 새 채팅 1턴을 보낼 때 창을 최소화해 두어 패널이 자동으로 열리지 않음
- **원인:** Antigravity 창이 최소화되어 있으면 호스트가 사이드 패널 자동 열기 요청을 무시합니다.
- **자동 복구 메커니즘:** 패널이 `aux_pane`에 처음 마운트되면 `panelConnectedAt` 타임스탬프가 1회 기록됩니다. 이 값이 비어 있으면 `hooks/track-context.mjs`가 점진적 백오프(`30s → 60s → 2m → 4m → 8m`)로 턴 내 최대 6회 / 전체 사용자 턴 최대 8회까지 조용히 재시도하며, 한 번 마운트되면 재시도를 영구 중단합니다. 창이 최소화된 채 짧은 대화가 끝났거나 8회 한도에 도달했다면 `/context`를 입력하거나 **`+` → Context Monitor**로 열어주세요.

### 6. 문의 전 빠른 CLI 진단 명령어
GitHub Issue를 등록하거나 이메일(**<contact@metamind.vip>**) 또는 Telegram([https://t.me/metamindvip](https://t.me/metamindvip))으로 문의하실 때 아래 진단 명령의 출력(민감 정보 제거됨)을 함께 첨부해 주세요.

- **macOS / Linux (Bash):**
  ```bash
  node -v
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang ko
  ```
- **Windows (PowerShell):**
  ```powershell
  node -v
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang ko
  ```

### 7. 제거 및 상태 디렉터리 빠른 참조
- **상태 디렉터리 우선순위:** 1) `CONTEXT_MONITOR_STATE_DIR` → 2) 호스트 `PLUGIN_DATA` / `ANTIGRAVITY_PLUGIN_DATA` (일반적으로 `~/.gemini/antigravity/plugin_data/context-monitor/`) → 3) `~/.gemini/config/context-monitor-state/`.
- **기본 제거**(Bash: `node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"`, PowerShell: `node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"`)는 App 플러그인과 감지된 기본 IDE 확장을 제거하면서 외부 상태를 **보존**하고, 레거시 `.state/` 데이터를 SHA-256 검증으로 안전하게 이전합니다(충돌·파일 잠금·복사 오류 시 원본을 보존하고 0이 아닌 코드로 종료).
- **`--dry-run`**은 파일을 수정하지 않고 실제 제거와 동일한 소유권·사용자 지정 범위·상태 경로·레거시 `.state/` 충돌 검사를 수행합니다.
- **`--remove-data`**는 해석된 **단일** 플러그인 전용 상태 디렉터리와 제거되는 플러그인 내부의 레거시 `.state/`만 삭제하며, 삭제되지 않은 호스트/공유 미러 경로가 있으면 함께 출력합니다. `--keep-prefs`를 추가하면 JSON 유효성 및 SHA-256 재읽기 검증을 거쳐 `prefs.json`을 백업하며, 백업 실패 시 삭제 없이 중단합니다.
- **사용자 지정 대상**(`--target` / `--ide-ext-dir`)은 해당 설치에만 영향을 미치며, `CONTEXT_MONITOR_STATE_DIR`가 공유 상태·호스트 plugin-data·보호 디렉터리·심볼릭 링크·외부 파일과 겹치지 않는 전용 디렉터리를 가리키지 않으면 `--remove-data`를 거부합니다.
