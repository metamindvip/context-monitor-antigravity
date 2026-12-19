# Context Monitor para Google Antigravity (`v3.5.0`) — por Meta Mind

[English](../../README.md) | [Tiếng Việt](../../README.vi.md) | [简体中文](../zh-CN/README.md) | [繁體中文](../zh-TW/README.md) | [日本語](../ja/README.md) | [한국어](../ko/README.md) | [Español](../es/README.md) | [Français](../fr/README.md) | [Deutsch](../de/README.md) | **Português** | [Italiano](../it/README.md) | [Polski](../pl/README.md) | [Bahasa Indonesia](../id/README.md) | [ไทย](../th/README.md) | [हिन्दी](../hi/README.md)

[![Versão](https://img.shields.io/badge/vers%C3%A3o-3.5.0-4f8ff7)](#documentação)
[![Google Antigravity](https://img.shields.io/badge/Google%20Antigravity-Plugin%20%2B%20MCP%20App%20(SEP--1865)-34a853)](#como-o-context-monitor-funciona)
[![Idiomas](https://img.shields.io/badge/idiomas-15%20pacotes%20%2B%20Auto--Sync-9b72f2)](#sistema-multilíngue-15-idiomas)
[![Plataformas](https://img.shields.io/badge/plataformas-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-52525b)](#instalação-e-desinstalação)
[![Privacidade](https://img.shields.io/badge/privacidade-100%25%20local%20%C2%B7%200%20telemetria-16794b)](../../PRIVACY.md)
[![Licença](https://img.shields.io/badge/licen%C3%A7a-PolyForm--Noncommercial--1.0.0-e87d35)](../../LICENSE)

> **Autor:** David Pham · **Marca:** [Meta Mind](https://metamind.vip) · **Contato:** <contact@metamind.vip> · **Telegram:** [t.me/metamindvip](https://t.me/metamindvip) · **Licença:** [PolyForm Noncommercial License 1.0.0](../../LICENSE)

Monitor em **tempo real**, em **15 idiomas**, **sem `npm`** e **exclusivamente local** para acompanhar a janela de contexto, a eficiência do *prompt cache* e a telemetria de tokens de subagentes e `/swarm` no **Google Antigravity App**, **Antigravity IDE**, **Antigravity CLI** e **Terminal CLI** no Windows, macOS e Linux.

[Principais recursos](#principais-recursos) · [Como funciona](#como-o-context-monitor-funciona) · [15 idiomas](#sistema-multilíngue-15-idiomas) · [Instalação e desinstalação](#instalação-e-desinstalação) · [Terminal CLI](#modo-terminal-cli) · [Limites e privacidade](#limites-da-plataforma-e-privacidade) · [Compilar do código-fonte](#contribuir-e-compilar-a-partir-do-código-fonte) · [Licença](#autoria-licença-e-avisos-legais)

---

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Context Monitor para Google Antigravity — Painel lateral completo sem cortes nos temas escuro e claro" width="100%" />
</p>
<p align="center">
  <em>Visualizações completas sem cortes em resolução 2× Retina renderizadas diretamente de <code>plugin/server/ui.html</code> — confira as capturas em resolução total: <a href="../assets/widget-full-dark.png">Tema escuro</a> · <a href="../assets/widget-full-light.png">Tema claro</a> · <a href="../assets/widget-diagnostics-expanded.png">Diagnósticos expandidos</a>.</em>
</p>

---

## Um único núcleo em 4 superfícies

O Context Monitor distribui pacotes pré-compilados sem dependências externas que compartilham um único motor de análise (`lib/analyzer.mjs`), o dicionário de 15 idiomas (`lib/i18n.mjs`), a interface em arquivo único (`ui.html`) e o estado local unificado:

| Superfície | O que você recebe | Custo de tokens |
|---|---|---|
| **Antigravity App** | Painel lateral interativo (`aux_pane`) e barra lateral global MCP App (`context-monitor_cm`), abertura automática no turno 1 com recuperação quando a janela está minimizada, linha de status opcional no chat sem consumo de tokens, `Copiar /compact e seguir` e o comando `/context`. | **`0` tokens** nas atualizações da interface a cada 2 s e nas linhas no chat |
| **Antigravity IDE** | Extensão nativa do IDE (descompactada e `.vsix` independente): barra de status sempre visível (`64.1% · 328.4K/512K` com destaques de aviso e perigo), painel lateral localizado, correspondência de URI em Remote SSH/WSL e suporte ao Restricted Mode. | **`0` tokens** |
| **Antigravity CLI (`agy`)** | Ferramenta somente leitura `open_context_monitor` com controle de capacidades SEP-1865 (oculta e recusa ferramentas de escrita exclusivas da interface em clientes somente texto), skill `/context` e hooks de ciclo de vida. | Resumo mínimo de 10 chaves apenas quando invocado |
| **Terminal CLI (`cli.mjs`)** | Painel ao vivo independente (`--watch`, `--oneline`, `--list`, `--json`) para PowerShell, Windows Terminal, macOS Terminal/iTerm2 e Linux/tmux. | **`0` tokens** |

---

## Principais recursos

- **Telemetria exata em tempo real e parser incremental por deslocamento de bytes:** Lê `input_tokens`, `cache_read_tokens`, `output_tokens` e registros `CHECKPOINT` diretamente do arquivo local `transcript.jsonl` do Antigravity. Processos persistentes de MCP e IDE leem apenas os novos bytes adicionados (`~4,1–6,4 ms` medidos em um log sintético de 8,6 MB / 14.000 linhas).
- **15 idiomas com sincronização automática de localidade:** Opera no modo `Auto` por padrão (sincroniza com o idioma do Antigravity App ou IDE e faz fallback para **English**) com seletor acessível por teclado via WAI-ARIA (`PT ▾` / `EN ▾`). Usa unidades `K / M / B` internacionalmente e `N / Tr / Tỷ` em vietnamita.
- **Detalhamento com soma exata e reinício em `CHECKPOINT`:** Exibe barra empilhada multicolorida e legenda de soma exata (`Mensagens`, `Ferramentas MCP`, `Ferramentas do sistema`, `Resumo Checkpoint`, `Prompt do sistema`, `Skills`, `Agentes personalizados`, `Memória / Rules`, `Desde última atualiz.`, `Reserva de compactação` de 8%, `Espaço livre`) que zera os acumuladores dinâmicos em cada `CHECKPOINT`.
- **Central ao vivo para Subagents e `/swarm`:** Lê `.system_generated/swarm/members.json`, `.system_generated/subagents/*.json` e as transcrições filhas — mostrando badges de status real (`Rodando`, `Aguardando`, `Pronto`, `Parado`), barra de contexto por agente, ação atual, totais combinados do time e isenção automática para que limites do usuário nunca interrompam workers em segundo plano.
- **Detecção universal de modelos e Orchestrator:** Normaliza identificadores de modelos (`Gemini 4 Neon (XHigh)`, `GPT-5.4`, `Claude` e futuros IDs) com tetos calibrados (`512K`, `1M`, `400K`, `200K`), expansão adaptativa (`> 1.18×`) e rastreamento de trocas no modo **Orchestrator** (`Planner → Executor`).
- **Suíte de diagnósticos profundos:** Previsão de ritmo (`~N turnos p/ compactar`), **Passos com mais tokens** com arquivo ou comando responsável, saúde do **Prompt Cache** com alerta de queda de cache, **Uso local (5h / 7d)** por projeto e modelo e **Inspetor de ambiente** (servidores MCP, orçamento de Rules, Skills, agentes personalizados, histórico Checkpoint, crescimento por turno e eventos de limite).
- **Abertura automática no turno 1 com recuperação de janela minimizada:** Abre silenciosamente o painel lateral no turno 1 de cada novo chat raiz no Antigravity App (ignora IDE, CLI, subagentes, workers `/swarm` e `/context` explícito). Se a janela estava minimizada no turno 1, tenta novamente com backoff progressivo até 8 vezes e para permanentemente após a primeira montagem, respeitando fechamentos manuais pelo `×`.
- **`Copiar /compact e seguir` inteligente e hook `Stop`:** Copia exatamente `/compact` (8 caracteres, **sem espaço no final**) para que colar abra imediatamente o chip azul nativo `compact` do Antigravity (`Enter` → `Enter` dispara a compactação `CHECKPOINT` nativa), enquanto ativa uma flag única válida por 15 minutos no hook `Stop` para retomar a tarefa automaticamente assim que a compactação terminar.
- **Isolamento por janela e por conversa:** Cada janela de chat mantém trava independente (`🔒 Este chat`), preferências individuais, arquivo de estado isolado `conv/<id>.json` e bloqueio entre processos (`withStateLock`). Ao abrir manualmente por `+ → Context Monitor`, detecta abertura sem vínculo (`bindingSource: 'fallback'`) e alterna para acompanhar o último chat ativo em vez de travar por engano em outro projeto.
- **Temas Escuro, Claro e Alto Contraste WCAG-AA:** Sincroniza com o tema do host, mantém contraste `>= 4.5:1` nos modos escuro, claro, alto contraste e *Forced Colors*, inclui a marca **Meta Mind** para ambos os temas e se ajusta a painéis estreitos (`220–360px`) sem rolagem horizontal.

---

## Como o Context Monitor funciona

O Context Monitor roda 100% localmente na sua máquina, separando estritamente a análise somente leitura da persistência mínima de preferências. Para o passo a passo completo em português, leia o [Guia detalhado de uso, funcionamento e solução de problemas](./GUIDE.md), além do [Guia técnico em inglês](../HOW_IT_WORKS.md), da [Arquitetura do sistema](../ARCHITECTURE.md) e dos [Contratos de dados e esquemas](../DATA_CONTRACTS.md).

```mermaid
flowchart TB
  subgraph Host["Google Antigravity (App · IDE · CLI)"]
    CHAT["Janelas de chat, Subagents e Swarm"]
    PANEL["Painel lateral App / Barra lateral IDE / Terminal CLI"]
  end

  subgraph Brain["Logs locais e arquivos do workspace (somente leitura)"]
    TR["~/.gemini/antigravity*/brain/<id>/.system_generated/logs/transcript.jsonl"]
    SW["swarm/members.json e subagents/*.json"]
    ENV["Rules (GEMINI.md / AGENTS.md), Skills, Agentes, config MCP"]
  end

  subgraph Plugin["Motor Context Monitor (100% local · 0 telemetria)"]
    AN["lib/analyzer.mjs\n(Parser incremental somente leitura + i18n 15 idiomas)"]
    MCP["server/mcp-server.bundle.mjs\n(MCP App SEP-1865 · CSP estrita · Allowlist de 10 chaves)"]
    HK["hooks/track-context.mjs\n(SessionStart · PreInvocation · PostInvocation · Stop)"]
    ST["Estado unificado ($PLUGIN_DATA ↔ ~/.gemini/config/context-monitor-state/)\nprefs.json · active.json · guard-history.json · conv/<id>.json"]
  end

  CHAT -- "Eventos de ciclo de vida" --> HK
  PANEL <-- "Ponte JSON-RPC / Webview (0 tokens de IA)" --> MCP
  MCP --> AN
  HK --> AN
  AN -- "Somente leitura (contenção realpathSync)" --> TR & SW & ENV
  HK -- "Gravações atômicas com lock" --> ST
  MCP -- "Apenas preferências / Trava / Compact-Continue" --> ST
```

### Mecânica operacional passo a passo

1. **Medição exata do contexto (`PLANNER_RESPONSE`):**
   - O Antigravity grava cada turno do modelo em uma transcrição JSONL local dentro de `~/.gemini/antigravity/brain/`, `~/.gemini/antigravity-ide/brain/` ou `~/.gemini/antigravity-cli/brain/`. Cada caminho candidato é validado no **arquivo final resolvido** por contenção com `realpathSync` dentro dessas três pastas (links simbólicos ou *junctions* que escapem são rejeitados).
   - A ocupação ativa da janela de contexto vem diretamente do último passo `PLANNER_RESPONSE` diferente de zero:
     `currentContextTokens = input_tokens + cache_read_tokens`
   - `analyzeConversation()` é estritamente somente leitura: consultas da interface a cada 2 segundos (8 s em segundo plano) realizam **zero gravações em disco** e **zero chamadas a LLMs**.
2. **Detalhamento com soma exata e ciclos `CHECKPOINT`:**
   - A sobrecarga estática (`Rules` medidas 1:1 até o orçamento de `20K` do Antigravity, `Skills`, `Agentes personalizados`, `Prompt do sistema` e schemas `MCP`) permanece sem escala.
   - As categorias dinâmicas (`Mensagens`, `Ferramentas MCP`, `Ferramentas do sistema`, `Resumo Checkpoint` e `Desde última atualiz.`) são ajustadas proporcionalmente para que a soma das linhas ativas seja igual a `currentContextTokens` no inteiro exato.
   - Quando um `CHECKPOINT` nativo ocorre, os acumuladores dinâmicos são reiniciados e `awaitingPostCheckpoint` segura alertas de limite até a primeira leitura positiva do novo ciclo.
3. **`Copiar /compact e seguir` compatível com o campo de mensagem do Antigravity:**
   - O campo de entrada do Antigravity só dispara a compactação nativa `CHECKPOINT` quando `/compact` é escolhido no chip azul nativo de comando slash (colar `/compact ` com espaço final ou `/compact <instrução>` envia texto comum sem compactar).
   - Clicar em **`Copiar /compact e seguir`** copia exatamente **`/compact`** (8 caracteres, sem espaço final) para que colar abra imediatamente o seletor azul (`Enter` escolhe o chip → `Enter` compacta) e chama `app_set_compact_continue` (exclusivo da UI) para armar uma flag única de 15 minutos em `conv/<id>.json`. Ao terminar o `CHECKPOINT` e o Antigravity acionar o hook `Stop`, `hooks/track-context.mjs` consome a flag atomicamente e retorna `{"decision": "continue", "reason": "<instrução localizada de continuação>"}`.
4. **Trava de limite não bloqueante e segurança para agentes filhos:**
   - O modo padrão (`auto_compact`) envia apenas um lembrete conciso sem nunca travar o chat.
   - O modo opcional `pause_at_limit` pausa **apenas** loops internos de ferramentas (`invocationNum >= 1`), uma única vez por ciclo de checkpoint — ele **nunca** bloqueia `invocationNum === 0` (sua própria mensagem) e **sempre** isenta subagentes filhos e workers `/swarm`.
5. **Diagnósticos profundos e Inspetor de ambiente:**
   - Todas as 8 gavetas de diagnóstico ficam acessíveis em um clique sem poluir o medidor principal:

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Context Monitor — Todas as 8 gavetas de diagnóstico profundo e o Inspetor de ambiente expandidos" width="480" />
</p>

---

## Sistema multilíngue (15 idiomas)

O Context Monitor traz **15 pacotes de idiomas sem dependências** embutidos em `plugin/lib/i18n.mjs`, com sincronização automática ao idioma do host e fallback para inglês:

<p align="center">
  <img src="../assets/widget-multilingual-showcase.png" alt="Context Monitor — Seletor de 15 idiomas e localização ao vivo" width="100%" />
</p>

### Como funciona a sincronização automática de idioma

1. **Modo `Auto` por padrão (`language: "auto"`):**
   - Detecta a localidade ativa no Antigravity App (`hostContext.locale`) ou no Antigravity IDE (`vscode.env.language`), normaliza tags BCP-47 (por exemplo, `pt-BR` / `pt-PT` → `pt`, `zh-Hant-TW` / `zh-HK` → `zh-TW`, `zh-CN` / `zh-SG` → `zh-CN`, `es-MX` → `es`) e usa **English (`EN`)** como fallback para idiomas não mapeados.
2. **Troca manual em 1 clique (seletor `PT ▾` / `EN ▾` no cabeçalho):**
   - Menu WAI-ARIA `role="listbox"` acessível por teclado (`ArrowUp`, `ArrowDown`, `Home`, `End`, `Enter`, `Space` e `Escape`) com preservação de foco entre atualizações.
   - Salvo globalmente em `prefs.json` com sincronização bidirecional entre **Antigravity App**, **Antigravity IDE** e **Terminal CLI**.
3. **Localização unificada e formatação numérica:**
   - Localiza todas as superfícies a partir do mesmo dicionário: painel lateral, barra de status e tooltip do IDE, linha de tokens no chat, alertas de limite, instrução de continuação após `/compact`, resumo `/context`, **Copiar relatório** e `cli.mjs --lang <código>`.
   - Formata abreviações compactas com **`K / M / B`** e ponto decimal em 14 idiomas (`328.4K`, `1.48M`, `64.1%`) e **`N / Tr / Tỷ`** com vírgula em vietnamita (`328,4 N`, `1,48 Tr`, `64,1%`), usando `Intl.NumberFormat` nativo (`pt-BR`, `en-US` etc.) nos inteiros exatos dos tooltips.

| Código | Nome nativo | Localidade (`Intl`) | Unidades | Código | Nome nativo | Localidade (`Intl`) | Unidades |
|---|---|---|---|---|---|---|---|
| `EN` | English *(padrão)* | `en-US` | `K / M / B` | `PT` | Português (Brasil) | `pt-BR` | `K / M / B` |
| `VI` | Tiếng Việt | `vi-VN` | `N / Tr / Tỷ` | `HI` | हिन्दी | `hi-IN` | `K / M / B` |
| `ID` | Bahasa Indonesia | `id-ID` | `K / M / B` | `TH` | ไทย | `th-TH` | `K / M / B` |
| `DE` | Deutsch | `de-DE` | `K / M / B` | `JA` | 日本語 | `ja-JP` | `K / M / B` |
| `ES` | Español | `es-ES` | `K / M / B` | `ZH-CN` | 简体中文 | `zh-CN` | `K / M / B` |
| `FR` | Français | `fr-FR` | `K / M / B` | `ZH-TW` | 繁體中文 | `zh-TW` | `K / M / B` |
| `IT` | Italiano | `it-IT` | `K / M / B` | `KO` | 한국어 | `ko-KR` | `K / M / B` |
| `PL` | Polski | `pl-PL` | `K / M / B` | | | | |

---

## Limites da plataforma e privacidade

O Context Monitor segue rigorosamente os limites documentados de plugins do Google Antigravity (consulte [Limites da plataforma e lições aprendidas](../PLATFORM_BOUNDARIES.md) e a [Política de privacidade](../../PRIVACY.md)):

| Capacidade | Status | Comportamento técnico exato |
|---|---|---|
| Tokens exatos de contexto, acertos de cache, saída, `/swarm` e subagentes em tempo real | **Suportado** | Lido diretamente dos arquivos locais `transcript.jsonl`, `swarm/members.json` e `subagents/*.json` do Antigravity. |
| Totais locais móveis de 5h e 7d (por projeto e modelo) | **Suportado** | Somas locais das transcrições de sessão armazenadas no seu dispositivo (não representam o `%` oficial de cota da sua conta Google AI). |
| `%` oficial de cota semanal / 5h da conta Google AI | **Não reivindicado** | Privado do Google; o Antigravity não expõe API pública. O Context Monitor nunca sonda endpoints internos não documentados — verifique o indicador nativo **Usage** no Antigravity para consultar o percentual da sua conta. |
| Disparar compactação nativa `CHECKPOINT` por botão ou hook | **Impossível no App** | Verificado no Antigravity App: nem `app.sendMessage('/compact')` nem sidecars acionam a compactação nativa. Em vez disso, **Copiar /compact e seguir** copia exatamente os 8 caracteres `/compact` (sem espaço final) para compactar em 2 toques (`Ctrl+V` / `⌘V` → `Enter` → `Enter`) e usa um hook `Stop` único de 15 minutos para retomar em seguida. |
| Tráfego externo de Internet, telemetria ou analytics | **Zero (`0`)** | Nenhum endpoint remoto nem requisições de saída: `_meta.ui.csp` declara listas vazias (`connectDomains: []`, `resourceDomains: []`, `frameDomains: []`, `baseUriDomains: []`), CSP autônoma com hash SHA-256 em tempo de build e Zod `jitless: true` (`0` violações de CSP verificadas no Chrome). Os links **Meta Mind** no rodapé (`https://t.me/metamindvip` e `https://metamind.vip`) só abrem externamente no navegador quando clicados pelo usuário. |
| Minimização de dados visíveis ao modelo (`open_context_monitor`) | **Aplicada** | Retorna ao LLM apenas uma allowlist estrita de 10 chaves numéricas — omitindo títulos de chat, prompts originais, caminhos locais, nomes de máquina, comandos/URLs MCP e outras conversas. |
| Edição de `~/.gemini/config/config.json` | **Nunca** | O Antigravity descobre `~/.gemini/config/plugins/context-monitor/` automaticamente; o Context Monitor apenas lê `config.json` para identificar plugins desativados. |
| Proteção às suas mensagens e agentes em segundo plano | **Garantida** | Nunca bloqueia `invocationNum === 0` (sua própria mensagem) e sempre isenta subagentes filhos e workers `/swarm`. |

---

## Instalação e desinstalação

### Pré-requisitos

- **Usuários finais (runtime pré-compilado sem `npm`):** Google Antigravity e **Node.js 18+** (`node -v`). Não exige `npm install` nem ferramentas de build.
- **Contribuidores compilando do código-fonte:** **Node.js 20+** (exigido por `@modelcontextprotocol/ext-apps@1.7.5`, que declara `engines.node >= 20`).

Verifique primeiro sua versão do Node.js:

```bash
node -v
```

**Resultado esperado:** Exibe `v18.x.x` ou superior (por exemplo, `v20.20.2` ou `v22.24.0`).

### Opção 1 — Instalar a partir de um repositório clonado ou arquivo extraído (recomendado)

Este procedimento funciona imediatamente em qualquer clone Git local ou arquivo ZIP/tarball baixado do GitHub, inclusive em pastas com espaços no caminho.

1. Abra um terminal e acesse a pasta clonada ou extraída do repositório:
   - **macOS / Linux (Bash):**
     ```bash
     cd "/path/to/context-monitor"
     ```
   - **Windows (PowerShell):**
     ```powershell
     Set-Location "C:\path\to\context-monitor"
     ```
2. *(Opcional)* Simule todas as etapas da instalação sem alterar nenhum arquivo:
   ```bash
   node "./install.mjs" --dry-run
   ```
3. Execute o instalador sem `npm`:
   - **macOS / Linux (Bash):**
     ```bash
     node "./install.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node ".\install.mjs"
     ```

**Resultado esperado:** O instalador valida antecipadamente os destinos e o `extensions.json` do IDE, monta e verifica o pacote em área temporária (arquivos obrigatórios não vazios, sintaxe JS, contrato MCP stdio ao vivo `initialize` + `tools/list` com `1` ferramenta em modo texto e `5` ferramentas em modo MCP Apps UI, além de paridade ao vivo de `resources/read` com o `server/ui.html` preparado) antes de aplicá-lo em `~/.gemini/config/plugins/context-monitor/`, instala a extensão nativa do **Antigravity IDE** se detectada (revertendo automaticamente alterações de App, IDE e registro se o registro no IDE falhar) e exibe `[install] SUCCESS! Context Monitor is ready.` com código de saída `0`.

**Flags opcionais para `install.mjs`:**
- `--dry-run`: Valida propriedade do destino e `extensions.json` do IDE sem gravar arquivos.
- `--skip-refresh`: Pula a notificação local loopback `RefreshMcpServers`.
- `--skip-ide`: Instala apenas o plugin de Antigravity App/CLI.
- `--target <caminho>`: Instala em uma pasta vazia ou em uma instalação existente do Context Monitor.
- `--ide-ext-dir <caminho>`: Instala a extensão do IDE em um diretório específico de extensões.

### Opção 2 — Instalar diretamente do GitHub (clonagem e instalação em um passo)

Clona o repositório oficial em uma pasta temporária, executa o instalador sem `npm` e remove a pasta temporária automaticamente:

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

### Opção 3 — Instalar com a Antigravity CLI (`agy plugin`) ou cópia manual

Conforme o [guia Build Plugins do Google Antigravity](https://antigravity.google/docs/build-plugins/), execute na raiz do repositório:

```bash
# Validar estritamente contra o esquema de plugins do Google Antigravity
agy plugin validate --strict ./plugin

# Instalar o pacote pela CLI oficial do Antigravity
agy plugin install ./plugin

# Verificar a instalação
agy plugin list
```

Como alternativa, copie a pasta `plugin/` manualmente para:
- **Global (todos os workspaces):** `~/.gemini/config/plugins/context-monitor/`
- **Por workspace (projeto único):** `.agents/plugins/context-monitor/`

*(Observação: passar no validador local estrito `agy plugin validate --strict ./plugin` valida apenas a conformidade técnica local e **não implica** aprovação no Google Marketplace. Além disso, instalações diretas via `agy plugin` ou cópia manual executam `"command": "node"` de `plugin/mcp_config.json`, exigindo Node.js 18+ no `PATH`; os hooks incluem os launchers `bin/run-node.cmd` e `bin/run-node.sh`.)*

### Opção 4 — Instalar a extensão independente `.vsix` no Antigravity IDE

1. No Antigravity IDE, abra **Extensions → `...` → Install from VSIX...**.
2. Selecione `ide-extension/dist/context-monitor-ide.vsix` (ou o arquivo `.vsix` baixado dos GitHub Releases).
3. Execute **Developer: Reload Window** (`Ctrl+Shift+P` no Windows/Linux ou `Cmd+Shift+P` no macOS).

### Abrir o Context Monitor após instalar

- Digite **`/context`** em qualquer chat do Antigravity (ou clique em **`+` → Context Monitor** no painel lateral), ou clique no ícone do **Context Monitor** ou na barra de status no Antigravity IDE.
- Suas preferências ficam no diretório de estado próprio do plugin (`~/.gemini/antigravity/plugin_data/context-monitor/` para instalações via Marketplace/`agy` ou `~/.gemini/config/context-monitor-state/` para GitHub App, IDE e Terminal CLI), com sincronização bidirecional de `prefs.json` entre ambos os locais.

### Desinstalação e remoção opcional de dados

A desinstalação padrão remove o código instalado do plugin enquanto **preserva** suas preferências e dados de sessão — incluindo dados legados `.state/` de versões antigas — para que reinstalar ou manter outra superfície (App ou IDE) nunca apague suas configurações.

#### Precedência dos caminhos de estado e flags de desinstalação

O Context Monitor resolve seu diretório de estado ativo nesta ordem exata de precedência:

1. `CONTEXT_MONITOR_STATE_DIR` (quando configurada explicitamente); caso contrário,
2. `PLUGIN_DATA` ou `ANTIGRAVITY_PLUGIN_DATA` do host (normalmente `~/.gemini/antigravity/plugin_data/context-monitor/` em instalações via Marketplace / `agy plugin`); caso contrário,
3. `~/.gemini/config/context-monitor-state/` (compartilhado por GitHub App, Antigravity IDE e Terminal CLI).

| Modo ou flag | Comportamento exato verificado |
|---|---|
| **Desinstalação padrão** *(sem `--remove-data`)* | Remove o plugin de App instalado e a extensão padrão detectada do Antigravity IDE enquanto **preserva** os diretórios externos de estado. Se a pasta do plugin ainda contiver arquivos legados em `.state/` (`prefs.json`, `sessions.json`, `active.json`, `guard-history.json` ou `conv/*.json`), o desinstalador migra esses arquivos para o diretório de estado resolvido (ou para a pasta irmã `<destino>.state-preserved` em destinos personalizados sem variável dedicada) e verifica o hash SHA-256 de cada arquivo antes de remover a pasta do plugin. Se houver conflito com arquivo diferente no destino, arquivo bloqueado ou erro de cópia/backup, encerra com código diferente de `0`, mantém os originais intactos e informa o que permaneceu pendente. |
| **`--dry-run`** | Executa exatamente as mesmas verificações de propriedade, escopo de destino personalizado, estado resolvido e conflitos de `.state/` legado de uma desinstalação real, exibindo as ações planejadas sem alterar nenhum arquivo. |
| **`--remove-data`** | Remove **somente o único diretório de estado próprio resolvido** para aquela instalação (seguindo a precedência de 3 níveis acima), além de qualquer `.state/` legado dentro da pasta removida do plugin. **Aviso sobre cópias espelho de host ou compartilhadas:** Se você usou tanto Marketplace/`agy` (`~/.gemini/antigravity/plugin_data/context-monitor/`) quanto GitHub App/IDE/CLI (`~/.gemini/config/context-monitor-state/`), executar `--remove-data` em um terminal comum remove `~/.gemini/config/context-monitor-state/` e mantém `~/.gemini/antigravity/plugin_data/context-monitor/` intacto (e vice-versa quando `PLUGIN_DATA` ou `ANTIGRAVITY_PLUGIN_DATA` está definida). O comando exibe qualquer caminho espelho não removido para que você possa apagá-lo manualmente se desejar. |
| **`--keep-prefs`** | Faz backup do `prefs.json` legível mais recente no escopo da instalação para `~/.gemini/config/context-monitor-prefs.backup.json` (ou ao lado do destino/override personalizado), verifica tanto a validade JSON quanto a releitura SHA-256 byte a byte e aborta com código diferente de `0` sem apagar nada se o backup falhar. |
| **Destinos personalizados** (`--target <caminho>`, `--ide-ext-dir <caminho>` ou cópia personalizada autoinstalada) | Afetam **apenas** a própria instalação (usar `--ide-ext-dir` sem `--target` deixa intacto o plugin padrão de App). Passar `--remove-data` em um destino personalizado é **recusado** (encerra com código diferente de `0` antes de remover o plugin ou tocar em dados) a menos que `CONTEXT_MONITOR_STATE_DIR` resolva pelo caminho real para um diretório dedicado sem sobreposição com o estado compartilhado (`~/.gemini/config/context-monitor-state/`), dados do host (`~/.gemini/antigravity/plugin_data/context-monitor/`, `PLUGIN_DATA`, `ANTIGRAVITY_PLUGIN_DATA`), diretórios protegidos, symlinks ou arquivos de terceiros. |

#### Instalação via GitHub ou checkout local (`node install.mjs`)

O `install.mjs` copia um `uninstall.mjs` independente para `~/.gemini/config/plugins/context-monitor/`, permitindo desinstalar mesmo após excluir a pasta do código-fonte.

1. *(Opcional)* Visualize todas as ações, preservação de `.state/` e checagens de escopo sem modificar arquivos:
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --dry-run
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --dry-run
     ```
2. Execute a desinstalação padrão (remove plugin de App e extensão detectada do IDE; preserva estado externo e migra `.state/` legado com verificação SHA-256):
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"
     ```
3. *(Opcional)* Remova o diretório de estado próprio resolvido durante a desinstalação (adicione `--keep-prefs` para fazer backup e verificar por SHA-256 o `prefs.json` antes de excluir):
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --remove-data --keep-prefs
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --remove-data --keep-prefs
     ```
   - Se você também usou Marketplace/`agy plugin` e quer remover a cópia restante de dados do host, exclua apenas `~/.gemini/antigravity/plugin_data/context-monitor/` (nunca apague a pasta pai `plugin_data/`).

**Resultado esperado:** Na desinstalação padrão, o comando remove `~/.gemini/config/plugins/context-monitor/` (e o registro da extensão padrão do IDE), preserva ou migra seu estado local com verificação SHA-256 e sai com código `0`. Se houver arquivo travado ou conflito em `.state/`, encerra com código diferente de `0`, preserva manifestos e dados originais e exibe os caminhos restantes para você resolver e tentar novamente.

#### Instalação via Google Antigravity Marketplace ou `agy plugin`

1. Remova o plugin em **Customizations > Installed** ou execute:
   ```bash
   agy plugin uninstall context-monitor
   ```
2. *(Opcional)* Para remover as cópias de estado próprias do Context Monitor, exclua apenas estes diretórios específicos do plugin (nunca exclua a pasta pai `plugin_data/`):
   - `~/.gemini/antigravity/plugin_data/context-monitor/`
   - `~/.gemini/config/context-monitor-state/`

#### Instalação independente `.vsix` no Antigravity IDE

1. Desinstale **Context Monitor — Meta Mind** na aba Extensions do IDE e recarregue a janela.
2. *(Opcional)* Para apagar o estado local compartilhado entre IDE e CLI, remova `~/.gemini/config/context-monitor-state/` (e `~/.gemini/antigravity/plugin_data/context-monitor/` se você também usou Marketplace/`agy`).

---

## Modo Terminal CLI

Acompanhe o uso de contexto diretamente no **PowerShell, Windows Terminal, macOS Terminal/iTerm2 ou Linux/tmux** com **0 tokens extras de IA**:

- **macOS / Linux (Bash):**
  ```bash
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --watch --lang pt
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang pt
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --list --lang pt
  ```
- **Windows (PowerShell):**
  ```powershell
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --watch --lang pt
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang pt
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --list --lang pt
  ```

| Flag | Descrição |
|---|---|
| `--watch`, `-w` | Atualiza continuamente o painel ao vivo na tela |
| `--interval <1..60>` | Intervalo de atualização em segundos para `--watch` (padrão: `2`) |
| `--oneline` | Resumo compacto em uma linha para prompts de shell ou barras de status do `tmux` |
| `--list` | Lista conversas recentes do usuário em todos os workspaces (exclui workers filhos) |
| `--conv <id>` | Seleciona uma conversa específica pelo UUID |
| `--lang <código>` | Define o idioma da saída (`pt`, `en`, `vi`, `es`, `fr`, `de`, `ja`, `ko`, `zh-CN` e outros) |
| `--json` | Exporta um snapshot JSON sanitizado (segredos ocultos, metadados MCP reduzidos à origem) |
| `--no-color` | Desativa cores ANSI para redirecionamento ou arquivos de log |

---

## Desempenho medido

*(Medido no Windows 11 x64, Node.js v26.5.0, em uma transcrição JSONL sintética de 8,60 MB / 14.000 linhas):*
- **Acerto de cache quente (arquivo inalterado, processo persistente MCP/IDE):** `~3,5–4,7 ms` (`parseTranscriptCached` evita I/O em disco via chave `(mtimeMs, size, ino)`).
- **Adição incremental de 1 linha (processo persistente MCP/IDE):** `~4,1–6,4 ms` (lê somente os novos bytes adicionados a partir do último salto de linha confirmado em vez de reler 8,60 MB).
- **Leitura completa a frio (8,60 MB / 14.000 linhas):** `~35–53 ms`.
- **Hook de ciclo de vida a frio (`node hooks/track-context.mjs` em 8,60 MB):** mediana de `~150 ms` (`140–162 ms` em 5 execuções a frio, incluindo inicialização do Node.js e leitura completa).

---

## Contribuir e compilar a partir do código-fonte

**Pré-requisitos para contribuidores:** **Node.js 20+** (`@modelcontextprotocol/ext-apps@1.7.5` exige `engines.node >= 20`) e `npm`.

Todos os artefatos de execução (`plugin/server/ui.html`, `plugin/server/mcp-server.bundle.mjs`, `ide-extension/dist/extension.cjs`, `ide-extension/dist/ui.html`, `ide-extension/dist/context-monitor-ide.vsix`) e `THIRD_PARTY_NOTICES.md` vêm pré-compilados para que usuários finais nunca precisem rodar `npm install`.

O GitHub Actions CI executa dois níveis de verificação:
- **Smoke test do runtime pré-compilado sem `npm`:** `windows-latest`, `macos-latest` e `ubuntu-latest` em **Node 18, 20 e 22**.
- **Build a partir do código-fonte, auditoria, paridade byte a byte e suíte completa de regressão:** `windows-latest`, `macos-latest` e `ubuntu-latest` em **Node 20 e 22**.

Na raiz do repositório:

```bash
# 1. Instalar dependências fixadas e recompilar todos os bundles e avisos (Node 20+)
cd plugin
npm ci
npm audit --omit=dev --package-lock-only
npm run build
cd ..

# 2. Executar a suíte completa de testes automatizados
node tests/verify-all.mjs

# 3. Executar o validador local de esquema e paridade em Node
node scripts/validate-plugin-fallback.mjs

# 4. Executar o validador estrito oficial da Antigravity CLI (quando agy estiver instalado)
agy plugin validate --strict plugin

# 5. Verificar diferenças e implantar com segurança no Antigravity App e IDE locais
node scripts/diff-with-live.mjs --check
node scripts/deploy-to-antigravity.mjs --dry-run
node scripts/deploy-to-antigravity.mjs
```

---

## Documentação

### Português (Brasil)
- [Guia detalhado de uso, funcionamento e solução de problemas (Português)](./GUIDE.md)

### Inglês (referência técnica principal) e vietnamita
- [README principal em inglês](../../README.md) · [README em vietnamita](../../README.vi.md)
- [Como o Context Monitor funciona (guia técnico e multilíngue)](../HOW_IT_WORKS.md)
- [Arquitetura do sistema](../ARCHITECTURE.md)
- [Contratos de dados e esquemas](../DATA_CONTRACTS.md)
- [Limites da plataforma e lições aprendidas](../PLATFORM_BOUNDARIES.md)
- [Guia de solução de problemas](../TROUBLESHOOTING.md)
- [Checklist de prontidão para o Marketplace](../MARKETPLACE_READINESS.md)
- [Guia de publicação no GitHub e Marketplace](../GITHUB_RELEASE_GUIDE.md)
- [Histórico de versões (Changelog)](../../CHANGELOG.md)

---

## Autoria, licença e avisos legais

- **Autor e mantenedor:** David Pham — **Meta Mind** (<https://metamind.vip> · <contact@metamind.vip> · Telegram: <https://t.me/metamindvip>)
- **Licença de software:** [PolyForm Noncommercial License 1.0.0](../../LICENSE) (`SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0`). Trata-se de uma licença *source-available* não comercial, e **não** de uma licença open source aprovada pela OSI.

| Caso de uso | Permitido? |
|---|---|
| Uso pessoal, estudos, pesquisa, hobby e projetos sem fins lucrativos | **Sim — Gratuito** |
| Inspecionar o código-fonte, relatar bugs e enviar pull requests | **Sim** *(veja as [Diretrizes de contribuição](../../CONTRIBUTING.md))* |
| Uso não comercial, modificação e redistribuição preservando intactos `LICENSE`, `NOTICE`, `TRADEMARK.md` e `THIRD_PARTY_NOTICES.md` | **Sim** *(nos termos da [PolyForm Noncommercial License 1.0.0](../../LICENSE))* |
| Uso comercial, revenda, cursos ou pacotes pagos, SaaS ou cobrança de taxas | **Não** — exige licença comercial por escrito (<contact@metamind.vip>) |
| Uso do nome ou logotipo **Meta Mind** em forks ou distribuições não oficiais | **Não** *(veja as [Diretrizes de marca](../../TRADEMARK.md))* |

- [Aviso de direitos autorais e atribuição](../../NOTICE)
- [Avisos de software de terceiros](../../THIRD_PARTY_NOTICES.md)
- [Política de privacidade](../../PRIVACY.md) · [Política de segurança](../../SECURITY.md) · [Diretrizes de marca](../../TRADEMARK.md)
- [Diretrizes de contribuição](../../CONTRIBUTING.md) · [Código de conduta](../../CODE_OF_CONDUCT.md) · [Guia de suporte](../../SUPPORT.md)
- **Aviso legal:** Projeto comunitário independente desenvolvido pela **Meta Mind**; não é afiliado, endossado nem patrocinado pela Google LLC. Google e Google Antigravity são marcas registradas da Google LLC.
