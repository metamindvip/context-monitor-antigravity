# Ausführlicher Leitfaden, Funktionsweise und Fehlerbehebung — Context Monitor (`v3.4.2`)

[← Überblick und Schnellstart](./README.md) | [English Technical Guide](../HOW_IT_WORKS.md) | [Tiếng Việt](../vi/HUONG_DAN_CHI_TIET.md)

Dieser Leitfaden erklärt verständlich und **technisch präzise**, wie **Context Monitor** Tokens in Google Antigravity exakt berechnet, was die vier Bereiche der Oberfläche anzeigen, wie die automatische 15-Sprachen-Synchronisierung funktioniert und wie sich häufige Probleme schnell beheben lassen.

---

## 1. Wie Context Monitor Tokens exakt ausliest und berechnet

Context Monitor **schneidet keinen Netzwerkverkehr mit**, **greift nicht in API-Verbindungen ein** und **startet keine versteckten KI-Aufrufe**. Stattdessen beobachtet es rein lesend die strukturierten Protokolldateien (`transcript.jsonl`), die Google Antigravity lokal auf Ihrem Gerät ablegt:

1. **Strikte Eingrenzung auf 3 Brain-Stammverzeichnisse (`realpathSync`):**
   - Prüft ausschließlich die drei Protokollverzeichnisse von Google Antigravity:
     - `~/.gemini/antigravity/brain/` (Antigravity App)
     - `~/.gemini/antigravity-ide/brain/` (Antigravity IDE)
     - `~/.gemini/antigravity-cli/brain/` (Antigravity CLI)
   - Bevorzugt stets die kompakte Datei `transcript.jsonl` gegenüber `transcript_full.jsonl` (2–3× kleiner).
   - Jeder Pfadkandidat wird über `fs.realpathSync()` anhand der **aufgelösten Zieldatei** gegen diese drei Basisverzeichnisse verifiziert; Symlinks oder Windows-Junctions nach außen werden abgewiesen.
2. **Inkrementeller Byte-Offset-Parser (`parseTranscriptCached`):**
   - Bei langen Sitzungen (z. B. 8,6 MB / 14.000 Zeilen) liest die Engine die Datei nicht alle 2 Sekunden komplett neu ein. Sie speichert `(mtimeMs, size, ino)` samt End- und Mittel-Fingerabdrücken im Cache und springt direkt zum letzten bestätigten Zeilenumbruch, um nur neu angehängte Bytes zu dekodieren (`~4–6 ms`). Bei Verkürzung oder Überschreibung erfolgt automatisch ein sauberer Voll-Parse.
3. **Exakte Formel für die Kontextbelegung (`PLANNER_RESPONSE`):**
   - Nutzt den jüngsten `PLANNER_RESPONSE`-Schritt mit positivem Kontext (`input_tokens + cache_read_tokens > 0`); vorübergehende 0-Token-Fehler- oder Zwischenschritte werden ignoriert, damit die Anzeige nie auf `0` springt:
     - **Aktiver Kontext (exakt):** `currentContextTokens = input_tokens + cache_read_tokens`
     - **Prompt-Cache-Trefferquote:** `(cache_read_tokens / currentContextTokens) × 100%`
     - **Belegter Anteil:** `(currentContextTokens / effektives Limit) × 100%`
4. **Summengenaue Aufschlüsselung und `CHECKPOINT`-Reset:**
   - Statischer Anteil (`Speicher / Rules` 1:1 aus `GEMINI.md`, `AGENTS.md` und `.agents/rules/` bis zum Antigravity-Budget von `20K`, plus `Skills`, `Eigene Agenten`, `System-Prompt` und `MCP`-Schemas) bleibt unskaliert.
   - Dynamische Kategorien (`Nachrichten`, `MCP-Tools`, `System-Tools`, `Checkpoint-Zusammenfassung` und `Seit letztem Update`) skalieren proportional, sodass die Summe der aktiven Zeilen auf den exakten Ganzzahlwert `currentContextTokens` aufgeht.
   - Beim nativen Modelllimit (`Auto`) wird ein **8 %-Komprimierungs-Puffer** angezeigt und auf den freien Raum begrenzt, damit der Balken nie 100 % überschreitet.
   - Sobald `/compact` ein explizites `CHECKPOINT`-Ereignis (oder einen abgeleiteten Rückgang `> 35 %` oberhalb von `60K`) auslöst, werden dynamische Zähler zurückgesetzt und `awaitingPostCheckpoint` verhindert Fehlalarme durch alte Vor-Checkpoint-Werte, bis die erste positive Messung im neuen Zyklus eintrifft.
