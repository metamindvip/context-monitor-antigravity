# Guida dettagliata, funzionamento interno e risoluzione dei problemi — Context Monitor (`v3.6.0`)

[← Panoramica e avvio rapido](./README.md) | [English Technical Guide](../HOW_IT_WORKS.md) | [Tiếng Việt](../vi/HUONG_DAN_CHI_TIET.md)

Questa guida spiega in modo chiaro e **tecnicamente accurato** come **Context Monitor** calcola i token all'interno di Google Antigravity, cosa mostra ciascuna delle quattro aree dell'interfaccia, come funziona la sincronizzazione automatica in 15 lingue e come risolvere i problemi più comuni.

---

## 1. Come Context Monitor legge e calcola esattamente i token

Context Monitor **non intercetta il traffico di rete**, **non modifica le chiamate API** e **non invoca modelli IA in background**. Opera come un **osservatore locale in sola lettura** sui file di trascrizione strutturati (`transcript.jsonl`) già scritti su disco da Google Antigravity:

1. **Rilevamento e confinamento rigoroso (`realpathSync` su 3 directory `brain/`):**
   - Il motore (`plugin/lib/analyzer.mjs`) accede esclusivamente alle tre directory di log ufficiali di Google Antigravity:
     - `~/.gemini/antigravity/brain/` (Antigravity App)
     - `~/.gemini/antigravity-ide/brain/` (Antigravity IDE)
     - `~/.gemini/antigravity-cli/brain/` (Antigravity CLI)
   - Privilegia sempre il file compatto `transcript.jsonl` rispetto a `transcript_full.jsonl` (2–3× più leggero).
   - Ogni percorso candidato viene verificato sul **file finale risolto** tramite `fs.realpathSync()` con controllo della distinzione tra maiuscole e minuscole del filesystem reale; qualsiasi collegamento simbolico (symlink) o junction di Windows che punti fuori da queste tre radici viene rifiutato.

2. **Parser incrementale a offset di byte (`parseTranscriptCached`):**
   - Anche quando una conversazione raggiunge migliaia di righe (ad esempio 8,6 MB / 14.000 righe), il widget non rilegge l'intero file ogni 2 secondi.
   - Ogni trascrizione è memorizzata in cache tramite `(mtimeMs, size, ino)` più le impronte `committedTailBuf` e `midBuf`. Quando Antigravity accoda nuovi turni, il parser si posiziona direttamente sull'ultimo offset di fine riga confermato e decodifica **solo i nuovi byte aggiunti** (`~4,1–6,4 ms`). Se un file viene troncato o riscritto sul posto, la cache rileva la discrepanza ed esegue una lettura completa pulita.

3. **Formula esatta dell'occupazione del contesto (`PLANNER_RESPONSE`):**
   - Individua il passo `PLANNER_RESPONSE` valido più recente con contesto positivo (`input_tokens + cache_read_tokens > 0`), ignorando eventuali passi transitori o in errore a 0 token così che l'indicatore non lampeggi mai verso lo zero:
     - **Contesto attualmente occupato:** `currentContextTokens = input_tokens + cache_read_tokens`
     - **Percentuale di Cache Hit:** `(cache_read_tokens / currentContextTokens) × 100%`
     - **Percentuale utilizzata:** `(currentContextTokens / limite effettivo) × 100%`
   - La funzione `analyzeConversation()` è rigorosamente in sola lettura: i polling periodici dell'interfaccia non scrivono sul disco e consumano **`0` token IA**.

