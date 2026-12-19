# Guia detalhado, funcionamento interno e solução de problemas — Context Monitor (`v3.5.0`)

[← Visão geral e início rápido](./README.md) | [English Technical Guide](../HOW_IT_WORKS.md) | [Tiếng Việt](../vi/HUONG_DAN_CHI_TIET.md)

Este guia explica de forma clara e **tecnicamente exata** como o **Context Monitor** calcula o consumo de tokens dentro do Google Antigravity, o que cada área da interface exibe, como funciona o sistema automático de 15 idiomas e como resolver os problemas mais comuns.

---

## 1. Como o Context Monitor lê e calcula tokens com exatidão

O Context Monitor **não intercepta tráfego de rede**, **não altera chamadas de API** e **não faz chamadas ocultas a modelos de IA**. Ele funciona como um observador local somente leitura dos arquivos estruturados (`transcript.jsonl`) que o próprio Google Antigravity grava no seu disco:

1. **Contenção estrita em 3 diretórios raiz (`realpathSync`):**
   - Inspeciona exclusivamente os três diretórios de logs do Google Antigravity:
     - `~/.gemini/antigravity/brain/` (Antigravity App)
     - `~/.gemini/antigravity-ide/brain/` (Antigravity IDE)
     - `~/.gemini/antigravity-cli/brain/` (Antigravity CLI)
   - Dá preferência sempre ao arquivo compacto `transcript.jsonl` em relação ao `transcript_full.jsonl` (de 2× a 3× menor).
   - Cada caminho candidato é validado no **arquivo final resolvido** com `fs.realpathSync()` para assegurar contenção estrita nessas três raízes; qualquer link simbólico ou *junction* do Windows apontando para fora é recusado.
2. **Parser incremental por deslocamento de bytes (`parseTranscriptCached`):**
   - Em sessões longas (por exemplo, 8,6 MB e 14.000 linhas), o motor não relê o arquivo inteiro a cada 2 segundos. Ele mantém em cache `(mtimeMs, size, ino)` junto com impressões digitais do final e do meio do arquivo e avança diretamente para o último salto de linha confirmado para decodificar apenas os novos bytes adicionados (`~4–6 ms`). Se o arquivo for truncado ou reescrito, executa automaticamente uma leitura completa limpa.
3. **Fórmula exata de ocupação do contexto (`PLANNER_RESPONSE`):**
   - Usa o passo `PLANNER_RESPONSE` mais recente com contexto positivo (`input_tokens + cache_read_tokens > 0`), descartando passos transitórios ou com erro de `0` tokens para que o medidor nunca oscile para zero:
     - **Contexto ativo exato:** `currentContextTokens = input_tokens + cache_read_tokens`
     - **Taxa de acerto do cache:** `(cache_read_tokens / currentContextTokens) × 100%`
     - **Percentual utilizado:** `(currentContextTokens / limite efetivo) × 100%`
4. **Detalhamento com soma exata e reinício em `CHECKPOINT`:**
   - A parcela estática (`Memória / Rules` medida 1:1 em `GEMINI.md`, `AGENTS.md` e `.agents/rules/` até o orçamento de `20K` do Antigravity, mais `Skills`, `Agentes personalizados`, `Prompt do sistema` e schemas `MCP`) permanece sem escala.
   - As categorias dinâmicas (`Mensagens`, `Ferramentas MCP`, `Ferramentas do sistema`, `Resumo Checkpoint` e `Desde última atualiz.`) são escaladas proporcionalmente para que a soma das linhas ativas feche no inteiro exato de `currentContextTokens`.
   - Com o limite nativo do modelo (`Auto`), uma **Reserva de compactação de 8%** limitada ao espaço restante é exibida para que a barra empilhada nunca ultrapasse 100%.
   - Quando `/compact` registra um passo `CHECKPOINT` explícito (ou uma queda inferida `> 35%` acima de `60K`), os acumuladores dinâmicos são zerados e `awaitingPostCheckpoint` retém alertas de limite até chegar a primeira medição positiva do novo ciclo.
5. **Formatação universal de modelos e detecção de Orchestrator:**
   - Normaliza automaticamente identificadores atuais e futuros (`Gemini 4 Neon (XHigh)` = `512K`, demais Gemini = `1M`, `GPT-4.1` = `1M`, `GPT-5` = `400K`, `Claude` = `200K`) com proteção adaptativa de teto (`> 1.18×`) para que pequenos excessos antes da compactação não dobrem a janela por engano, e rastreia trocas multimodelo no modo **Orchestrator** (`Planner → Executor`).

