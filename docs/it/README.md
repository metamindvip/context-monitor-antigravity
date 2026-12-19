# Context Monitor per Google Antigravity (`v3.5.0`) — di Meta Mind

[English](../../README.md) | [Tiếng Việt](../../README.vi.md) | [简体中文](../zh-CN/README.md) | [繁體中文](../zh-TW/README.md) | [日本語](../ja/README.md) | [한국어](../ko/README.md) | [Español](../es/README.md) | [Français](../fr/README.md) | [Deutsch](../de/README.md) | [Português](../pt/README.md) | **Italiano** | [Polski](../pl/README.md) | [Bahasa Indonesia](../id/README.md) | [ไทย](../th/README.md) | [हिन्दी](../hi/README.md)

[![Versione](https://img.shields.io/badge/versione-3.5.0-4f8ff7)](#documentazione)
[![Google Antigravity](https://img.shields.io/badge/Google%20Antigravity-Plugin%20%2B%20MCP%20App%20(SEP--1865)-34a853)](#come-funziona-context-monitor)
[![Lingue](https://img.shields.io/badge/lingue-15%20pacchetti%20%2B%20Auto--Sync-9b72f2)](#sistema-multilingue-15-lingue)
[![Piattaforme](https://img.shields.io/badge/piattaforme-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-52525b)](#installazione-e-disinstallazione)
[![Privacy](https://img.shields.io/badge/privacy-solo%20locale%20%C2%B7%20zero%20telemetria-16794b)](../../PRIVACY.md)
[![Licenza](https://img.shields.io/badge/licenza-PolyForm--Noncommercial--1.0.0-e87d35)](../../LICENSE)

> **Autore:** David Pham · **Brand:** [Meta Mind](https://metamind.vip) · **Contatto:** <contact@metamind.vip> · **Telegram:** <https://t.me/metamindvip> · **Licenza:** [PolyForm Noncommercial License 1.0.0](../../LICENSE)

Monitor **in tempo reale**, in **15 lingue**, **senza `npm`** e **esclusivamente locale** per la finestra di contesto, la prompt cache e la telemetria token dei flussi `/swarm` su **Google Antigravity App**, **Antigravity IDE**, **Antigravity CLI** e **Terminal CLI** per Windows, macOS e Linux.

[Funzionalità principali](#funzionalità-principali) · [Come funziona](#come-funziona-context-monitor) · [15 lingue](#sistema-multilingue-15-lingue) · [Installazione e disinstallazione](#installazione-e-disinstallazione) · [Terminal CLI](#modalità-terminal-cli) · [Limiti e privacy](#limiti-della-piattaforma-e-privacy) · [Contribuire e compilare](#contribuire-e-compilare-dai-sorgenti) · [Licenza](#autore-licenza-e-note-legali)

---

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Context Monitor per Google Antigravity — Pannello laterale completo nei temi Scuro e Chiaro" width="100%" />
</p>
<p align="center">
  <em>Acquisizioni 2× Retina a tutta altezza renderizzate direttamente da <code>plugin/server/ui.html</code> — apri gli screenshot a piena risoluzione: <a href="../assets/widget-full-dark.png">Tema scuro</a> · <a href="../assets/widget-full-light.png">Tema chiaro</a> · <a href="../assets/widget-diagnostics-expanded.png">Diagnostica espansa</a>.</em>
</p>

---

## Un unico core unificato su 4 superfici

Context Monitor distribuisce bundle precompilati e privi di dipendenze esterne che condividono lo stesso motore di analisi (`lib/analyzer.mjs`), il dizionario in 15 lingue (`lib/i18n.mjs`), l'interfaccia in un solo file (`ui.html`) e lo stato locale unificato:

| Superficie | Cosa ottieni | Costo in token |
|---|---|---|
| **Antigravity App** | Pannello laterale interattivo (`aux_pane`) e barra laterale globale MCP App (`context-monitor_cm`), apertura automatica al Turno 1 con ripristino in caso di finestra ridotta a icona, riga token opzionale in chat a zero token, `Copia /compact e continua` e comando slash `/context`. | **`0` token** per gli aggiornamenti UI ogni 2 s e per la riga di stato in chat |
| **Antigravity IDE** | Estensione IDE nativa (non compressa e pacchetto `.vsix` autonomo): barra di stato sempre visibile (`64.1% · 328.4K/512K` con evidenziazione di avviso e soglia critica), pannello laterale localizzato, associazione URI per Remote SSH/WSL e supporto per Restricted Mode. | **`0` token** |
| **Antigravity CLI (`agy`)** | Strumento `open_context_monitor` in sola lettura filtrato per capacità SEP-1865 (nasconde e rifiuta gli strumenti di modifica riservati all'app sui client solo testo), skill `/context` e hook del ciclo di vita. | Riepilogo minimo di 10 chiavi numeriche solo quando invocato |
| **Terminal CLI (`cli.mjs`)** | Dashboard live autonoma e monitoraggio continuo (`--watch`, `--oneline`, `--list`, `--json`) per PowerShell, Windows Terminal, macOS Terminal/iTerm2 e Linux/tmux. | **`0` token** |

---

## Funzionalità principali

- **Telemetria token esatta in tempo reale e parser incrementale a offset di byte:** legge `input_tokens`, `cache_read_tokens`, `output_tokens` e i record `CHECKPOINT` direttamente dal file locale `transcript.jsonl` di Antigravity. I processi persistenti MCP e IDE analizzano solo i nuovi byte aggiunti in coda (`~4.1–6.4 ms` misurati su un log sintetico da 8,6 MB / 14.000 righe).
- **15 lingue con sincronizzazione automatica della locale:** impostazione predefinita `Auto` (si sincronizza con la lingua di Antigravity App o IDE e ripiega sull'**inglese**), accompagnata da un selettore WAI-ARIA navigabile da tastiera (`IT ▾` / `EN ▾`). Formatta i numeri in `K / M / B` a livello internazionale (incluso l'italiano) e in `N / Tr / Tỷ` in vietnamita.
- **Scomposizione a somma esatta e gestione dei `CHECKPOINT`:** mostra una barra di avanzamento multicolore e la legenda a somma esatta (`Messaggi`, `Strumenti MCP`, `Strumenti di sistema`, `Riepilogo Checkpoint`, `Prompt di sistema`, `Skills`, `Agenti personalizzati`, `Memoria / Rules`, `Dall’ultimo agg.`, `Margine compattazione` dell'8%, `Spazio libero`), azzerando i contatori dinamici a ogni `CHECKPOINT`.
- **Centro di controllo live per Subagent e `/swarm`:** legge `.system_generated/swarm/members.json`, `.system_generated/subagents/*.json` e le trascrizioni degli agenti figli — mostrando stati reali (`Attivo`, `In attesa`, `Finito`, `Fermato`), barre di contesto individuali, avanzamento delle attività, totali combinati del team ed esenzione totale dalla protezione di soglia così i worker in background non vengano mai interrotti.
- **Rilevamento universale di modelli e Orchestrator:** normalizza gli identificativi dei modelli (`Gemini 4 Neon (XHigh)`, `GPT-5.4`, `Claude` e modelli futuri) con finestre di contesto calibrate (`512K`, `1M`, `400K`, `200K`), espansione adattiva del limite (`> 1,18×`) e tracciamento dei passaggi di **Orchestrator** (`Planner → Executor`).
- **Suite di diagnostica approfondita:** previsione del ritmo di consumo (`~N turni al compact`), **Passi più pesanti** con indicazione del file o comando responsabile, stato della **Prompt Cache** e avvisi di calo cache, **Uso locale 5h / 7g** (per progetto e modello) e **Ispettore ambiente** (server MCP, budget Rules, Skills, Agenti personalizzati, Cronologia Checkpoint, Crescita per turno, Eventi soglia).
- **Apertura automatica al Turno 1 con ripristino da finestra ridotta a icona:** apre silenziosamente il pannello laterale al Turno 1 di ogni nuova chat principale in Antigravity App (escludendo IDE, CLI, subagent, worker `/swarm` e invocazioni esplicite di `/context`). Se la finestra era ridotta a icona durante il Turno 1, riprova con backoff progressivo fino a 8 tentativi e si ferma definitivamente dopo il primo aggancio, rispettando sempre la chiusura manuale tramite `×`.
- **Pulsante `Copia /compact e continua` e hook `Stop`:** copia esattamente `/compact` (8 caratteri, **senza spazio finale**) così da attivare il chip azzurro nativo `compact` di Antigravity (`Invio` → `Invio` avvia la compattazione `CHECKPOINT` nativa), armando al contempo un hook `Stop` monouso valido 15 minuti per la singola conversazione che riprende il lavoro subito dopo la compattazione.
- **Isolamento per finestra e per conversazione:** ogni finestra chat mantiene un blocco pannello indipendente (`🔒 Questa chat`), preferenze dedicate per conversazione, file di stato isolati `conv/<id>.json` e blocco file tra processi (`withStateLock`). La riapertura manuale tramite `+ → Context Monitor` rileva l'avvio non vincolato (`bindingSource: 'fallback'`) e passa a `Segui l’ultima chat attiva` invece di agganciarsi per errore a un altro progetto.
- **Temi Scuro, Chiaro e Alto Contrasto conformi a WCAG-AA:** si adatta al tema dell'host mantenendo rapporti di contrasto `>= 4,5:1` in modalità Scura, Chiara, Alto Contrasto e Forced-Colors, con branding **Meta Mind** a doppio tema e layout ottimizzato per pannelli laterali stretti (`220–360px`) senza scorrimento orizzontale.

---

## Come funziona Context Monitor

Context Monitor opera interamente in locale sulla tua macchina, con una netta separazione tra analisi in sola lettura e persistenza minima lato host. Per la guida dettagliata in italiano consulta [Guida dettagliata, funzionamento e risoluzione dei problemi](./GUIDE.md); per le specifiche architetturali in inglese vedi [Technical and multilingual guide](../HOW_IT_WORKS.md), [Architecture overview](../ARCHITECTURE.md) e [Data contracts and schemas](../DATA_CONTRACTS.md).

```mermaid
flowchart TB
  subgraph Host["Google Antigravity (App · IDE · CLI)"]
    CHAT["Finestre Chat e Subagent / Swarm"]
    PANEL["Pannello laterale / Sidebar IDE / Terminal CLI"]
  end

  subgraph Brain["File Brain e Workspace locali (Sola lettura)"]
    TR["~/.gemini/antigravity*/brain/<id>/.system_generated/logs/transcript.jsonl"]
    SW["swarm/members.json e subagents/*.json"]
    ENV["Rules (GEMINI.md / AGENTS.md), Skills, Agents, config MCP"]
  end

  subgraph Plugin["Motore Context Monitor (Solo locale · Zero telemetria)"]
    AN["lib/analyzer.mjs\n(Parser incrementale sola lettura + i18n 15 lingue)"]
    MCP["server/mcp-server.bundle.mjs\n(MCP App SEP-1865 · CSP rigida · Allowlist 10 chiavi)"]
    HK["hooks/track-context.mjs\n(SessionStart · PreInvocation · PostInvocation · Stop)"]
    ST["Stato unificato ($PLUGIN_DATA ↔ ~/.gemini/config/context-monitor-state/)\nprefs.json · active.json · guard-history.json · conv/<id>.json"]
  end

  CHAT -- "Eventi ciclo di vita" --> HK
  PANEL <-- "JSON-RPC / Bridge Webview (0 token IA)" --> MCP
  MCP --> AN
  HK --> AN
  AN -- "Sola lettura (confinato con realpathSync)" --> TR & SW & ENV
  HK -- "Scritture atomiche con lock" --> ST
  MCP -- "Solo Preferenze / Guard / Compact-Continue" --> ST
```

### Meccanica operativa passo per passo

1. **Misurazione esatta del contesto (`PLANNER_RESPONSE`):**
   - Antigravity salva ogni turno del modello in una trascrizione JSONL locale sotto `~/.gemini/antigravity/brain/`, `~/.gemini/antigravity-ide/brain/` o `~/.gemini/antigravity-cli/brain/`. Ogni percorso candidato viene verificato sul **file finale risolto** tramite contenimento `realpathSync` in quelle tre directory (symlink e junction esterni vengono rifiutati).
   - L'occupazione attiva della finestra di contesto proviene direttamente dall'ultimo passo `PLANNER_RESPONSE` non nullo:
     `currentContextTokens = input_tokens + cache_read_tokens`
   - `analyzeConversation()` è rigorosamente in sola lettura: gli aggiornamenti dell'interfaccia ogni 2 secondi (8 s in background) eseguono **zero scritture su disco** e **zero chiamate LLM**.

2. **Scomposizione a somma esatta e consapevolezza del ciclo `CHECKPOINT`:**
   - Il sovraccarico statico (`Rules` misurati 1:1 fino al budget di `20K` di Antigravity, `Skills`, `Agenti personalizzati`, `Prompt di sistema` e schemi `MCP`) rimane non scalato.
   - Le categorie dinamiche (`Messaggi`, `Strumenti MCP`, `Strumenti di sistema`, `Riepilogo Checkpoint` e `Dall’ultimo agg.`) vengono scalate in modo proporzionale affinché la somma delle voci attive coincida con `currentContextTokens` all'intero esatto.
   - Quando viene eseguito un `CHECKPOINT` nativo, gli accumulatori dinamici si azzerano e `awaitingPostCheckpoint` trattiene gli avvisi di soglia fino alla prima misurazione positiva del nuovo ciclo, evitando falsi allarmi dovuti ai dati pre-compattazione.

3. **Flusso `Copia /compact e continua` compatibile con il composer di Antigravity:**
   - Il composer di Antigravity attiva la compattazione nativa `CHECKPOINT` soltanto quando `/compact` viene selezionato dal chip a comparsa dei comandi slash (incollare `/compact ` con uno spazio finale oppure `/compact <istruzione>` invia testo semplice senza compattare).
   - Facendo clic su **`Copia /compact e continua`** vengono copiati esattamente gli 8 caratteri **`/compact`** (senza spazio finale) in modo che l'incolla apra subito il popup azzurro `compact` (`Invio` seleziona il chip → `Invio` avvia la compattazione), e contemporaneamente viene invocato lo strumento riservato all'app `app_set_compact_continue` per armare un flag monouso da 15 minuti in `conv/<id>.json`. Al termine di `CHECKPOINT`, quando Antigravity richiama l'hook `Stop`, `hooks/track-context.mjs` consuma atomicamente il flag e restituisce `{"decision": "continue", "reason": "<istruzione di ripresa localizzata>"}`.

4. **Protezione di soglia non bloccante e tutela degli agenti figli:**
   - La modalità predefinita (`auto_compact`) fornisce un promemoria conciso senza bloccare la chat.
   - La modalità opzionale `pause_at_limit` può mettere in pausa **solo** i loop interni degli strumenti (`invocationNum >= 1`), al massimo una volta per ciclo di checkpoint: **non blocca mai** `invocationNum === 0` (i tuoi messaggi) ed esenta **sempre** i subagent e i worker `/swarm` (verificati dai metadati padre-figlio in tutte le directory `brain/` prima ancora di leggere le righe della trascrizione).

5. **Diagnostica approfondita e ispettore ambiente:**
   - Tutti gli 8 pannelli diagnostici si aprono con un clic senza appesantire l'indicatore principale:

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Context Monitor — Diagnostica approfondita espansa e Ispettore ambiente" width="480" />
</p>

---

## Sistema multilingue (15 lingue)

Context Monitor integra **15 pacchetti linguistici senza dipendenze** in `plugin/lib/i18n.mjs`, con sincronizzazione automatica della locale host e ripiego sull'inglese:

<p align="center">
  <img src="../assets/widget-multilingual-showcase.png" alt="Context Monitor — Selettore a 15 lingue e localizzazione dal vivo in inglese, vietnamita e giapponese" width="100%" />
</p>

### Come funziona la sincronizzazione multilingue automatica

1. **Modalità `Auto` predefinita (`language: "auto"`):**
   - Rileva la locale attiva da Antigravity App (`hostContext.locale`) o Antigravity IDE (`vscode.env.language`), normalizza i tag BCP-47 (ad esempio `it-IT` → `it`, `zh-Hant-TW` / `zh-HK` → `zh-TW`, `zh-CN` / `zh-SG` → `zh-CN`, `pt-BR` → `pt`, `es-MX` → `es`) e ripiega sull'**inglese (`EN`)** per qualsiasi locale non mappata.
2. **Cambio manuale istantaneo con 1 clic (menu `IT ▾` / `EN ▾` nell'intestazione):**
   - Menu WAI-ARIA `role="listbox"` utilizzabile da tastiera con `ArrowUp`, `ArrowDown`, `Home`, `End`, `Enter`, `Space` ed `Escape`, con mantenimento del focus tra i re-render (`btn-lang-picker`).
   - Salvato globalmente in `prefs.json` e sincronizzato in modo bidirezionale tra **Antigravity App**, **Antigravity IDE** e **Terminal CLI**.
3. **Localizzazione trasversale e formattazione dei numeri:**
   - Traduce tutte le superfici dallo stesso dizionario: pannello laterale, barra di stato e tooltip Markdown dell'IDE, riga token inline in chat, avvisi di soglia, prompt di ripresa di `/compact e continua`, riepilogo `/context`, **Copia report** e `cli.mjs --lang <codice>`.
   - Formatta i valori compatti usando **`K / M / B`** con punto decimale a livello internazionale (`328.4K`, `1.48M`, `64.1%`) — con separatori nativi `Intl.NumberFormat` (`it-IT`) nei tooltip degli interi esatti — e **`N / Tr / Tỷ`** con virgola decimale in vietnamita (`328,4 N`, `1,48 Tr`, `64,1%`).

| Codice | Nome nativo | Locale (`Intl`) | Unità token | Codice | Nome nativo | Locale (`Intl`) | Unità token |
|---|---|---|---|---|---|---|---|
| `EN` | English *(predefinita)* | `en-US` | `K / M / B` | `PT` | Português (Brasil) | `pt-BR` | `K / M / B` |
| `VI` | Tiếng Việt | `vi-VN` | `N / Tr / Tỷ` | `HI` | हिन्दी | `hi-IN` | `K / M / B` |
| `ID` | Bahasa Indonesia | `id-ID` | `K / M / B` | `TH` | ไทย | `th-TH` | `K / M / B` |
| `DE` | Deutsch | `de-DE` | `K / M / B` | `JA` | 日本語 | `ja-JP` | `K / M / B` |
| `ES` | Español | `es-ES` | `K / M / B` | `ZH-CN` | 简体中文 | `zh-CN` | `K / M / B` |
| `FR` | Français | `fr-FR` | `K / M / B` | `ZH-TW` | 繁體中文 | `zh-TW` | `K / M / B` |
| `IT` | Italiano | `it-IT` | `K / M / B` | `KO` | 한국어 | `ko-KR` | `K / M / B` |
| `PL` | Polski | `pl-PL` | `K / M / B` | | | | |

---

## Limiti della piattaforma e privacy

Context Monitor rispetta rigorosamente i confini documentati dei plugin di Google Antigravity (vedi [Platform boundaries and lessons learned](../PLATFORM_BOUNDARIES.md) e l'[Informativa sulla privacy](../../PRIVACY.md)):

| Funzionalità | Stato | Comportamento tecnico esatto |
|---|---|---|
| Token di contesto esatti in tempo reale, cache hit, output, `/swarm` e subagent | **Supportato** | Letti direttamente dai file locali di Antigravity `transcript.jsonl`, `swarm/members.json` e `subagents/*.json`. |
| Totali token locali mobili su 5 ore e 7 giorni (per progetto e modello) | **Supportato** | Aggregati localmente dalle trascrizioni di sessione memorizzate sul tuo dispositivo. |
| `% Quota settimanale / 5h` ufficiale dell'account Google AI | **Non dichiarata** | È un dato privato di Google; Antigravity non espone un'API pubblica. Context Monitor non interroga mai endpoint host non documentati — verifica le percentuali di quota nell'indicatore nativo **Usage** di Google. |
| Attivazione programmatica di `CHECKPOINT` nativo da pulsante o hook | **Non possibile su App** | Verificato su Antigravity App: né `app.sendMessage('/compact')` né i sidecar avviano la compattazione nativa. Al loro posto, **Copia /compact e continua** copia esattamente `/compact` per una compattazione nativa in 2 pressioni (`Ctrl+V` / `⌘V` → `Invio` → `Invio`) e usa l'hook `Stop` per riprendere subito dopo. |
| Traffico Internet in uscita, telemetria o analytics | **Zero (`0`)** | Nessun endpoint remoto; `_meta.ui.csp` dichiara allowlist vuote (`connectDomains: []`, `resourceDomains: []`, `frameDomains: []`, `baseUriDomains: []`), CSP standalone con hash SHA-256 generato in fase di build e Zod `jitless: true` (`0` violazioni CSP verificate in Chrome). |
| Minimizzazione della privacy visibile al modello (`open_context_monitor`) | **Applicata** | Restituisce all'LLM solo una allowlist numerica rigida di 10 chiavi — escludendo titoli delle chat, prompt grezzi dell'utente, percorsi locali, nomi host, comandi/URL MCP e altre conversazioni. |
| Modifica di `~/.gemini/config/config.json` | **Mai** | Antigravity rileva automaticamente `~/.gemini/config/plugins/context-monitor/`; Context Monitor legge `config.json` solo per verificare se il plugin è disabilitato. |

---

## Installazione e disinstallazione

### Prerequisiti

- **Utenti finali (runtime precompilato zero-`npm`):** Google Antigravity e **Node.js 18+** (`node -v`). Non sono richiesti `npm install` né strumenti di compilazione.
- **Collaboratori che compilano dai sorgenti:** **Node.js 20+** (richiesto da `@modelcontextprotocol/ext-apps@1.7.5`, che dichiara `engines.node >= 20`).

Verifica prima la tua versione di Node.js:

```bash
node -v
```

**Risultato atteso:** stampa `v18.x.x` o superiore (ad esempio `v20.20.2` o `v22.24.0`).

### Opzione 1 — Installazione da repository clonato o archivio estratto (consigliata)

Questa procedura funziona subito da qualsiasi clone Git locale o archivio ZIP/tarball scaricato da GitHub, inclusi percorsi con spazi.

1. Apri un terminale e spostati nella cartella del repository clonato o estratto:
   - **macOS / Linux (Bash):**
     ```bash
     cd "/path/to/context-monitor"
     ```
   - **Windows (PowerShell):**
     ```powershell
     Set-Location "C:\path\to\context-monitor"
     ```
2. *(Facoltativo)* Visualizza in anteprima tutte le verifiche di installazione senza modificare alcun file:
   ```bash
   node "./install.mjs" --dry-run
   ```
3. Avvia il programma di installazione zero-`npm`:
   - **macOS / Linux (Bash):**
     ```bash
     node "./install.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node ".\install.mjs"
     ```

**Risultato atteso:** il programma di installazione convalida preliminarmente le directory di destinazione e il file `extensions.json` dell'IDE, prepara e verifica il bundle (file obbligatori non vuoti, sintassi JS, contratto MCP stdio live `initialize` + `tools/list` per client solo testo con `1` strumento e client MCP Apps UI con `5` strumenti, più parità `resources/read` con il file `server/ui.html` in staging) prima di sostituire `~/.gemini/config/plugins/context-monitor/`, installa l'estensione nativa per **Antigravity IDE** se rilevata (con rollback automatico di App, IDE e registro in caso di errore di registrazione IDE) e stampa `[install] SUCCESS! Context Monitor is ready.` con codice di uscita `0`.

**Flag facoltativi per `install.mjs`:**
- `--dry-run`: verifica la proprietà della destinazione e `extensions.json` dell'IDE senza scrivere file.
- `--skip-refresh`: salta la notifica locale di loopback `RefreshMcpServers`.
- `--skip-ide`: installa solo il plugin per Antigravity App/CLI.
- `--target <path>`: installa in una cartella vuota o in una directory esistente di Context Monitor.
- `--ide-ext-dir <path>`: installa l'estensione IDE in una directory estensioni specifica.

### Opzione 2 — Installazione diretta da GitHub (clone e installazione in un solo passaggio)

Clona il repository ufficiale in una cartella temporanea, esegue l'installer zero-`npm` e ripulisce automaticamente:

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

### Opzione 3 — Installazione con Antigravity CLI (`agy plugin`) o copia manuale

Secondo la [guida ufficiale Google Antigravity Build Plugins](https://antigravity.google/docs/build-plugins/), esegui dalla radice del repository:

```bash
# Convalida rigorosamente rispetto allo schema plugin di Google Antigravity
agy plugin validate --strict ./plugin

# Installa il bundle plugin tramite la CLI ufficiale di Antigravity
agy plugin install ./plugin

# Verifica l'installazione
agy plugin list
```

> **Nota importante:** il superamento del validatore locale rigoroso (`agy plugin validate --strict ./plugin`) verifica esclusivamente la conformità locale del manifest e dello schema del pacchetto; **non implica l'approvazione sul Google Antigravity Marketplace** né alcuna affiliazione o avallo ufficiale da parte di Google LLC.

In alternativa, copia manualmente `plugin/` in:
- **Globale (tutti i workspace):** `~/.gemini/config/plugins/context-monitor/`
- **Ambito workspace (singolo progetto):** `.agents/plugins/context-monitor/`

*(Le installazioni dirette via `agy plugin` o copia manuale avviano `"command": "node"` da `plugin/mcp_config.json`, richiedendo Node.js 18+ nel `PATH`. Gli hook del ciclo di vita includono automaticamente i launcher `bin/run-node.cmd` e `bin/run-node.sh`.)*

### Opzione 4 — Installazione autonoma `.vsix` per Antigravity IDE

1. In Antigravity IDE, apri **Extensions → `...` → Install from VSIX...**.
2. Seleziona `ide-extension/dist/context-monitor-ide.vsix`.
3. Esegui **Developer: Reload Window** (`Ctrl+Shift+P` su Windows/Linux oppure `Cmd+Shift+P` su macOS).

### Aprire Context Monitor dopo l'installazione

- Digita **`/context`** in qualsiasi chat di Antigravity (oppure fai clic su **`+` → Context Monitor** nel pannello laterale), oppure seleziona l'icona **Context Monitor** o l'indicatore nella barra di stato di Antigravity IDE.
- Le preferenze salvate risiedono nella directory di stato di proprietà del plugin (`~/.gemini/antigravity/plugin_data/context-monitor/` per le installazioni Marketplace/`agy`, oppure `~/.gemini/config/context-monitor-state/` per GitHub App, IDE e Terminal CLI), con sincronizzazione bidirezionale di `prefs.json` tra entrambe le posizioni.

### Disinstallazione e rimozione facoltativa dei dati

La disinstallazione predefinita rimuove il codice del plugin mantenendo intatte le tue preferenze e i dati di sessione — inclusi i dati legacy `.state/` delle versioni precedenti — così da non perdere le impostazioni in caso di reinstallazione o utilizzo su un'altra superficie (App o IDE).

#### Ordine di risoluzione dello stato e comportamento dei flag

Context Monitor risolve la propria directory di stato attiva secondo il seguente ordine di precedenza:

1. `CONTEXT_MONITOR_STATE_DIR` (se configurata esplicitamente), altrimenti
2. Variabile host `PLUGIN_DATA` o `ANTIGRAVITY_PLUGIN_DATA` (tipicamente `~/.gemini/antigravity/plugin_data/context-monitor/` per le installazioni Marketplace / `agy plugin`), altrimenti
3. `~/.gemini/config/context-monitor-state/` (condivisa tra GitHub App, Antigravity IDE e Terminal CLI).

| Flag o modalità | Comportamento esatto verificato |
|---|---|
| **Disinstallazione predefinita** *(senza `--remove-data`)* | Rimuove il plugin App installato e l'estensione predefinita di Antigravity IDE eventualmente rilevata, **preservando** le directory di stato esterne. Se la cartella del plugin contiene ancora file legacy `.state/` (`prefs.json`, `sessions.json`, `active.json`, `guard-history.json` o `conv/*.json`), lo script li copia nella directory di stato risolta (oppure in una cartella affiancata `<target>.state-preserved` per destinazioni personalizzate prive di override dedicato) e verifica l'hash SHA-256 di ogni file prima di eliminare la cartella del plugin. In caso di conflitto con un file diverso già presente a destinazione, errore di copia/backup o blocco file, la disinstallazione termina con codice diverso da `0`, mantiene intatti `.state/` e i file originali e indica cosa resta da completare. |
| **`--dry-run`** | Esegue esattamente gli stessi controlli di proprietà, ambito delle destinazioni personalizzate, stato risolto e conflitti `.state/` legacy di una disinstallazione reale, stampando le azioni previste (e l'eventuale copia mirror del profilo ancora presente) senza modificare alcun file. |
| **`--remove-data`** | Elimina **unicamente la singola directory di stato di proprietà del plugin risolta** per l'installazione interessata (secondo l'ordine di precedenza in 3 passaggi sopra indicato), più l'eventuale sottocartella `.state/` legacy interna alla directory del plugin rimossa. **Nota sulle copie mirror host/condivise:** se in precedenza hai utilizzato sia Marketplace/`agy` (`~/.gemini/antigravity/plugin_data/context-monitor/`) sia GitHub App/IDE/CLI (`~/.gemini/config/context-monitor-state/`), eseguire `--remove-data` in una shell standard elimina `~/.gemini/config/context-monitor-state/` lasciando intatta `~/.gemini/antigravity/plugin_data/context-monitor/` (e viceversa quando `PLUGIN_DATA` o `ANTIGRAVITY_PLUGIN_DATA` è impostata). Il comando stampa sempre l'eventuale percorso mirror rimasto intatto così puoi eliminarlo esplicitamente se desideri rimuovere entrambe le copie. |
| **`--keep-prefs`** | Copia il file `prefs.json` leggibile più recente nell'ambito dell'installazione selezionata in `~/.gemini/config/context-monitor-prefs.backup.json` (o accanto all'override/target personalizzato per le installazioni custom), verifica sia la validità JSON sia la rilettura byte per byte tramite SHA-256 e interrompe l'operazione con codice diverso da `0` senza eliminare nulla se il backup fallisce. |
| **Destinazioni personalizzate** (`--target <path>`, `--ide-ext-dir <path>` o copia custom autonoma) | Agiscono **esclusivamente** sulla propria installazione (usare `--ide-ext-dir` senza `--target` lascia intatto il plugin App predefinito). Passare `--remove-data` su una destinazione personalizzata viene **rifiutato** (uscita non-zero prima di rimuovere l'installazione o toccare i dati) a meno che `CONTEXT_MONITOR_STATE_DIR` non punti a una directory dedicata il cui **percorso reale risolto** non si sovrapponga allo stato condiviso del profilo attivo (`~/.gemini/config/context-monitor-state/`), alla cartella plugin-data dell'host (`~/.gemini/antigravity/plugin_data/context-monitor/`, `PLUGIN_DATA`, `ANTIGRAVITY_PLUGIN_DATA`), a directory di base protette, symlink o file estranei. |

#### Installazione da GitHub o checkout locale (`node install.mjs`)

`install.mjs` copia uno script `uninstall.mjs` autonomo in `~/.gemini/config/plugins/context-monitor/`, permettendoti di disinstallare anche dopo aver eliminato la cartella dei sorgenti.

1. *(Facoltativo)* Visualizza in anteprima tutte le azioni pianificate, la conservazione di `.state/` legacy e i controlli di ambito senza modificare file:
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --dry-run
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --dry-run
     ```
2. Esegui la disinstallazione predefinita (rimuove il plugin App e l'estensione IDE rilevata; conserva lo stato esterno e migra eventuali dati `.state/` legacy con verifica SHA-256):
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"
     ```
3. *(Facoltativo)* Rimuovi anche la singola directory di stato risolta di proprietà del plugin durante la disinstallazione (aggiungi `--keep-prefs` per salvare e verificare via SHA-256 `prefs.json` prima dell'eliminazione):
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --remove-data --keep-prefs
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --remove-data --keep-prefs
     ```
   - Se hai usato anche Marketplace/`agy plugin` e desideri rimuovere l'altra copia di stato dell'host, elimina soltanto `~/.gemini/antigravity/plugin_data/context-monitor/` (non eliminare mai la cartella superiore `plugin_data/`).

**Risultato atteso:** nella disinstallazione predefinita, il comando rimuove `~/.gemini/config/plugins/context-monitor/` (e la voce rilevata dell'estensione IDE), conserva o migra lo stato locale con verifica SHA-256 ed esce con codice `0`. Se un file è bloccato o emerge un conflitto su `.state/` legacy, esce con codice diverso da `0`, conserva i manifest di proprietà o i dati originali e stampa i percorsi residui per consentirti di risolvere e riprovare.

#### Installazione via Google Antigravity Marketplace o `agy plugin`

1. Rimuovi il plugin da **Customizations > Installed** oppure esegui:
   ```bash
   agy plugin uninstall context-monitor
   ```
2. *(Facoltativo)* Per rimuovere le copie di stato di proprietà di Context Monitor, elimina soltanto queste cartelle specifiche del plugin (non eliminare mai la cartella superiore `plugin_data/`):
   - `~/.gemini/antigravity/plugin_data/context-monitor/`
   - `~/.gemini/config/context-monitor-state/`

#### Installazione autonoma `.vsix` di Antigravity IDE

1. Disinstalla **Context Monitor — Meta Mind** dalla vista Extensions dell'IDE e ricarica la finestra.
2. *(Facoltativo)* Per rimuovere lo stato locale condiviso da IDE e CLI, elimina `~/.gemini/config/context-monitor-state/` (e `~/.gemini/antigravity/plugin_data/context-monitor/` se hai utilizzato anche Marketplace/`agy`).

---

## Modalità Terminal CLI

Monitora il consumo di contesto direttamente in **PowerShell, Windows Terminal, macOS Terminal/iTerm2 o Linux/tmux** con **0 token IA aggiuntivi**:

- **macOS / Linux (Bash):**
  ```bash
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --watch --lang it
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang it
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --list --lang it
  ```
- **Windows (PowerShell):**
  ```powershell
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --watch --lang it
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang it
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --list --lang it
  ```

| Flag | Descrizione |
|---|---|
| `--watch`, `-w` | Aggiorna continuamente la dashboard live sul posto |
| `--interval <1..60>` | Intervallo di aggiornamento in secondi per `--watch` (predefinito: `2`) |
| `--oneline` | Riepilogo compatto su una riga per prompt di shell o barre di stato `tmux` |
| `--list` | Elenca le conversazioni recenti dell'utente tra i workspace (esclude i worker figli) |
| `--conv <id>` | Seleziona uno specifico UUID di conversazione |
| `--lang <codice>` | Forza la lingua di output (`it`, `en`, `vi`, `pl`, `de`, `fr`, `es`, `ja`, `zh-CN`, ecc.) |
| `--json` | Emette uno snapshot JSON sanificato (segreti oscurati, metadati MCP limitati all'origine) |
| `--no-color` | Disattiva i colori ANSI per pipe o salvataggio su log |

---

## Prestazioni misurate

*(Misurate su Windows 11 x64, Node.js v26.5.0, trascrizione JSONL sintetica da 8,60 MB / 14.000 righe):*
- **Hit cache a caldo (file invariato, processo MCP/IDE persistente):** `~3.5–4.7 ms` (`parseTranscriptCached` evita l'I/O su disco tramite chiave `(mtimeMs, size, ino)`).
- **Aggiunta incrementale di 1 riga (processo MCP/IDE persistente):** `~4.1–6.4 ms` (legge solo i byte aggiunti dall'ultimo offset di fine riga confermato anziché rileggere 8,60 MB).
- **Analisi completa a freddo (8,60 MB / 14.000 righe):** `~35–53 ms`.
- **Hook del ciclo di vita a freddo (`node hooks/track-context.mjs` su 8,60 MB):** mediana `~150 ms` (`140–162 ms` su 5 avvii a freddo, incluso avvio di Node.js e lettura completa).

---

## Contribuire e compilare dai sorgenti

**Prerequisiti per i collaboratori:** **Node.js 20+** (`@modelcontextprotocol/ext-apps@1.7.5` dichiara `engines.node >= 20`) e `npm`.

Tutti gli artefatti di runtime (`plugin/server/ui.html`, `plugin/server/mcp-server.bundle.mjs`, `ide-extension/dist/extension.cjs`, `ide-extension/dist/ui.html`, `ide-extension/dist/context-monitor-ide.vsix`) e `THIRD_PARTY_NOTICES.md` sono precompilati così che gli utenti finali non debbano mai eseguire `npm install`.

La CI su GitHub Actions applica due livelli di verifica:
- **Verifica smoke del runtime precompilato zero-`npm`:** `windows-latest`, `macos-latest` e `ubuntu-latest` su **Node 18, 20 e 22**.
- **Compilazione dai sorgenti, audit, parità byte-per-byte e suite completa di regressione:** `windows-latest`, `macos-latest` e `ubuntu-latest` su **Node 20 e 22**.

Dalla radice del repository:

```bash
# 1. Installa le dipendenze bloccate e ricompila tutti i bundle di runtime + note (Node 20+)
cd plugin
npm ci
npm audit --omit=dev --package-lock-only
npm run build
cd ..

# 2. Esegui la suite completa di test automatici di regressione
node tests/verify-all.mjs

# 3. Esegui il validatore locale Node di schema e parità
node scripts/validate-plugin-fallback.mjs

# 4. Esegui il validatore rigoroso della CLI ufficiale Google Antigravity (se agy è installato)
agy plugin validate --strict plugin

# 5. Confronta le differenze ed esegui il deploy sicuro sull'installazione locale di Antigravity App e IDE
node scripts/diff-with-live.mjs --check
node scripts/deploy-to-antigravity.mjs --dry-run
node scripts/deploy-to-antigravity.mjs
```

---

## Documentazione

### Italiano
- **Panoramica e avvio rapido (questo documento)**
- [Guida dettagliata, funzionamento interno e risoluzione dei problemi](./GUIDE.md)

### Documentazione tecnica di riferimento (English & Tiếng Việt)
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

## Autore, licenza e note legali

- **Manutentore e autore:** David Pham — **Meta Mind** (<https://metamind.vip> · <contact@metamind.vip> · Telegram <https://t.me/metamindvip>)
- **Licenza software:** [PolyForm Noncommercial License 1.0.0](../../LICENSE) (`SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0`). Si tratta di una licenza source-available non commerciale, **non** di una licenza open-source approvata dall'OSI.

| Caso d'uso | Consentito? |
|---|---|
| Uso personale, studio, ricerca, hobby e progetti no-profit | **Sì — Gratuito** |
| Ispezione del codice sorgente, segnalazione bug e invio di pull request | **Sì** *(vedi [Linee guida per i contributi](../../CONTRIBUTING.md))* |
| Uso non commerciale, modifica e ridistribuzione mantenendo intatti `LICENSE`, `NOTICE`, `TRADEMARK.md` e `THIRD_PARTY_NOTICES.md` | **Sì** *(nei limiti della [PolyForm Noncommercial License 1.0.0](../../LICENSE))* |
| Uso commerciale, rivendita, corsi/pacchetti a pagamento, SaaS o distribuzione a scopo di lucro | **No** — richiede una licenza commerciale scritta (<contact@metamind.vip>) |
| Uso del nome o del logo **Meta Mind** su fork o distribuzioni non ufficiali | **No** *(vedi [Linee guida sui marchi](../../TRADEMARK.md))* |

- [Avviso di copyright e attribuzione](../../NOTICE)
- [Avvisi su componenti open-source di terze parti](../../THIRD_PARTY_NOTICES.md)
- [Informativa sulla privacy (solo locale e confini plugin–host)](../../PRIVACY.md)
- [Politica di sicurezza](../../SECURITY.md)
- [Linee guida sui marchi](../../TRADEMARK.md)
- [Linee guida per i contributi](../../CONTRIBUTING.md)
- [Codice di condotta](../../CODE_OF_CONDUCT.md)
- [Guida al supporto](../../SUPPORT.md)
- **Esclusione di responsabilità:** progetto indipendente della community realizzato da **Meta Mind**; non è affiliato, approvato né sponsorizzato da Google LLC. Google e Google Antigravity sono marchi di Google LLC.