4. **Scomposizione a somma esatta, `CHECKPOINT` e normalizzazione dei modelli:**
   - Il sovraccarico statico dell'ambiente (`Memoria / Rules` da `GEMINI.md`, `AGENTS.md` e `.agents/rules/` misurato 1:1 fino al budget di `20K` di Antigravity, più `Skills`, `Agenti personalizzati`, `Prompt di sistema` e schemi `MCP`) resta non scalato.
   - Le categorie dinamiche (`Messaggi`, `Strumenti MCP`, `Strumenti di sistema`, `Riepilogo Checkpoint` e `Dall’ultimo agg.`) vengono scalate in modo fluido affinché la somma delle righe attive coincida all'intero esatto con `currentContextTokens`. Quando si usa il limite nativo del modello (`targetLimit === null`), viene visualizzato un **Margine compattazione** dell'8% limitato allo spazio residuo così che la barra impilata non superi mai il `100%`.
   - Quando Antigravity registra un evento `CHECKPOINT` nativo (o un calo dedotto `> 35%` sopra `60K`, che non riattiva però il blocco pausa), i contatori dinamici si azzerano e il contatore di ciclo avanza. Finché non arriva la prima misurazione positiva del modello nel nuovo ciclo, lo stato `awaitingPostCheckpoint` blocca gli avvisi di soglia per evitare falsi allarmi dovuti al picco precedente alla compattazione.
   - Il formattatore universale dei modelli normalizza gli ID presenti e futuri (con finestre calibrate come `512K` per la famiglia Gemini 4, `1M` per altri Gemini e GPT-4.1, `400K` per GPT-5, `200K` per Claude / serie `o`), applicando un'espansione adattiva solo oltre `> 1,18×` il tetto nominale per evitare falsi raddoppi da lievi sforamenti pre-compattazione.

---

## 2. Guida alle 4 aree dell'interfaccia del widget

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Interfaccia completa di Context Monitor nei temi Scuro e Chiaro" width="100%" />
</p>

### Area 1 — Ambiente e uso locale (`Ambiente`)