---

## 2. Tour pelas 4 zonas da interface

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Context Monitor — Visualização completa do painel lateral nos temas escuro e claro" width="100%" />
</p>

### Zona 1 — Ambiente e consumo local (`Ambiente`)
- **Identidade Meta Mind e isolamento por janela:** O selo **`🔒 Este chat`** confirma que o painel lateral está travado na janela de chat atual e não muda sozinho ao alternar para outro projeto.
- **Seletor de idioma (`PT ▾` / `EN ▾`):** Clique ou use o teclado (`ArrowUp`, `ArrowDown`, `Home`, `End`, `Enter`, `Space`, `Escape`) para alternar entre `Auto (Sincronizar Antigravity)` e qualquer um dos 15 idiomas.
- **Cartão `⚡ Orchestrator`:** Aparece automaticamente quando o Antigravity coordena múltiplos modelos (`Planner → Executor`), exibindo o número de trocas e o limite compartilhado.
- **Cartão `Uso local (todos projetos)` (7d e 5h):** Soma os tokens reais de todas as sessões locais do computador e traz a seção **`Detalhe por projeto e modelo`**. *(Nota transparente: são totais locais somados a partir dos seus logs de sessão, e não o `%` oficial de cota da sua conta Google AI.)*
- **Dois interruptores rápidos:**
  - `Linha de tokens no chat`: Mostra uma linha compacta de progresso dentro do próprio chat sem enviá-la ao modelo (`0` tokens de IA).
  - `Abrir ao criar chat novo`: Abre o painel lateral automaticamente no turno 1 de cada novo chat raiz no Antigravity App (ignora IDE, CLI, subagentes e workers `/swarm`).

### Zona 2 — Central de Subagents e `/swarm` (`Subagents (este chat)`)
- Surge automaticamente quando a sessão atual inicia subagentes ou um `/swarm`.
- Lê diretamente `.system_generated/swarm/members.json`, `.system_generated/subagents/*.json` e as transcrições filhas usando cache LRU-64.
- Exibe status ao vivo (`Rodando`, `Aguardando`, `Pronto`, `Parado`), tarefa, última ação, modelo, turnos, duração, barra de contexto individual e totais acumulados (`Filhos` e `Time`).
- **Isenção total da trava de limite:** Antes de inspecionar qualquer turno, o Context Monitor checa o vínculo pai-filho em todos os diretórios `brain/` para garantir que subagentes e workers `/swarm` jamais sejam pausados por limites definidos pelo usuário.

### Zona 3 — Contexto desta sessão (`Contexto desta sessão`)
- **Barra empilhada multicolorida e previsão (`+X/turno · ~N turnos p/ compactar`):** Estima a taxa média de crescimento com filtro contra picos (mediana combinada) e quantos turnos faltam até o limite ou a compactação.
- **Controles `Limite de alerta` e `Ao atingir limite`:**
  - Defina um limite exclusivo para este chat ou clique em **`Salvar como padrão`** para aplicá-lo a novos chats.
  - O padrão **`Dica concisa e sugerir /compact (não compacta)`** nunca trava a conversa.
  - A opção **`Pausar loop no limite`** pausa apenas loops internos de ferramentas (`invocationNum >= 1`) uma vez por ciclo de checkpoint e **nunca bloqueia** suas próprias mensagens (`invocationNum === 0`).
  - **`Só avisar (sem pausa)`** exibe apenas um alerta vermelho acima do limite sem intervir.
- **Três cartões KPI:** `Novo input` (tokens novos fora do cache no último turno), `Cache lido` (tokens lidos do cache + taxa atual e média da sessão `Méd`, com alerta de queda brusca) e `Output (chat)` (último turno e total acumulado da sessão).
- **Botões `Copiar /compact e seguir` e `Compact /parar`:**
  - **`Copiar /compact e seguir`** copia exatamente os 8 caracteres `/compact` (sem espaço final) e ativa uma flag de uso único válida por 15 minutos em `conv/<id>.json`. Ao colar (`Ctrl+V` no Windows/Linux ou `⌘V` no macOS), aparece o chip azul nativo `compact`: pressione `Enter` para selecionar e `Enter` para compactar. Assim que o `CHECKPOINT` termina, o hook `Stop` consome a flag e instrui automaticamente o agente a retomar a tarefa.
  - **`Compact /parar`** copia `/compact` e desarma a retomada automática para que o agente pare após concluir a compactação.