5. **Universelle Modell-Normalisierung und Orchestrator-Erkennung:**
   - Normalisiert aktuelle und zukünftige Modell-IDs (`Gemini 4 Neon (XHigh)` = `512K`, sonstige Gemini = `1M`, `GPT-4.1` = `1M`, `GPT-5` = `400K`, `Claude` = `200K`) mit adaptivem Schutz (`> 1.18×`) gegen versehentliches Verdoppeln der Fenstergröße bei knappen Überschreitungen und verfolgt Multi-Modell-Übergaben im **Orchestrator**-Modus (`Planner → Executor`).

---

## 2. Rundgang durch alle 4 Bereiche der Oberfläche

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Context Monitor — Vollständige Ansicht des Seitenpanels im dunklen und hellen Design" width="100%" />
</p>

### Bereich 1 — Umgebung und lokale Nutzung (`Umgebung`)
- **Meta Mind-Kennung und Fensterisolation:** Das Badge **`🔒 Dieser Chat`** bestätigt, dass das Seitenpanel fest an das aktuelle Chatfenster gebunden ist und nicht durch andere Projekte umgeschaltet wird.
- **Sprachauswahl (`DE ▾` / `EN ▾`):** Per Klick oder Tastatur (`ArrowUp`, `ArrowDown`, `Home`, `End`, `Enter`, `Space`, `Escape`) zwischen `Auto (Antigravity synchron)` und allen 15 Sprachen wechseln.
- **Karte `⚡ Orchestrator`:** Erscheint automatisch, wenn Antigravity mehrere Modelle koordiniert (`Planner → Executor`), und zeigt Übergaben sowie das gemeinsame Fensterlimit.
- **Karte `Lokale Nutzung (alle Projekte)` (7 Tage & 5 Std.):** Summiert die tatsächlichen Tokens aller lokalen Sitzungen dieses Computers samt Ansicht **`Nach Projekt & Modell`**. *(Transparenter Hinweis: Dies sind lokale Summen aus Sitzungsprotokollen, nicht der offizielle `%`-Kontingentstand Ihres Google-AI-Kontos.)*
- **Zwei Schnellschalter:**
  - `Token-Zeile im Chat`: Blendet eine kompakte Fortschrittszeile direkt im Chatverlauf ein, ohne sie an das Modell zu senden (`0` KI-Tokens).
  - `Bei neuem Chat öffnen`: Öffnet das Seitenpanel automatisch bei Zug 1 jedes neuen Hauptchats in Antigravity App (überspringt IDE, CLI, Subagents und `/swarm`-Worker).

### Bereich 2 — Kontrollzentrum für Subagents und `/swarm` (`Subagents (dieser Chat)`)
- Erscheint automatisch, sobald die aktuelle Sitzung Subagents oder einen `/swarm` startet.
- Liest autoritative lokale Quellen (`.system_generated/swarm/members.json`, `.system_generated/subagents/*.json` und Kind-Transkripte über einen LRU-64-Cache).
- Zeigt den Live-Status (`Aktiv`, `Wartet`, `Fertig`, `Gestoppt`), Rolle, letzte Aktion, Modell, Züge, Laufzeit, individuellen Kontextbalken und Team-Summen (`Kind` und `Team`).
- **Vollständige Wächter-Ausnahme:** Vor jeder Auswertung prüft Context Monitor die Eltern-Kind-Registrierung über alle `brain/`-Verzeichnisse hinweg, sodass Subagents und `/swarm`-Worker niemals durch Benutzerschwellen pausiert werden.

