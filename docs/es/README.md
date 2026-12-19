# Context Monitor para Google Antigravity (`v3.5.1`) — por Meta Mind

[English](../../README.md) | [Tiếng Việt](../../README.vi.md) | [简体中文](../zh-CN/README.md) | [繁體中文](../zh-TW/README.md) | [日本語](../ja/README.md) | [한국어](../ko/README.md) | **Español** | [Français](../fr/README.md) | [Deutsch](../de/README.md) | [Português](../pt/README.md) | [Italiano](../it/README.md) | [Polski](../pl/README.md) | [Bahasa Indonesia](../id/README.md) | [ไทย](../th/README.md) | [हिन्दी](../hi/README.md)

[![Versión](https://img.shields.io/badge/versi%C3%B3n-3.5.1-4f8ff7)](#documentación)
[![Google Antigravity](https://img.shields.io/badge/Google%20Antigravity-Plugin%20%2B%20MCP%20App%20(SEP--1865)-34a853)](#cómo-funciona-context-monitor)
[![Idiomas](https://img.shields.io/badge/idiomas-15%20paquetes%20%2B%20Auto--Sync-9b72f2)](#sistema-multilingüe-15-idiomas)
[![Plataformas](https://img.shields.io/badge/plataformas-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-52525b)](#instalación-y-desinstalación)
[![Privacidad](https://img.shields.io/badge/privacidad-100%25%20local%20%C2%B7%200%20telemetr%C3%ADa-16794b)](../../PRIVACY.md)
[![Licencia](https://img.shields.io/badge/licencia-PolyForm--Noncommercial--1.0.0-e87d35)](../../LICENSE)

> **Autor:** David Pham · **Marca:** [Meta Mind](https://metamind.vip) · **Contacto:** <contact@metamind.vip> · **Telegram:** [t.me/metamindvip](https://t.me/metamindvip) · **Licencia:** [PolyForm Noncommercial License 1.0.0](../../LICENSE)

Monitor **en tiempo real**, en **15 idiomas**, **sin `npm`** y **exclusivamente local** para supervisar la ventana de contexto, el rendimiento del *prompt cache* y la telemetría de tokens de `/swarm` y subagentes en **Google Antigravity App**, **Antigravity IDE**, **Antigravity CLI** y **Terminal CLI** en Windows, macOS y Linux.

[Características principales](#características-principales) · [Cómo funciona](#cómo-funciona-context-monitor) · [15 idiomas](#sistema-multilingüe-15-idiomas) · [Instalación y desinstalación](#instalación-y-desinstalación) · [Terminal CLI](#modo-terminal-cli) · [Límites y privacidad](#límites-de-la-plataforma-y-privacidad) · [Compilar desde el código fuente](#contribución-y-compilación-desde-el-código-fuente) · [Licencia](#autoría-licencia-y-avisos-legales)

---

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Context Monitor para Google Antigravity — Panel lateral completo sin recortes en temas oscuro y claro" width="100%" />
</p>
<p align="center">
  <em>Vistas completas sin recortes a resolución 2× Retina renderizadas directamente desde <code>plugin/server/ui.html</code> — revisa las capturas a resolución completa: <a href="../assets/widget-full-dark.png">Tema oscuro</a> · <a href="../assets/widget-full-light.png">Tema claro</a> · <a href="../assets/widget-diagnostics-expanded.png">Diagnósticos expandidos</a>.</em>
</p>

---

## Un único núcleo en 4 superficies

Context Monitor distribuye paquetes precompilados sin dependencias externas que comparten un solo motor analítico (`lib/analyzer.mjs`), el diccionario de 15 idiomas (`lib/i18n.mjs`), la interfaz de archivo único (`ui.html`) y el estado local unificado:

| Superficie | Qué obtienes | Costo de tokens |
|---|---|---|
| **Antigravity App** | Panel lateral interactivo (`aux_pane`) y barra lateral global MCP App (`context-monitor_cm`), apertura automática en el turno 1 con recuperación tras minimizar la ventana, línea de estado opcional en el chat sin consumo de tokens, `Copiar /compact y seguir` y el comando `/context`. | **`0` tokens** en consultas de interfaz cada 2 s y líneas en chat |
| **Antigravity IDE** | Extensión nativa del IDE (desempaquetada y `.vsix` independiente): barra de estado permanente (`64.1% · 328.4K/512K` con avisos de advertencia y peligro), panel lateral localizado, emparejamiento de URI en Remote SSH/WSL y compatibilidad con Restricted Mode. | **`0` tokens** |
| **Antigravity CLI (`agy`)** | Herramienta de solo lectura `open_context_monitor` con filtrado de capacidades SEP-1865 (oculta y rechaza herramientas de escritura exclusivas de la app en clientes de solo texto), skill `/context` y hooks de ciclo de vida. | Resumen mínimo de 10 claves solo al invocarlo |
| **Terminal CLI (`cli.mjs`)** | Panel interactivo y monitor en vivo (`--watch`, `--oneline`, `--list`, `--json`) para PowerShell, Windows Terminal, macOS Terminal/iTerm2 y Linux/tmux. | **`0` tokens** |

---

## Características principales

- **Telemetría exacta en tiempo real y analizador incremental por desplazamiento de bytes:** Lee `input_tokens`, `cache_read_tokens`, `output_tokens` y eventos `CHECKPOINT` directamente del archivo local `transcript.jsonl` de Antigravity. Los procesos persistentes de MCP e IDE solo leen los bytes recién añadidos (`~4.1–6.4 ms` medidos en un registro sintético de 8.6 MB y 14,000 líneas).
- **15 idiomas con sincronización automática de configuración regional:** Usa el modo `Auto` por defecto (sincroniza con el idioma de Antigravity App o IDE y recurre a **English** si no hay coincidencia) e incluye un selector accesible por teclado con WAI-ARIA (`ES ▾` / `EN ▾`). Formatea cantidades con `K / M / B` a nivel internacional y `N / Tr / Tỷ` en vietnamita.
- **Desglose de suma exacta y reinicio en `CHECKPOINT`:** Muestra una barra apilada multicolor y una leyenda de suma exacta (`Mensajes`, `Herramientas MCP`, `Herramientas del sistema`, `Resumen Checkpoint`, `Prompt del sistema`, `Skills`, `Agentes personalizados`, `Memoria / Rules`, `Desde última actualización`, `Margen de compactación` del 8 %, `Espacio libre`) que reinicia los contadores dinámicos al ejecutarse un `CHECKPOINT`.
- **Centro de mando en vivo para subagentes y `/swarm`:** Lee `.system_generated/swarm/members.json`, `.system_generated/subagents/*.json` y las transcripciones hijas para mostrar insignias de estado real (`Activo`, `Esperando`, `Listo`, `Detenido`), barras de contexto por agente, actividad en curso, totales combinados del equipo y exención automática para que los umbrales del usuario nunca interrumpan a los trabajadores en segundo plano.
- **Detección universal de modelos y Orchestrator:** Normaliza identificadores de modelos (`Gemini 4 Neon (XHigh)`, `GPT-5.4`, `Claude` y futuros identificadores) con límites calibrados (`512K`, `1M`, `400K`, `200K`), expansión adaptativa del tope (`> 1.18×`) y seguimiento de traspasos de **Orchestrator** (`Planner → Executor`).
- **Suite de diagnósticos avanzados:** Pronóstico de ritmo de consumo (`~N turnos a compactar`), **Pasos con más tokens** con etiquetas causales de archivo o comando, salud del **Prompt Cache** con detección de caídas, **Consumo local de 5 h / 7 d** (por proyecto y modelo) e **Inspector de entorno** (servidores MCP, presupuesto de Rules, Skills, agentes personalizados, historial de compactación, crecimiento por turno y eventos de umbral).
- **Apertura automática en el turno 1 con recuperación tras minimizar:** Abre silenciosamente el panel lateral en el turno 1 de cada chat raíz nuevo en Antigravity App (omite IDE, CLI, subagentes, trabajadores `/swarm` e invocaciones explícitas de `/context`). Si la ventana estaba minimizada en el turno 1, reintenta con retroceso progresivo hasta 8 intentos y se detiene definitivamente en cuanto el panel se monta, respetando los cierres manuales con `×`.
- **`Copiar /compact y seguir` inteligente y hook `Stop`:** Copia exactamente `/compact` (8 caracteres, **sin espacio final**) para que al pegarlo se despliegue la etiqueta azul nativa `compact` de Antigravity (`Enter` → `Enter` ejecuta la compactación `CHECKPOINT` nativa), mientras arma una marca de un solo uso con vigencia de 15 minutos en el hook `Stop` para reanudar la tarea automáticamente al terminar.
- **Aislamiento por ventana y por conversación:** Cada ventana de chat mantiene su propio bloqueo (`🔒 Este chat`), preferencias independientes por sesión, archivo de estado aislado `conv/<id>.json` y bloqueo de archivos entre procesos (`withStateLock`). Al abrir manualmente desde `+ → Context Monitor`, detecta inicios sin conversación vinculada (`bindingSource: 'fallback'`) y cambia a seguimiento del último chat activo en lugar de fijarse por error a otro proyecto.
- **Temas Oscuro, Claro y Alto Contraste WCAG-AA:** Sincroniza con el tema del host, mantiene una relación de contraste `>= 4.5:1` en modos oscuro, claro, alto contraste y *Forced Colors*, integra la identidad visual dual de **Meta Mind** y se adapta sin desbordamiento horizontal a paneles estrechos de `220–360px`.

---

## Cómo funciona Context Monitor

Context Monitor se ejecuta íntegramente de forma local con separación estricta entre el análisis de solo lectura y la persistencia mínima de preferencias del lado del host. Para una explicación paso a paso en español, consulta la [Guía detallada de uso, funcionamiento y solución de problemas](./GUIDE.md), así como la [Guía técnica en inglés](../HOW_IT_WORKS.md), la [Arquitectura del sistema](../ARCHITECTURE.md) y los [Contratos de datos y esquemas](../DATA_CONTRACTS.md).

```mermaid
flowchart TB
  subgraph Host["Google Antigravity (App · IDE · CLI)"]
    CHAT["Ventanas de chat, Subagents y Swarm"]
    PANEL["Panel lateral App / Barra lateral IDE / Terminal CLI"]
  end

  subgraph Brain["Registros locales y archivos del espacio de trabajo (solo lectura)"]
    TR["~/.gemini/antigravity*/brain/<id>/.system_generated/logs/transcript.jsonl"]
    SW["swarm/members.json y subagents/*.json"]
    ENV["Rules (GEMINI.md / AGENTS.md), Skills, Agentes, config MCP"]
  end

  subgraph Plugin["Motor Context Monitor (100 % local · 0 telemetría)"]
    AN["lib/analyzer.mjs\n(Analizador incremental de solo lectura + i18n 15 idiomas)"]
    MCP["server/mcp-server.bundle.mjs\n(MCP App SEP-1865 · CSP estricta · Lista blanca de 10 claves)"]
    HK["hooks/track-context.mjs\n(SessionStart · PreInvocation · PostInvocation · Stop)"]
    ST["Estado unificado ($PLUGIN_DATA ↔ ~/.gemini/config/context-monitor-state/)\nprefs.json · active.json · guard-history.json · conv/<id>.json"]
  end

  CHAT -- "Eventos de ciclo de vida" --> HK
  PANEL <-- "Puente JSON-RPC / Webview (0 tokens de IA)" --> MCP
  MCP --> AN
  HK --> AN
  AN -- "Solo lectura (contención realpathSync)" --> TR & SW & ENV
  HK -- "Escrituras atómicas con bloqueo" --> ST
  MCP -- "Solo preferencias / Guardia / Compact-Continue" --> ST
```

### Mecánica operativa paso a paso

1. **Medición exacta del contexto (`PLANNER_RESPONSE`):**
   - Antigravity escribe cada turno del modelo en una transcripción JSONL local dentro de `~/.gemini/antigravity/brain/`, `~/.gemini/antigravity-ide/brain/` o `~/.gemini/antigravity-cli/brain/`. Cada ruta candidata se verifica sobre el **archivo final resuelto** mediante contención con `realpathSync` dentro de esos tres directorios (los enlaces simbólicos o *junctions* que apunten fuera son rechazados).
   - La ocupación activa de la ventana de contexto se lee directamente del último paso `PLANNER_RESPONSE` distinto de cero:
     `currentContextTokens = input_tokens + cache_read_tokens`
   - `analyzeConversation()` es estrictamente de solo lectura: el sondeo de la interfaz cada 2 segundos (8 s en segundo plano) realiza **cero escrituras en disco** y **cero llamadas a modelos**.
2. **Desglose de suma exacta y ciclos `CHECKPOINT`:**
   - La carga estática (`Rules` medidas 1:1 hasta el presupuesto de `20K` de Antigravity, `Skills`, `Agentes personalizados`, `Prompt del sistema` y esquemas `MCP`) permanece sin escalar.
   - Las categorías dinámicas (`Mensajes`, `Herramientas MCP`, `Herramientas del sistema`, `Resumen Checkpoint` y `Desde última actualización`) se escalan proporcionalmente para que las filas activas sumen exactamente `currentContextTokens` al entero exacto.
   - Cuando se ejecuta un `CHECKPOINT` nativo, los acumuladores dinámicos se reinician y `awaitingPostCheckpoint` retiene las alertas hasta recibir la primera lectura positiva del nuevo ciclo.
3. **`Copiar /compact y seguir` compatible con el editor de mensajes de Antigravity:**
   - Antigravity solo activa la compactación nativa `CHECKPOINT` cuando `/compact` se selecciona desde su etiqueta emergente azul de comando slash (pegar `/compact ` con espacio final o `/compact <instrucción>` envía texto plano sin compactar).
   - Pulsar **`Copiar /compact y seguir`** copia exactamente **`/compact`** (8 caracteres, sin espacio final) para que al pegarlo se abra inmediatamente el selector azul (`Enter` elige la etiqueta → `Enter` compacta), y llama a la herramienta exclusiva de la app `app_set_compact_continue` para armar una marca única de 15 minutos en `conv/<id>.json`. Al finalizar el `CHECKPOINT`, el hook `Stop` consume atómicamente la marca y devuelve `{"decision": "continue", "reason": "<instrucción localizada de reanudación>"}`.
4. **Guardia de umbral sin bloqueo al usuario y seguridad para trabajadores hijos:**
   - El modo predeterminado (`auto_compact`) inserta un aviso breve sin bloquear nunca la conversación.
   - El modo opcional `pause_at_limit` solo puede pausar bucles internos de herramientas (`invocationNum >= 1`), como máximo una vez por ciclo de checkpoint: **nunca** bloquea `invocationNum === 0` (tu propio mensaje) y **siempre** exime a subagentes y trabajadores `/swarm`.
5. **Diagnósticos profundos e Inspector de entorno:**
   - Los 8 paneles desplegables de diagnóstico están disponibles en un clic sin recargar el indicador principal:

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Context Monitor — Los 8 paneles de diagnóstico profundo y el Inspector de entorno expandidos" width="480" />
</p>

---

## Sistema multilingüe (15 idiomas)

Context Monitor incluye **15 paquetes de idioma sin dependencias** dentro de `plugin/lib/i18n.mjs`, con sincronización automática con el idioma del host y respaldo en inglés:

<p align="center">
  <img src="../assets/widget-multilingual-showcase.png" alt="Context Monitor — Selector de 15 idiomas y localización en vivo" width="100%" />
</p>

### Cómo funciona la sincronización automática de idioma

1. **Modo `Auto` por defecto (`language: "auto"`):**
   - Detecta la configuración regional activa desde Antigravity App (`hostContext.locale`) o Antigravity IDE (`vscode.env.language`), normaliza etiquetas BCP-47 (por ejemplo, `es-MX` / `es-AR` / `es-ES` → `es`, `zh-Hant-TW` / `zh-HK` → `zh-TW`, `zh-CN` / `zh-SG` → `zh-CN`, `pt-BR` → `pt`) y recurre a **English (`EN`)** para cualquier idioma no incluido.
2. **Cambio manual instantáneo en 1 clic (selector `ES ▾` / `EN ▾` en la cabecera):**
   - Menú `role="listbox"` conforme a WAI-ARIA con soporte completo de teclado (`ArrowUp`, `ArrowDown`, `Home`, `End`, `Enter`, `Space` y `Escape`) y conservación del foco entre actualizaciones.
   - Se guarda de forma global en `prefs.json` y se sincroniza bidireccionalmente entre **Antigravity App**, **Antigravity IDE** y **Terminal CLI**.
3. **Localización unificada y formato numérico regional:**
   - Traduce todas las superficies desde el mismo diccionario: panel lateral, barra de estado y tooltip del IDE, línea de tokens en el chat, alertas de umbral, instrucción de reanudación tras `/compact`, resumen `/context`, **Copiar informe** y `cli.mjs --lang <código>`.
   - Formatea abreviaturas compactas con **`K / M / B`** y punto decimal en 14 idiomas (`328.4K`, `1.48M`, `64.1%`) y **`N / Tr / Tỷ`** con coma decimal en vietnamita (`328,4 N`, `1,48 Tr`, `64,1%`), utilizando `Intl.NumberFormat` nativo (`es-ES`, `en-US`, etc.) en los valores enteros exactos.

| Código | Nombre nativo | Configuración (`Intl`) | Unidades | Código | Nombre nativo | Configuración (`Intl`) | Unidades |
|---|---|---|---|---|---|---|---|
| `EN` | English *(predeterminado)* | `en-US` | `K / M / B` | `PT` | Português (Brasil) | `pt-BR` | `K / M / B` |
| `VI` | Tiếng Việt | `vi-VN` | `N / Tr / Tỷ` | `HI` | हिन्दी | `hi-IN` | `K / M / B` |
| `ID` | Bahasa Indonesia | `id-ID` | `K / M / B` | `TH` | ไทย | `th-TH` | `K / M / B` |
| `DE` | Deutsch | `de-DE` | `K / M / B` | `JA` | 日本語 | `ja-JP` | `K / M / B` |
| `ES` | Español | `es-ES` | `K / M / B` | `ZH-CN` | 简体中文 | `zh-CN` | `K / M / B` |
| `FR` | Français | `fr-FR` | `K / M / B` | `ZH-TW` | 繁體中文 | `zh-TW` | `K / M / B` |
| `IT` | Italiano | `it-IT` | `K / M / B` | `KO` | 한국어 | `ko-KR` | `K / M / B` |
| `PL` | Polski | `pl-PL` | `K / M / B` | | | | |

---

## Límites de la plataforma y privacidad

Context Monitor respeta estrictamente los límites documentados de los complementos de Google Antigravity (consulta [Límites de la plataforma y lecciones aprendidas](../PLATFORM_BOUNDARIES.md) y la [Política de privacidad](../../PRIVACY.md)):

| Capacidad | Estado | Comportamiento técnico exacto |
|---|---|---|
| Tokens exactos de contexto, aciertos de caché, salida, `/swarm` y subagentes en tiempo real | **Compatible** | Leído directamente de los archivos locales `transcript.jsonl`, `swarm/members.json` y `subagents/*.json` de Antigravity. |
| Totales locales móviles de 5 h y 7 d (por proyecto y modelo) | **Compatible** | Suma local de las transcripciones de sesión almacenadas en tu dispositivo (no es la cuota oficial `%` de tu cuenta de Google AI). |
| Porcentaje oficial de cuota semanal o de 5 h de la cuenta de Google AI | **No se declara** | Es privado de Google y Antigravity no ofrece API pública. Context Monitor nunca consulta endpoints internos no documentados; revisa el indicador nativo **Usage** en Antigravity para el porcentaje de cuota de tu cuenta. |
| Activar la compactación nativa `CHECKPOINT` desde un botón o hook | **No es posible en App** | Comprobado en Antigravity App: ni `app.sendMessage('/compact')` ni los sidecars disparan la compactación nativa. En su lugar, **Copiar /compact y seguir** copia los 8 caracteres exactos `/compact` (sin espacio final) para compactar con 2 teclas (`Ctrl+V` / `⌘V` → `Enter` → `Enter`) y usa un hook `Stop` de un solo uso con vigencia de 15 minutos para reanudar después. |
| Tráfico saliente a Internet, telemetría o analítica | **Cero (`0`)** | Sin servidores remotos ni peticiones salientes: `_meta.ui.csp` declara listas vacías (`connectDomains: []`, `resourceDomains: []`, `frameDomains: []`, `baseUriDomains: []`), CSP autónoma con hash SHA-256 en compilación y Zod con `jitless: true` (`0` infracciones de CSP verificadas en Chrome). Los enlaces de **Meta Mind** en el pie de página (`https://t.me/metamindvip` y `https://metamind.vip`) solo se abren en el navegador externo si haces clic explícitamente en ellos. |
| Minimización de datos visibles para el modelo (`open_context_monitor`) | **Estricta** | Devuelve al LLM únicamente una lista blanca estricta de 10 claves numéricas, omitiendo títulos de chat, prompts originales, rutas locales, nombres de equipo, comandos o URL de MCP y otras conversaciones. |
| Edición de `~/.gemini/config/config.json` | **Nunca** | Antigravity descubre automáticamente `~/.gemini/config/plugins/context-monitor/`; Context Monitor solo lee `config.json` para detectar complementos desactivados. |
| Protección de tus mensajes y agentes en segundo plano | **Garantizada** | Nunca bloquea `invocationNum === 0` (tu propio mensaje) y exime siempre a subagentes hijos y trabajadores `/swarm`. |

---

## Instalación y desinstalación

### Requisitos previos

- **Usuarios finales (paquete precompilado sin `npm`):** Google Antigravity y **Node.js 18+** (`node -v`). No se requiere `npm install` ni herramientas de compilación.
- **Colaboradores que compilan desde el código fuente:** **Node.js 20+** (requerido por `@modelcontextprotocol/ext-apps@1.7.5`, que declara `engines.node >= 20`).

Comprueba primero tu versión de Node.js:

```bash
node -v
```

**Resultado esperado:** Muestra `v18.x.x` o superior (por ejemplo, `v20.20.2` o `v22.24.0`).

### Opción 1 — Instalar desde un repositorio clonado o archivo extraído (recomendado)

Este procedimiento funciona directamente desde cualquier clon local de Git o archivo ZIP/tarball descargado de GitHub, incluso si la ruta contiene espacios.

1. Abre una terminal y sitúate en la carpeta del repositorio clonado o extraído:
   - **macOS / Linux (Bash):**
     ```bash
     cd "/path/to/context-monitor"
     ```
   - **Windows (PowerShell):**
     ```powershell
     Set-Location "C:\path\to\context-monitor"
     ```
2. *(Opcional)* Previsualiza todos los pasos de instalación sin modificar ningún archivo:
   ```bash
   node "./install.mjs" --dry-run
   ```
3. Ejecuta el instalador sin `npm`:
   - **macOS / Linux (Bash):**
     ```bash
     node "./install.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node ".\install.mjs"
     ```

**Resultado esperado:** El instalador valida previamente los destinos y `extensions.json` del IDE, prepara y verifica el paquete en un directorio temporal (archivos obligatorios no vacíos, sintaxis JS, contrato MCP stdio en vivo `initialize` + `tools/list` con `1` herramienta en modo solo texto y `5` herramientas en modo MCP Apps UI, más paridad en vivo de `resources/read` con `server/ui.html`) antes de intercambiarlo en `~/.gemini/config/plugins/context-monitor/`, instala la extensión nativa de **Antigravity IDE** si se detecta (revirtiendo automáticamente los cambios en App, IDE y registro si falla el registro en el IDE) e imprime `[install] SUCCESS! Context Monitor is ready.` con código de salida `0`.

**Opciones disponibles para `install.mjs`:**
- `--dry-run`: Valida la propiedad del destino y `extensions.json` del IDE sin escribir archivos.
- `--skip-refresh`: Omite la notificación local de loopback `RefreshMcpServers`.
- `--skip-ide`: Instala únicamente el complemento de Antigravity App/CLI.
- `--target <ruta>`: Instala en una carpeta vacía o en una instalación existente de Context Monitor.
- `--ide-ext-dir <ruta>`: Instala la extensión del IDE en una carpeta de extensiones específica.

### Opción 2 — Instalar directamente desde GitHub (clonación e instalación en un paso)

Clona el repositorio oficial en una carpeta temporal, ejecuta el instalador sin `npm` y limpia la carpeta automáticamente al finalizar:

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

### Opción 3 — Instalar con Antigravity CLI (`agy plugin`) o copia manual

Según la [guía Build Plugins de Google Antigravity](https://antigravity.google/docs/build-plugins/), ejecuta desde la raíz del repositorio:

```bash
# Validar estrictamente frente al esquema de complementos de Google Antigravity
agy plugin validate --strict ./plugin

# Instalar el paquete mediante la CLI oficial de Antigravity
agy plugin install ./plugin

# Comprobar la instalación
agy plugin list
```

También puedes copiar manualmente la carpeta `plugin/` a:
- **Global (todos los espacios de trabajo):** `~/.gemini/config/plugins/context-monitor/`
- **Ámbito de proyecto (un solo espacio de trabajo):** `.agents/plugins/context-monitor/`

*(Nota: superar el validador local estricto `agy plugin validate --strict ./plugin` verifica el formato del paquete en local y **no implica** aprobación en Google Marketplace. Además, las instalaciones directas con `agy plugin` o copia manual ejecutan `"command": "node"` desde `plugin/mcp_config.json` y requieren Node.js 18+ en `PATH`; los hooks incluyen los lanzadores `bin/run-node.cmd` y `bin/run-node.sh`.)*

### Opción 4 — Instalar la extensión independiente `.vsix` para Antigravity IDE

1. En Antigravity IDE, abre **Extensions → `...` → Install from VSIX...**.
2. Selecciona `ide-extension/dist/context-monitor-ide.vsix` (o el archivo `.vsix` descargado desde GitHub Releases).
3. Ejecuta **Developer: Reload Window** (`Ctrl+Shift+P` en Windows/Linux o `Cmd+Shift+P` en macOS).

### Abrir Context Monitor después de instalar

- Escribe **`/context`** en cualquier chat de Antigravity (o haz clic en **`+` → Context Monitor** en el panel lateral), o pulsa el icono de **Context Monitor** o el indicador de la barra de estado en Antigravity IDE.
- Tus preferencias se guardan en el directorio de estado propio del complemento (`~/.gemini/antigravity/plugin_data/context-monitor/` para instalaciones de Marketplace/`agy` o `~/.gemini/config/context-monitor-state/` para GitHub App, IDE y Terminal CLI), con sincronización bidireccional de `prefs.json` entre ambas ubicaciones.

### Desinstalación y eliminación opcional de datos

La desinstalación predeterminada elimina el código instalado del complemento y **conserva** tus preferencias y datos de sesión —incluidos los datos heredados `.state/` de instalaciones anteriores— para que reinstalar o seguir usando otra superficie (App o IDE) nunca borre tu configuración.

#### Precedencia de rutas de estado y opciones de desinstalación

Context Monitor resuelve su directorio de estado activo en este orden exacto de precedencia:

1. `CONTEXT_MONITOR_STATE_DIR` (cuando se configura explícitamente); si no existe,
2. `PLUGIN_DATA` o `ANTIGRAVITY_PLUGIN_DATA` del host (habitualmente `~/.gemini/antigravity/plugin_data/context-monitor/` en instalaciones de Marketplace / `agy plugin`); si no existe,
3. `~/.gemini/config/context-monitor-state/` (compartido por la instalación de App desde GitHub, Antigravity IDE y Terminal CLI).

| Modo u opción | Comportamiento exacto verificado |
|---|---|
| **Desinstalación predeterminada** *(sin `--remove-data`)* | Elimina el complemento de App instalado y la extensión predeterminada de Antigravity IDE detectada mientras **conserva** los directorios de estado externos. Si la carpeta del complemento aún contiene archivos heredados en `.state/` (`prefs.json`, `sessions.json`, `active.json`, `guard-history.json` o `conv/*.json`), los migra al directorio de estado resuelto (o a la carpeta contigua `<destino>.state-preserved` en destinos personalizados sin variable dedicada) y verifica el hash SHA-256 de cada archivo antes de eliminar la carpeta del complemento. Si detecta un conflicto con un archivo distinto en destino, un bloqueo de archivo o un error de copia o respaldo, termina con código distinto de `0`, mantiene los archivos originales intactos e informa de lo que quedó pendiente. |
| **`--dry-run`** | Ejecuta exactamente las mismas comprobaciones de propiedad, alcance de destino personalizado, ruta de estado resuelta y conflictos de `.state/` heredado que una desinstalación real, mostrando las acciones previstas sin modificar ningún archivo. |
| **`--remove-data`** | Elimina **únicamente el único directorio de estado propio resuelto** para esa instalación (siguiendo la precedencia de 3 niveles anterior), además de cualquier `.state/` heredado dentro de la carpeta eliminada del complemento. **Nota sobre copias espejo del host o compartidas:** Si usaste tanto Marketplace/`agy` (`~/.gemini/antigravity/plugin_data/context-monitor/`) como GitHub App/IDE/CLI (`~/.gemini/config/context-monitor-state/`), ejecutar `--remove-data` en un terminal estándar elimina `~/.gemini/config/context-monitor-state/` y deja intacto `~/.gemini/antigravity/plugin_data/context-monitor/` (y viceversa cuando `PLUGIN_DATA` o `ANTIGRAVITY_PLUGIN_DATA` está definida). El comando muestra cualquier ruta espejo no eliminada para que puedas borrarla manualmente si lo deseas. |
| **`--keep-prefs`** | Respalda el `prefs.json` legible más reciente dentro del alcance de la instalación en `~/.gemini/config/context-monitor-prefs.backup.json` (o junto al destino/directorio personalizado), verifica tanto la validez JSON como la lectura de comprobación SHA-256 byte a byte, y aborta con código distinto de `0` sin borrar nada si el respaldo falla. |
| **Destinos personalizados** (`--target <ruta>`, `--ide-ext-dir <ruta>` o una copia personalizada autoinstalada) | Afectan **únicamente** a su propia instalación (ejecutar `--ide-ext-dir` sin `--target` deja intacto el complemento predeterminado de App). Pasar `--remove-data` sobre un destino personalizado se **rechaza** (termina con código distinto de `0` antes de desinstalar o tocar datos) salvo que `CONTEXT_MONITOR_STATE_DIR` resuelva a un directorio dedicado cuya **ruta real** no coincida ni se solape con el estado compartido (`~/.gemini/config/context-monitor-state/`), los datos del host (`~/.gemini/antigravity/plugin_data/context-monitor/`, `PLUGIN_DATA`, `ANTIGRAVITY_PLUGIN_DATA`), directorios protegidos, enlaces simbólicos o archivos ajenos. |

#### Instalación desde GitHub o copia local (`node install.mjs`)

`install.mjs` instala un `uninstall.mjs` autónomo dentro de `~/.gemini/config/plugins/context-monitor/`, por lo que puedes desinstalar incluso después de borrar el código fuente.

1. *(Opcional)* Previsualiza todas las acciones, migraciones de `.state/` y comprobaciones de alcance sin modificar archivos:
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --dry-run
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --dry-run
     ```
2. Ejecuta la desinstalación predeterminada (elimina el complemento de App y la extensión detectada del IDE; conserva el estado externo y migra `.state/` heredado con verificación SHA-256):
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"
     ```
3. *(Opcional)* Elimina el directorio de estado propio resuelto durante la desinstalación (añade `--keep-prefs` para respaldar y verificar con SHA-256 `prefs.json` antes de borrar):
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --remove-data --keep-prefs
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --remove-data --keep-prefs
     ```
   - Si también utilizaste Marketplace/`agy plugin` y deseas eliminar la copia restante de datos del host, borra únicamente `~/.gemini/antigravity/plugin_data/context-monitor/` (nunca borres el directorio padre `plugin_data/`).

**Resultado esperado:** En la desinstalación predeterminada, el comando elimina `~/.gemini/config/plugins/context-monitor/` (y el registro de extensión predeterminada del IDE), conserva o migra tu estado local con verificación SHA-256 y finaliza con código `0`. Si un archivo está bloqueado o hay un conflicto en `.state/`, finaliza con código distinto de `0`, mantiene los manifiestos y datos originales y muestra las rutas pendientes para que puedas resolverlo y reintentar.

#### Instalación mediante Google Antigravity Marketplace o `agy plugin`

1. Elimina el complemento en **Customizations > Installed** o ejecuta:
   ```bash
   agy plugin uninstall context-monitor
   ```
2. *(Opcional)* Para eliminar las copias de estado propias de Context Monitor, borra únicamente estos directorios específicos del complemento (nunca borres el directorio padre `plugin_data/`):
   - `~/.gemini/antigravity/plugin_data/context-monitor/`
   - `~/.gemini/config/context-monitor-state/`

#### Instalación independiente `.vsix` en Antigravity IDE

1. Desinstala **Context Monitor — Meta Mind** desde la vista Extensions del IDE y recarga la ventana.
2. *(Opcional)* Para eliminar el estado local compartido por IDE y CLI, borra `~/.gemini/config/context-monitor-state/` (y `~/.gemini/antigravity/plugin_data/context-monitor/` si también usaste Marketplace/`agy`).

---

## Modo Terminal CLI

Supervisa el uso de contexto directamente en **PowerShell, Windows Terminal, macOS Terminal/iTerm2 o Linux/tmux** con **0 tokens adicionales de IA**:

- **macOS / Linux (Bash):**
  ```bash
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --watch --lang es
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang es
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --list --lang es
  ```
- **Windows (PowerShell):**
  ```powershell
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --watch --lang es
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang es
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --list --lang es
  ```

| Opción | Descripción |
|---|---|
| `--watch`, `-w` | Actualiza continuamente el panel en vivo en la misma pantalla |
| `--interval <1..60>` | Intervalo de actualización en segundos para `--watch` (predeterminado: `2`) |
| `--oneline` | Resumen compacto de una línea para prompts de shell o barras de estado de `tmux` |
| `--list` | Lista conversaciones recientes del usuario en todos los espacios de trabajo (excluye trabajadores hijos) |
| `--conv <id>` | Selecciona una conversación por UUID específico |
| `--lang <código>` | Fuerza el idioma de salida (`es`, `en`, `vi`, `fr`, `de`, `pt`, `ja`, `ko`, `zh-CN` y más) |
| `--json` | Genera una instantánea JSON saneada (con secretos redactados y metadatos MCP reducidos al origen) |
| `--no-color` | Desactiva colores ANSI para redirección o registro en archivos |

---

## Rendimiento medido

*(Medido en Windows 11 x64, Node.js v26.5.0, con una transcripción JSONL sintética de 8.60 MB y 14,000 líneas):*
- **Acierto de caché en caliente (archivo sin cambios, proceso persistente MCP/IDE):** `~3.5–4.7 ms` (`parseTranscriptCached` evita la lectura de disco mediante la clave `(mtimeMs, size, ino)`).
- **Lectura incremental de 1 línea añadida (proceso persistente MCP/IDE):** `~4.1–6.4 ms` (lee solo los bytes nuevos a partir del último salto de línea confirmado en lugar de releer 8.60 MB).
- **Análisis completo en frío (8.60 MB / 14,000 líneas):** `~35–53 ms`.
- **Hook de ciclo de vida en frío (`node hooks/track-context.mjs` sobre 8.60 MB):** mediana de `~150 ms` (`140–162 ms` en 5 arranques en frío, incluyendo el inicio de Node.js y el análisis completo).

---

## Contribución y compilación desde el código fuente

**Requisitos para colaboradores:** **Node.js 20+** (`@modelcontextprotocol/ext-apps@1.7.5` declara `engines.node >= 20`) y `npm`.

Todos los artefactos listos para ejecución (`plugin/server/ui.html`, `plugin/server/mcp-server.bundle.mjs`, `ide-extension/dist/extension.cjs`, `ide-extension/dist/ui.html`, `ide-extension/dist/context-monitor-ide.vsix`) y `THIRD_PARTY_NOTICES.md` vienen precompilados para que los usuarios finales nunca necesiten ejecutar `npm install`.

GitHub Actions CI ejecuta dos niveles de verificación:
- **Comprobación de ejecución precompilada sin `npm`:** `windows-latest`, `macos-latest` y `ubuntu-latest` en **Node 18, 20 y 22**.
- **Compilación desde el código fuente, auditoría, paridad byte a byte y batería completa de regresión:** `windows-latest`, `macos-latest` y `ubuntu-latest` en **Node 20 y 22**.

Desde la raíz del repositorio:

```bash
# 1. Instalar dependencias fijadas y recompilar todos los paquetes y avisos (Node 20+)
cd plugin
npm ci
npm audit --omit=dev --package-lock-only
npm run build
cd ..

# 2. Ejecutar la batería completa de pruebas automatizadas
node tests/verify-all.mjs

# 3. Ejecutar el validador local de esquema y paridad en Node
node scripts/validate-plugin-fallback.mjs

# 4. Ejecutar el validador estricto oficial de Antigravity CLI (si agy está instalado)
agy plugin validate --strict plugin

# 5. Revisar diferencias y desplegar de forma segura en Antigravity App e IDE locales
node scripts/diff-with-live.mjs --check
node scripts/deploy-to-antigravity.mjs --dry-run
node scripts/deploy-to-antigravity.mjs
```

---

## Documentación

### Español
- [Guía detallada de uso, funcionamiento y solución de problemas (Español)](./GUIDE.md)

### Inglés (referencia técnica principal) y vietnamita
- [README principal en inglés](../../README.md) · [README en vietnamita](../../README.vi.md)
- [Cómo funciona Context Monitor (guía técnica y multilingüe)](../HOW_IT_WORKS.md)
- [Arquitectura del sistema](../ARCHITECTURE.md)
- [Contratos de datos y esquemas](../DATA_CONTRACTS.md)
- [Límites de la plataforma y lecciones aprendidas](../PLATFORM_BOUNDARIES.md)
- [Guía de solución de problemas](../TROUBLESHOOTING.md)
- [Lista de verificación de preparación para Marketplace](../MARKETPLACE_READINESS.md)
- [Guía de publicación en GitHub y Marketplace](../GITHUB_RELEASE_GUIDE.md)
- [Historial de cambios (Changelog)](../../CHANGELOG.md)

---

## Autoría, licencia y avisos legales

- **Autor y mantenedor:** David Pham — **Meta Mind** (<https://metamind.vip> · <contact@metamind.vip> · Telegram: <https://t.me/metamindvip>)
- **Licencia de software:** [PolyForm Noncommercial License 1.0.0](../../LICENSE) (`SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0`). Se trata de una licencia *source-available* no comercial, **no** de una licencia de código abierto aprobada por la OSI.

| Caso de uso | ¿Permitido? |
|---|---|
| Uso personal, estudio, investigación, afición y proyectos sin ánimo de lucro | **Sí — Gratuito** |
| Inspeccionar el código fuente, informar errores y abrir pull requests | **Sí** *(consulta las [Guías de contribución](../../CONTRIBUTING.md))* |
| Uso no comercial, modificación y redistribución conservando intactos `LICENSE`, `NOTICE`, `TRADEMARK.md` y `THIRD_PARTY_NOTICES.md` | **Sí** *(según los términos de [PolyForm Noncommercial License 1.0.0](../../LICENSE))* |
| Uso comercial, reventa, cursos o paquetes de pago, SaaS o cobro de tarifas | **No** — requiere una licencia comercial por escrito (<contact@metamind.vip>) |
| Uso del nombre o logotipo de **Meta Mind** en bifurcaciones o distribuciones no oficiales | **No** *(consulta las [Directrices de marca](../../TRADEMARK.md))* |

- [Aviso de derechos de autor y atribución](../../NOTICE)
- [Avisos de software de terceros](../../THIRD_PARTY_NOTICES.md)
- [Política de privacidad](../../PRIVACY.md) · [Política de seguridad](../../SECURITY.md) · [Directrices de marca](../../TRADEMARK.md)
- [Guías de contribución](../../CONTRIBUTING.md) · [Código de conducta](../../CODE_OF_CONDUCT.md) · [Guía de soporte](../../SUPPORT.md)
- **Aviso legal:** Proyecto comunitario independiente desarrollado por **Meta Mind**; no está afiliado, respaldado ni patrocinado por Google LLC. Google y Google Antigravity son marcas comerciales de Google LLC.
