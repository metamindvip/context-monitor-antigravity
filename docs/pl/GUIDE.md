# Szczegółowy przewodnik, zasada działania i rozwiązywanie problemów — Context Monitor (`v3.5.1`)

[← Przegląd i szybki start](./README.md) | [English Technical Guide](../HOW_IT_WORKS.md) | [Tiếng Việt](../vi/HUONG_DAN_CHI_TIET.md)

Ten przewodnik przystępnie i z **pełną dokładnością techniczną** wyjaśnia, jak **Context Monitor** odczytuje i oblicza tokeny w Google Antigravity, co prezentują cztery główne strefy interfejsu, jak działa 15-językowy system automatycznej synchronizacji oraz jak rozwiązywać najczęstsze problemy.

---

## 1. Jak Context Monitor dokładnie odczytuje i oblicza tokeny

Context Monitor **nie podsłuchuje ruchu sieciowego**, **nie ingeruje w połączenia API** i **nie uruchamia ukrytych zapytań do modeli AI**. Działa jako **lokalny obserwator wyłącznie do odczytu**, korzystający z ustrukturyzowanych logów (`transcript.jsonl`) zapisywanych już na dysku przez Google Antigravity:

1. **Wykrywanie i rygorystyczne ograniczenie katalogów (`realpathSync` dla 3 katalogów `brain/`):**
   - Silnik (`plugin/lib/analyzer.mjs`) odczytuje pliki wyłącznie w obrębie trzech katalogów logów Google Antigravity:
     - `~/.gemini/antigravity/brain/` (Antigravity App)
     - `~/.gemini/antigravity-ide/brain/` (Antigravity IDE)
     - `~/.gemini/antigravity-cli/brain/` (Antigravity CLI)
   - Zawsze preferuje kompaktowy plik `transcript.jsonl` zamiast `transcript_full.jsonl` (jest on 2–3× mniejszy).
   - Każda ścieżka kandydująca jest weryfikowana na **ostatecznie rozwiązanym pliku** przy użyciu `fs.realpathSync()` z uwzględnieniem rzeczywistej wrażliwości systemu plików na wielkość liter; dowiązania symboliczne (symlink) oraz punkty połączenia (junction) w Windows wskazujące poza te trzy katalogi są odrzucane.

2. **Szybki parser przyrostowy z offsetem bajtów (`parseTranscriptCached`):**
   - Nawet gdy rozmowa rozrośnie się do tysięcy linii (na przykład 8,6 MB / 14 000 linii), widżet nie czyta całego pliku od początku co 2 sekundy.
   - Każdy przeanalizowany transkrypt jest buforowany według klucza `(mtimeMs, size, ino)` oraz odcisków `committedTailBuf` i `midBuf`. Kiedy Antigravity dopisuje nowe tury, parser przechodzi bezpośrednio do ostatniego zatwierdzonego offsetu nowej linii i dekoduje **wyłącznie nowo dopisane bajty** (`~4.1–6.4 ms`). W przypadku obcięcia lub nadpisania pliku w miejscu bufor wykrywa rozbieżność i wykonuje czyste pełne parsowanie.

3. **Dokładny wzór zajęcia okna kontekstu (`PLANNER_RESPONSE`):**
   - Wybiera najnowszy poprawny krok `PLANNER_RESPONSE` z dodatnim kontekstem (`input_tokens + cache_read_tokens > 0`), ignorując przejściowe lub błędne kroki o zerowej liczbie tokenów, aby wskaźnik nigdy nie migał do zera:
     - **Bieżące zajęcie kontekstu:** `currentContextTokens = input_tokens + cache_read_tokens`
     - **Skuteczność trafień cache (Cache Hit Rate):** `(cache_read_tokens / currentContextTokens) × 100%`
     - **Procent wykorzystania:** `(currentContextTokens / efektywny limit) × 100%`
   - Funkcja `analyzeConversation()` działa wyłącznie w trybie odczytu: cykliczne odświeżanie widoku nie zapisuje nic na dysku i kosztuje **`0` tokenów AI**.