### Zona 4 — As 8 gavetas de diagnóstico profundo

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Context Monitor — Todas as 8 gavetas de diagnóstico profundo expandidas" width="460" />
</p>

1. **Passos com mais tokens:** Os 5 passos que mais aumentaram o contexto no ciclo atual, com o arquivo lido/editado ou comando executado.
2. **Ferramentas MCP:** Servidores MCP ativos indicando carregamento `pré-carregado` ou `sob demanda`.
3. **Memória / Rules:** Arquivos `GEMINI.md`, `AGENTS.md` e `.agents/rules/` com tamanho frente ao orçamento de `20K` tokens.
4. **Skills detectadas:** Lista de skills com metadados carregados.
5. **Agentes personalizados:** Lista de subagentes personalizados encontrados no ambiente.
6. **Histórico Checkpoint:** Registro de compactações reais (`antes → depois`).
7. **Crescimento por turno:** Gráfico de evolução do contexto nos últimos turnos do modelo.
8. **Eventos de limite (este chat):** Histórico isolado de avisos e pausas ocorridos somente nesta conversa.

---

## 3. Sistema multilíngue Auto-Sync (15 idiomas)

<p align="center">
  <img src="../assets/widget-multilingual-showcase.png" alt="Context Monitor — Seletor de 15 idiomas e sincronização automática" width="100%" />
</p>

Todos os 15 idiomas ficam embutidos sem dependências externas em `plugin/lib/i18n.mjs` e são compartilhados de forma idêntica entre todas as superfícies: painel lateral do App, barra de status e barra lateral do IDE, linha de tokens no chat, alertas de limite, instrução de continuação após `/compact`, resumo `/context`, **Copiar relatório** e **Terminal CLI (`--lang`)**.

### Ordem de prioridade na escolha do idioma

1. **Flag explícita da CLI** (`cli.mjs --lang <código>`, por exemplo `--lang pt`) — apenas no Terminal CLI.
2. **Seleção manual no seletor `PT ▾` / `EN ▾`** (salva globalmente em `prefs.json` com sincronização bidirecional entre App, IDE e CLI).
3. **Modo `Auto` (`language: "auto"`):** Lê `hostContext.locale` (Antigravity App) ou `vscode.env.language` (Antigravity IDE) e normaliza tags BCP-47 (`pt-BR` / `pt-PT` → `pt`, `zh-TW` / `zh-HK` / `zh-Hant` → `zh-TW`, `zh-CN` / `zh-SG` → `zh-CN`, `es-MX` → `es`, entre outros).
4. **Fallback padrão:** **English (`en`)** quando o idioma do host não corresponde a nenhum dos 15 idiomas suportados.

### Formatação numérica e acessibilidade

- Em português e nos outros 13 idiomas internacionais, os valores compactos usam `K / M / B` com ponto decimal (`328.4K`, `1.48M`, `64.1%`), enquanto os inteiros exatos nos tooltips respeitam `Intl.NumberFormat` (`pt-BR`). Em vietnamita (`vi`), usam-se `N / Tr / Tỷ` com vírgula (`328,4 N`).
- O seletor implementa `role="listbox"` conforme WAI-ARIA com navegação completa por teclado e preservação de foco durante as atualizações a cada 2 segundos.

---

## 4. Solução de problemas (7 cenários comuns)

### 1. Após atualizar, o painel lateral continua exibindo a versão antiga
- O Antigravity mantém em cache o HTML da aba lateral enquanto ela permanecer aberta.
- **Solução:** Clique em **`×`** para fechar a aba **Context Monitor** e reabra digitando `/context` (ou em `+` → **Context Monitor**).

### 2. macOS: O servidor MCP ou os hooks exibem `node: command not found`
- Aplicativos gráficos abertos pelo Finder, Dock ou Spotlight no macOS recebem apenas um `PATH` mínimo (`/usr/bin:/bin:/usr/sbin:/sbin`) que não inclui Homebrew, `nvm`, `fnm`, `volta`, `mise` nem `asdf`.
- **Solução:** Instale sempre usando `node "./install.mjs"` (em vez de copiar a pasta manualmente). O instalador gera `bin/run-node.sh` e grava o caminho resolvido do Node.js 18+ para a instalação.

