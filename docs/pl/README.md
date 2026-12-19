# Context Monitor dla Google Antigravity (`v3.5.0`) — autorstwa Meta Mind

[English](../../README.md) | [Tiếng Việt](../../README.vi.md) | [简体中文](../zh-CN/README.md) | [繁體中文](../zh-TW/README.md) | [日本語](../ja/README.md) | [한국어](../ko/README.md) | [Español](../es/README.md) | [Français](../fr/README.md) | [Deutsch](../de/README.md) | [Português](../pt/README.md) | [Italiano](../it/README.md) | **Polski** | [Bahasa Indonesia](../id/README.md) | [ไทย](../th/README.md) | [हिन्दी](../hi/README.md)

[![Wersja](https://img.shields.io/badge/wersja-3.5.0-4f8ff7)](#dokumentacja)
[![Google Antigravity](https://img.shields.io/badge/Google%20Antigravity-Plugin%20%2B%20MCP%20App%20(SEP--1865)-34a853)](#jak-działa-context-monitor)
[![Języki](https://img.shields.io/badge/j%C4%99zyki-15%20pakiet%C3%B3w%20%2B%20Auto--Sync-9b72f2)](#system-wielojęzyczny-15-języków)
[![Platformy](https://img.shields.io/badge/platformy-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-52525b)](#instalacja-i-odinstalowanie)
[![Prywatność](https://img.shields.io/badge/prywatno%C5%9B%C4%87-tylko%20lokalnie%20%C2%B7%20zero%20telemetrii-16794b)](../../PRIVACY.md)
[![Licencja](https://img.shields.io/badge/licencja-PolyForm--Noncommercial--1.0.0-e87d35)](../../LICENSE)

> **Autor:** David Pham · **Marka:** [Meta Mind](https://metamind.vip) · **Kontakt:** <contact@metamind.vip> · **Telegram:** <https://t.me/metamindvip> · **Licencja:** [PolyForm Noncommercial License 1.0.0](../../LICENSE)

Działający **w czasie rzeczywistym**, **15-językowy**, **niewymagający `npm`** i **w pełni lokalny** monitor okna kontekstu, pamięci podręcznej promptu (prompt cache) oraz telemetrii tokenów `/swarm` dla **Google Antigravity App**, **Antigravity IDE**, **Antigravity CLI** i **Terminal CLI** w systemach Windows, macOS oraz Linux.

[Najważniejsze funkcje](#najważniejsze-funkcje) · [Jak działa](#jak-działa-context-monitor) · [15 języków](#system-wielojęzyczny-15-języków) · [Instalacja i odinstalowanie](#instalacja-i-odinstalowanie) · [Terminal CLI](#tryb-terminal-cli) · [Granice i prywatność](#granice-platformy-i-prywatność) · [Wkład i budowanie](#wkład-w-projekt-i-budowanie-ze-źródeł) · [Licencja](#autor-licencja-i-informacje-prawne)

---

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Context Monitor dla Google Antigravity — Pełny panel boczny w motywie ciemnym i jasnym" width="100%" />
</p>
<p align="center">
  <em>Nieprzycięte widoki 2× Retina wyrenderowane bezpośrednio z <code>plugin/server/ui.html</code> — sprawdź zrzuty w pełnej rozdzielczości: <a href="../assets/widget-full-dark.png">Motyw ciemny</a> · <a href="../assets/widget-full-light.png">Motyw jasny</a> · <a href="../assets/widget-diagnostics-expanded.png">Rozwinięta diagnostyka</a>.</em>
</p>

---

## Jeden wspólny rdzeń na 4 powierzchniach

Context Monitor dostarcza gotowe, prekompilowane paczki bez zewnętrznych zależności, współdzielące jeden silnik analityczny (`lib/analyzer.mjs`), słownik 15 języków (`lib/i18n.mjs`), jednoplikowy interfejs (`ui.html`) i ujednolicony stan lokalny:

| Powierzchnia | Co zyskujesz | Koszt w tokenach |
|---|---|---|
| **Antigravity App** | Interaktywny panel boczny (`aux_pane`) i globalny pasek boczny MCP App (`context-monitor_cm`), automatyczne otwieranie w 1. turze z odzyskiwaniem po zminimalizowaniu okna, opcjonalny pasek stanu w czacie za zero tokenów, `Kopiuj /compact i kontynuuj` oraz polecenie slash `/context`. | **`0` tokenów** za odświeżanie UI co 2 s i pasek stanu w czacie |
| **Antigravity IDE** | Natywne rozszerzenie IDE (rozpakowane i samodzielny pakiet `.vsix`): stale widoczny pasek stanu (`64.1% · 328.4K/512K` z kolorami ostrzeżenia i przekroczenia), zlokalizowany panel boczny, dopasowanie URI dla Remote SSH/WSL oraz obsługa Restricted Mode. | **`0` tokenów** |
| **Antigravity CLI (`agy`)** | Narzędzie `open_context_monitor` tylko do odczytu filtrowane według możliwości SEP-1865 (ukrywa i odrzuca narzędzia modyfikujące zarezerwowane dla aplikacji na klientach tekstowych), skill `/context` i hooki cyklu życia. | Minimalne 10-kluczowe podsumowanie liczbowe tylko przy wywołaniu |
| **Terminal CLI (`cli.mjs`)** | Samodzielny panel na żywo i tryb obserwacji (`--watch`, `--oneline`, `--list`, `--json`) dla PowerShell, Windows Terminal, macOS Terminal/iTerm2 oraz Linux/tmux. | **`0` tokenów** |

---

## Najważniejsze funkcje

- **Dokładna telemetria tokenów w czasie rzeczywistym i przyrostowy parser z offsetem bajtów:** odczytuje `input_tokens`, `cache_read_tokens`, `output_tokens` oraz zdarzenia `CHECKPOINT` bezpośrednio z lokalnego pliku `transcript.jsonl` Antigravity. Długo działające procesy MCP i IDE dekodują wyłącznie nowo dopisane bajty (`~4.1–6.4 ms` zmierzone na syntetycznym logu 8,6 MB / 14 000 linii).
- **15 języków z automatyczną synchronizacją ustawień regionalnych:** domyślny tryb `Auto` (synchronizuje się z językiem Antigravity App lub IDE, z zapasowym **angielskim**) oraz dostępny z klawiatury selektor WAI-ARIA (`PL ▾` / `EN ▾`). Formatuje liczby w jednostkach `K / M / B` międzynarodowo (w tym po polsku) oraz `N / Tr / Tỷ` po wietnamsku.
- **Podział o dokładnej sumie i obsługa cykli `CHECKPOINT`:** prezentuje wielokolorowy pasek skumulowany i legendę sumującą się co do pojedynczego tokenu (`Wiadomości`, `Narzędzia MCP`, `Narzędzia systemowe`, `Podsumowanie Checkpoint`, `Prompt systemowy`, `Skills`, `Własni agenci`, `Pamięć / Rules`, `Od ostatniej akt.`, `Bufor kompresji` 8%, `Wolne miejsce`), zerując pule dynamiczne po każdym `CHECKPOINT`.
- **Centrum dowodzenia Subagents i `/swarm` na żywo:** odczytuje `.system_generated/swarm/members.json`, `.system_generated/subagents/*.json` oraz transkrypty agentów potomnych — pokazując rzeczywiste statusy (`Działa`, `Czeka`, `Gotowe`, `Zatrzymany`), paski kontekstu każdego agenta, postęp zadań, łączne zużycie całego zespołu oraz pełne zwolnienie ze strażnika progu, aby pracownicy w tle nigdy nie zostali zatrzymani.
- **Uniwersalne wykrywanie modeli i Orchestratora:** normalizuje identyfikatory modeli (`Gemini 4 Neon (XHigh)`, `GPT-5.4`, `Claude` oraz przyszłe modele) ze skalibrowanymi limitami okien (`512K`, `1M`, `400K`, `200K`), adaptacyjnym rozszerzaniem limitu (`> 1,18×`) i śledzeniem przekazań trybu **Orchestrator** (`Planner → Executor`).
- **Pakiet głębokiej diagnostyki:** prognoza tempa zużycia (`~N tur do kompresji`), **Najcięższe kroki** ze wskazaniem odpowiedzialnego pliku lub polecenia, kondycja **Prompt Cache** i wykrywanie spadków cache, lokalne **Zużycie 5h / 7d** (wg projektu i modelu) oraz **Inspektor środowiska** (serwery MCP, budżet Rules, Skills, Własni agenci, Historia Checkpoint, Wzrost wg tury modelu, Zdarzenia progu).
- **Auto-otwieranie w 1. turze z odzyskiwaniem po zminimalizowaniu okna:** bezgłośnie otwiera panel boczny w 1. turze każdego nowego głównego czatu w Antigravity App (pomija IDE, CLI, subagentów, workerów `/swarm` i jawne wywołania `/context`). Jeśli okno było zminimalizowane podczas 1. tury, ponawia próby z narastającym odstępem do 8 razy i trwale przestaje po pierwszym otwarciu, szanując ręczne zamknięcie przyciskiem `×`.
- **Inteligentny przycisk `Kopiuj /compact i kontynuuj` i hook `Stop`:** kopiuje dokładnie `/compact` (8 znaków, **bez spacji na końcu**), dzięki czemu wklejenie od razu otwiera natywny niebieski element podpowiedzi `compact` w Antigravity (`Enter` → `Enter` uruchamia natywną kompresję `CHECKPOINT`), a jednocześnie uzbraja na 15 minut jednorazowy hook `Stop` dla tego czatu, który po zakończeniu kompresji automatycznie wznawia pracę agenta.
- **Izolacja okien i rozmów:** każde otwarte okno czatu utrzymuje niezależną blokadę panelu (`🔒 Ten czat`), własne ustawienia dla danej sesji, oddzielny plik stanu `conv/<id>.json` oraz międzyprocesową blokadę plików (`withStateLock`). Ręczne otwarcie przez `+ → Context Monitor` wykrywa brak przypisania (`bindingSource: 'fallback'`) i przełącza na `Śledź najnowszy aktywny czat` zamiast omyłkowo przypinać się do czatu innego projektu.
- **Motywy ciemny, jasny i wysokiego kontrastu zgodne z WCAG-AA:** dopasowują się do motywu hosta, zachowując współczynnik kontrastu `>= 4,5:1` w trybach ciemnym, jasnym, wysokiego kontrastu i Forced-Colors, z podwójnym brandingiem **Meta Mind** i responsywnym układem dla wąskich paneli bocznych (`220–360px`) bez przewijania w poziomie.

---

## Jak działa Context Monitor

Context Monitor działa całkowicie lokalnie na Twoim komputerze, z rygorystycznym rozdzieleniem analityki tylko do odczytu od minimalnego zapisu stanu po stronie hosta. Szczegółowe omówienie po polsku znajdziesz w [Szczegółowym przewodniku, zasadzie działania i rozwiązywaniu problemów](./GUIDE.md), a pełną specyfikację techniczną po angielsku w [Technical and multilingual guide](../HOW_IT_WORKS.md), [Architecture overview](../ARCHITECTURE.md) i [Data contracts and schemas](../DATA_CONTRACTS.md).

```mermaid
flowchart TB
  subgraph Host["Google Antigravity (App · IDE · CLI)"]
    CHAT["Okna czatu oraz Subagents / Swarm"]
    PANEL["Panel boczny / Pasek boczny IDE / Terminal CLI"]
  end

  subgraph Brain["Lokalne pliki Brain i obszaru roboczego (Tylko do odczytu)"]
    TR["~/.gemini/antigravity*/brain/<id>/.system_generated/logs/transcript.jsonl"]
    SW["swarm/members.json oraz subagents/*.json"]
    ENV["Rules (GEMINI.md / AGENTS.md), Skills, Agents, konfiguracja MCP"]
  end

  subgraph Plugin["Silnik Context Monitor (Tylko lokalnie · Zero telemetrii)"]
    AN["lib/analyzer.mjs\n(Przyrostowy parser tylko do odczytu + i18n 15 języków)"]
    MCP["server/mcp-server.bundle.mjs\n(MCP App SEP-1865 · Ścisłe CSP · Allowlista 10 kluczy)"]
    HK["hooks/track-context.mjs\n(SessionStart · PreInvocation · PostInvocation · Stop)"]
    ST["Ujednolicony stan ($PLUGIN_DATA ↔ ~/.gemini/config/context-monitor-state/)\nprefs.json · active.json · guard-history.json · conv/<id>.json"]
  end

  CHAT -- "Zdarzenia cyklu życia" --> HK
  PANEL <-- "JSON-RPC / Mostek Webview (0 tokenów AI)" --> MCP
  MCP --> AN
  HK --> AN
  AN -- "Tylko do odczytu (ograniczenie realpathSync)" --> TR & SW & ENV
  HK -- "Atomowe zapisy z blokadą pliku" --> ST
  MCP -- "Tylko preferencje / Guard / Compact-Continue" --> ST
```

### Mechanika działania krok po kroku

1. **Dokładny pomiar kontekstu (`PLANNER_RESPONSE`):**
   - Antigravity zapisuje każdą turę modelu w lokalnym transkrypcie JSONL w katalogach `~/.gemini/antigravity/brain/`, `~/.gemini/antigravity-ide/brain/` lub `~/.gemini/antigravity-cli/brain/`. Każda ścieżka kandydująca jest weryfikowana na **ostatecznie rozwiązanym pliku** za pomocą ograniczenia `realpathSync` w obrębie tych trzech katalogów (dowiązania symboliczne i punkty połączenia wskazujące na zewnątrz są odrzucane).
   - Aktywne zajęcie okna kontekstu pochodzi bezpośrednio z najnowszego niezerowego kroku `PLANNER_RESPONSE`:
     `currentContextTokens = input_tokens + cache_read_tokens`
   - Funkcja `analyzeConversation()` działa wyłącznie w trybie odczytu: odświeżanie interfejsu co 2 sekundy (co 8 s w tle) wykonuje **zero zapisów na dysk** i **zero wywołań LLM**.

2. **Podział o dokładnej sumie i obsługa cyklu `CHECKPOINT`:**
   - Statyczny narzut środowiska (`Pamięć / Rules` mierzone 1:1 do limitu budżetu `20K` w Antigravity, `Skills`, `Własni agenci`, `Prompt systemowy` oraz schematy `MCP`) pozostaje nieskalowany.
   - Kategorie dynamiczne (`Wiadomości`, `Narzędzia MCP`, `Narzędzia systemowe`, `Podsumowanie Checkpoint` oraz `Od ostatniej akt.`) są skalowane proporcjonalnie tak, aby suma wszystkich aktywnych wierszy równała się dokładnie `currentContextTokens` co do liczby całkowitej.
   - Gdy uruchomi się natywny `CHECKPOINT`, liczniki dynamiczne są zerowane, a flaga `awaitingPostCheckpoint` wstrzymuje alerty progu do czasu pojawienia się pierwszego dodatniego pomiaru modelu w nowym cyklu (zapobiegając fałszywym alarmom ze starych wartości sprzed kompresji).

3. **Funkcja `Kopiuj /compact i kontynuuj` zgodna z polem wpisywania Antigravity:**
   - Pole wpisywania Antigravity uruchamia natywną kompresję `CHECKPOINT` wyłącznie wtedy, gdy `/compact` zostanie wybrane z natywnej listy podpowiedzi poleceń slash (wklejenie `/compact ` ze spacją na końcu lub `/compact <instrukcja>` wysyła zwykły tekst bez kompresji).
   - Kliknięcie **`Kopiuj /compact i kontynuuj`** kopiuje dokładnie 8 znaków **`/compact`** (bez spacji na końcu), dzięki czemu wklejenie natychmiast otwiera niebieskie okienko `compact` (`Enter` wybiera polecenie → `Enter` uruchamia kompresję), a jednocześnie wywołuje narzędzie aplikacji `app_set_compact_continue`, uzbrajając jednorazową flagę na 15 minut w pliku `conv/<id>.json`. Po zakończeniu `CHECKPOINT`, gdy Antigravity wyzwoli hook `Stop`, `hooks/track-context.mjs` atomowo zużywa flagę i zwraca `{"decision": "continue", "reason": "<zlokalizowana instrukcja wznowienia>"}`.

4. **Nieblokujący strażnik progu i bezpieczeństwo agentów potomnych:**
   - Tryb domyślny (`auto_compact`) przekazuje zwięzłą wskazówkę bez blokowania czatu.
   - Opcjonalny tryb `pause_at_limit` może wstrzymać **wyłącznie** wewnętrzne pętle narzędzi (`invocationNum >= 1`), maksymalnie raz na cykl checkpoint — **nigdy** nie blokuje `invocationNum === 0` (Twoich własnych wiadomości) i **zawsze** wyłącza spod ograniczeń subagentów oraz workerów `/swarm` (weryfikowanych na podstawie metadanych rodzic–dziecko we wszystkich katalogach `brain/` jeszcze przed analizą linii transkryptu).

5. **Głęboka diagnostyka i Inspektor środowiska:**
   - Wszystkie 8 sekcji diagnostycznych jest dostępnych jednym kliknięciem bez zaśmiecania głównego wskaźnika:

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Context Monitor — Rozwinięta głęboka diagnostyka i Inspektor środowiska" width="480" />
</p>

---

## System wielojęzyczny (15 języków)

Context Monitor zawiera **15 pakietów językowych bez zewnętrznych zależności** w module `plugin/lib/i18n.mjs`, z automatyczną synchronizacją języka hosta i zapasowym językiem angielskim:

<p align="center">
  <img src="../assets/widget-multilingual-showcase.png" alt="Context Monitor — Selektor 15 języków i lokalizacja na żywo po angielsku, wietnamsku i japońsku" width="100%" />
</p>

### Jak działa automatyczna synchronizacja języków

1. **Domyślny tryb `Auto` (`language: "auto"`):**
   - Odczytuje aktywne ustawienia regionalne z Antigravity App (`hostContext.locale`) lub Antigravity IDE (`vscode.env.language`), normalizuje tagi BCP-47 (na przykład `pl-PL` → `pl`, `zh-Hant-TW` / `zh-HK` → `zh-TW`, `zh-CN` / `zh-SG` → `zh-CN`, `pt-BR` → `pt`, `es-MX` → `es`) i wraca do **angielskiego (`EN`)** dla nieobsługiwanych kodów.
2. **Natychmiastowe ręczne przełączanie jednym kliknięciem (menu `PL ▾` / `EN ▾` w nagłówku):**
   - Menu WAI-ARIA `role="listbox"` w pełni obsługiwane klawiaturą (`ArrowUp`, `ArrowDown`, `Home`, `End`, `Enter`, `Space`, `Escape`) z zachowaniem fokusu między ponownymi renderowaniami (`btn-lang-picker`).
   - Zapisywane globalnie w `prefs.json` i synchronizowane dwukierunkowo między **Antigravity App**, **Antigravity IDE** i **Terminal CLI**.
3. **Spójna lokalizacja i formatowanie liczb na wszystkich powierzchniach:**
   - Ten sam słownik obsługuje wszystkie elementy: panel boczny, pasek stanu i podpowiedzi Markdown w IDE, pasek tokenów w czacie, alerty progu, komunikat wznowienia po `/compact i kontynuuj`, podsumowanie `/context`, **Kopiuj raport** oraz `cli.mjs --lang <kod>`.
   - Formatuje skrócone wartości tokenów w jednostkach **`K / M / B`** z kropką dziesiętną międzynarodowo (`328.4K`, `1.48M`, `64.1%`) — zachowując natywny format `Intl.NumberFormat` (`pl-PL`) w podpowiedziach dla dokładnych liczb całkowitych — oraz **`N / Tr / Tỷ`** z przecinkiem w języku wietnamskim (`328,4 N`, `1,48 Tr`, `64,1%`).

| Kod | Nazwa rodzima | Locale (`Intl`) | Jednostki tokenów | Kod | Nazwa rodzima | Locale (`Intl`) | Jednostki tokenów |
|---|---|---|---|---|---|---|---|
| `EN` | English *(domyślny)* | `en-US` | `K / M / B` | `PT` | Português (Brasil) | `pt-BR` | `K / M / B` |
| `VI` | Tiếng Việt | `vi-VN` | `N / Tr / Tỷ` | `HI` | हिन्दी | `hi-IN` | `K / M / B` |
| `ID` | Bahasa Indonesia | `id-ID` | `K / M / B` | `TH` | ไทย | `th-TH` | `K / M / B` |
| `DE` | Deutsch | `de-DE` | `K / M / B` | `JA` | 日本語 | `ja-JP` | `K / M / B` |
| `ES` | Español | `es-ES` | `K / M / B` | `ZH-CN` | 简体中文 | `zh-CN` | `K / M / B` |
| `FR` | Français | `fr-FR` | `K / M / B` | `ZH-TW` | 繁體中文 | `zh-TW` | `K / M / B` |
| `IT` | Italiano | `it-IT` | `K / M / B` | `KO` | 한국어 | `ko-KR` | `K / M / B` |
| `PL` | Polski | `pl-PL` | `K / M / B` | | | | |

---

## Granice platformy i prywatność

Context Monitor ściśle przestrzega udokumentowanych granic wtyczek Google Antigravity (zobacz [Platform boundaries and lessons learned](../PLATFORM_BOUNDARIES.md) oraz [Politykę prywatności](../../PRIVACY.md)):

| Funkcja | Status | Dokładne zachowanie techniczne |
|---|---|---|
| Dokładne tokeny kontekstu na żywo, trafienia cache, output, `/swarm` i subagenci | **Obsługiwane** | Odczytywane bezpośrednio z lokalnych plików Antigravity: `transcript.jsonl`, `swarm/members.json` oraz `subagents/*.json`. |
| Lokalne kroczące sumy tokenów 5h i 7d (wg projektu i modelu) | **Obsługiwane** | Agregowane lokalnie na podstawie transkryptów sesji zapisanych na Twoim urządzeniu. |
| Oficjalny `% tygodniowego / 5-godzinnego limitu` konta Google AI | **Nie jest deklarowany** | Dane prywatne Google; Antigravity nie udostępnia publicznego API. Context Monitor nigdy nie odpytuje nieudokumentowanych punktów końcowych hosta — sprawdzaj procent limitu konta w natywnym wskaźniku **Usage** firmy Google. |
| Programowe wywołanie natywnego `CHECKPOINT` przyciskiem lub hookiem | **Niemożliwe w App** | Zweryfikowano w Antigravity App: ani `app.sendMessage('/compact')`, ani sidecary nie uruchamiają natywnej kompresji. Zamiast tego **Kopiuj /compact i kontynuuj** kopiuje dokładne `/compact` do natywnej kompresji dwoma klawiszami (`Ctrl+V` / `⌘V` → `Enter` → `Enter`) i używa hooka `Stop` do wznowienia zadania po kompresji. |
| Wychodzący ruch sieciowy, telemetria lub analityka | **Zero (`0`)** | Brak zdalnych serwerów; `_meta.ui.csp` deklaruje puste listy dozwolonych domen (`connectDomains: []`, `resourceDomains: []`, `frameDomains: []`, `baseUriDomains: []`), samodzielny plik UI ma CSP z hashem SHA-256 generowanym podczas budowania, a Zod działa z `jitless: true` (`0` naruszeń CSP potwierdzonych w Chrome). |
| Minimalizacja prywatności widocznej dla modelu (`open_context_monitor`) | **Wymuszona** | Zwraca modelowi LLM wyłącznie ścisłą listę 10 kluczy liczbowych — bez tytułów czatów, surowych promptów użytkownika, ścieżek lokalnych, nazw hostów, poleceń/URL serwerów MCP ani danych innych rozmów. |
| Modyfikowanie `~/.gemini/config/config.json` | **Nigdy** | Antigravity automatycznie wykrywa `~/.gemini/config/plugins/context-monitor/`; Context Monitor jedynie odczytuje `config.json`, aby wykryć wyłączone wtyczki. |

---

## Instalacja i odinstalowanie

### Wymagania wstępne

- **Użytkownicy końcowi (gotowy pakiet uruchomieniowy bez `npm`):** Google Antigravity oraz **Node.js 18+** (`node -v`). Nie trzeba uruchamiać `npm install` ani instalować narzędzi budowania.
- **Współtwórcy budujący ze źródeł:** **Node.js 20+** (wymagane przez `@modelcontextprotocol/ext-apps@1.7.5`, który deklaruje `engines.node >= 20`).

Najpierw sprawdź zainstalowaną wersję Node.js:

```bash
node -v
```

**Oczekiwany wynik:** wyświetla `v18.x.x` lub nowszą wersję (na przykład `v20.20.2` lub `v22.24.0`).

### Opcja 1 — Instalacja ze sklonowanego repozytorium lub rozpakowanego archiwum (zalecana)

Ta procedura działa natychmiast z dowolnego lokalnego klonu Git lub pobranego z GitHub archiwum ZIP/tarball, również ze ścieżek zawierających spacje.

1. Otwórz terminal i przejdź do katalogu ze sklonowanym lub rozpakowanym repozytorium:
   - **macOS / Linux (Bash):**
     ```bash
     cd "/path/to/context-monitor"
     ```
   - **Windows (PowerShell):**
     ```powershell
     Set-Location "C:\path\to\context-monitor"
     ```
2. *(Opcjonalnie)* Podejrzyj wszystkie kroki weryfikacji instalacji bez modyfikowania jakichkolwiek plików:
   ```bash
   node "./install.mjs" --dry-run
   ```
3. Uruchom instalator niewymagający `npm`:
   - **macOS / Linux (Bash):**
     ```bash
     node "./install.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node ".\install.mjs"
     ```

**Oczekiwany wynik:** instalator wstępnie sprawdza katalogi docelowe oraz plik `extensions.json` środowiska IDE, przygotowuje i weryfikuje pakiet (wymagane niepuste pliki, poprawność składni JS, działający kontrakt MCP stdio `initialize` + `tools/list` dla klientów tekstowych z `1` narzędziem oraz klientów MCP Apps UI z `5` narzędziami, a także zgodność `resources/read` z przygotowanym `server/ui.html`) przed podmianą `~/.gemini/config/plugins/context-monitor/`, instaluje natywne rozszerzenie **Antigravity IDE**, jeśli IDE zostanie wykryte (z automatycznym wycofaniem zmian w App, IDE i rejestrze w razie błędu rejestracji IDE), a na koniec wyświetla `[install] SUCCESS! Context Monitor is ready.` i kończy z kodem wyjścia `0`.

**Opcjonalne flagi dla `install.mjs`:**
- `--dry-run`: weryfikuje własność katalogu docelowego i plik `extensions.json` IDE bez zapisywania plików.
- `--skip-refresh`: pomija lokalne powiadomienie loopback `RefreshMcpServers`.
- `--skip-ide`: instaluje wyłącznie wtyczkę dla Antigravity App/CLI.
- `--target <path>`: instaluje w pustym lub istniejącym katalogu Context Monitor.
- `--ide-ext-dir <path>`: instaluje rozszerzenie IDE w określonym katalogu rozszerzeń.

### Opcja 2 — Instalacja bezpośrednio z GitHub (jedno polecenie: klonowanie i instalacja)

Klonuje oficjalne repozytorium do katalogu tymczasowego, uruchamia instalator bez `npm` i automatycznie usuwa pliki tymczasowe:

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

### Opcja 3 — Instalacja przez Antigravity CLI (`agy plugin`) lub kopiowanie ręczne

Zgodnie z [oficjalnym przewodnikiem Google Antigravity Build Plugins](https://antigravity.google/docs/build-plugins/) wykonaj z głównego katalogu repozytorium:

```bash
# Ścisła walidacja względem schematu wtyczek Google Antigravity
agy plugin validate --strict ./plugin

# Instalacja pakietu wtyczki przez oficjalne CLI Antigravity
agy plugin install ./plugin

# Weryfikacja instalacji
agy plugin list
```

> **Ważna uwaga:** pomyślne przejście lokalnego ścisłego walidatora (`agy plugin validate --strict ./plugin`) potwierdza wyłącznie lokalną zgodność manifestu i schematu paczki; **nie oznacza akceptacji w Google Antigravity Marketplace** ani oficjalnego zatwierdzenia projektu przez Google LLC.

Alternatywnie skopiuj ręcznie katalog `plugin/` do:
- **Globalnie (wszystkie projekty):** `~/.gemini/config/plugins/context-monitor/`
- **Lokalnie dla projektu (jeden workspace):** `.agents/plugins/context-monitor/`

*(Bezpośrednia instalacja przez `agy plugin` oraz kopiowanie ręczne wywołują `"command": "node"` z `plugin/mcp_config.json`, co wymaga Node.js 18+ w `PATH`. Hooki cyklu życia automatycznie dołączają programy uruchamiające `bin/run-node.cmd` i `bin/run-node.sh`.)*

### Opcja 4 — Instalacja samodzielnego pakietu `.vsix` w Antigravity IDE

1. W Antigravity IDE otwórz **Extensions → `...` → Install from VSIX...**.
2. Wybierz plik `ide-extension/dist/context-monitor-ide.vsix`.
3. Uruchom **Developer: Reload Window** (`Ctrl+Shift+P` w systemach Windows/Linux lub `Cmd+Shift+P` w macOS).

### Otwieranie Context Monitor po instalacji

- Wpisz **`/context`** w dowolnym czacie Antigravity (albo kliknij **`+` → Context Monitor** w panelu bocznym), lub kliknij ikonę **Context Monitor** albo wskaźnik na pasku stanu w Antigravity IDE.
- Zapisane preferencje znajdują się w katalogu stanu należącym do wtyczki (`~/.gemini/antigravity/plugin_data/context-monitor/` dla instalacji Marketplace/`agy` albo `~/.gemini/config/context-monitor-state/` dla GitHub App, IDE i Terminal CLI), z dwukierunkową synchronizacją pliku `prefs.json` między obiema lokalizacjami.

### Odinstalowanie i opcjonalne usuwanie danych

Domyślne odinstalowanie usuwa kod wtyczki przy jednoczesnym zachowaniu zapisanych preferencji i danych sesji — w tym starszych danych `.state/` z poprzednich instalacji — dzięki czemu ponowna instalacja lub korzystanie z innej powierzchni (App albo IDE) nigdy nie powoduje utraty ustawień.

#### Kolejność wyznaczania ścieżki stanu i działanie flag odinstalowania

Context Monitor wyznacza aktywny katalog stanu w następującej kolejności priorytetów:

1. `CONTEXT_MONITOR_STATE_DIR` (jeśli jawnie skonfigurowano), w przeciwnym razie
2. Zmienna hosta `PLUGIN_DATA` lub `ANTIGRAVITY_PLUGIN_DATA` (zazwyczaj `~/.gemini/antigravity/plugin_data/context-monitor/` dla instalacji Marketplace / `agy plugin`), w przeciwnym razie
3. `~/.gemini/config/context-monitor-state/` (współdzielony przez GitHub App, Antigravity IDE oraz Terminal CLI).

| Flaga lub tryb | Dokładne zweryfikowane zachowanie |
|---|---|
| **Domyślne odinstalowanie** *(bez `--remove-data`)* | Usuwa zainstalowaną wtyczkę App oraz wykryte domyślne rozszerzenie Antigravity IDE, **zachowując** zewnętrzne katalogi stanu. Jeśli katalog wtyczki nadal zawiera starsze pliki `.state/` (`prefs.json`, `sessions.json`, `active.json`, `guard-history.json` lub `conv/*.json`), deinstalator kopiuje je do wyznaczonego katalogu stanu (albo do sąsiedniego katalogu `<target>.state-preserved` w przypadku niestandardowych celów bez dedykowanego nadpisania) i weryfikuje sumę kontrolną SHA-256 każdego pliku przed usunięciem katalogu wtyczki. W razie konfliktu z innym plikiem w miejscu docelowym, błędu kopiowania/kopii zapasowej lub blokady pliku skrypt kończy się niezerowym kodem wyjścia, zachowuje oryginalne `.state/` w stanie nienaruszonym i wypisuje pozostałe elementy. |
| **`--dry-run`** | Przeprowadza dokładnie te same sprawdzenia własności, zakresu niestandardowych celów, wyznaczonego katalogu stanu i konfliktów starszego `.state/` co rzeczywiste odinstalowanie, wypisując planowane działania (oraz ewentualną pozostałą kopię lustrzaną profilu) bez modyfikowania jakichkolwiek plików. |
| **`--remove-data`** | Usuwa **wyłącznie jeden wyznaczony katalog stanu należący do wtyczki** dla wskazanej instalacji (zgodnie z powyższą 3-stopniową kolejnością priorytetów) oraz ewentualny starszy katalog `.state/` wewnątrz usuwanego folderu wtyczki. **Uwaga o kopiach lustrzanych hosta/współdzielonych:** jeśli wcześniej korzystano zarówno z Marketplace/`agy` (`~/.gemini/antigravity/plugin_data/context-monitor/`), jak i z GitHub App/IDE/CLI (`~/.gemini/config/context-monitor-state/`), uruchomienie `--remove-data` w standardowej powłoce usuwa `~/.gemini/config/context-monitor-state/`, pozostawiając `~/.gemini/antigravity/plugin_data/context-monitor/` bez zmian (i odwrotnie, gdy ustawione jest `PLUGIN_DATA` lub `ANTIGRAVITY_PLUGIN_DATA`). Polecenie wypisuje każdą nietkniętą ścieżkę lustrzaną, aby można ją było usunąć ręcznie, jeśli chcesz usunąć obie kopie. |
| **`--keep-prefs`** | Kopiuje najnowszy możliwy do odczytu plik `prefs.json` w zakresie danej instalacji do `~/.gemini/config/context-monitor-prefs.backup.json` (lub obok niestandardowego nadpisania/celu w instalacjach custom), weryfikuje zarówno poprawność JSON, jak i odczyt zwrotny bajt po bajcie z użyciem SHA-256, a w razie błędu kopii zapasowej przerywa z niezerowym kodem bez usuwania czegokolwiek. |
| **Cele niestandardowe** (`--target <path>`, `--ide-ext-dir <path>` lub samodzielnie zainstalowana kopia niestandardowa) | Oddziałują **wyłącznie** na własną instalację (użycie `--ide-ext-dir` bez `--target` pozostawia domyślną wtyczkę App nienaruszoną). Przekazanie `--remove-data` dla celu niestandardowego zostaje **odrzucone** (niezerowy kod wyjścia przed usunięciem instalacji lub danych), chyba że `CONTEXT_MONITOR_STATE_DIR` wskazuje na dedykowany katalog, którego **rzeczywista rozwiązana ścieżka** nie nakłada się ze współdzielonym stanem aktywnego profilu (`~/.gemini/config/context-monitor-state/`), danymi wtyczki hosta (`~/.gemini/antigravity/plugin_data/context-monitor/`, `PLUGIN_DATA`, `ANTIGRAVITY_PLUGIN_DATA`), chronionymi katalogami bazowymi, dowiązaniami symbolicznymi ani obcymi plikami. |

#### Instalacja z GitHub lub lokalnego repozytorium (`node install.mjs`)

`install.mjs` kopiuje samodzielny skrypt `uninstall.mjs` do `~/.gemini/config/plugins/context-monitor/`, więc możesz odinstalować wtyczkę nawet po usunięciu katalogu ze źródłami.

1. *(Opcjonalnie)* Podejrzyj wszystkie planowane działania, zachowanie starszego `.state/` oraz weryfikację zakresu bez modyfikowania plików:
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --dry-run
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --dry-run
     ```
2. Uruchom domyślne odinstalowanie (usuwa wtyczkę App i wykryte rozszerzenie IDE; zachowuje zewnętrzny stan i migruje ewentualne starsze dane `.state/` z weryfikacją SHA-256):
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"
     ```
3. *(Opcjonalnie)* Usuń podczas odinstalowania pojedynczy wyznaczony katalog stanu należący do wtyczki (dodaj `--keep-prefs`, aby przed usunięciem utworzyć i zweryfikować przez SHA-256 kopię zapasową `prefs.json`):
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --remove-data --keep-prefs
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --remove-data --keep-prefs
     ```
   - Jeśli używasz także Marketplace/`agy plugin` i chcesz usunąć drugą kopię danych hosta, usuń wyłącznie `~/.gemini/antigravity/plugin_data/context-monitor/` (nigdy nie usuwaj nadrzędnego katalogu `plugin_data/`).

**Oczekiwany wynik:** domyślne odinstalowanie usuwa `~/.gemini/config/plugins/context-monitor/` (oraz wykryty wpis rozszerzenia IDE), zachowuje lub migruje stan lokalny z weryfikacją SHA-256 i kończy działanie z kodem `0`. Jeśli któryś plik jest zablokowany lub wykryto konflikt w starszym `.state/`, polecenie kończy się niezerowym kodem wyjścia, zachowuje manifesty własności lub oryginalne dane i wypisuje pozostałe ścieżki, aby można było rozwiązać problem i ponowić próbę.

#### Instalacja z Google Antigravity Marketplace lub `agy plugin`

1. Usuń wtyczkę w **Customizations > Installed** albo uruchom:
   ```bash
   agy plugin uninstall context-monitor
   ```
2. *(Opcjonalnie)* Aby usunąć kopie stanu należące do Context Monitor, usuń wyłącznie te dedykowane katalogi wtyczki (nigdy nie usuwaj nadrzędnego katalogu `plugin_data/`):
   - `~/.gemini/antigravity/plugin_data/context-monitor/`
   - `~/.gemini/config/context-monitor-state/`

#### Samodzielna instalacja `.vsix` w Antigravity IDE

1. Odinstaluj **Context Monitor — Meta Mind** w widoku Extensions w IDE i przeładuj okno.
2. *(Opcjonalnie)* Aby usunąć lokalny stan współdzielony przez IDE i CLI, usuń `~/.gemini/config/context-monitor-state/` (oraz `~/.gemini/antigravity/plugin_data/context-monitor/`, jeśli używasz również Marketplace/`agy`).

---

## Tryb Terminal CLI

Monitoruj zużycie kontekstu bezpośrednio w **PowerShell, Windows Terminal, macOS Terminal/iTerm2 lub Linux/tmux** przy koszcie **0 dodatkowych tokenów AI**:

- **macOS / Linux (Bash):**
  ```bash
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --watch --lang pl
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang pl
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --list --lang pl
  ```
- **Windows (PowerShell):**
  ```powershell
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --watch --lang pl
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang pl
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --list --lang pl
  ```

| Flaga | Opis |
|---|---|
| `--watch`, `-w` | Ciągle odświeża panel na żywo w tym samym oknie terminala |
| `--interval <1..60>` | Interwał odświeżania w sekundach dla `--watch` (domyślnie: `2`) |
| `--oneline` | Zwięzłe podsumowanie w jednej linii do promptu powłoki lub paska `tmux` |
| `--list` | Wyświetla listę ostatnich rozmów użytkownika we wszystkich projektach (pomija workerów potomnych) |
| `--conv <id>` | Wskazuje konkretny identyfikator UUID rozmowy |
| `--lang <kod>` | Wymusza język wyjścia (`pl`, `en`, `vi`, `it`, `de`, `fr`, `es`, `ja`, `zh-CN` i inne) |
| `--json` | Zwraca oczyszczony zrzut JSON (ukryte sekrety, metadane MCP ograniczone do pochodzenia) |
| `--no-color` | Wyłącza kolory ANSI na potrzeby przekierowania do potoków lub logów |

---

## Zmierzone parametry wydajności

*(Pomiary wykonane na Windows 11 x64, Node.js v26.5.0, syntetyczny transkrypt JSONL 8,60 MB / 14 000 linii):*
- **Trafienie ciepłej pamięci podręcznej (niezmieniony plik, trwały proces MCP/IDE):** `~3.5–4.7 ms` (`parseTranscriptCached` pomija operacje I/O dysku dzięki kluczowi `(mtimeMs, size, ino)`).
- **Przyrostowe dopisanie 1 linii (trwały proces MCP/IDE):** `~4.1–6.4 ms` (odczytuje wyłącznie dopisane bajty od ostatniego zatwierdzonego offsetu nowej linii zamiast ponownego czytania 8,60 MB).
- **Zimny pełny odczyt (8,60 MB / 14 000 linii):** `~35–53 ms`.
- **Zimny hook cyklu życia (`node hooks/track-context.mjs` na 8,60 MB):** mediana `~150 ms` (`140–162 ms` w 5 zimnych uruchomieniach, włącznie ze startem Node.js i pełnym parsowaniem transkryptu).

---

## Wkład w projekt i budowanie ze źródeł

**Wymagania dla współtwórców:** **Node.js 20+** (`@modelcontextprotocol/ext-apps@1.7.5` deklaruje `engines.node >= 20`) oraz `npm`.

Wszystkie artefakty uruchomieniowe (`plugin/server/ui.html`, `plugin/server/mcp-server.bundle.mjs`, `ide-extension/dist/extension.cjs`, `ide-extension/dist/ui.html`, `ide-extension/dist/context-monitor-ide.vsix`) oraz `THIRD_PARTY_NOTICES.md` są prekompilowane, dzięki czemu użytkownicy końcowi nigdy nie muszą uruchamiać `npm install`.

Potoki CI w GitHub Actions realizują dwa poziomy weryfikacji:
- **Test dymny gotowego pakietu uruchomieniowego bez `npm`:** `windows-latest`, `macos-latest` i `ubuntu-latest` na **Node 18, 20 i 22**.
- **Budowanie ze źródeł, audyt, weryfikacja zgodności bajt-do-bajtu i pełny zestaw testów regresji:** `windows-latest`, `macos-latest` i `ubuntu-latest` na **Node 20 i 22**.

Z głównego katalogu repozytorium:

```bash
# 1. Zainstaluj przypięte zależności i przebuduj wszystkie paczki + noty licencyjne (Node 20+)
cd plugin
npm ci
npm audit --omit=dev --package-lock-only
npm run build
cd ..

# 2. Uruchom pełny automatyczny zestaw testów regresji
node tests/verify-all.mjs

# 3. Uruchom lokalny walidator schematu i zgodności oparty na Node
node scripts/validate-plugin-fallback.mjs

# 4. Uruchom ścisły walidator oficjalnego CLI Google Antigravity (jeśli agy jest zainstalowane)
agy plugin validate --strict plugin

# 5. Podejrzyj różnice i bezpiecznie wdróż zmiany do lokalnego Antigravity App i IDE
node scripts/diff-with-live.mjs --check
node scripts/deploy-to-antigravity.mjs --dry-run
node scripts/deploy-to-antigravity.mjs
```

---

## Dokumentacja

### Polski
- **Przegląd i szybki start (ten dokument)**
- [Szczegółowy przewodnik, zasada działania i rozwiązywanie problemów](./GUIDE.md)

### Dokumentacja techniczna (English & Tiếng Việt)
- [Overview and quickstart (English)](../../README.md)
- [Giới thiệu và cài đặt nhanh (Tiếng Việt)](../../README.vi.md)
- [How Context Monitor works (technical and multilingual guide)](../HOW_IT_WORKS.md)
- [Architecture overview](../ARCHITECTURE.md)
- [Data contracts and schemas](../DATA_CONTRACTS.md)
- [Platform boundaries and lessons learned](../PLATFORM_BOUNDARIES.md)
- [Troubleshooting guide](../TROUBLESHOOTING.md)
- [Antigravity Marketplace readiness checklist](../MARKETPLACE_READINESS.md)
- [GitHub and Marketplace release guide (EN / VI)](../GITHUB_RELEASE_GUIDE.md)
- [Release changelog](../../CHANGELOG.md)

---

## Autor, licencja i informacje prawne

- **Opiekun i autor:** David Pham — **Meta Mind** (<https://metamind.vip> · <contact@metamind.vip> · Telegram <https://t.me/metamindvip>)
- **Licencja oprogramowania:** [PolyForm Noncommercial License 1.0.0](../../LICENSE) (`SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0`). Jest to niekomercyjna licencja z dostępnym kodem źródłowym (source-available), a **nie** licencja open-source zatwierdzona przez OSI.

| Zastosowanie | Dozwolone? |
|---|---|
| Użytek osobisty, nauka, badania, projekty hobbystyczne i non-profit | **Tak — Bezpłatnie** |
| Przeglądanie kodu źródłowego, zgłaszanie błędów i wysyłanie pull requestów | **Tak** *(zobacz [Zasady współtworzenia](../../CONTRIBUTING.md))* |
| Niekomercyjne użycie, modyfikacja i redystrybucja z zachowaniem nienaruszonych plików `LICENSE`, `NOTICE`, `TRADEMARK.md` oraz `THIRD_PARTY_NOTICES.md` | **Tak** *(w granicach [PolyForm Noncommercial License 1.0.0](../../LICENSE))* |
| Użytek komercyjny, odsprzedaż, płatne kursy/pakiety, SaaS lub pobieranie opłat | **Nie** — wymaga pisemnej licencji komercyjnej (<contact@metamind.vip>) |
| Używanie nazwy lub logo **Meta Mind** w forkach lub nieoficjalnych dystrybucjach | **Nie** *(zobacz [Wytyczne dotyczące znaków towarowych](../../TRADEMARK.md))* |

- [Nota o prawach autorskich i uznaniu autorstwa](../../NOTICE)
- [Noty dotyczące komponentów open-source stron trzecich](../../THIRD_PARTY_NOTICES.md)
- [Polityka prywatności (tylko lokalnie i granica wtyczka–host)](../../PRIVACY.md)
- [Polityka bezpieczeństwa](../../SECURITY.md)
- [Wytyczne dotyczące znaków towarowych](../../TRADEMARK.md)
- [Zasady współtworzenia i licencja wkładów](../../CONTRIBUTING.md)
- [Kodeks postępowania](../../CODE_OF_CONDUCT.md)
- [Przewodnik wsparcia](../../SUPPORT.md)
- **Zastrzeżenie:** niezależny projekt społecznościowy stworzony przez **Meta Mind**; nie jest powiązany z Google LLC, ani przez niego zatwierdzony czy sponsorowany. Google i Google Antigravity są znakami towarowymi Google LLC.