4. **Podział o dokładnej sumie, reset `CHECKPOINT` i normalizacja modeli:**
   - Statyczny narzut środowiska (`Pamięć / Rules` z plików `GEMINI.md`, `AGENTS.md` i `.agents/rules/` mierzony 1:1 do budżetu `20K` Antigravity oraz `Skills`, `Własni agenci`, `Prompt systemowy` i schematy `MCP`) pozostaje nieskalowany.
   - Kategorie dynamiczne (`Wiadomości`, `Narzędzia MCP`, `Narzędzia systemowe`, `Podsumowanie Checkpoint` oraz `Od ostatniej akt.`) są skalowane tak, aby suma aktywnych wierszy odpowiadała dokładnie `currentContextTokens` co do liczby całkowitej. Przy domyślnym limicie modelu (`targetLimit === null`) wyświetlany jest **Bufor kompresji** (8%) ograniczony do pozostałego miejsca, dzięki czemu pasek skumulowany nigdy nie przekracza `100%`.
   - Gdy Antigravity zapisze natywne zdarzenie `CHECKPOINT` (lub zostanie wywnioskowany spadek `> 35%` powyżej `60K`, który jednak nie uzbraja ponownie pauzy), liczniki dynamiczne zerują się, a licznik cyklu rośnie. Do czasu nadejścia pierwszego dodatniego pomiaru modelu w nowym cyklu flaga `awaitingPostCheckpoint` wstrzymuje alerty progu, chroniąc przed fałszywymi ostrzeżeniami na podstawie wartości sprzed kompresji.
   - Uniwersalny formater modeli normalizuje obecne i przyszłe identyfikatory (ze skalibrowanymi oknami, np. `512K` dla rodziny Gemini 4, `1M` dla pozostałych Gemini i GPT-4.1, `400K` dla GPT-5, `200K` dla Claude / serii `o`) i rozszerza limit adaptacyjnie dopiero powyżej `> 1,18×`, aby drobne przekroczenia przed kompresją nie podwajały sztucznie limitu.

---

## 2. Omówienie wszystkich 4 stref interfejsu widżetu

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Pełny interfejs Context Monitor w motywie ciemnym i jasnym" width="100%" />
</p>

### Strefa 1 — Środowisko i statystyki lokalne (`Środowisko`)

- **Logo Meta Mind i wskaźnik izolacji:** etykieta **`🔒 Ten czat`** potwierdza, że panel boczny jest na stałe przypięty do bieżącego okna czatu i nie zostanie przejęty przez aktywność w innych projektach.
- **Przełącznik języka (`PL ▾` / `EN ▾`):** kliknij lub użyj klawiszy strzałek, aby przełączać między `Auto (Synchro Antigravity)` a jednym z 15 wbudowanych języków.
- **Karta `⚡ Orchestrator`:** pojawia się automatycznie, gdy Antigravity uruchomi wielomodelową koordynację (`Auto Planner ↔ Executor`), wyświetlając liczbę przekazań oraz wspólny limit kontekstu.
- **Karta `Zużycie lokalne (wszystkie proj.)` (`7d` i `5h`):** sumuje rzeczywiste zużycie tokenów (`Nowy Input + Output`) ze wszystkich lokalnych sesji na komputerze wraz z zakładką `Podział na projekty i modele`. *(Nota przejrzystości: są to sumy lokalne z logów sesji, a **nie** oficjalny procent limitu konta Google AI — oficjalny stan konta sprawdzaj zawsze przez natywny przycisk **Usage** w czacie.)*
- **2 szybkie przełączniki:**
  - **`Pasek tokenów w czacie`:** wstawia zwięzły pasek stanu tokenów w wątku czatu (kosztuje **`0` tokenów AI**, ustawienie osobne dla każdej sesji).
  - **`Auto-otwieranie nowego czatu`:** automatycznie otwiera panel boczny w 1. turze każdego nowego głównego czatu w Antigravity App (ustawienie globalne dla wszystkich projektów).

### Strefa 2 — Centrum Subagents i `/swarm` (`🤖 Subagents (ten czat)`)

- Pojawia się automatycznie, gdy w bieżącej rozmowie działają subagenci lub sesja `/swarm`.
- Odczytuje wiarygodne pliki źródłowe z bieżącego katalogu rozmowy: `.system_generated/swarm/members.json`, `.system_generated/subagents/*.json` oraz transkrypty potomne poprzez pamięć podręczną LRU-64.
- Pokazuje aktualny status każdego agenta (`Działa`, `Czeka`, `Gotowe`, `Zatrzymany`), zadanie, ostatnią akcję, model, liczbę tur, czas pracy, pasek kontekstu każdego potomka oraz łączne podsumowanie (`Dzieci` i `Zespół`).
- **Pełne bezpieczeństwo agentów potomnych:** funkcja `classifyConversationRole()` sprawdza rejestrację rodzic–dziecko we wszystkich katalogach `brain/` jeszcze przed analizą `USER_INPUT`, gwarantując, że subagenci i workerzy `/swarm` nigdy nie zostaną zablokowani przez progi użytkownika i nie zaśmiecą listy wyboru rozmów.