### Bereich 3 — Kontext dieser Sitzung (`Kontext dieser Sitzung`)
- **Mehrfarbiger Balken und Prognose (`+X/Zug · ~N Züge bis Compact`):** Berechnet eine ausreißerrobuste mittlere Wachstumsrate (Median-Blended) und schätzt die verbleibenden Züge bis zum Limit bzw. zur Komprimierung.
- **Steuerung `Schwellenwert` und `Bei Limit`:**
  - Legen Sie ein Limit speziell für diesen Chat fest oder speichern Sie es mit **`Als Standard für neue Chats`**.
  - Der Standardmodus **`Kurzhilfe & /compact-Hinweis (kein Auto-Compact)`** sperrt den Chat niemals.
  - Die Option **`Schleife am Limit pausieren`** pausiert ausschließlich interne Tool-Schleifen (`invocationNum >= 1`) genau einmal pro Checkpoint-Zyklus und **blockiert niemals** Ihre eigenen Eingaben (`invocationNum === 0`).
  - **`Nur warnen (nicht pausieren)`** zeigt oberhalb des Limits lediglich eine rote Warnung an.
- **Drei KPI-Karten:** `Neuer Input` (ungecachte Tokens des letzten Zugs), `Cache gelesen` (aus dem Prompt-Cache gelesene Tokens samt aktueller Rate, Sitzungsdurchschnitt `Ø` und Warnung bei starkem Cache-Abfall) sowie `Output (Chat)` (letzter Zug und Sitzungssumme).
- **Schaltflächen `/compact & weiter kopieren` und `Compact /Stopp`:**
  - **`/compact & weiter kopieren`** kopiert exakt die 8 Zeichen `/compact` (ohne Leerzeichen am Ende) und setzt ein einmaliges 15-Minuten-Flag in `conv/<id>.json`. Beim Einfügen (`Ctrl+V` unter Windows/Linux oder `⌘V` unter macOS) öffnet sich sofort der blaue native `compact`-Chip: `Enter` wählt den Chip → `Enter` komprimiert. Nach abgeschlossenem `CHECKPOINT` verbraucht der `Stop`-Hook das Flag atomar und fordert den Agenten automatisch auf, die aktuelle Aufgabe fortzusetzen.
  - **`Compact /Stopp`** kopiert `/compact` und deaktiviert die automatische Fortsetzung, sodass der Agent nach der Komprimierung anhält.

### Bereich 4 — Alle 8 Tiefendiagnose-Bereiche

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Context Monitor — Alle 8 aufgeklappten Tiefendiagnose-Bereiche" width="460" />
</p>

1. **Token-intensivste Schritte:** Die 5 Schritte mit dem größten Kontextzuwachs im aktuellen Zyklus samt ursächlicher Datei oder Befehl.
2. **MCP-Tools:** Aktive MCP-Server mit Kennzeichnung `vorab` (eager) oder `bei Bedarf` (on-demand).
3. **Speicher / Rules:** Einzelne Dateien (`GEMINI.md`, `AGENTS.md`, `.agents/rules/`) samt Größe im Verhältnis zum `20K`-Budget.
4. **Erkannte Skills:** Liste aller Skills mit geladenen Metadaten.
5. **Eigene Agenten:** Erkannte benutzerdefinierte Subagents.
6. **Komprimierungsverlauf (Checkpoint):** Historie echter Komprimierungen (`vorher → nachher`).
7. **Wachstum pro Modellzug:** Verlaufsdiagramm des Kontextwachstums der letzten Modellzüge.
8. **Limit-Ereignisse (dieser Chat):** Isolierte Historie aller Hinweise und Pausen ausschließlich für diese Konversation.

---

## 3. Mehrsprachiges Auto-Sync-System (15 Sprachen)

