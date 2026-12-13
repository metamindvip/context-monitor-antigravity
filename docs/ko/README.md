# Context Monitor for Google Antigravity (`v3.4.2`) — Meta Mind

[English](../../README.md) | [Tiếng Việt](../../README.vi.md) | [简体中文](../zh-CN/README.md) | [繁體中文](../zh-TW/README.md) | [日本語](../ja/README.md) | **한국어** | [Español](../es/README.md) | [Français](../fr/README.md) | [Deutsch](../de/README.md) | [Português](../pt/README.md) | [Italiano](../it/README.md) | [Polski](../pl/README.md) | [Bahasa Indonesia](../id/README.md) | [ไทย](../th/README.md) | [हिन्दी](../hi/README.md)

[![버전](https://img.shields.io/badge/version-3.4.2-4f8ff7)](../../CHANGELOG.md)
[![Google Antigravity](https://img.shields.io/badge/Google%20Antigravity-Plugin%20%2B%20MCP%20App%20(SEP--1865)-34a853)](./GUIDE.md)
[![다국어](https://img.shields.io/badge/languages-15%20packs%20%2B%20Auto--Sync-9b72f2)](./GUIDE.md)
[![플랫폼](https://img.shields.io/badge/platforms-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-52525b)](#설치-및-제거)
[![개인정보 보호](https://img.shields.io/badge/privacy-local--only%20%C2%B7%20zero%20telemetry-16794b)](../../PRIVACY.md)
[![라이선스](https://img.shields.io/badge/license-PolyForm--Noncommercial--1.0.0-e87d35)](../../LICENSE)

> **제작자:** David Pham · **브랜드:** [Meta Mind](https://metamind.vip) · **문의:** <contact@metamind.vip> · **Telegram:** [t.me/metamindvip](https://t.me/metamindvip) · **라이선스:** [PolyForm Noncommercial License 1.0.0](../../LICENSE)

**Google Antigravity App**, **Antigravity IDE**, **Antigravity CLI**, 그리고 **터미널 CLI**를 위한 **실시간**, **15개 언어 지원**, **`npm` 설치 불필요**, **100% 로컬 전용(텔레메트리 제로)** 컨텍스트 윈도우·프롬프트 캐시·`/swarm` 토큰 모니터링 도구입니다. Windows, macOS, Linux를 모두 지원합니다.

[주요 기능](#주요-기능) · [작동 원리](#작동-원리) · [다국어 지원](#다국어-지원) · [설치 및 제거](#설치-및-제거) · [터미널 CLI 모드](#터미널-cli-모드) · [플랫폼 경계 및 개인정보 보호](#플랫폼-경계-및-개인정보-보호) · [소스 빌드 및 기여](#소스-빌드-및-기여) · [라이선스 및 법적 고지](#라이선스-및-법적-고지)

---

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Context Monitor for Google Antigravity — 다크 및 라이트 테마 전체 사이드 패널 화면" width="100%" />
</p>
<p align="center">
  <em><code>plugin/server/ui.html</code>에서 직접 렌더링한 2× Retina 무편집 전체 화면 — 원본 해상도 보기: <a href="../assets/widget-full-dark.png">다크 테마</a> · <a href="../assets/widget-full-light.png">라이트 테마</a> · <a href="../assets/widget-diagnostics-expanded.png">상세 진단 펼침 화면</a>.</em>
</p>

---

## 하나의 통합 코어로 4개 환경 지원

Context Monitor는 외부 의존성 없이 사전 빌드된 번들로 제공되며, 단일 분석 엔진(`lib/analyzer.mjs`), 15개 언어 사전(`lib/i18n.mjs`), 단일 파일 UI(`ui.html`), 통합 로컬 상태 저장소를 4개 환경에서 동일하게 공유합니다.

| 실행 환경 | 제공 기능 | 추가 AI 토큰 소모 |
|---|---|---|
| **Antigravity App** | 대화형 사이드 패널(`aux_pane`) 및 글로벌 사이드바 MCP App(`context-monitor_cm`), 새 채팅 1턴 자동 열기(창 최소화 복구 포함), 선택형 무소모 채팅 내 상태 줄, `/compact 복사 후 계속`, `/context` 슬래시 명령어. | 2초 실시간 폴링 및 채팅 내 상태 줄 모두 **`0` 토큰** |
| **Antigravity IDE** | 네이티브 IDE 확장(언팩 및 독립 `.vsix` 지원): 상시 표시 상태 표시줄(`64.1% · 328.4K/512K`, 경고·위험 강조), 현지화된 사이드바 패널, Remote SSH/WSL URI 인식 매칭, Restricted Mode 지원. | **`0` 토큰** |
| **Antigravity CLI (`agy`)** | SEP-1865 기능 게이팅이 적용된 읽기 전용 `open_context_monitor` 도구(텍스트 전용 클라이언트에서는 앱 전용 쓰기 도구를 숨기고 거부), `/context` 스킬, 라이프사이클 훅. | 호출 시 최소 10개 키 요약만 반환 |
| **터미널 CLI (`cli.mjs`)** | PowerShell, Windows Terminal, macOS Terminal/iTerm2, Linux/tmux용 독립 실시간 대시보드(`--watch`, `--oneline`, `--list`, `--json`). | **`0` 토큰** |

---

## 주요 기능

- **정확한 실시간 토큰 텔레메트리 및 증분 바이트 오프셋 파서:** Antigravity의 로컬 `transcript.jsonl`에서 `input_tokens`, `cache_read_tokens`, `output_tokens`, `CHECKPOINT` 기록을 직접 읽습니다. 상주 MCP 및 IDE 프로세스는 파일 끝에 새로 추가된 델타 바이트만 파싱합니다(8.6 MB / 14,000줄 합성 로그 기준 약 `4.1–6.4 ms`).
- **15개 언어 및 자동 로캘 동기화:** 기본값인 `Auto` 모드에서 Antigravity App 또는 IDE UI 언어에 자동 동기화되며, 미지원 로캘은 **English**로 폴백합니다. 헤더의 WAI-ARIA 키보드 접근성 언어 선택기(`EN ▾` / `KO ▾`)로 즉시 전환할 수 있으며, 국제 표준 `K / M / B` 표기(베트남어는 `N / Tr / Tỷ`)를 자동 적용합니다.
- **정확한 합계 일치 분류표 및 `CHECKPOINT` 주기 계산:** 다색 누적 막대와 항목별 상세 내역(`메시지`, `MCP 도구`, `시스템 도구`, `Checkpoint 요약`, `시스템 프롬프트`, `Skills`, `사용자 지정 에이전트`, `메모리 / Rules 파일`, `마지막 업데이트 이후`, `8% 압축 예약 버퍼`, `남은 공간`)이 정수 단위로 실제 컨텍스트 총합과 정확히 일치하며, `CHECKPOINT` 시 동적 항목이 깔끔하게 초기화됩니다.
- **실시간 Subagent 및 `/swarm` 지휘 보드:** `.system_generated/swarm/members.json`, `.system_generated/subagents/*.json`, 하위 에이전트 로그를 직접 읽어 `실행 중` / `대기 중` / `완료` / `중지됨` 상태, 개별 컨텍스트 바, 현재 작업, 팀 합계 토큰을 표시합니다. 모든 하위 에이전트와 `/swarm` 워커는 임계값 가드에서 항상 제외되므로 백그라운드 작업이 중단되지 않습니다.
- **범용 모델 정규화 및 Orchestrator 감지:** `Gemini 4 Neon (XHigh)`, `GPT-5.4`, `Claude` 및 향후 신규 모델 ID를 정규화하고 실측 기준 기본 창 한도(`512K`, `1M`, `400K`, `200K`)를 적용합니다. 실측값이 `1.18×`를 초과할 때만 한도를 자동 확장하며, **Orchestrator**(`Planner → Executor`) 멀티 모델 전환을 정확히 추적합니다.
- **심층 진단 8종 서랍:** 증가 속도 기반 압축 예측(`약 N턴 후 압축`), **토큰 소모가 큰 단계**(원인 파일·명령어 표시), **프롬프트 캐시 상태** 및 캐시 급락 진단, 로컬 **최근 5시간 / 7일 사용량**(프로젝트·모델별 내역), **환경 검사기**(MCP 서버, Rules 20K 예산, Skills, 사용자 지정 에이전트, 압축 기록, 모델 턴별 추이, 임계값 이벤트)를 제공합니다.
- **새 채팅 1턴 자동 열기 및 창 최소화 복구:** Antigravity App에서 새 루트 채팅의 1턴에 사이드 패널을 조용히 엽니다(IDE, CLI, Subagent, `/swarm` 워커, 명시적 `/context` 실행은 건너뜀). 1턴 전송 시 창이 최소화되어 있었다면 점진적 백오프로 최대 8회 재시도하며, 한 번 마운트되면 재시도를 영구 중단해 사용자가 `×`로 닫은 의도를 존중합니다.
- **스마트 `/compact 복사 후 계속` 및 `Stop` 훅:** Antigravity 입력창에서 파란색 네이티브 `compact` 칩을 즉시 띄우는 정확한 8글자 `/compact`(**끝 공백 없음**)를 복사해 `Enter` → `Enter`로 네이티브 `CHECKPOINT` 압축을 실행할 수 있게 하고, 동시에 15분간 유효한 1회성 `Stop` 훅을 예약해 압축 완료 직후 작업을 자동으로 이어서 진행합니다.
- **창별·채팅별 완전 격리:** 열린 각 채팅 창은 자체 패널 고정(`🔒 이 채팅`), 채팅별 `prefs.json` 설정, 독립된 `conv/<id>.json`, 프로세스 간 파일 잠금(`withStateLock`)을 유지합니다. `+ → Context Monitor`로 수동 실행한 경우(채팅 ID 없음) `bindingSource: 'fallback'`을 감지해 다른 프로젝트에 잘못 고정하지 않고 `최신 활성 채팅 자동 추적`으로 전환합니다.
- **WCAG-AA 다크·라이트·고대비 테마:** 호스트 테마와 자동 동기화되며 다크·라이트·고대비·Forced-Colors 모드 모두에서 `>= 4.5:1` 명암비를 준수하고, 듀얼 테마 **Meta Mind** 브랜딩과 `220–360px` 좁은 사이드 패널에서도 가로 스크롤 없는 레이아웃을 제공합니다.

---

## 작동 원리

Context Monitor는 사용자의 컴퓨터에서 완전히 로컬로 동작하며 **읽기 전용 분석**과 **최소한의 로컬 설정 저장**을 엄격하게 분리합니다. 자세한 기술 구조와 화면별 사용법은 [한국어 상세 가이드·작동 원리 및 문제 해결](./GUIDE.md), [영문 기술 가이드](../HOW_IT_WORKS.md), [아키텍처 개요](../ARCHITECTURE.md), [데이터 계약 및 스키마](../DATA_CONTRACTS.md)를 참고하세요.

```mermaid
flowchart TB
  subgraph Host["Google Antigravity (App · IDE · CLI)"]
    CHAT["채팅 창 및 Subagent / Swarm"]
    PANEL["App 사이드 패널 / IDE 사이드바 / 터미널 CLI"]
  end

  subgraph Brain["로컬 읽기 전용 로그 및 워크스페이스 파일"]
    TR["~/.gemini/antigravity*/brain/<id>/.system_generated/logs/transcript.jsonl"]
    SW["swarm/members.json 및 subagents/*.json"]
    ENV["Rules (GEMINI.md / AGENTS.md), Skills, Agents, MCP 설정"]
  end

  subgraph Plugin["Context Monitor 엔진 (로컬 전용 · 텔레메트리 제로)"]
    AN["lib/analyzer.mjs\n(읽기 전용 증분 파서 + 15개 언어 i18n)"]
    MCP["server/mcp-server.bundle.mjs\n(SEP-1865 MCP App · 엄격 CSP · 10키 모델 허용 목록)"]
    HK["hooks/track-context.mjs\n(SessionStart · PreInvocation · PostInvocation · Stop)"]
    ST["통합 상태 저장소 ($PLUGIN_DATA ↔ ~/.gemini/config/context-monitor-state/)\nprefs.json · active.json · guard-history.json · conv/<id>.json"]
  end

  CHAT -- "라이프사이클 이벤트" --> HK
  PANEL <-- "JSON-RPC / Webview 브리지 (0 AI 토큰)" --> MCP
  MCP --> AN
  HK --> AN
  AN -- "읽기 전용 (realpathSync 경로 경계 검증)" --> TR & SW & ENV
  HK -- "잠금 기반 원자적 쓰기" --> ST
  MCP -- "사용자 설정 / 가드 / 자동 계속 플래그만 저장" --> ST
```

### 단계별 동작 메커니즘

1. **정확한 컨텍스트 측정 (`PLANNER_RESPONSE`):**
   - Antigravity는 각 모델 턴을 `~/.gemini/antigravity/brain/`, `~/.gemini/antigravity-ide/brain/`, `~/.gemini/antigravity-cli/brain/` 아래의 로컬 JSONL 로그에 기록합니다. 모든 후보 파일은 **최종 해석된 실제 파일**에 대해 `realpathSync` 경계 포함 검증을 거쳐 3개 디렉터리 외부로 벗어나는 심볼릭 링크나 Windows 정션(junction)을 차단합니다.
   - 활성 컨텍스트 점유량은 가장 최근의 0이 아닌 `PLANNER_RESPONSE` 단계에서 직접 계산합니다.
     `currentContextTokens = input_tokens + cache_read_tokens`
   - `analyzeConversation()`은 100% 읽기 전용으로, 2초 간격 UI 폴링(비활성 시 8초)에서 **디스크 쓰기 0회**, **LLM 호출 0회**를 보장합니다.

2. **정확한 합계 일치 내역 및 `CHECKPOINT` 주기 인식:**
   - 정적 오버헤드(Antigravity의 `20K` 예산까지 1:1 측정하는 `Rules`, `Skills`, `사용자 지정 에이전트`, `시스템 프롬프트`, `MCP` 스키마)는 스케일링하지 않고 실제 값을 유지합니다.
   - 동적 대화 항목(`메시지`, `MCP 도구`, `시스템 도구`, `Checkpoint 요약`, `마지막 업데이트 이후`)은 활성 항목의 합이 정수 단위로 `currentContextTokens`와 정확히 일치하도록 비례 조정됩니다.
   - 네이티브 `CHECKPOINT`가 실행되면 동적 누적기가 초기화되고 새 주기의 첫 유효 측정값이 도착할 때까지 `awaitingPostCheckpoint` 상태로 이전 주기의 잔여 경고를 차단합니다.

3. **Antigravity 입력창과 호환되는 스마트 `/compact` 이어하기:**
   - Antigravity App 입력창에서는 파란색 네이티브 슬래시 명령 팝업 칩에서 `/compact`를 선택해야만 실제 `CHECKPOINT` 압축이 실행됩니다(뒤에 공백이 붙은 `/compact `나 `/compact <지시문>`은 일반 텍스트로 전송되어 압축되지 않습니다).
   - **`/compact 복사 후 계속`**을 클릭하면 정확한 8글자 **`/compact`**(뒤 공백 없음)를 복사해 붙여넣기 직후 파란색 `compact` 칩이 뜨도록 하고(`Enter`로 선택 → `Enter`로 압축), 동시에 앱 전용 `app_set_compact_continue`를 호출해 `conv/<id>.json`에 15분 유효 1회성 플래그를 설정합니다. 압축 완료 후 `Stop` 훅이 호출되면 `hooks/track-context.mjs`가 플래그를 원자적으로 소비해 현지화된 작업 계속 지시를 반환합니다.

4. **채팅을 잠그지 않는 임계값 가드 및 하위 워커 보호:**
   - 기본 모드(`auto_compact`)는 채팅을 잠그지 않고 간결한 안내만 전달합니다.
   - 선택형 `pause_at_limit` 모드는 내부 도구 루프(`invocationNum >= 1`)에서만 압축 주기당 1회 일시정지하며, 사용자가 직접 보낸 메시지(`invocationNum === 0`)는 **절대 차단하지 않고** 하위 Subagent 및 `/swarm` 워커는 **항상 제외**합니다.

5. **원클릭으로 펼치는 8종 심층 진단 및 환경 검사기:**

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Context Monitor — 8종 심층 진단 및 환경 검사기 펼침 화면" width="480" />
</p>

---

## 다국어 지원

Context Monitor는 `plugin/lib/i18n.mjs`에 **15개 무의존 언어 팩**을 내장하고 있으며, 호스트 언어 자동 동기화와 영어 폴백을 지원합니다.

<p align="center">
  <img src="../assets/widget-multilingual-showcase.png" alt="Context Monitor — 15개 언어 선택기와 영어·베트남어·일본어 실시간 표시 화면" width="100%" />
</p>

1. **기본 `Auto` 모드 (`language: "auto"`):**
   - Antigravity App(`hostContext.locale`) 또는 Antigravity IDE(`vscode.env.language`)의 활성 로캘을 감지해 BCP-47 태그를 정규화하며(예: `zh-Hant-TW` / `zh-HK` → `zh-TW`, `zh-CN` / `zh-SG` → `zh-CN`, `pt-BR` → `pt`, `es-MX` → `es`), 매핑되지 않은 로캘은 **English (`EN`)**로 폴백합니다.
2. **헤더에서 원클릭 수동 전환 (`EN ▾` / `KO ▾`):**
   - WAI-ARIA `role="listbox"` 표준을 준수해 `ArrowUp`, `ArrowDown`, `Home`, `End`, `Enter`, `Space`, `Escape` 키보드 탐색과 리렌더링 시 포커스 유지를 지원합니다. 선택한 언어는 `prefs.json`에 저장되어 **Antigravity App**, **Antigravity IDE**, **터미널 CLI** 간에 양방향 동기화됩니다.
3. **전 환경 통합 현지화 및 숫자 단위 형식:**
   - 사이드 패널 UI, IDE 상태 표시줄과 툴팁, 채팅 내 토큰 줄, 임계값 알림, `/compact` 자동 계속 안내, `/context` 요약, **리포트 복사**, `cli.mjs --lang` 모두 동일한 사전을 공유합니다.
   - 한국어를 포함한 14개 국제 언어는 소수점(`.`)과 **`K / M / B`** 단위(`328.4K`, `1.48M`, `64.1%`)를 사용하며, 베트남어만 쉼표 소수점과 `N / Tr / Tỷ`(`328,4 N`, `1,48 Tr`)를 사용합니다.

| 코드 | 언어명 | 로캘 (`Intl`) | 토큰 단위 | 코드 | 언어명 | 로캘 (`Intl`) | 토큰 단위 |
|---|---|---|---|---|---|---|---|
| `EN` | English *(기본값)* | `en-US` | `K / M / B` | `PT` | Português (Brasil) | `pt-BR` | `K / M / B` |
| `VI` | Tiếng Việt | `vi-VN` | `N / Tr / Tỷ` | `HI` | हिन्दी | `hi-IN` | `K / M / B` |
| `ID` | Bahasa Indonesia | `id-ID` | `K / M / B` | `TH` | ไทย | `th-TH` | `K / M / B` |
| `DE` | Deutsch | `de-DE` | `K / M / B` | `JA` | 日本語 | `ja-JP` | `K / M / B` |
| `ES` | Español | `es-ES` | `K / M / B` | `ZH-CN` | 简体中文 | `zh-CN` | `K / M / B` |
| `FR` | Français | `fr-FR` | `K / M / B` | `ZH-TW` | 繁體中文 | `zh-TW` | `K / M / B` |
| `IT` | Italiano | `it-IT` | `K / M / B` | `KO` | **한국어** | `ko-KR` | `K / M / B` |
| `PL` | Polski | `pl-PL` | `K / M / B` | | | | |

---

## 플랫폼 경계 및 개인정보 보호

Context Monitor는 Google Antigravity의 공식 플러그인 경계를 엄격히 준수합니다(자세한 내용은 [플랫폼 경계 및 검증 기록](../PLATFORM_BOUNDARIES.md) 및 [개인정보 처리방침](../../PRIVACY.md) 참고).

| 항목 | 지원 상태 | 정확한 기술적 동작 |
|---|---|---|
| 실시간 컨텍스트 토큰, 캐시 적중, 출력, `/swarm`, Subagent 모니터링 | **지원** | 로컬 디스크의 `transcript.jsonl`, `swarm/members.json`, `subagents/*.json`에서 직접 읽기 전용으로 파싱합니다. |
| 로컬 최근 5시간 / 7일 누적 토큰(프로젝트·모델별) | **지원** | 사용자 기기에 저장된 로컬 세션 로그의 합계만 집계합니다. |
| Google AI 공식 계정 `% 주간 / 5시간 할당량` | **표시하지 않음** | Google 비공개 데이터이며 공개 API가 없습니다. 비공식 호스트 엔드포인트를 절대 탐색하지 않으며, 공식 할당량 비율은 채팅 내 기본 **Usage**에서 확인하세요. |
| 버튼이나 훅으로 네이티브 `CHECKPOINT` 자동 실행 | **App에서 불가** | Antigravity App 검증 결과 `sendMessage('/compact')`나 사이드카로는 네이티브 압축이 실행되지 않습니다. 대신 **`/compact 복사 후 계속`**(`Ctrl+V` / `⌘V` → `Enter` → `Enter`)과 15분 1회성 `Stop` 훅으로 압축 후 자동 이어하기를 제공합니다. |
| 외부 인터넷 요청, 텔레메트리, 분석 수집 | **제로 (`0`)** | 원격 통신 없음. `_meta.ui.csp` 허용 목록 전체 비움(`connectDomains: []`, `resourceDomains: []`, `frameDomains: []`, `baseUriDomains: []`), 빌드 시 SHA-256 독립 CSP 및 Zod `jitless: true` 적용. 푸터의 **Meta Mind** Telegram(`https://t.me/metamindvip`) 및 `metamind.vip` 링크는 사용자가 직접 클릭할 때만 외부 브라우저로 열립니다. |
| 모델 노출 데이터 최소화 (`open_context_monitor`) | **엄격 적용** | LLM에는 엄격한 10개 숫자 키 허용 목록만 반환하며, 채팅 제목·원본 프롬프트·로컬 경로·호스트명·MCP 명령/URL·다른 대화 정보는 일절 포함하지 않습니다. |
| `~/.gemini/config/config.json` 수정 | **절대 안 함** | Antigravity가 `~/.gemini/config/plugins/context-monitor/`를 자동 감지합니다. `config.json`은 비활성화 여부 확인을 위한 읽기 전용으로만 접근합니다. |
| 임계값 가드 및 하위 워커 안전성 | **엄격 보장** | 사용자 입력(`invocationNum === 0`)은 절대 차단하지 않으며, 하위 Subagent와 `/swarm` 워커는 항상 면제됩니다. |

---

## 설치 및 제거

### 사전 요구 사항

- **일반 사용자(사전 빌드 `npm` 불필요 런타임):** Google Antigravity 및 **Node.js 18 이상**(`node -v`). `npm install`이나 빌드 도구가 필요하지 않습니다.
- **소스에서 빌드하는 기여자:** **Node.js 20 이상**(`@modelcontextprotocol/ext-apps@1.7.5`가 `engines.node >= 20`을 요구함).

먼저 Node.js 버전을 확인하세요.

```bash
node -v
```

**예상 출력:** `v18.x.x` 이상 버전이 표시됩니다(예: `v20.20.2` 또는 `v22.24.0`).

### 방법 1 — 클론한 저장소 또는 압축 해제 폴더에서 설치 (권장)

로컬 Git 클론이나 GitHub ZIP/tarball 압축 해제 폴더에서 즉시 실행되며, 공백이 포함된 폴더 경로도 안전하게 지원합니다.

1. 터미널을 열고 저장소 루트 디렉터리로 이동합니다.
   - **macOS / Linux (Bash):**
     ```bash
     cd "/path/to/context-monitor"
     ```
   - **Windows (PowerShell):**
     ```powershell
     Set-Location "C:\path\to\context-monitor"
     ```
2. *(선택)* 파일을 변경하지 않고 설치 및 검증 절차를 미리 확인합니다.
   ```bash
   node "./install.mjs" --dry-run
   ```
3. `npm` 없는 설치 스크립트를 실행합니다.
   - **macOS / Linux (Bash):**
     ```bash
     node "./install.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node ".\install.mjs"
     ```

**예상 결과:** 설치 프로그램은 대상 경로와 IDE의 `extensions.json`을 사전 검증하고, 스테이징 영역에서 번들을 검증(필수 비어 있지 않은 파일, JS 구문, 실시간 stdio MCP `initialize` 및 `tools/list` 계약 — 텍스트 전용 `1`개 도구 / MCP Apps UI `5`개 도구, 스테이징된 `server/ui.html`과 `resources/read` 일치 검증)한 뒤 `~/.gemini/config/plugins/context-monitor/`로 원자적으로 교체합니다. **Antigravity IDE**가 감지되면 네이티브 확장도 함께 설치하며(IDE 등록 실패 시 App·IDE·레지스트리 변경 자동 롤백), `[install] SUCCESS! Context Monitor is ready.` 메시지와 종료 코드 `0`을 출력합니다.

**`install.mjs` 선택 플래그:**
- `--dry-run`: 파일을 쓰지 않고 대상 소유권과 IDE `extensions.json`만 검증.
- `--skip-refresh`: 로컬 루프백 `RefreshMcpServers` 알림 생략.
- `--skip-ide`: Antigravity App/CLI 플러그인만 설치.
- `--target <path>`: 빈 폴더 또는 기존 Context Monitor 디렉터리에 설치.
- `--ide-ext-dir <path>`: 특정 확장 디렉터리에 IDE 확장 설치.

### 방법 2 — GitHub에서 바로 원샷 클론 및 설치

공식 저장소를 임시 폴더에 얕게 클론해 `npm` 없는 설치를 실행한 뒤 임시 폴더를 자동으로 정리합니다.

- **macOS / Linux (Bash):**
  ```bash
  REPO_URL="https://github.com/metamindvip/context-monitor-antigravity.git"
  tmp="$(mktemp -d)"
  git clone --depth 1 "$REPO_URL" "$tmp" && node "$tmp/install.mjs"
  status=$?
  rm -rf "$tmp"
  exit $status
  ```
- **Windows (PowerShell):**
  ```powershell
  $RepoUrl = "https://github.com/metamindvip/context-monitor-antigravity.git"
  $tmp = Join-Path $env:TEMP ("ctxmon-install-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
  $exitCode = 1
  try {
    git clone --depth 1 $RepoUrl $tmp
    if ($LASTEXITCODE -eq 0) {
      node (Join-Path $tmp "install.mjs")
      $exitCode = $LASTEXITCODE
    }
  } finally {
    Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
  }
  exit $exitCode
  ```

### 방법 3 — Antigravity CLI (`agy plugin`) 또는 수동 복사로 설치

[Google Antigravity Build Plugins 가이드](https://antigravity.google/docs/build-plugins/)에 따라 저장소 루트에서 실행합니다.

```bash
# Google Antigravity 플러그인 스키마로 엄격 검증
agy plugin validate --strict ./plugin

# 공식 Antigravity CLI로 플러그인 번들 설치
agy plugin install ./plugin

# 설치 상태 확인
agy plugin list
```

또는 `plugin/` 폴더를 아래 경로에 직접 복사할 수 있습니다.
- **전역(모든 워크스페이스):** `~/.gemini/config/plugins/context-monitor/`
- **워크스페이스 한정(단일 프로젝트):** `.agents/plugins/context-monitor/`

> **참고:** 로컬 엄격 검증기(`agy plugin validate --strict`) 통과가 **Google Antigravity Marketplace 공식 승인을 의미하지는 않습니다**. `agy plugin` 또는 수동 복사 설치는 `plugin/mcp_config.json`의 `"command": "node"`를 실행하므로 `PATH`에 Node.js 18 이상이 있어야 합니다(라이프사이클 훅은 `bin/run-node.cmd` 및 `bin/run-node.sh` 런처를 자체 포함합니다).

### 방법 4 — 독립 Antigravity IDE `.vsix` 설치

1. 저장소의 `ide-extension/dist/context-monitor-ide.vsix` 또는 GitHub Releases에서 다운로드한 `.vsix` 파일을 준비합니다.
2. Antigravity IDE에서 **Extensions → `...` → Install from VSIX...**를 열어 해당 파일을 선택합니다.
3. **Developer: Reload Window**를 실행합니다(Windows/Linux: `Ctrl+Shift+P`, macOS: `Cmd+Shift+P`).

### 설치 후 열기

- 아무 Antigravity 채팅에서 **`/context`**를 입력하거나(또는 사이드 패널의 **`+` → Context Monitor** 클릭), Antigravity IDE의 **Context Monitor** 사이드바 아이콘 / 상태 표시줄을 클릭합니다.
- 저장된 설정과 상태는 플러그인 전용 상태 디렉터리(Marketplace/`agy`는 `~/.gemini/antigravity/plugin_data/context-monitor/`, GitHub App/IDE/터미널 CLI는 `~/.gemini/config/context-monitor-state/`)에 보관되며 두 경로 간 `prefs.json`이 양방향 동기화됩니다.

### 제거 및 선택적 로컬 데이터 삭제

기본 제거는 설치된 플러그인 코드만 삭제하고 저장된 설정과 로컬 세션 데이터(구버전 플러그인 폴더 내 레거시 `.state/` 포함)를 **보존**하므로, 재설치하거나 다른 환경(App 또는 IDE)을 계속 사용할 때 설정이 유실되지 않습니다.

#### 상태 경로 우선순위 및 제거 플래그 동작

Context Monitor는 다음 우선순위로 활성 상태 디렉터리를 결정합니다.

1. `CONTEXT_MONITOR_STATE_DIR` (명시적으로 설정된 경우)
2. 호스트의 `PLUGIN_DATA` 또는 `ANTIGRAVITY_PLUGIN_DATA` (Marketplace / `agy plugin` 설치 시 일반적으로 `~/.gemini/antigravity/plugin_data/context-monitor/`)
3. `~/.gemini/config/context-monitor-state/` (GitHub App, Antigravity IDE, 터미널 CLI 공용)

| 플래그 또는 모드 | 검증된 정확한 동작 |
|---|---|
| **기본 제거** *(`--remove-data` 미지정)* | 설치된 App 플러그인과 감지된 기본 Antigravity IDE 확장을 제거하면서 외부 상태 디렉터리는 **보존**합니다. 플러그인 폴더 안에 레거시 `.state/` 파일(`prefs.json`, `sessions.json`, `active.json`, `guard-history.json`, `conv/*.json` 등)이 남아 있으면 해석된 상태 디렉터리(전용 오버라이드가 없는 사용자 지정 대상은 인접한 `<target>.state-preserved`)로 복사하고 모든 파일의 SHA-256 해시를 검증한 뒤에야 플러그인 폴더를 삭제합니다. 대상에 내용이 다른 충돌 파일이 있거나 복사·백업·파일 잠금 오류가 발생하면 0이 아닌 코드로 종료하고 원본 `.state/`와 파일을 그대로 보존한 채 미완료 항목을 보고합니다. |
| **`--dry-run`** | 실제 제거와 **완전히 동일한** 소유권 확인, 사용자 지정 대상 범위 검사, 해석된 상태 확인 및 레거시 `.state/` 충돌 검사를 수행하며, 어떤 파일도 수정하지 않고 예정된 작업(및 유지되는 미러 경로)을 출력합니다. |
| **`--remove-data`** | 대상 설치에 대해 위 3단계 우선순위로 **해석된 단 하나의 플러그인 전용 상태 디렉터리만**(및 제거되는 플러그인 폴더 내부의 레거시 `.state/`) 삭제합니다. **호스트/공유 미러 안내:** 이전에 Marketplace/`agy`(`~/.gemini/antigravity/plugin_data/context-monitor/`)와 GitHub App/IDE/CLI(`~/.gemini/config/context-monitor-state/`)를 함께 사용한 경우, 일반 셸에서 `--remove-data`를 실행하면 `~/.gemini/config/context-monitor-state/`만 삭제되고 `~/.gemini/antigravity/plugin_data/context-monitor/`는 유지됩니다(`PLUGIN_DATA` 또는 `ANTIGRAVITY_PLUGIN_DATA` 설정 시 반대). 삭제되지 않은 미러 경로가 화면에 출력되므로 필요 시 직접 삭제할 수 있습니다. |
| **`--keep-prefs`** | 대상 설치 범위 내에서 가장 최근의 읽기 가능한 `prefs.json`을 `~/.gemini/config/context-monitor-prefs.backup.json`(사용자 지정 설치는 오버라이드/대상 옆)으로 백업하고 JSON 유효성과 바이트 단위 SHA-256 재읽기 검증을 수행합니다. 백업에 실패하면 아무것도 삭제하지 않고 0이 아닌 코드로 즉시 중단합니다. |
| **사용자 지정 대상** (`--target <path>`, `--ide-ext-dir <path>` 또는 사용자 지정 경로의 독립 복사본) | 해당 설치 대상**에만** 영향을 미칩니다(`--target` 없이 `--ide-ext-dir`만 지정해도 기본 App 플러그인은 건드리지 않음). 사용자 지정 대상에 `--remove-data`를 전달하면, 해석된 실제 경로가 공유 상태(`~/.gemini/config/context-monitor-state/`), 호스트 plugin-data(`~/.gemini/antigravity/plugin_data/context-monitor/`, `PLUGIN_DATA`, `ANTIGRAVITY_PLUGIN_DATA`), 보호 디렉터리, 심볼릭 링크 또는 타 앱 파일과 겹치지 않는 전용 디렉터리로 `CONTEXT_MONITOR_STATE_DIR`가 설정된 경우가 아니면 **거부**됩니다(설치 제거 및 데이터 수정 전 0이 아닌 코드로 종료). |

#### GitHub 또는 로컬 체크아웃(`node install.mjs`) 설치 제거

`install.mjs`는 자체 실행 가능한 `uninstall.mjs`를 `~/.gemini/config/plugins/context-monitor/`에 복사하므로, 소스 폴더를 삭제한 뒤에도 언제든 제거할 수 있습니다.

1. *(선택)* 파일을 수정하지 않고 제거 계획·레거시 `.state/` 보존·범위 검증을 미리 확인:
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --dry-run
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --dry-run
     ```
2. 기본 제거 실행(App 플러그인 및 감지된 IDE 확장 제거; 외부 상태 보존 및 레거시 `.state/` SHA-256 검증 마이그레이션):
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"
     ```
3. *(선택)* 해석된 단일 플러그인 전용 상태 디렉터리 함께 삭제(`--keep-prefs`를 추가하면 삭제 전 `prefs.json`을 백업 및 SHA-256 검증):
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --remove-data --keep-prefs
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --remove-data --keep-prefs
     ```
   - Marketplace/`agy plugin`도 함께 사용했고 남은 호스트 plugin-data 복사본까지 지우려면 `~/.gemini/antigravity/plugin_data/context-monitor/`만 삭제하세요(상위 `plugin_data/` 디렉터리는 절대 삭제하지 마세요).

**예상 결과:** 기본 제거 시 `~/.gemini/config/plugins/context-monitor/`(및 감지된 IDE 확장 항목)가 삭제되고 로컬 상태가 보존되거나 SHA-256 검증을 거쳐 마이그레이션되며 종료 코드 `0`으로 완료됩니다. 파일 잠금이나 레거시 `.state/` 충돌이 감지되면 0이 아닌 코드로 종료하고 소유권 매니페스트와 원본 데이터를 유지한 채 남은 경로를 안내합니다.

#### Google Antigravity Marketplace 또는 `agy plugin` 설치 제거

1. **Customizations > Installed**에서 제거하거나 아래 명령어를 실행합니다.
   ```bash
   agy plugin uninstall context-monitor
   ```
2. *(선택)* Context Monitor 전용 상태 복사본을 삭제하려면 아래 플러그인 전용 디렉터리만 삭제하세요(상위 `plugin_data/` 디렉터리는 삭제 금지).
   - `~/.gemini/antigravity/plugin_data/context-monitor/`
   - `~/.gemini/config/context-monitor-state/`

#### 독립 Antigravity IDE `.vsix` 설치 제거

1. IDE의 Extensions 보기에서 **Context Monitor — Meta Mind**를 제거하고 창을 다시 로드합니다.
2. *(선택)* IDE와 CLI가 공유하는 로컬 상태를 삭제하려면 `~/.gemini/config/context-monitor-state/`를 삭제하세요(Marketplace/`agy`도 사용했다면 필요 시 `~/.gemini/antigravity/plugin_data/context-monitor/`도 삭제).

---

## 터미널 CLI 모드

**PowerShell, Windows Terminal, macOS Terminal/iTerm2, Linux/tmux**에서 **추가 AI 토큰 0**으로 컨텍스트 사용량을 실시간 모니터링하세요.

- **macOS / Linux (Bash):**
  ```bash
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --watch --lang ko
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang ko
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --list --lang ko
  ```
- **Windows (PowerShell):**
  ```powershell
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --watch --lang ko
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang ko
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --list --lang ko
  ```

| 플래그 | 설명 |
|---|---|
| `--watch`, `-w` | 제자리에서 실시간 대시보드를 지속적으로 새로고침 |
| `--interval <1..60>` | `--watch` 갱신 주기(초, 기본값: `2`) |
| `--oneline` | 셸 프롬프트나 `tmux` 상태 표시줄용 한 줄 요약 출력 |
| `--list` | 워크스페이스 전반의 최근 사용자 대화 목록 표시(하위 워커 제외) |
| `--conv <id>` | 특정 대화 UUID 지정 |
| `--lang <code>` | 출력 언어 지정(`ko`, `en`, `vi`, `ja`, `zh-CN`, `zh-TW` 등) |
| `--json` | 민감 정보가 제거된 JSON 스냅샷 출력(최소 MCP 메타데이터만 포함) |
| `--no-color` | 파이프나 로그 저장을 위해 ANSI 색상 비활성화 |

---

## 실측 성능 지표

*(측정 환경: Windows 11 x64, Node.js v26.5.0, 8.60 MB / 14,000줄 합성 JSONL 로그):*
- **웜 캐시 적중(변경 없는 파일, 상주 MCP/IDE 프로세스):** `~3.5–4.7 ms` (`parseTranscriptCached`가 `(mtimeMs, size, ino)` 키로 디스크 I/O 생략).
- **1줄 증분 추가(상주 MCP/IDE 프로세스):** `~4.1–6.4 ms` (8.60 MB 전체를 다시 읽지 않고 마지막 개행 오프셋 이후 추가 바이트만 읽음).
- **콜드 전체 파싱(8.60 MB / 14,000줄):** `~35–53 ms`.
- **콜드 라이프사이클 훅(8.60 MB 대상 `node hooks/track-context.mjs`):** 중앙값 `~150 ms` (5회 콜드 실행 `140–162 ms`, Node.js 구동 및 전체 파싱 포함).

---

## 소스 빌드 및 기여

**기여자 사전 요구 사항:** **Node.js 20 이상**(`@modelcontextprotocol/ext-apps@1.7.5`가 `engines.node >= 20` 요구) 및 `npm`.

모든 런타임 산출물(`plugin/server/ui.html`, `plugin/server/mcp-server.bundle.mjs`, `ide-extension/dist/extension.cjs`, `ide-extension/dist/ui.html`, `ide-extension/dist/context-monitor-ide.vsix`)과 `THIRD_PARTY_NOTICES.md`가 사전 빌드되어 있으므로 일반 사용자는 `npm install`을 실행할 필요가 없습니다.

GitHub Actions CI는 두 가지 검증 계층을 운영합니다.
- **`npm` 불필요 사전 빌드 런타임 스모크 테스트:** `windows-latest`, `macos-latest`, `ubuntu-latest`에서 **Node 18, 20, 22** 검증.
- **소스 빌드, 보안 감사, 바이트 단위 일치 및 전체 회귀 테스트:** `windows-latest`, `macos-latest`, `ubuntu-latest`에서 **Node 20 및 22** 검증.

저장소 루트에서 다음 명령어를 실행합니다.

```bash
# 1. 고정 버전 빌드 의존성 설치 및 전체 런타임 번들 + 서드파티 고지 재빌드 (Node 20+)
cd plugin
npm ci
npm audit --omit=dev --package-lock-only
npm run build
cd ..

# 2. 전체 자동 회귀 테스트 스위트 실행
node tests/verify-all.mjs

# 3. 로컬 Node 폴백 스키마 및 일치 검증기 실행
node scripts/validate-plugin-fallback.mjs

# 4. 공식 Google Antigravity CLI 엄격 검증기 실행 (agy 설치 시)
agy plugin validate --strict plugin

# 5. 변경 사항 미리보기 후 로컬 Antigravity App & IDE에 안전 배포
node scripts/diff-with-live.mjs --check
node scripts/deploy-to-antigravity.mjs --dry-run
node scripts/deploy-to-antigravity.mjs
```

---

## 문서 안내

### 한국어 문서
- [한국어 상세 가이드·작동 원리 및 문제 해결](./GUIDE.md)

### 영문 기본 문서 및 기술 참고 자료
- [English Overview & Quickstart](../../README.md)
- [기술 작동 원리 및 다국어 아키텍처 (영문)](../HOW_IT_WORKS.md)
- [아키텍처 개요](../ARCHITECTURE.md)
- [데이터 계약 및 스키마](../DATA_CONTRACTS.md)
- [플랫폼 경계 및 검증 기록](../PLATFORM_BOUNDARIES.md)
- [문제 해결 가이드 (영문)](../TROUBLESHOOTING.md)
- [Antigravity Marketplace 출시 준비 체크리스트](../MARKETPLACE_READINESS.md)
- [GitHub 및 Marketplace 릴리스 가이드 (EN / VI)](../GITHUB_RELEASE_GUIDE.md)
- [릴리스 변경 이력 (Changelog)](../../CHANGELOG.md)
- [Tiếng Việt (베트남어 개요)](../../README.vi.md)

---

## 라이선스 및 법적 고지

- **제작 및 유지 관리:** David Pham — **Meta Mind** (<https://metamind.vip> · <contact@metamind.vip> · Telegram: [https://t.me/metamindvip](https://t.me/metamindvip))
- **소프트웨어 라이선스:** [PolyForm Noncommercial License 1.0.0](../../LICENSE) (`SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0`). 이 라이선스는 **비상업적 소스 공개(Noncommercial Source-Available) 라이선스**이며, OSI 승인 오픈소스 라이선스가 **아닙니다**.

| 사용 유형 | 허용 여부 |
|---|---|
| 개인 사용, 학습, 연구, 취미 및 비영리 프로젝트 | **허용 — 무료** |
| 소스 코드 열람, 버그 제보, Pull Request 제출 | **허용** *([기여 가이드](../../CONTRIBUTING.md) 참고)* |
| `LICENSE`, `NOTICE`, `TRADEMARK.md`, `THIRD_PARTY_NOTICES.md`를 유지한 비상업적 사용·수정·재배포 | **허용** *([PolyForm Noncommercial License 1.0.0](../../LICENSE) 조건 준수)* |
| 상업적 사용, 재판매, 유료 강의·번들 포함, SaaS, 유료 서비스 제공 | **금지** — <contact@metamind.vip>의 서면 상업 라이선스 필요 |
| 포크(Fork)나 비공식 배포판에 **Meta Mind** 이름 또는 로고 사용 | **금지** *([상표 가이드라인](../../TRADEMARK.md) 참고)* |

- [저작권 및 출처 고지](../../NOTICE)
- [서드파티 오픈소스 고지](../../THIRD_PARTY_NOTICES.md)
- [개인정보 처리방침 (로컬 전용 및 플러그인-호스트 경계)](../../PRIVACY.md)
- [보안 정책](../../SECURITY.md)
- [상표 가이드라인](../../TRADEMARK.md)
- [기여 가이드](../../CONTRIBUTING.md)
- [지원 가이드](../../SUPPORT.md)
- **면책 조항:** 본 프로젝트는 **Meta Mind**의 독립적인 커뮤니티 프로젝트이며 Google LLC와 제휴, 보증 또는 후원 관계가 없습니다. Google 및 Google Antigravity는 Google LLC의 상표입니다.