### Strefa 3 — Kontekst bieżącej sesji (`Kontekst tej sesji`)

- **Wielokolorowy pasek udziału i prognoza tempa (`+X/turę · ~N tur do kompresji`):** wylicza odszumione medianowo średnie tempo wzrostu z ostatnich kroków w bieżącym cyklu oraz szacuje liczbę tur pozostałych do zadanego progu lub kompresji modelu.
- **Próg i akcja po przekroczeniu (`Próg limitu` i `Po przekroczeniu`):**
  - Możesz ustawić osobny limit dla tego konkretnego czatu lub kliknąć **`Zapisz jako domyślne`**, aby stosować go w nowych czatach.
  - Tryb domyślny to **`Podpowiedź zwięzłości i /compact (bez auto-kompresji)`**: przypomina modelowi o zwięzłości, nigdy nie blokując rozmowy.
  - Opcjonalny tryb **`Auto-pauza pętli przy progu`** wstrzymuje wyłącznie wewnętrzną pętlę narzędzi (`invocationNum >= 1`), maksymalnie raz na cykl checkpoint — **nigdy nie blokuje** wiadomości wpisywanych przez Ciebie (`invocationNum === 0`). W razie potrzeby możesz ponownie aktywować ochronę dla bieżącego cyklu przyciskiem **`Uzbrój ponownie strażnika progu`**.
  - Tryb **`Tylko ostrzeżenie (bez pauzy)`** pokazuje jedynie czerwone ostrzeżenie bez żadnej ingerencji.
- **3 karty KPI:** **`Nowy input`** (świeże tokeny spoza cache w ostatniej turze), **`Odczyt cache`** (tokeny odczytane z prompt cache, procent trafień w ostatniej turze, średnia `Śr` sesji oraz ostrzeżenie przy gwałtownym spadku cache) oraz **`Output (czat)`** (suma wyjścia w całej sesji i wynik z `ostatniej` tury).
- **Przyciski `Kopiuj /compact i kontynuuj` oraz `Compact /zatrzymaj`:**
  - Kliknięcie **`Kopiuj /compact i kontynuuj`** kopiuje do schowka dokładnie 8 znaków `/compact` (bez końcowej spacji) i uzbraja dla tej rozmowy jednorazową flagę ważną przez 15 minut. Wklej polecenie do czatu (`Ctrl+V` w Windows/Linux lub `⌘V` w macOS) → naciśnij `Enter`, aby wybrać niebieski element `compact` → ponownie naciśnij `Enter`, aby uruchomić natywną kompresję. Gdy `CHECKPOINT` się zakończy, hook `Stop` atomowo zużyje flagę i poprosi AI o kontynuowanie bieżącego zadania.
  - Kliknięcie **`Compact /zatrzymaj`** kopiuje `/compact` i rozbraja automatyczną kontynuację, dzięki czemu po kompresji czat zatrzyma się w oczekiwaniu na Twoje kolejne polecenie.

### Strefa 4 — 8 rozwijanych sekcji głębokiej diagnostyki

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Wszystkie 8 rozwijanych sekcji głębokiej diagnostyki w Context Monitor" width="460" />
</p>

1. **`Najcięższe kroki`:** 5 kroków, które najbardziej powiększyły okno kontekstu od ostatniej kompresji, wraz ze wskazaniem odczytanego/edytowanego pliku lub uruchomionego polecenia.
2. **`Narzędzia MCP`:** lista aktywnych serwerów MCP z trybem ładowania (`od razu` lub `na żądanie`).
3. **`Pamięć / Rules`:** poszczególne pliki reguł (`GEMINI.md`, `AGENTS.md`, `.agents/rules/`) wraz z ich rozmiarem w tokenach względem budżetu `20K` (i oznaczeniem `przycięto`, gdy budżet zostanie przekroczony).
4. **`Wykryte Skills`:** lista umiejętności, których metadane zostały załadowane.
5. **`Własni agenci`:** lista niestandardowych agentów skonfigurowanych w obszarze roboczym.
6. **`Historia Checkpoint`:** rejestr wykonanych kompresji (`przed → po` wraz z szacowanym rozmiarem podsumowania).
7. **`Wzrost wg tury modelu`:** przebieg narastania kontekstu w ostatnich turach modelu ze szczegółami nowych tokenów, cache, wyjścia i użytych narzędzi.
8. **`Zdarzenia progu (ten czat)`:** odizolowana historia ostrzeżeń i pauz progu wyłącznie dla tej konkretnej rozmowy.