<p align="center">
  <img src="../assets/widget-multilingual-showcase.png" alt="Context Monitor — 15-Sprachen-Auswahl und automatische Synchronisierung" width="100%" />
</p>

Alle 15 Sprachpakete sind ohne externe Abhängigkeiten in `plugin/lib/i18n.mjs` enthalten und werden einheitlich über sämtliche Oberflächen geteilt: App-Seitenpanel, IDE-Statusleiste und Seitenleiste, Inline-Token-Zeile, Schwellenwarnungen, Fortsetzungsanweisung nach `/compact`, `/context`-Ausgabe, **Bericht kopieren** und **Terminal-CLI (`--lang`)**.

### Prioritätsreihenfolge der Sprachauflösung

1. **Explizites CLI-Flag** (`cli.mjs --lang <Code>`, z. B. `--lang de`) — nur für Terminal-CLI.
2. **Manuelle Auswahl im Header (`DE ▾` / `EN ▾`)** — global gespeichert in `prefs.json` mit bidirektionaler Synchronisierung zwischen App, IDE und CLI.
3. **Modus `Auto` (`language: "auto"`):** Liest `hostContext.locale` (Antigravity App) oder `vscode.env.language` (Antigravity IDE) und normalisiert BCP-47-Codes (`de-DE` / `de-AT` / `de-CH` → `de`, `zh-TW` / `zh-HK` / `zh-Hant` → `zh-TW`, `zh-CN` / `zh-SG` → `zh-CN`, `pt-BR` → `pt` usw.).
4. **Standard-Fallback:** **English (`en`)**, falls die Host-Locale keiner der 15 Sprachen entspricht.

### Zahlenformatierung und Barrierefreiheit

- Auf Deutsch und in 13 weiteren Sprachen nutzen kompakte Token-Angaben `K / M / B` mit Dezimalpunkt (`328.4K`, `1.48M`, `64.1%`), während exakte Ganzzahlen in Tooltips über das jeweilige `Intl.NumberFormat` (`de-DE`) dargestellt werden. Vietnamesisch (`vi`) verwendet `N / Tr / Tỷ` mit Komma (`328,4 N`).
- Der Sprachwähler nutzt `role="listbox"` nach WAI-ARIA mit vollständiger Tastaturnavigation und Fokus-Stabilität über die 2-Sekunden-Aktualisierungen hinweg.

---

## 4. Fehlerbehebung (7 häufige Fälle)

### 1. Nach einem Update zeigt das Seitenpanel weiterhin die alte Version
- Antigravity hält das HTML eines geöffneten Seitenpanel-Tabs im Cache.
- **Lösung:** Schließen Sie den Tab **Context Monitor** über **`×`** und öffnen Sie ihn mit `/context` (oder über `+` → **Context Monitor**) neu.

### 2. macOS: MCP-Server oder Hooks melden `node: command not found`
- Über Finder, Dock oder Spotlight gestartete macOS-Apps erhalten nur einen minimalen `PATH` (`/usr/bin:/bin:/usr/sbin:/sbin`) ohne Homebrew, `nvm`, `fnm`, `volta`, `mise` oder `asdf`.
- **Lösung:** Installieren Sie immer mit `node "./install.mjs"` statt per manuellem Kopieren. Der Installer erstellt `bin/run-node.sh` und bindet den aufgelösten Pfad zu Node.js 18+ fest ein.

### 3. Antigravity IDE: Statusleiste oder Seitenleistensymbol fehlt nach der Installation
- **Schritt 1:** Laden Sie das Fenster von Antigravity IDE neu (`Ctrl+Shift+P` unter Windows/Linux oder `Cmd+Shift+P` unter macOS → **Developer: Reload Window**).
- **Schritt 2:** Prüfen Sie unter **View → Appearance → Status Bar**, ob die Statusleiste aktiviert ist.
- **Schritt 3 (manuelle `.vsix`-Installation):** Öffnen Sie **Extensions → `...` → Install from VSIX...** und wählen Sie `ide-extension/dist/context-monitor-ide.vsix` (oder die `.vsix`-Datei aus den GitHub Releases).