- **Logo Meta Mind e badge di isolamento:** l'etichetta **`🔒 Questa chat`** conferma che il pannello laterale è agganciato esclusivamente a questa finestra chat e non verrà sostituito dall'attività di altri progetti.
- **Selettore lingua (`IT ▾` / `EN ▾`):** clicca o naviga con i tasti freccia per passare da `Auto (Sincronizza Antigravity)` a una qualsiasi delle 15 lingue.
- **Scheda `⚡ Orchestrator`:** compare automaticamente quando Antigravity attiva la modalità di coordinamento multi-modello (`Auto Planner ↔ Executor`), mostrando i passaggi effettuati e il limite di contesto condiviso.
- **Scheda `Uso locale (tutti i progetti)` (`7g` e `5h`):** somma i token reali (`Nuovo Input + Output`) da tutte le sessioni locali sul computer, con il pannello `Dettaglio per progetto e modello`. *(Nota di trasparenza: si tratta di totali calcolati localmente dai log delle sessioni, **non** della percentuale di quota ufficiale dell'account Google AI — per la quota account controlla sempre il pulsante **Usage** nativo in chat.)*
- **2 interruttori rapidi:**
  - **`Riga token in chat`:** inserisce nella chat una riga di avanzamento compatta (consuma **`0` token IA**, configurabile per la singola sessione).
  - **`Apri su nuova chat`:** apre automaticamente il pannello laterale al Turno 1 di ogni nuova chat principale su Antigravity App (impostazione globale valida per tutti i progetti).

### Area 2 — Centro Subagent e `/swarm` (`🤖 Subagent (questa chat)`)

- Appare automaticamente quando la conversazione attiva avvia uno o più subagent o una sessione `/swarm`.
- Legge direttamente i file autorevoli della conversazione: `.system_generated/swarm/members.json`, `.system_generated/subagents/*.json` e le trascrizioni degli agenti figli tramite cache LRU-64.
- Mostra lo stato reale di ogni agente (`Attivo`, `In attesa`, `Finito`, `Fermato`), il ruolo, l'ultima azione, il modello, il numero di turni, la durata, la barra di occupazione del contesto di ciascun figlio e i totali combinati (`Figli` e `Team`).
- **Protezione assoluta per gli agenti figli:** `classifyConversationRole()` controlla i metadati padre-figlio in tutte le directory `brain/` prima ancora di ispezionare `USER_INPUT`, garantendo che i subagent e i worker `/swarm` siano sempre esentati dai blocchi di soglia dell'utente e non inquinino il selettore delle conversazioni.

### Area 3 — Contesto della sessione attuale (`Contesto di questa sessione`)

- **Barra proporzionale multicolore e previsione del ritmo (`+X/turno · ~N turni al compact`):** stima la velocità di crescita filtrata tramite mediana sugli ultimi passi del ciclo corrente e calcola quanti turni restano prima della soglia configurata o della compattazione del modello.
- **Soglia e azione (`Soglia limite` e `Alla soglia`):**
  - Puoi impostare un limite specifico per questa singola chat oppure fare clic su **`Salva come predefinito`** per applicarlo a tutte le chat future.
  - La modalità predefinita è **`Suggerisci sintesi & /compact (no auto-compact)`**: invita il modello a restare sintetico senza mai bloccare la conversazione.
  - La modalità opzionale **`Pausa automatica alla soglia`** mette in pausa solo il loop interno degli strumenti (`invocationNum >= 1`), una sola volta per ciclo di checkpoint — **non blocca mai** i messaggi inviati da te (`invocationNum === 0`). Se necessario puoi riarmare il controllo per il ciclo corrente con **`Riattiva blocco soglia per questa chat`**.
  - La modalità **`Solo avviso (nessuna pausa)`** mostra solo un avviso rosso al superamento della soglia senza intervenire.
- **3 schede KPI:** **`Nuovo input`** (token nuovi non presenti in cache nell'ultimo turno), **`Cache letta`** (token letti dalla prompt cache, percentuale di hit dell'ultimo turno e `Media` di sessione, più avviso in caso di calo improvviso di cache) e **`Output (chat)`** (totale cumulativo di sessione e valore dell'`ultimo` turno).
- **Pulsanti `Copia /compact e continua` e `Compact /ferma`:**
  - Facendo clic su **`Copia /compact e continua`** il widget copia negli appunti esattamente gli 8 caratteri `/compact` (senza spazio finale) e arma un flag monouso di 15 minuti per questa conversazione. Incolla il comando nella chat (`Ctrl+V` su Windows/Linux oppure `⌘V` su macOS) → premi `Invio` per selezionare il chip azzurro `compact` → premi di nuovo `Invio` per avviare la compattazione nativa. Al termine del `CHECKPOINT`, l'hook `Stop` consuma il flag e chiede automaticamente all'IA di proseguire il lavoro interrotto.
  - Facendo clic su **`Compact /ferma`** viene copiato `/compact` disattivando la ripresa automatica, così dopo la compattazione la chat attenderà un tuo nuovo messaggio.

### Area 4 — 8 pannelli di diagnostica approfondita

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Tutti gli 8 pannelli di diagnostica approfondita di Context Monitor" width="460" />
</p>

1. **`Passi più pesanti`:** i 5 passi che hanno incrementato maggiormente il contesto dall'ultima compattazione, con indicazione del file letto/modificato o del comando eseguito.
2. **`Strumenti MCP`:** elenco dei server MCP attivi con modalità di caricamento (`precaricato` oppure `su richiesta`).
3. **`Memoria / Rules`:** ciascun file di regole (`GEMINI.md`, `AGENTS.md`, `.agents/rules/`) con occupazione in token rispetto al budget di `20K` (e indicazione `troncato` se il budget viene superato).
4. **`Skills rilevati`:** elenco delle skill di cui sono stati caricati i metadati.
5. **`Agenti personalizzati`:** elenco degli agenti personalizzati configurati nel workspace.
6. **`Cronologia Checkpoint`:** storico delle compattazioni reali (`prima → dopo` e dimensione stimata del riepilogo).
7. **`Crescita per turno`:** andamento del contesto nei turni recenti del modello, con dettagli su input nuovo, cache, output e strumenti richiamati.
8. **`Eventi soglia (questa chat)`:** cronologia isolata degli avvisi e delle pause di soglia verificatisi esclusivamente in questa conversazione.

---

## 3. Sistema multilingue con sincronizzazione automatica (15 lingue)

L'intero sistema di localizzazione risiede in un unico modulo ESM senza dipendenze (`plugin/lib/i18n.mjs`), condiviso in modo identico da **Pannello laterale di Antigravity App**, **Barra di stato e Sidebar di Antigravity IDE**, **Riga token in chat**, **Avvisi di soglia**, **Istruzione di ripresa di `/compact e continua`**, **Riepilogo `/context`**, **Copia report** e **Terminal CLI (`--lang`)**.

### Ordine di priorità nella scelta della lingua

1. **Flag esplicito da riga di comando (`cli.mjs --lang it`):** ha precedenza assoluta in modalità Terminal CLI.
2. **Preferenza manuale dell'utente:** la lingua scelta dal selettore nell'intestazione (`IT ▾` / `EN ▾`), salvata in `prefs.json` (`defaults.language`) e sincronizzata in modo bidirezionale tra App, IDE e CLI.
3. **Modalità `Auto` (`language: "auto"`):** legge automaticamente `hostContext.locale` (Antigravity App) o `vscode.env.language` (Antigravity IDE), rimuove eventuali suffissi di codifica/modificatori e normalizza i tag BCP-47 (ad esempio `it-IT` → `it`, `pl-PL` → `pl`, `zh-Hant-TW` / `zh-HK` / `zh-MO` → `zh-TW`, altri `zh*` → `zh-CN`).
4. **Ripiego predefinito:** **Inglese (`EN`)** se la locale rilevata non rientra tra le 15 lingue supportate.

### Formattazione di numeri e unità

- **Italiano e altre 13 lingue internazionali:** usano unità compatte `K / M / B` con punto decimale (`328.4K`, `1.48M`, `64.1%`) per la massima leggibilità in spazi stretti, mentre i tooltip dei valori interi esatti utilizzano il formato locale nativo tramite `Intl.NumberFormat` (`it-IT`).
- **Vietnamita (`vi`):** usa separatore decimale a virgola e abbreviazioni locali (`N / Tr / Tỷ`, ad esempio `328,4 N`, `1,48 Tr`, `64,1%`).

---

## 4. Risoluzione dei problemi comuni (Troubleshooting)

### 1. Dopo un aggiornamento il pannello laterale mostra ancora la vecchia versione

Antigravity mantiene in cache l'HTML della scheda del pannello laterale finché la scheda rimane aperta.

- **Soluzione:** chiudi la scheda **Context Monitor** facendo clic su **`×`**, poi riaprila digitando `/context` in chat (oppure facendo clic su **`+` → Context Monitor**) per caricare il file `server/ui.html` aggiornato.

### 2. macOS: il server MCP o gli hook segnalano `node: command not found`

Le applicazioni desktop su macOS avviate da Finder, Dock o Spotlight ereditano un `PATH` minimale (`/usr/bin:/bin:/usr/sbin:/sbin`) che non include i percorsi di Homebrew, `nvm`, `fnm`, `volta`, `mise` o `asdf`.

- **Soluzione:** installa sempre tramite `node "./install.mjs"` anziché copiare i file manualmente. Lo script genera il launcher `bin/run-node.sh` e associa in modo affidabile il percorso di Node.js 18+ all'installazione.

### 3. Antigravity IDE: barra di stato o icona nella barra laterale non visibili dopo l'installazione

- **Soluzione 1:** ricarica la finestra di Antigravity IDE aprendo la Command Palette (`Ctrl+Shift+P` su Windows/Linux oppure `Cmd+Shift+P` su macOS) ed eseguendo **Developer: Reload Window**.
- **Soluzione 2:** verifica che la barra di stato sia abilitata in **View → Appearance → Status Bar**.
- **Soluzione 3 (installazione manuale `.vsix`):** apri **Extensions → `...` → Install from VSIX...**, seleziona `ide-extension/dist/context-monitor-ide.vsix` e ricarica la finestra.

### 4. La riapertura del pannello tramite `+ → Context Monitor` mostra un'altra chat

Quando apri il pannello dal pulsante `+`, Antigravity non passa alcun `conversationId` allo strumento. Dalla versione `v3.5.0`, Context Monitor riconosce questo avvio non vincolato (`bindingSource: 'fallback'`): invece di bloccarsi silenziosamente su un altro progetto, passa a **`↻ Segui l’ultima chat attiva (tutti i progetti)`** e carica l'elenco delle conversazioni recenti.

- **Soluzione:** seleziona la chat corrente dal menu a discesa in alto per bloccarla (`🔒 Questa chat`), oppure esegui `/context` direttamente nella chat desiderata per un aggancio immediato.

### 5. Una nuova chat non apre automaticamente il pannello quando Antigravity è ridotto a icona

Antigravity ignora le richieste di apertura del pannello laterale mentre la finestra principale è ridotta a icona nella barra delle applicazioni o nel Dock.

- **Soluzione:** Context Monitor integra un meccanismo di ripristino automatico basato su `panelConnectedAt`: riprova silenziosamente con intervalli progressivi (`30s → 60s → 2m → 4m → 8m`, fino a 6 tentativi intra-turno / 8 tentativi complessivi). Appena il pannello si aggancia una volta, i tentativi si arrestano definitivamente così da rispettare una eventuale chiusura manuale tramite `×`. Se una chat breve si conclude prima del ripristino o dopo gli 8 tentativi, digita `/context` o usa `+ → Context Monitor`.

### 6. Verifica diagnostica rapida da riga di comando prima di segnalare un problema

Esegui questi comandi e allega l'output quando apri una GitHub Issue (oppure scrivi a **<contact@metamind.vip>** o su Telegram **<https://t.me/metamindvip>**):

- **macOS / Linux (Bash):**
  ```bash
  node -v
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang it
  ```
- **Windows (PowerShell):**
  ```powershell
  node -v
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang it
  ```

### 7. Disinstallazione sicura e rimozione facoltativa dei dati

- **Disinstallazione predefinita:** `node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"` (Bash) o `node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"` (PowerShell) rimuove il plugin App e l'estensione IDE rilevata **preservando** lo stato esterno e migrando con verifica SHA-256 gli eventuali file `.state/` legacy nella directory di stato risolta (in caso di conflitto di file, blocco o errore di copia, interrompe con codice non-zero mantenendo intatti i dati originali).
- **Anteprima (`--dry-run`):** esegue gli stessi identici controlli di proprietà, ambito delle destinazioni personalizzate e conflitti `.state/` legacy senza modificare alcun file.
- **Rimozione della directory di stato risolta (`--remove-data`):** elimina **solo la singola directory di stato di proprietà del plugin risolta** secondo la precedenza `CONTEXT_MONITOR_STATE_DIR` → `PLUGIN_DATA` / `ANTIGRAVITY_PLUGIN_DATA` → `~/.gemini/config/context-monitor-state/` (più l'eventuale `.state/` legacy nella cartella plugin rimossa). Se esistono copie mirror separate tra Marketplace/`agy` e GitHub App/IDE/CLI, l'altra copia viene lasciata intatta e il percorso viene stampato a schermo per un'eventuale eliminazione manuale. Aggiungi `--keep-prefs` per salvare e verificare via SHA-256 `prefs.json` prima della cancellazione.
- **Destinazioni personalizzate (`--target` / `--ide-ext-dir`):** agiscono solo su quella specifica installazione e rifiutano `--remove-data` a meno che `CONTEXT_MONITOR_STATE_DIR` non indichi una directory dedicata il cui percorso reale risolto non si sovrapponga allo stato condiviso o alla cartella plugin-data dell'host del profilo attivo.

---

## Documentazione correlata

- [Panoramica e avvio rapido (Italiano)](./README.md)
- [Technical and multilingual guide (English)](../HOW_IT_WORKS.md)
- [Architecture overview](../ARCHITECTURE.md)
- [Data contracts and schemas](../DATA_CONTRACTS.md)
- [Platform boundaries and lessons learned](../PLATFORM_BOUNDARIES.md)
- [Full English troubleshooting reference](../TROUBLESHOOTING.md)
- [Privacy policy](../../PRIVACY.md)