---

## 3. System 15 języków z automatyczną synchronizacją

Cały silnik lokalizacji znajduje się w jednym pozbawionym zewnętrznych zależności module ESM (`plugin/lib/i18n.mjs`), współdzielonym przez wszystkie powierzchnie: **panel boczny Antigravity App**, **pasek stanu i panel boczny Antigravity IDE**, **pasek tokenów w czacie**, **alerty progu**, **instrukcję wznowienia po `/compact i kontynuuj`**, **podsumowanie `/context`**, **Kopiuj raport** oraz **Terminal CLI (`--lang`)**.

### Kolejność priorytetów wyboru języka

1. **Jawna flaga wiersza poleceń (`cli.mjs --lang pl`):** ma najwyższy priorytet w trybie Terminal CLI.
2. **Ręczny wybór użytkownika:** język wybrany z menu w nagłówku (`PL ▾` / `EN ▾`), zapisywany globalnie w `prefs.json` (`defaults.language`) i synchronizowany dwukierunkowo między App, IDE i CLI.
3. **Tryb `Auto` (`language: "auto"`):** odczytuje `hostContext.locale` (Antigravity App) lub `vscode.env.language` (Antigravity IDE), usuwa sufiksy kodowania i modyfikatory, a następnie normalizuje tagi BCP-47 (np. `pl-PL` → `pl`, `it-IT` → `it`, `zh-Hant-TW` / `zh-HK` / `zh-MO` → `zh-TW`, pozostałe `zh*` → `zh-CN`).
4. **Język zapasowy:** **Angielski (`EN`)**, jeśli wykryty kod nie należy do 15 obsługiwanych języków.

### Formatowanie liczb i jednostek

- **Polski oraz 13 pozostałych języków międzynarodowych:** korzystają ze skróconych jednostek `K / M / B` z kropką dziesiętną (`328.4K`, `1.48M`, `64.1%`) zapewniających czytelność w wąskim panelu, podczas gdy podpowiedzi z dokładną liczbą całkowitą używają rodzimego formatu `Intl.NumberFormat` (`pl-PL`).
- **Wietnamski (`vi`):** używa przecinka dziesiętnego oraz rodzimych skrótów rzędu wielkości (`N / Tr / Tỷ`, np. `328,4 N`, `1,48 Tr`, `64,1%`).

---

## 4. Rozwiązywanie najczęstszych problemów (Troubleshooting)

### 1. Po aktualizacji panel boczny nadal pokazuje starą wersję

Antigravity buforuje kod HTML otwartej karty panelu bocznego dopóki karta pozostaje otwarta.

- **Rozwiązanie:** kliknij **`×`**, aby zamknąć kartę **Context Monitor**, a następnie wpisz `/context` w czacie (albo kliknij **`+` → Context Monitor**), aby wczytać zaktualizowany plik `server/ui.html`.

### 2. macOS: serwer MCP lub hooki zgłaszają błąd `node: command not found`

Aplikacje graficzne na macOS uruchamiane z Finder, Docka lub Spotlight otrzymują okrojony `PATH` (`/usr/bin:/bin:/usr/sbin:/sbin`), niezawierający ścieżek Homebrew, `nvm`, `fnm`, `volta`, `mise` ani `asdf`.

- **Rozwiązanie:** zawsze instaluj za pomocą `node "./install.mjs"` zamiast ręcznego kopiowania plików. Instalator tworzy program uruchamiający `bin/run-node.sh` i trwale wiąże ścieżkę do Node.js 18+ z zainstalowaną kopią.

### 3. Antigravity IDE: po instalacji nie widać paska stanu ani ikony w panelu bocznym

- **Rozwiązanie 1:** przeładuj okno Antigravity IDE, otwierając paletę poleceń (`Ctrl+Shift+P` w Windows/Linux lub `Cmd+Shift+P` w macOS) i uruchamiając **Developer: Reload Window**.
- **Rozwiązanie 2:** upewnij się, że pasek stanu jest włączony w **View → Appearance → Status Bar**.
- **Rozwiązanie 3 (ręczna instalacja `.vsix`):** otwórz **Extensions → `...` → Install from VSIX...**, wskaż `ide-extension/dist/context-monitor-ide.vsix` i przeładuj okno.

### 4. Ponowne otwarcie panelu przez `+ → Context Monitor` pokazuje inny czat