### 3. Antigravity IDE: Barra de status ou ícone lateral não aparecem após instalar
- **Passo 1:** Recarregue a janela do Antigravity IDE (`Ctrl+Shift+P` no Windows/Linux ou `Cmd+Shift+P` no macOS → **Developer: Reload Window**).
- **Passo 2:** Confirme se **View → Appearance → Status Bar** está ativado.
- **Passo 3 (instalação `.vsix` manual):** Abra **Extensions → `...` → Install from VSIX...** e escolha `ide-extension/dist/context-monitor-ide.vsix` (ou o `.vsix` baixado dos GitHub Releases).

### 4. Reabrir o painel em `+ → Context Monitor` mostra outra conversa
- Quando aberto manualmente pelo botão `+`, o Antigravity chama a ferramenta sem `conversationId`. A partir da `v3.5.0`, o Context Monitor identifica esse caso (`bindingSource: 'fallback'`), muda para `↻ Seguir último chat ativo` em vez de travar em outro projeto e exibe o seletor no topo para travar seu chat em um clique (ou digite `/context` no chat para vincular imediatamente).

### 5. Um novo chat não abriu o painel automaticamente porque a janela estava minimizada
- O Antigravity ignora solicitações para abrir `aux_pane` enquanto a janela principal está minimizada na barra de tarefas ou no Dock.
- **Recuperação automática:** Na primeira montagem efetiva de `ui.html`, o Context Monitor registra `panelConnectedAt`. Enquanto esse registro continuar vazio, tenta abrir novamente em segundo plano com backoff progressivo (`30s → 60s → 2m → 4m → 8m`, até 6 tentativas no turno / 8 turnos de usuário no total) e para definitivamente após a primeira montagem para respeitar fechamentos manuais pelo `×`. Se uma conversa curta terminou minimizada, digite `/context` ou use `+ → Context Monitor`.

### 6. Diagnóstico rápido via terminal antes de abrir um relato
Execute os comandos abaixo e anexe a saída ao abrir uma GitHub Issue ou enviar e-mail para **<contact@metamind.vip>** (veja também o [Guia de suporte](../../SUPPORT.md) ou o Telegram [t.me/metamindvip](https://t.me/metamindvip)):

- **macOS / Linux (Bash):**
  ```bash
  node -v
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang pt
  ```
- **Windows (PowerShell):**
  ```powershell
  node -v
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang pt
  ```

### 7. Desinstalação e remoção opcional de dados locais
- **Precedência de estado:** `CONTEXT_MONITOR_STATE_DIR` → `PLUGIN_DATA` / `ANTIGRAVITY_PLUGIN_DATA` (`~/.gemini/antigravity/plugin_data/context-monitor/`) → `~/.gemini/config/context-monitor-state/`.
- **Desinstalação padrão** (`node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"` no Bash ou `node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"` no PowerShell): Remove o plugin de App e a extensão padrão do IDE preservando diretórios externos de estado, e migra com verificação SHA-256 qualquer `.state/` legado (sai com código diferente de `0` e preserva os originais em caso de conflito, bloqueio ou erro de cópia).
- **Simulação (`--dry-run`):** Executa exatamente as mesmas checagens de propriedade, escopo personalizado, estado resolvido e conflitos de `.state/` sem alterar arquivos.
- **Remoção de dados (`--remove-data`):** Apaga somente o único diretório de estado próprio resolvido para aquela instalação (mais eventual `.state/` na pasta removida do plugin) e imprime qualquer caminho espelho de host ou compartilhado que permaneceu intacto. Use `--keep-prefs` para fazer backup do `prefs.json` mais recente com validação JSON e releitura SHA-256 antes de excluir (aborta com código diferente de `0` sem apagar nada se o backup falhar).
- **Destinos personalizados (`--target` / `--ide-ext-dir`):** Afetam somente sua própria instalação e recusam `--remove-data` a menos que `CONTEXT_MONITOR_STATE_DIR` resolva pelo caminho real para um diretório dedicado sem sobreposição com o estado compartilhado, dados do host, diretórios protegidos, symlinks ou arquivos de terceiros.