### 4. Öffnen über `+ → Context Monitor` zeigt einen anderen Chat an
- Beim manuellen Öffnen über `+` übergibt Antigravity keine `conversationId`. Ab `v3.4.2` erkennt Context Monitor dies (`bindingSource: 'fallback'`), wechselt auf `↻ Neuestem aktivem Chat folgen` statt sich an ein anderes Projekt zu sperren und bietet oben das Auswahlmenü zum sofortigen Sperren Ihres Chats (oder geben Sie direkt `/context` im Chat ein).

### 5. Ein neuer Chat hat das Panel nicht automatisch geöffnet, weil das Fenster minimiert war
- Antigravity ignoriert `aux_pane`-Öffnungsaufrufe, solange das Hauptfenster minimiert ist.
- **Automatische Wiederherstellung:** Beim ersten erfolgreichen Laden von `ui.html` speichert Context Monitor `panelConnectedAt`. Bleibt dieses Feld leer, wiederholt der Hook den Öffnungsversuch lautlos mit steigendem Abstand (`30s → 60s → 2m → 4m → 8m`, maximal 6 Versuche im Zug / 8 Benutzerzüge insgesamt) und stoppt danach dauerhaft, sodass manuelles Schließen per `×` stets respektiert wird. Endete ein kurzer Chat minimiert, genügt `/context` oder `+ → Context Monitor`.

### 6. Schnelle CLI-Diagnose vor einer Fehlermeldung
Führen Sie diese Befehle aus und fügen Sie die Ausgabe Ihrem GitHub Issue oder Ihrer E-Mail an **<contact@metamind.vip>** bei (siehe auch [Support-Leitfaden](../../SUPPORT.md) oder Telegram [t.me/metamindvip](https://t.me/metamindvip)):

- **macOS / Linux (Bash):**
  ```bash
  node -v
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang de
  ```
- **Windows (PowerShell):**
  ```powershell
  node -v
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang de
  ```

### 7. Deinstallation und optionale Löschung lokaler Daten
- **Rangfolge der Statusverzeichnisse:** `CONTEXT_MONITOR_STATE_DIR` → `PLUGIN_DATA` / `ANTIGRAVITY_PLUGIN_DATA` (`~/.gemini/antigravity/plugin_data/context-monitor/`) → `~/.gemini/config/context-monitor-state/`.
- **Standard-Deinstallation** (`node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"` in Bash oder `node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"` in PowerShell): Entfernt App-Plugin und Standard-IDE-Erweiterung, bewahrt externe Statusverzeichnisse und migriert alte `.state/`-Daten mit SHA-256-Prüfung (bricht bei Konflikt, Sperre oder Kopierfehler mit Exit-Code ungleich `0` ab und belässt Originaldaten unverändert).
- **Testlauf (`--dry-run`):** Führt dieselben Prüfungen auf Besitz, Zielbereich, Statuspfad und `.state/`-Konflikte durch, ohne Dateien zu verändern.
- **Datenlöschung (`--remove-data`):** Löscht ausschließlich das einzelne aufgelöste plugin-eigene Statusverzeichnis der Zielinstallation (plus `.state/` im entfernten Plugin-Ordner) und gibt jeden unberührten Host-/Shared-Spiegelpfad aus. Mit `--keep-prefs` wird die neueste lesbare `prefs.json` vorab gesichert sowie per JSON- und SHA-256-Rückleseprüfung verifiziert (Abbruch mit Exit-Code ungleich `0` ohne Löschung bei Backup-Fehler).
- **Benutzerdefinierte Ziele (`--target` / `--ide-ext-dir`):** Betreffen nur ihre eigene Installation und lehnen `--remove-data` ab, sofern `CONTEXT_MONITOR_STATE_DIR` nicht per realem Pfad auf ein eigenes Verzeichnis ohne Überschneidung mit geteiltem Status, Host-Plugin-Daten, geschützten Verzeichnissen, Symlinks oder fremden Dateien zeigt.