Gdy otwierasz panel przyciskiem `+`, Antigravity nie przekazuje identyfikatora `conversationId` do narzędzia. Od wersji `v3.5.0` widżet rozpoznaje to wywołanie (`bindingSource: 'fallback'`): zamiast po cichu przypinać się do czatu innego projektu, przełącza się na **`↻ Śledź najnowszy aktywny czat (wszystkie projekty)`** i wczytuje listę ostatnich sesji.

- **Rozwiązanie:** wybierz właściwy czat z listy rozwijanej u góry, aby go przypiąć (`🔒 Ten czat`), albo wpisz `/context` bezpośrednio w docelowym czacie.

### 5. Nowy czat nie otwiera automatycznie panelu, gdy okno Antigravity jest zminimalizowane

Antigravity ignoruje żądania otwarcia panelu bocznego, gdy główne okno aplikacji jest zminimalizowane do paska zadań lub Docka.

- **Rozwiązanie:** Context Monitor posiada mechanizm odzyskiwania oparty na `panelConnectedAt`: bezgłośnie ponawia próby z narastającym odstępem (`30s → 60s → 2m → 4m → 8m`, maksymalnie 6 prób w ramach tury / 8 prób łącznie). Po pierwszym skutecznym podłączeniu panelu ponawianie wyłącza się na stałe, aby zawsze respektować ręczne zamknięcie przyciskiem `×`. Jeśli krótka rozmowa zakończy się przed odzyskaniem lub po 8 próbach, wpisz `/context` lub kliknij `+ → Context Monitor`.

### 6. Szybka diagnostyka z wiersza poleceń przed zgłoszeniem błędu

Uruchom poniższe polecenia i dołącz wynik do zgłoszenia GitHub Issue (albo wyślij na **<contact@metamind.vip>** lub Telegram **<https://t.me/metamindvip>**):

- **macOS / Linux (Bash):**
  ```bash
  node -v
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang pl
  ```
- **Windows (PowerShell):**
  ```powershell
  node -v
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang pl
  ```

### 7. Bezpieczne odinstalowanie i opcjonalne usuwanie danych

- **Domyślne odinstalowanie:** `node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"` (Bash) lub `node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"` (PowerShell) usuwa wtyczkę App i wykryte domyślne rozszerzenie IDE, **zachowując** zewnętrzny stan oraz migrując z weryfikacją SHA-256 wszelkie starsze pliki `.state/` do wyznaczonego katalogu stanu (w razie konfliktu plików, blokady lub błędu kopiowania kończy działanie niezerowym kodem wyjścia i pozostawia oryginalne dane nienaruszone).
- **Podgląd (`--dry-run`):** uruchamia dokładnie ten sam zestaw kontroli własności, zakresu niestandardowych celów i konfliktów starszego `.state/` bez modyfikowania plików.
- **Usunięcie wyznaczonego katalogu stanu (`--remove-data`):** usuwa **wyłącznie jeden wyznaczony katalog stanu należący do wtyczki** zgodnie z kolejnością `CONTEXT_MONITOR_STATE_DIR` → `PLUGIN_DATA` / `ANTIGRAVITY_PLUGIN_DATA` → `~/.gemini/config/context-monitor-state/` (oraz starszy `.state/` wewnątrz usuwanego katalogu wtyczki). Jeśli profil posiada również drugą kopię lustrzaną (Marketplace/`agy` vs GitHub App/IDE/CLI), pozostaje ona nietknięta, a jej ścieżka zostaje wypisana na ekranie. Dodaj `--keep-prefs`, aby przed usunięciem zapisać i zweryfikować przez SHA-256 kopię zapasową `prefs.json`.
- **Cele niestandardowe (`--target` / `--ide-ext-dir`):** dotyczą wyłącznie wskazanej instalacji i odrzucają `--remove-data`, chyba że zmienna `CONTEXT_MONITOR_STATE_DIR` wskazuje dedykowany katalog, którego rzeczywista rozwiązana ścieżka nie nakłada się ze współdzielonym stanem ani katalogiem plugin-data hosta w aktywnym profilu.

---

## Powiązana dokumentacja

- [Przegląd i szybki start (Polski)](./README.md)
- [Technical and multilingual guide (English)](../HOW_IT_WORKS.md)
- [Architecture overview](../ARCHITECTURE.md)
- [Data contracts and schemas](../DATA_CONTRACTS.md)
- [Platform boundaries and lessons learned](../PLATFORM_BOUNDARIES.md)
- [Full English troubleshooting reference](../TROUBLESHOOTING.md)
- [Privacy policy](../../PRIVACY.md)
