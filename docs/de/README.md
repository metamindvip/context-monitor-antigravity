# Context Monitor für Google Antigravity (`v3.5.1`) — von Meta Mind

[English](../../README.md) | [Tiếng Việt](../../README.vi.md) | [简体中文](../zh-CN/README.md) | [繁體中文](../zh-TW/README.md) | [日本語](../ja/README.md) | [한국어](../ko/README.md) | [Español](../es/README.md) | [Français](../fr/README.md) | **Deutsch** | [Português](../pt/README.md) | [Italiano](../it/README.md) | [Polski](../pl/README.md) | [Bahasa Indonesia](../id/README.md) | [ไทย](../th/README.md) | [हिन्दी](../hi/README.md)

[![Version](https://img.shields.io/badge/Version-3.5.1-4f8ff7)](#dokumentation)
[![Google Antigravity](https://img.shields.io/badge/Google%20Antigravity-Plugin%20%2B%20MCP%20App%20(SEP--1865)-34a853)](#so-funktioniert-context-monitor)
[![Sprachen](https://img.shields.io/badge/Sprachen-15%20Pakete%20%2B%20Auto--Sync-9b72f2)](#mehrsprachiges-system-15-sprachen)
[![Plattformen](https://img.shields.io/badge/Plattformen-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-52525b)](#installation-und-deinstallation)
[![Datenschutz](https://img.shields.io/badge/Datenschutz-rein%20lokal%20%C2%B7%200%20Telemetrie-16794b)](../../PRIVACY.md)
[![Lizenz](https://img.shields.io/badge/Lizenz-PolyForm--Noncommercial--1.0.0-e87d35)](../../LICENSE)

> **Autor:** David Pham · **Marke:** [Meta Mind](https://metamind.vip) · **Kontakt:** <contact@metamind.vip> · **Telegram:** [t.me/metamindvip](https://t.me/metamindvip) · **Lizenz:** [PolyForm Noncommercial License 1.0.0](../../LICENSE)

Ein **Echtzeit-**, **15-sprachiger**, **`npm`-freier** und **rein lokaler** Monitor für Kontextfenster, Prompt-Cache-Effizienz und Subagent-/ `/swarm`-Token-Telemetrie in **Google Antigravity App**, **Antigravity IDE**, **Antigravity CLI** und **Terminal-CLI** unter Windows, macOS und Linux.

[Hauptfunktionen](#hauptfunktionen) · [Funktionsweise](#so-funktioniert-context-monitor) · [15 Sprachen](#mehrsprachiges-system-15-sprachen) · [Installation und Deinstallation](#installation-und-deinstallation) · [Terminal-CLI](#terminal-cli-modus) · [Plattformgrenzen und Datenschutz](#plattformgrenzen-und-datenschutz) · [Aus dem Quellcode bauen](#mitwirken-und-aus-dem-quellcode-bauen) · [Lizenz](#autor-lizenz-und-rechtliche-hinweise)

---

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Context Monitor für Google Antigravity — Vollständiges, unbeschnittenes Seitenpanel im dunklen und hellen Design" width="100%" />
</p>
<p align="center">
  <em>Unbeschnittene 2×-Retina-Vollansichten direkt aus <code>plugin/server/ui.html</code> — hochauflösende Einzelansichten: <a href="../assets/widget-full-dark.png">Dunkles Design</a> · <a href="../assets/widget-full-light.png">Helles Design</a> · <a href="../assets/widget-diagnostics-expanded.png">Erweiterte Diagnose</a>.</em>
</p>

---

## Ein gemeinsamer Kern für 4 Oberflächen

Context Monitor liefert vorgebaute, abhängigkeitsfreie Bundles aus, die eine einzige Analyse-Engine (`lib/analyzer.mjs`), das 15-Sprachen-Wörterbuch (`lib/i18n.mjs`), die Einzeldatei-Oberfläche (`ui.html`) und einen einheitlichen lokalen Status teilen:

| Oberfläche | Funktionsumfang | Token-Kosten |
|---|---|---|
| **Antigravity App** | Interaktives Seitenpanel (`aux_pane`) und globale MCP-App-Seitenleiste (`context-monitor_cm`), automatisches Öffnen bei Zug 1 inkl. Wiederherstellung bei minimiertem Fenster, optionale Inline-Statuszeile im Chat ohne Token-Verbrauch, `/compact & weiter kopieren` und der Slash-Befehl `/context`. | **`0` Tokens** bei 2-Sekunden-Live-Abfragen und Inline-Statuszeilen |
| **Antigravity IDE** | Native IDE-Erweiterung (entpackt und als eigenständige `.vsix`): dauerhafte Statusleiste (`64.1% · 328.4K/512K` mit Warn- und Gefahren-Hervorhebung), lokalisierte Seitenleiste, Remote-SSH/WSL-URI-Zuordnung und Unterstützung für Restricted Mode. | **`0` Tokens** |
| **Antigravity CLI (`agy`)** | SEP-1865-fähigkeitsgefiltertes Nur-Lese-Tool `open_context_monitor` (verbirgt und lehnt UI-only-Schreibtools auf reinen Text-Clients ab), `/context`-Skill und Lifecycle-Hooks. | Minimale 10-Schlüssel-Zusammenfassung nur bei Aufruf |
| **Terminal-CLI (`cli.mjs`)** | Eigenständiges Live-Dashboard (`--watch`, `--oneline`, `--list`, `--json`) für PowerShell, Windows Terminal, macOS Terminal/iTerm2 und Linux/tmux. | **`0` Tokens** |

---

## Hauptfunktionen

- **Exakte Echtzeit-Token-Telemetrie und inkrementeller Byte-Offset-Parser:** Liest `input_tokens`, `cache_read_tokens`, `output_tokens` und `CHECKPOINT`-Einträge direkt aus Antigravitys lokaler `transcript.jsonl`. Langlebige MCP- und IDE-Prozesse verarbeiten nur neu angehängte Delta-Bytes (`~4,1–6,4 ms` gemessen an einer synthetischen 8,6-MB-/14.000-Zeilen-Logdatei).
- **15 Sprachen mit automatischer Locale-Synchronisierung:** Standardmäßig im Modus `Auto` (synchronisiert mit der UI-Sprache von Antigravity App oder IDE; Fallback auf **English**) samt tastaturbedienbarem WAI-ARIA-Sprachwähler (`DE ▾` / `EN ▾`). Formatiert Zahlen international mit `K / M / B` und auf Vietnamesisch mit `N / Tr / Tỷ`.
- **Summengenaue Aufschlüsselung und `CHECKPOINT`-Zykluslogik:** Zeigt einen mehrfarbigen gestapelten Balken mit summengenauer Legende (`Nachrichten`, `MCP-Tools`, `System-Tools`, `Checkpoint-Zusammenfassung`, `System-Prompt`, `Skills`, `Eigene Agenten`, `Speicher / Rules`, `Seit letztem Update`, `8 % Komprimierungs-Puffer`, `Freier Platz`) und setzt dynamische Kategorien bei einem `CHECKPOINT` sauber zurück.
- **Live-Kontrollzentrum für Subagents und `/swarm`:** Liest `.system_generated/swarm/members.json`, `.system_generated/subagents/*.json` und Kind-Transkripte — mit echten Status-Badges (`Aktiv`, `Wartet`, `Fertig`, `Gestoppt`), Kontextbalken pro Agent, laufender Aktivität, Team-Gesamtsummen und strenger Ausnahmeregel, damit Benutzerschwellen niemals Hintergrund-Worker unterbrechen.
- **Universelle Modell- und Orchestrator-Erkennung:** Normalisiert Modell-IDs (`Gemini 4 Neon (XHigh)`, `GPT-5.4`, `Claude` sowie zukünftige IDs) mit kalibrierten Standardfenstern (`512K`, `1M`, `400K`, `200K`), adaptiver Obergrenzen-Erweiterung (`> 1.18×`) und **Orchestrator**-Übergabe-Tracking (`Planner → Executor`).
- **Tiefendiagnose-Suite:** Verbrauchsprognose (`~N Züge bis Compact`), **Token-intensivste Schritte** mit ursächlichem Datei- oder Befehlslabel, **Prompt-Cache-Gesundheit** mit Cache-Abfall-Diagnose, **Lokale Nutzung (5 Std. / 7 Tage)** nach Projekt und Modell sowie **Umgebungsinspektor** (MCP-Server, Rules-Budget, Skills, eigene Agenten, Komprimierungsverlauf, Wachstum pro Zug, Limit-Ereignisse).
- **Auto-Öffnen bei Zug 1 mit Wiederherstellung bei minimiertem Fenster:** Öffnet das Seitenpanel lautlos bei Zug 1 jedes neuen Hauptchats in Antigravity App (überspringt IDE, CLI, Subagents, `/swarm`-Worker und explizites `/context`). War das Fenster während Zug 1 minimiert, folgen gestaffelte Wiederholungsversuche (bis zu 8 Versuche), die nach dem ersten erfolgreichen Laden dauerhaft stoppen — manuelles Schließen per `×` wird stets respektiert.
- **Intelligentes `/compact & weiter kopieren` mit `Stop`-Hook:** Kopiert exakt `/compact` (8 Zeichen, **ohne abschließendes Leerzeichen**), sodass beim Einfügen sofort der native blaue `compact`-Befehlschip von Antigravity erscheint (`Enter` → `Enter` startet die native `CHECKPOINT`-Komprimierung), und aktiviert gleichzeitig einen einmaligen 15-Minuten-`Stop`-Hook, der den Agenten nach Abschluss nahtlos fortsetzen lässt.
- **Fenster- und Sitzungsisolation:** Jedes geöffnete Chatfenster behält eine eigene Bindung (`🔒 Dieser Chat`), eigene Schwellenwerte pro Chat, eine isolierte Datei `conv/<id>.json` sowie prozessübergreifendes File-Locking (`withStateLock`). Beim manuellen Öffnen über `+ → Context Monitor` erkennt der Server ungebundene Starts (`bindingSource: 'fallback'`) und folgt dem zuletzt aktiven Chat, statt sich versehentlich an ein anderes Projekt zu sperren.
- **WCAG-AA-Themes (Dunkel, Hell und Hoher Kontrast):** Synchronisiert sich mit dem Host-Design, gewährleistet Kontrastverhältnisse `>= 4.5:1` in allen Modi inklusive *Forced Colors*, integriert das Dual-Theme-Logo von **Meta Mind** und passt sich ohne horizontalen Überlauf an schmale Seitenpanels (`220–360px`) an.

---

## So funktioniert Context Monitor

Context Monitor arbeitet vollständig lokal auf Ihrem Rechner mit strikter Trennung zwischen schreibgeschützter Analyse und minimaler lokaler Einstellungsverwaltung. Eine ausführliche deutsche Erklärung finden Sie im [Ausführlichen Leitfaden zu Funktionsweise und Fehlerbehebung](./GUIDE.md), ergänzt durch den [Englischen Technikleitfaden](../HOW_IT_WORKS.md), die [Systemarchitektur](../ARCHITECTURE.md) und die [Datenverträge und Schemata](../DATA_CONTRACTS.md).

```mermaid
flowchart TB
  subgraph Host["Google Antigravity (App · IDE · CLI)"]
    CHAT["Chatfenster, Subagents und Swarm"]
    PANEL["App-Seitenpanel / IDE-Seitenleiste / Terminal-CLI"]
  end

  subgraph Brain["Lokale Nur-Lese-Protokolle und Workspace-Dateien"]
    TR["~/.gemini/antigravity*/brain/<id>/.system_generated/logs/transcript.jsonl"]
    SW["swarm/members.json und subagents/*.json"]
    ENV["Rules (GEMINI.md / AGENTS.md), Skills, Agenten, MCP-Konfig"]
  end

  subgraph Plugin["Context-Monitor-Engine (rein lokal · 0 Telemetrie)"]
    AN["lib/analyzer.mjs\n(Nur-Lese-Inkrementalparser + 15-Sprachen-i18n)"]
    MCP["server/mcp-server.bundle.mjs\n(SEP-1865 MCP App · Strenge CSP · 10-Schlüssel-Allowlist)"]
    HK["hooks/track-context.mjs\n(SessionStart · PreInvocation · PostInvocation · Stop)"]
    ST["Einheitlicher Status ($PLUGIN_DATA ↔ ~/.gemini/config/context-monitor-state/)\nprefs.json · active.json · guard-history.json · conv/<id>.json"]
  end

  CHAT -- "Lifecycle-Ereignisse" --> HK
  PANEL <-- "JSON-RPC / Webview-Brücke (0 KI-Tokens)" --> MCP
  MCP --> AN
  HK --> AN
  AN -- "Nur Lesen (realpathSync-Eingrenzung)" --> TR & SW & ENV
  HK -- "Gesperrte atomare Schreibvorgänge" --> ST
  MCP -- "Nur Einstellungen / Wächter / Compact-Continue" --> ST
```

### Funktionsweise Schritt für Schritt

1. **Exakte Kontextmessung (`PLANNER_RESPONSE`):**
   - Antigravity schreibt jeden Modellzug in ein lokales JSONL-Transkript unter `~/.gemini/antigravity/brain/`, `~/.gemini/antigravity-ide/brain/` oder `~/.gemini/antigravity-cli/brain/`. Jeder Kandidatenpfad wird über `realpathSync` an der **aufgelösten Zieldatei** gegen diese drei Basisverzeichnisse geprüft (ausbrechende Symlinks und Windows-Junctions werden abgelehnt).
   - Die aktuelle Kontextbelegung stammt direkt aus dem letzten `PLANNER_RESPONSE`-Schritt ungleich Null:
     `currentContextTokens = input_tokens + cache_read_tokens`
   - `analyzeConversation()` arbeitet strikt schreibgeschützt: 2-Sekunden-UI-Abfragen (8 s im Hintergrund) verursachen **null Schreibzugriffe** und **null Modellaufrufe**.
2. **Summengenaue Aufschlüsselung und `CHECKPOINT`-Zyklen:**
   - Statischer Overhead (`Speicher / Rules` 1:1 gemessen bis zum Antigravity-Budget von `20K`, plus `Skills`, `Eigene Agenten`, `System-Prompt` und `MCP`-Schemas) bleibt unskaliert.
   - Dynamische Kategorien (`Nachrichten`, `MCP-Tools`, `System-Tools`, `Checkpoint-Zusammenfassung` und `Seit letztem Update`) werden proportional skaliert, sodass alle aktiven Zeilen auf den exakten Ganzzahlwert `currentContextTokens` summieren.
   - Nach einem nativen `CHECKPOINT` werden dynamische Zähler zurückgesetzt und `awaitingPostCheckpoint` unterdrückt veraltete Schwellenwarnungen bis zur ersten positiven Messung des neuen Zyklus.
3. **`/compact & weiter kopieren` passend zum Antigravity-Eingabefeld:**
   - Der Antigravity-Composer löst eine native `CHECKPOINT`-Komprimierung nur aus, wenn `/compact` über den blauen Slash-Befehlschip ausgewählt wird (das Einfügen von `/compact ` mit Leerzeichen oder `/compact <Anweisung>` sendet reinen Text ohne Komprimierung).
   - Ein Klick auf **`/compact & weiter kopieren`** kopiert exakt **`/compact`** (8 Zeichen, ohne Leerzeichen am Ende), sodass beim Einfügen sofort der blaue `compact`-Chip erscheint (`Enter` wählt den Chip → `Enter` komprimiert), und ruft das UI-only-Tool `app_set_compact_continue` auf, das ein einmaliges 15-Minuten-Flag in `conv/<id>.json` setzt. Sobald `CHECKPOINT` abgeschlossen ist und Antigravity den `Stop`-Hook auslöst, verbraucht `hooks/track-context.mjs` das Flag atomar und liefert `{"decision": "continue", "reason": "<lokalisierte Fortsetzungsanweisung>"}`.
4. **Nicht blockierender Schwellenwächter und Schutz für Kind-Agenten:**
   - Der Standardmodus (`auto_compact`) liefert lediglich einen kompakten Hinweis, ohne den Chat jemals zu sperren.
   - Der optionale Modus `pause_at_limit` kann ausschließlich interne Tool-Schleifen (`invocationNum >= 1`) einmal pro Checkpoint-Zyklus pausieren — er blockiert **niemals** `invocationNum === 0` (Ihre eigene Eingabe) und nimmt Subagents sowie `/swarm`-Worker **immer** aus.
5. **Tiefendiagnose und Umgebungsinspektor:**
   - Alle 8 Diagnose-Bereiche lassen sich mit einem Klick aufklappen, ohne die Hauptanzeige zu überladen:

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Context Monitor — Alle 8 erweiterten Diagnosebereiche und der Umgebungsinspektor" width="480" />
</p>

---

## Mehrsprachiges System (15 Sprachen)

Context Monitor bündelt **15 abhängigkeitsfreie Sprachpakete** direkt in `plugin/lib/i18n.mjs` mit automatischer Host-Synchronisierung und englischem Fallback:

<p align="center">
  <img src="../assets/widget-multilingual-showcase.png" alt="Context Monitor — 15-Sprachen-Auswahl und Live-Lokalisierung" width="100%" />
</p>

### So funktioniert der automatische Sprachabgleich

1. **Standardmodus `Auto` (`language: "auto"`):**
   - Erkennt die aktive Sprache aus Antigravity App (`hostContext.locale`) oder Antigravity IDE (`vscode.env.language`), normalisiert BCP-47-Tags (z. B. `de-DE` / `de-AT` / `de-CH` → `de`, `zh-Hant-TW` / `zh-HK` → `zh-TW`, `zh-CN` / `zh-SG` → `zh-CN`, `pt-BR` → `pt`) und fällt bei nicht zugeordneten Locales auf **English (`EN`)** zurück.
2. **Sofortige manuelle Umstellung mit 1 Klick (Auswahl `DE ▾` / `EN ▾` in der Kopfzeile):**
   - Barrierefreies WAI-ARIA-Menü (`role="listbox"`) mit voller Tastatursteuerung (`ArrowUp`, `ArrowDown`, `Home`, `End`, `Enter`, `Space`, `Escape`) und Fokus-Erhalt bei Aktualisierungen.
   - Global in `prefs.json` gespeichert und bidirektional zwischen **Antigravity App**, **Antigravity IDE** und **Terminal-CLI** synchronisiert.
3. **Einheitliche Lokalisierung und Zahlenformatierung:**
   - Lokalisiert jede Oberfläche aus demselben Wörterbuch: Seitenpanel, IDE-Statusleiste und Markdown-Tooltip, Inline-Token-Zeile, Schwellenwarnungen, Fortsetzungstext nach `/compact`, `/context`-Zusammenfassung, **Bericht kopieren** und `cli.mjs --lang <Code>`.
   - Nutzt kompakte Einheiten **`K / M / B`** mit Dezimalpunkt in 14 Sprachen (`328.4K`, `1.48M`, `64.1%`) und **`N / Tr / Tỷ`** mit Komma im Vietnamesischen (`328,4 N`, `1,48 Tr`, `64,1%`), während exakte Ganzzahlen in Tooltips über `Intl.NumberFormat` (`de-DE`, `en-US` usw.) formatiert werden.

| Code | Eigenbezeichnung | Locale (`Intl`) | Einheiten | Code | Eigenbezeichnung | Locale (`Intl`) | Einheiten |
|---|---|---|---|---|---|---|---|
| `EN` | English *(Standard)* | `en-US` | `K / M / B` | `PT` | Português (Brasil) | `pt-BR` | `K / M / B` |
| `VI` | Tiếng Việt | `vi-VN` | `N / Tr / Tỷ` | `HI` | हिन्दी | `hi-IN` | `K / M / B` |
| `ID` | Bahasa Indonesia | `id-ID` | `K / M / B` | `TH` | ไทย | `th-TH` | `K / M / B` |
| `DE` | Deutsch | `de-DE` | `K / M / B` | `JA` | 日本語 | `ja-JP` | `K / M / B` |
| `ES` | Español | `es-ES` | `K / M / B` | `ZH-CN` | 简体中文 | `zh-CN` | `K / M / B` |
| `FR` | Français | `fr-FR` | `K / M / B` | `ZH-TW` | 繁體中文 | `zh-TW` | `K / M / B` |
| `IT` | Italiano | `it-IT` | `K / M / B` | `KO` | 한국어 | `ko-KR` | `K / M / B` |
| `PL` | Polski | `pl-PL` | `K / M / B` | | | | |

---

## Plattformgrenzen und Datenschutz

Context Monitor hält sich strikt an die dokumentierten Plugin-Grenzen von Google Antigravity (siehe [Plattformgrenzen und Erkenntnisse](../PLATFORM_BOUNDARIES.md) sowie die [Datenschutzerklärung](../../PRIVACY.md)):

| Funktion | Status | Exaktes technisches Verhalten |
|---|---|---|
| Exakte Kontext-Tokens, Cache-Treffer, Output, `/swarm` und Subagents in Echtzeit | **Unterstützt** | Direkt aus Antigravitys lokalen Dateien `transcript.jsonl`, `swarm/members.json` und `subagents/*.json` gelesen. |
| Lokale rollierende 5-Std.- und 7-Tage-Summen (nach Projekt und Modell) | **Unterstützt** | Lokal aus den auf Ihrem Gerät gespeicherten Sitzungsprotokollen summiert (kein offizielles `%`-Kontingent Ihres Google-AI-Kontos). |
| Offizielles Google-AI-Konto-`%`-Kontingent (Woche / 5 Std.) | **Nicht beansprucht** | Privat bei Google; Antigravity bietet keine öffentliche API. Context Monitor fragt niemals undokumentierte Host-Endpoints ab — prüfen Sie für Konto-Prozente die native **Usage**-Anzeige in Antigravity. |
| Natives `CHECKPOINT` programmatisch per Button oder Hook auslösen | **In der App nicht möglich** | In Antigravity App verifiziert: Weder `app.sendMessage('/compact')` noch Sidecars lösen eine native Komprimierung aus. Stattdessen kopiert **/compact & weiter kopieren** die exakten 8 Zeichen `/compact` (ohne Leerzeichen) für eine 2-Tasten-Komprimierung (`Ctrl+V` / `⌘V` → `Enter` → `Enter`) und nutzt einen einmaligen 15-Minuten-`Stop`-Hook zur anschließenden Fortsetzung. |
| Ausgehender Internetverkehr, Telemetrie oder Analysen | **Null (`0`)** | Keine externen Endpunkte oder Anfragen: `_meta.ui.csp` deklariert leere Allowlists (`connectDomains: []`, `resourceDomains: []`, `frameDomains: []`, `baseUriDomains: []`), Standalone-CSP mit SHA-256-Hash zur Build-Zeit und Zod `jitless: true` (`0` CSP-Verstöße in Chrome verifiziert). Die **Meta Mind**-Links in der Fußzeile (`https://t.me/metamindvip` und `https://metamind.vip`) öffnen sich nur extern im Browser, wenn Sie sie ausdrücklich anklicken. |
| Datenminimierung gegenüber dem Modell (`open_context_monitor`) | **Erzwungen** | Gibt an das LLM nur eine strenge 10-Schlüssel-Allowlist mit Kennzahlen zurück — ohne Chattitel, rohe Benutzer-Prompts, lokale Pfade, Hostnamen, MCP-Befehle/URLs oder andere Gespräche. |
| Bearbeiten von `~/.gemini/config/config.json` | **Niemals** | Antigravity erkennt `~/.gemini/config/plugins/context-monitor/` automatisch; Context Monitor liest `config.json` ausschließlich zur Erkennung deaktivierter Plugins. |
| Schutz eigener Eingaben und Hintergrund-Worker | **Garantiert** | Blockiert niemals `invocationNum === 0` (Ihre eigene Nachricht) und nimmt Kind-Subagents sowie `/swarm`-Worker immer aus. |

---

## Installation und Deinstallation

### Voraussetzungen

- **Endanwender (vorgebautes Runtime-Paket ohne `npm`):** Google Antigravity und **Node.js 18+** (`node -v`). Weder `npm install` noch Build-Tools sind erforderlich.
- **Mitwirkende beim Bau aus dem Quellcode:** **Node.js 20+** (erforderlich für `@modelcontextprotocol/ext-apps@1.7.5` mit `engines.node >= 20`).

Prüfen Sie zunächst Ihre Node.js-Version:

```bash
node -v
```

**Erwartetes Ergebnis:** Gibt `v18.x.x` oder neuer aus (z. B. `v20.20.2` oder `v22.24.0`).

### Option 1 — Installation aus einem geklonten Repository oder entpackten Archiv (empfohlen)

Dieses Verfahren funktioniert direkt aus jedem lokalen Git-Klon oder heruntergeladenen GitHub-ZIP-/Tarball-Archiv, auch wenn der Pfad Leerzeichen enthält.

1. Öffnen Sie ein Terminal und wechseln Sie in das geklonte oder entpackte Verzeichnis:
   - **macOS / Linux (Bash):**
     ```bash
     cd "/path/to/context-monitor"
     ```
   - **Windows (PowerShell):**
     ```powershell
     Set-Location "C:\path\to\context-monitor"
     ```
2. *(Optional)* Alle Installationsschritte ohne Dateiänderungen prüfen:
   ```bash
   node "./install.mjs" --dry-run
   ```
3. Den `npm`-freien Installer ausführen:
   - **macOS / Linux (Bash):**
     ```bash
     node "./install.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node ".\install.mjs"
     ```

**Erwartetes Ergebnis:** Der Installer prüft vorab Zielverzeichnisse und die IDE-Datei `extensions.json`, erstellt und verifiziert ein Staging-Paket (erforderliche nicht-leere Dateien, JS-Syntax, Live-MCP-stdio-Vertrag `initialize` + `tools/list` für `1` Tool im Text-only-Modus und `5` Tools im MCP-Apps-UI-Modus sowie Live-Parität von `resources/read` mit der gestagten `server/ui.html`), überträgt es atomar nach `~/.gemini/config/plugins/context-monitor/`, installiert die native **Antigravity IDE**-Erweiterung sofern erkannt (mit automatischem Rollback von App, IDE und Registry bei Fehlern) und gibt `[install] SUCCESS! Context Monitor is ready.` mit Exit-Code `0` aus.

**Optionale Flags für `install.mjs`:**
- `--dry-run`: Prüft Zielbesitz und IDE-`extensions.json` ohne Dateien zu schreiben.
- `--skip-refresh`: Überspringt die lokale Loopback-Benachrichtigung `RefreshMcpServers`.
- `--skip-ide`: Installiert nur das Antigravity-App/CLI-Plugin.
- `--target <Pfad>`: Installiert in ein leeres Verzeichnis oder eine bestehende Context-Monitor-Installation.
- `--ide-ext-dir <Pfad>`: Installiert die IDE-Erweiterung in ein bestimmtes Erweiterungsverzeichnis.

### Option 2 — Direktinstallation von GitHub (Klonen und Installieren in einem Schritt)

Klont das offizielle Repository in ein temporäres Verzeichnis, führt den `npm`-freien Installer aus und räumt anschließend automatisch auf:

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

### Option 3 — Installation über Antigravity CLI (`agy plugin`) oder manuelles Kopieren

Gemäß dem [Google Antigravity Build Plugins Guide](https://antigravity.google/docs/build-plugins/) aus dem Repository-Stammverzeichnis ausführen:

```bash
# Strikt gegen das Google-Antigravity-Plugin-Schema prüfen
agy plugin validate --strict ./plugin

# Plugin-Bundle über die offizielle Antigravity-CLI installieren
agy plugin install ./plugin

# Installation überprüfen
agy plugin list
```

Alternativ lässt sich `plugin/` manuell kopieren nach:
- **Global (alle Workspaces):** `~/.gemini/config/plugins/context-monitor/`
- **Workspace-bezogen (einzelnes Projekt):** `.agents/plugins/context-monitor/`

*(Hinweis: Das Bestehen des lokalen strengen Validators `agy plugin validate --strict ./plugin` prüft nur die lokale Struktur und **bedeutet nicht** eine Freigabe für den Google Marketplace. Direkte `agy plugin`- oder manuelle Kopier-Installationen starten `"command": "node"` aus `plugin/mcp_config.json` und benötigen Node.js 18+ im `PATH`; Lifecycle-Hooks bringen `bin/run-node.cmd` und `bin/run-node.sh` mit.)*

### Option 4 — Eigenständige `.vsix`-Installation in Antigravity IDE

1. Öffnen Sie in Antigravity IDE **Extensions → `...` → Install from VSIX...**.
2. Wählen Sie `ide-extension/dist/context-monitor-ide.vsix` (oder die `.vsix`-Datei aus den GitHub Releases).
3. Führen Sie **Developer: Reload Window** aus (`Ctrl+Shift+P` unter Windows/Linux oder `Cmd+Shift+P` unter macOS).

### Context Monitor nach der Installation öffnen

- Geben Sie in einem beliebigen Antigravity-Chat **`/context`** ein (oder klicken Sie auf **`+` → Context Monitor** im Seitenpanel) bzw. klicken Sie auf das **Context Monitor**-Symbol oder die Statusleiste in Antigravity IDE.
- Gespeicherte Einstellungen liegen im plugin-eigenen Statusverzeichnis (`~/.gemini/antigravity/plugin_data/context-monitor/` für Marketplace-/`agy`-Installationen oder `~/.gemini/config/context-monitor-state/` für GitHub App, IDE und Terminal-CLI) mit bidirektionaler `prefs.json`-Synchronisierung.

### Deinstallation und optionale Datenlöschung

Die Standard-Deinstallation entfernt nur den installierten Plugin-Code und **bewahrt** gespeicherte Einstellungen sowie Sitzungsdaten — einschließlich älterer `.state/`-Daten aus früheren Versionen — damit eine Neuinstallation oder eine andere Oberfläche (App oder IDE) keine Konfiguration verliert.

#### Rangfolge der Statuspfade und Deinstallations-Flags

Context Monitor löst sein aktives Statusverzeichnis in dieser festen Reihenfolge auf:

1. `CONTEXT_MONITOR_STATE_DIR` (wenn explizit gesetzt), sonst
2. Host-Variable `PLUGIN_DATA` oder `ANTIGRAVITY_PLUGIN_DATA` (typischerweise `~/.gemini/antigravity/plugin_data/context-monitor/` bei Marketplace- / `agy plugin`-Installationen), sonst
3. `~/.gemini/config/context-monitor-state/` (gemeinsam genutzt von GitHub App, Antigravity IDE und Terminal-CLI).

| Modus oder Flag | Exaktes getestetes Verhalten |
|---|---|
| **Standard-Deinstallation** *(ohne `--remove-data`)* | Entfernt das installierte App-Plugin und die erkannte Standard-IDE-Erweiterung und **erhält** externe Statusverzeichnisse. Enthält der Plugin-Ordner noch alte `.state/`-Dateien (`prefs.json`, `sessions.json`, `active.json`, `guard-history.json` oder `conv/*.json`), migriert der Uninstaller sie in das aufgelöste Statusverzeichnis (bzw. in einen Nachbarordner `<Ziel>.state-preserved` bei benutzerdefinierten Zielen ohne eigenen Override) und verifiziert für jede Datei den SHA-256-Hash vor dem Entfernen des Plugin-Ordners. Bei Dateikonflikten, Sperren oder Kopier-/Backup-Fehlern beendet sich der Vorgang mit Exit-Code ungleich `0`, lässt alle Originaldaten unberührt und meldet offene Punkte. |
| **`--dry-run`** | Führt exakt dieselben Prüfungen zu Besitzrechten, benutzerdefiniertem Zielbereich, aufgelöstem Statuspfad und alten `.state/`-Konflikten aus wie eine echte Deinstallation und zeigt geplante Aktionen an, ohne Dateien zu verändern. |
| **`--remove-data`** | Löscht **ausschließlich das einzelne aufgelöste plugin-eigene Statusverzeichnis** dieser Installation (gemäß obiger 3-Stufen-Rangfolge) plus eventuelle `.state/`-Dateien im entfernten Plugin-Ordner. **Hinweis zu Host-/Shared-Spiegelkopien:** Wenn zuvor sowohl Marketplace/`agy` (`~/.gemini/antigravity/plugin_data/context-monitor/`) als auch GitHub App/IDE/CLI (`~/.gemini/config/context-monitor-state/`) genutzt wurden, löscht `--remove-data` in einer normalen Shell `~/.gemini/config/context-monitor-state/` und lässt `~/.gemini/antigravity/plugin_data/context-monitor/` unberührt (und umgekehrt bei gesetztem `PLUGIN_DATA` oder `ANTIGRAVITY_PLUGIN_DATA`). Der Befehl gibt jeden unangetasteten Spiegelpfad klar aus, damit Sie ihn bei Bedarf manuell löschen können. |
| **`--keep-prefs`** | Sichert die neueste lesbare `prefs.json` im Zielbereich nach `~/.gemini/config/context-monitor-prefs.backup.json` (oder neben das benutzerdefinierte Ziel/Override), prüft sowohl JSON-Validität als auch Byte-für-Byte-SHA-256-Rücklesung und bricht mit Exit-Code ungleich `0` ohne jegliche Löschung ab, falls das Backup fehlschlägt. |
| **Benutzerdefinierte Ziele** (`--target <Pfad>`, `--ide-ext-dir <Pfad>` oder eigene Kopie) | Betreffen **nur** ihre jeweilige Installation (`--ide-ext-dir` ohne `--target` lässt das Standard-App-Plugin unangetastet). Die Übergabe von `--remove-data` an ein benutzerdefiniertes Ziel wird **abgelehnt** (Exit-Code ungleich `0`, ohne Code oder Daten zu entfernen), sofern `CONTEXT_MONITOR_STATE_DIR` nicht per aufgelöstem realen Pfad auf ein eigenes Verzeichnis zeigt, das sich weder mit dem geteilten Status (`~/.gemini/config/context-monitor-state/`), noch mit Host-Plugin-Daten (`~/.gemini/antigravity/plugin_data/context-monitor/`, `PLUGIN_DATA`, `ANTIGRAVITY_PLUGIN_DATA`), geschützten Basisverzeichnissen, Symlinks oder fremden Dateien überschneidet. |

#### Installation über GitHub oder lokalen Checkout (`node install.mjs`)

`install.mjs` kopiert eine eigenständige `uninstall.mjs` nach `~/.gemini/config/plugins/context-monitor/`, sodass Sie das Plugin auch nach dem Löschen des Quellordners sauber entfernen können.

1. *(Optional)* Alle geplanten Schritte, `.state/`-Migrationen und Bereichsprüfungen unverbindlich prüfen:
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --dry-run
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --dry-run
     ```
2. Standard-Deinstallation ausführen (entfernt App-Plugin und erkannte IDE-Erweiterung; bewahrt externen Status und migriert ältere `.state/`-Daten mit SHA-256-Prüfung):
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"
     ```
3. *(Optional)* Aufgelöstes plugin-eigenes Statusverzeichnis beim Deinstallieren mitlöschen (mit `--keep-prefs` wird `prefs.json` vorher gesichert und per SHA-256 geprüft):
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --remove-data --keep-prefs
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --remove-data --keep-prefs
     ```
   - Falls zusätzlich Marketplace/`agy plugin` genutzt wurde und auch diese Host-Kopie entfernt werden soll, löschen Sie ausschließlich `~/.gemini/antigravity/plugin_data/context-monitor/` (niemals das übergeordnete Verzeichnis `plugin_data/`).

**Erwartetes Ergebnis:** Bei der Standard-Deinstallation werden `~/.gemini/config/plugins/context-monitor/` (und der erkannte Standard-IDE-Eintrag) entfernt, der lokale Status mit SHA-256-Verifizierung erhalten bzw. migriert und Exit-Code `0` zurückgegeben. Bei gesperrten Dateien oder `.state/`-Konflikten beendet sich der Befehl mit Exit-Code ungleich `0`, erhält Originaldaten sowie Besitzmanifeste und listet offene Pfade auf.

#### Installation über Google Antigravity Marketplace oder `agy plugin`

1. Entfernen Sie das Plugin über **Customizations > Installed** oder per Befehl:
   ```bash
   agy plugin uninstall context-monitor
   ```
2. *(Optional)* Um plugin-eigene Statuskopien von Context Monitor zu entfernen, löschen Sie ausschließlich diese Verzeichnisse (niemals das übergeordnete `plugin_data/`):
   - `~/.gemini/antigravity/plugin_data/context-monitor/`
   - `~/.gemini/config/context-monitor-state/`

#### Eigenständige `.vsix`-Installation in Antigravity IDE

1. Deinstallieren Sie **Context Monitor — Meta Mind** in der IDE-Ansicht Extensions und laden Sie das Fenster neu.
2. *(Optional)* Um den gemeinsam von IDE und CLI genutzten lokalen Status zu entfernen, löschen Sie `~/.gemini/config/context-monitor-state/` (und `~/.gemini/antigravity/plugin_data/context-monitor/`, falls Sie zusätzlich Marketplace/`agy` genutzt haben).

---

## Terminal-CLI-Modus

Überwachen Sie den Kontextverbrauch direkt in **PowerShell, Windows Terminal, macOS Terminal/iTerm2 oder Linux/tmux** mit **0 zusätzlichen KI-Tokens**:

- **macOS / Linux (Bash):**
  ```bash
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --watch --lang de
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang de
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --list --lang de
  ```
- **Windows (PowerShell):**
  ```powershell
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --watch --lang de
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang de
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --list --lang de
  ```

| Option | Beschreibung |
|---|---|
| `--watch`, `-w` | Aktualisiert das Live-Dashboard fortlaufend an Ort und Stelle |
| `--interval <1..60>` | Aktualisierungsintervall in Sekunden für `--watch` (Standard: `2`) |
| `--oneline` | Kompakte Einzeiler-Ausgabe für Shell-Prompts oder `tmux`-Statusleisten |
| `--list` | Listet aktuelle Benutzer-Chats über alle Workspaces auf (ohne Kind-Worker) |
| `--conv <id>` | Wählt gezielt eine Konversation über ihre UUID aus |
| `--lang <Code>` | Überschreibt die Ausgabesprache (`de`, `en`, `vi`, `es`, `fr`, `pt`, `ja`, `ko`, `zh-CN` u. a.) |
| `--json` | Gibt einen bereinigten JSON-Snapshot aus (Geheimnisse geschwärzt, MCP-Metadaten auf Origin reduziert) |
| `--no-color` | Deaktiviert ANSI-Farben für Pipes oder Protokolldateien |

---

## Gemessene Leistungswerte

*(Gemessen unter Windows 11 x64, Node.js v26.5.0, anhand einer synthetischen JSONL-Datei mit 8,60 MB / 14.000 Zeilen):*
- **Warmer Cache-Treffer (unveränderte Datei, langlebiger MCP-/IDE-Prozess):** `~3,5–4,7 ms` (`parseTranscriptCached` vermeidet Festplatten-I/O über den Schlüssel `(mtimeMs, size, ino)`).
- **Inkrementelles Anhängen einer Zeile (langlebiger MCP-/IDE-Prozess):** `~4,1–6,4 ms` (liest nur die neu angehängten Delta-Bytes ab dem letzten bestätigten Zeilenumbruch statt 8,60 MB neu einzulesen).
- **Kalter Voll-Parse (8,60 MB / 14.000 Zeilen):** `~35–53 ms`.
- **Kalter Lifecycle-Hook (`node hooks/track-context.mjs` bei 8,60 MB):** Median `~150 ms` (`140–162 ms` über 5 Kaltstarts inkl. Node.js-Start und Voll-Parse).

---

## Mitwirken und aus dem Quellcode bauen

**Voraussetzungen für Mitwirkende:** **Node.js 20+** (`@modelcontextprotocol/ext-apps@1.7.5` verlangt `engines.node >= 20`) und `npm`.

Alle Laufzeit-Artefakte (`plugin/server/ui.html`, `plugin/server/mcp-server.bundle.mjs`, `ide-extension/dist/extension.cjs`, `ide-extension/dist/ui.html`, `ide-extension/dist/context-monitor-ide.vsix`) sowie `THIRD_PARTY_NOTICES.md` sind vorgebaut, damit Endanwender niemals `npm install` ausführen müssen.

GitHub Actions CI prüft zwei Stufen:
- **Smoke-Test der vorgebauten `npm`-freien Runtime:** `windows-latest`, `macos-latest` und `ubuntu-latest` unter **Node 18, 20 und 22**.
- **Quellcode-Build, Audit, Byte-für-Byte-Parität und vollständige Regressionssuite:** `windows-latest`, `macos-latest` und `ubuntu-latest` unter **Node 20 und 22**.

Aus dem Repository-Stammverzeichnis:

```bash
# 1. Fixierte Build-Abhängigkeiten installieren und alle Bundles + Notices neu bauen (Node 20+)
cd plugin
npm ci
npm audit --omit=dev --package-lock-only
npm run build
cd ..

# 2. Vollständige automatisierte Regressionssuite ausführen
node tests/verify-all.mjs

# 3. Lokalen Node-Schema- und Paritäts-Validator ausführen
node scripts/validate-plugin-fallback.mjs

# 4. Offiziellen strengen Antigravity-CLI-Validator ausführen (falls agy installiert ist)
agy plugin validate --strict plugin

# 5. Diff prüfen und sicher in lokale Antigravity App & IDE ausrollen
node scripts/diff-with-live.mjs --check
node scripts/deploy-to-antigravity.mjs --dry-run
node scripts/deploy-to-antigravity.mjs
```

---

## Dokumentation

### Deutsch
- [Ausführlicher Leitfaden zu Funktionsweise, Oberfläche und Fehlerbehebung (Deutsch)](./GUIDE.md)

### Englisch (primäre Technikreferenz) und Vietnamesisch
- [Englische Haupt-README](../../README.md) · [Vietnamesische README](../../README.vi.md)
- [How Context Monitor works (technischer und mehrsprachiger Leitfaden)](../HOW_IT_WORKS.md)
- [Systemarchitektur](../ARCHITECTURE.md)
- [Datenverträge und Schemata](../DATA_CONTRACTS.md)
- [Plattformgrenzen und Erkenntnisse](../PLATFORM_BOUNDARIES.md)
- [Leitfaden zur Fehlerbehebung](../TROUBLESHOOTING.md)
- [Checkliste für die Marketplace-Bereitschaft](../MARKETPLACE_READINESS.md)
- [GitHub- und Marketplace-Release-Leitfaden](../GITHUB_RELEASE_GUIDE.md)
- [Änderungsprotokoll (Changelog)](../../CHANGELOG.md)

---

## Autor, Lizenz und rechtliche Hinweise

- **Autor und Betreuer:** David Pham — **Meta Mind** (<https://metamind.vip> · <contact@metamind.vip> · Telegram: <https://t.me/metamindvip>)
- **Softwarelizenz:** [PolyForm Noncommercial License 1.0.0](../../LICENSE) (`SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0`). Dies ist eine nicht-kommerzielle *Source-Available*-Lizenz und **keine** von der OSI anerkannte Open-Source-Lizenz.

| Anwendungsfall | Zulässig? |
|---|---|
| Persönliche Nutzung, Studium, Forschung, Hobby und gemeinnützige Projekte | **Ja — Kostenlos** |
| Quellcode einsehen, Fehler melden und Pull Requests einreichen | **Ja** *(siehe [Beitragsrichtlinien](../../CONTRIBUTING.md))* |
| Nicht-kommerzielle Nutzung, Änderung und Weitergabe bei unverändertem Erhalt von `LICENSE`, `NOTICE`, `TRADEMARK.md` und `THIRD_PARTY_NOTICES.md` | **Ja** *(im Rahmen der [PolyForm Noncommercial License 1.0.0](../../LICENSE))* |
| Kommerzielle Nutzung, Weiterverkauf, kostenpflichtige Kurse/Pakete, SaaS oder Gebührenerhebung | **Nein** — erfordert eine schriftliche kommerzielle Lizenz (<contact@metamind.vip>) |
| Verwendung des Namens oder Logos von **Meta Mind** in Forks oder inoffiziellen Distributionen | **Nein** *(siehe [Markenrichtlinien](../../TRADEMARK.md))* |

- [Urheberrechts- und Namensnennungshinweis](../../NOTICE)
- [Lizenzhinweise zu Drittanbieter-Komponenten](../../THIRD_PARTY_NOTICES.md)
- [Datenschutzerklärung](../../PRIVACY.md) · [Sicherheitsrichtlinie](../../SECURITY.md) · [Markenrichtlinien](../../TRADEMARK.md)
- [Beitragsrichtlinien](../../CONTRIBUTING.md) · [Verhaltenskodex](../../CODE_OF_CONDUCT.md) · [Support-Leitfaden](../../SUPPORT.md)
- **Haftungsausschluss:** Unabhängiges Community-Projekt von **Meta Mind**; weder verbunden mit noch unterstützt oder gesponsert von Google LLC. Google und Google Antigravity sind Marken von Google LLC.
