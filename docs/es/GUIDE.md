# Guía detallada, funcionamiento interno y solución de problemas — Context Monitor (`v3.6.0`)

[← Resumen e inicio rápido](./README.md) | [English Technical Guide](../HOW_IT_WORKS.md) | [Tiếng Việt](../vi/HUONG_DAN_CHI_TIET.md)

Esta guía explica de forma clara y **técnicamente precisa** cómo calcula **Context Monitor** el uso real de tokens dentro de Google Antigravity, qué muestra cada sección de la interfaz, cómo opera el sistema automático de 15 idiomas y cómo resolver los problemas más frecuentes.

---

## 1. Cómo lee y calcula Context Monitor los tokens exactos

Context Monitor **no intercepta tráfico de red**, **no interfiere con las API** y **no realiza llamadas ocultas a modelos de IA**. Opera como un observador local de solo lectura sobre los archivos estructurados (`transcript.jsonl`) que Google Antigravity guarda en tu equipo:

1. **Contención estricta en 3 directorios raíz (`realpathSync`):**
   - Solo inspecciona los tres directorios de registros de Google Antigravity:
     - `~/.gemini/antigravity/brain/` (Antigravity App)
     - `~/.gemini/antigravity-ide/brain/` (Antigravity IDE)
     - `~/.gemini/antigravity-cli/brain/` (Antigravity CLI)
   - Prioriza siempre el archivo compacto `transcript.jsonl` frente a `transcript_full.jsonl` (entre 2× y 3× más pequeño).
   - Cada ruta candidata se valida sobre el **archivo final resuelto** mediante `fs.realpathSync()` verificando su permanencia estricta dentro de esas tres carpetas; cualquier enlace simbólico o *junction* de Windows que apunte al exterior es rechazado.
2. **Analizador incremental por desplazamiento de bytes (`parseTranscriptCached`):**
   - En sesiones extensas (por ejemplo, 8.6 MB y 14,000 líneas), el motor no vuelve a leer el archivo completo cada 2 segundos. Guarda en caché `(mtimeMs, size, ino)` junto con huellas digitales del final y la zona media del archivo, y salta directamente al último desplazamiento de byte confirmado para decodificar únicamente las líneas recién añadidas (`~4–6 ms`). Si el archivo se trunca o reescribe, realiza automáticamente un análisis limpio desde cero.
3. **Fórmula exacta de ocupación de contexto (`PLANNER_RESPONSE`):**
   - Toma el paso `PLANNER_RESPONSE` más reciente con contexto positivo (`input_tokens + cache_read_tokens > 0`), ignorando pasos transitorios con `0` tokens por error o en vuelo para evitar parpadeos a cero:
     - **Contexto activo exacto:** `currentContextTokens = input_tokens + cache_read_tokens`
     - **Tasa de acierto de caché:** `(cache_read_tokens / currentContextTokens) × 100%`
     - **Porcentaje ocupado:** `(currentContextTokens / límite efectivo) × 100%`
4. **Desglose de suma exacta y reinicio por `CHECKPOINT`:**
   - La carga estática (`Memoria / Rules` medida 1:1 desde `GEMINI.md`, `AGENTS.md` y `.agents/rules/` hasta el presupuesto de `20K` de Antigravity, más `Skills`, `Agentes personalizados`, `Prompt del sistema` y esquemas `MCP`) se mantiene sin escalar.
   - Las categorías dinámicas (`Mensajes`, `Herramientas MCP`, `Herramientas del sistema`, `Resumen Checkpoint` y `Desde última actualización`) se ajustan proporcionalmente para que la suma de las filas activas coincida al entero exacto con `currentContextTokens`.
   - Al usar el límite nativo del modelo (`Auto`), se muestra un **Margen de compactación del 8 %** acotado al espacio disponible para que la barra apilada nunca supere el 100 %.
   - Cuando se ejecuta `/compact` (generando un paso `CHECKPOINT` explícito o una caída inferida `> 35 %` por encima de `60K`), los acumuladores dinámicos se reinician y `awaitingPostCheckpoint` retiene las alertas de umbral hasta que llegue la primera lectura positiva del nuevo ciclo.
5. **Detección universal de modelos y Orchestrator:**
   - Normaliza automáticamente los identificadores actuales y futuros (`Gemini 4 Neon (XHigh)` = `512K`, otros Gemini = `1M`, `GPT-4.1` = `1M`, `GPT-5` = `400K`, `Claude` = `200K`) con protección adaptativa del techo (`> 1.18×`) para que pequeños desbordamientos previos a la compactación no dupliquen erróneamente la ventana, y detecta los traspasos multimodelo de **Orchestrator** (`Planner → Executor`).

---

## 2. Recorrido por las 4 zonas de la interfaz

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Context Monitor — Vista completa del panel lateral en temas oscuro y claro" width="100%" />
</p>

### Zona 1 — Entorno y consumo local (`Entorno`)
- **Identidad Meta Mind y aislamiento por ventana:** La insignia **`🔒 Este chat`** confirma que este panel lateral está vinculado exclusivamente a tu ventana de chat actual y no saltará a otros proyectos abiertos.
- **Selector de idioma (`ES ▾` / `EN ▾`):** Haz clic o navega con teclado (`ArrowUp`, `ArrowDown`, `Home`, `End`, `Enter`, `Space`, `Escape`) para alternar entre `Auto (Sincronizar Antigravity)` y cualquiera de los 15 idiomas.
- **Tarjeta `⚡ Orchestrator`:** Aparece automáticamente cuando Antigravity coordina múltiples modelos (`Planner → Executor`), mostrando los traspasos y el tope de ventana compartido.
- **Tarjeta `Consumo local (todos los proyectos)` (7 d y 5 h):** Suma los tokens reales de todas las sesiones almacenadas en tu equipo e incluye **`Desglose por proyecto y modelo`**. *(Nota transparente: son totales locales calculados a partir de tus registros de sesión, no el `%` oficial de cuota de tu cuenta de Google AI.)*
- **Dos interruptores rápidos:**
  - `Línea de tokens en chat`: Inserta una línea compacta de progreso dentro del flujo del chat sin enviarla al modelo (`0` tokens de IA).
  - `Abrir al iniciar chat nuevo`: Abre automáticamente el panel lateral en el turno 1 de cada chat raíz nuevo en Antigravity App (omite IDE, CLI, subagentes y trabajadores `/swarm`).

### Zona 2 — Centro de mando de Subagents y `/swarm` (`Subagents (este chat)`)
- Se muestra automáticamente cuando la conversación actual lanza subagentes o un `/swarm`.
- Lee las fuentes locales reales `.system_generated/swarm/members.json`, `.system_generated/subagents/*.json` y las transcripciones hijas mediante una caché LRU-64.
- Presenta el estado en vivo (`Activo`, `Esperando`, `Listo`, `Detenido`), rol, última acción, modelo, turnos, duración, barra de contexto individual y totales combinados del equipo (`Hijos` y `Equipo`).
- **Exención total de guardia:** Antes de inspeccionar cualquier turno, Context Monitor verifica el vínculo padre-hijo en todos los directorios `brain/` para garantizar que los subagentes y trabajadores `/swarm` nunca sean pausados por los límites del usuario.

### Zona 3 — Contexto de esta sesión (`Contexto de esta sesión`)
- **Barra apilada multicolor y pronóstico (`+X/turno · ~N turnos a compactar`):** Estima la velocidad de crecimiento con filtrado robusto (mediana combinada) y cuántos turnos aproximados faltan para llegar al umbral o a la compactación.
- **Controles `Límite de umbral` y `Al llegar al límite`:**
  - Puedes definir un umbral propio para esta conversación o pulsar **`Guardar como predeterminado`** para aplicarlo a chats futuros.
  - El modo predeterminado **`Aviso breve y sugerir /compact (no compacta)`** mantiene siempre el chat fluido sin bloquearlo.
  - El modo opcional **`Pausar bucle al límite`** solo pausa bucles internos de herramientas (`invocationNum >= 1`) una única vez por ciclo de checkpoint y **nunca bloquea** tus propios mensajes (`invocationNum === 0`).
  - El modo **`Solo avisar (sin pausa)`** muestra una alerta visual roja sin intervenir.
- **Tres tarjetas KPI:** `Entrada nueva` (tokens frescos sin caché del último turno), `Lectura cache` (tokens servidos desde caché + tasa actual y promedio de sesión `Prom`, con alerta automática si cae el caché) y `Salida (chat)` (último turno y acumulado de la sesión).
- **Botones `Copiar /compact y seguir` y `Compact /parar`:**
  - **`Copiar /compact y seguir`** copia exactamente los 8 caracteres `/compact` (sin espacio final) y activa una bandera de un solo uso de 15 minutos en `conv/<id>.json`. Al pegar (`Ctrl+V` en Windows/Linux o `⌘V` en macOS), aparece el chip azul nativo `compact`: pulsa `Enter` para seleccionarlo y `Enter` para compactar. Cuando termina el `CHECKPOINT`, el hook `Stop` consume la bandera e indica automáticamente al agente que continúe la tarea.
  - **`Compact /parar`** copia `/compact` y desactiva la continuación automática para que el agente espere tu siguiente instrucción tras compactar.

### Zona 4 — Los 8 paneles de diagnóstico profundo

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Context Monitor — Los 8 paneles de diagnóstico profundo expandidos" width="460" />
</p>

1. **Pasos con más tokens:** Los 5 pasos que más han hecho crecer el contexto en el ciclo actual, indicando el archivo leído/editado o el comando ejecutado.
2. **Herramientas MCP:** Servidores MCP activos indicando si se cargan en modo `precarga` o `bajo demanda`.
3. **Memoria / Rules:** Archivos `GEMINI.md`, `AGENTS.md` y `.agents/rules/` con su tamaño frente al presupuesto de `20K` tokens.
4. **Skills detectados:** Lista de skills con metadatos cargados.
5. **Agentes personalizados:** Subagentes personalizados detectados en tu entorno.
6. **Historial de compactación:** Registro de eventos `CHECKPOINT` reales (`antes → después`).
7. **Crecimiento por turno:** Evolución gráfica de la ventana de contexto a lo largo de los turnos recientes del modelo.
8. **Eventos de umbral (este chat):** Historial aislado de avisos o pausas ocurridos únicamente en esta conversación.

---

## 3. Sistema automático de 15 idiomas (`plugin/lib/i18n.mjs`)

<p align="center">
  <img src="../assets/widget-multilingual-showcase.png" alt="Context Monitor — Selector de 15 idiomas y sincronización automática" width="100%" />
</p>

Los 15 paquetes de idioma están integrados sin dependencias externas en `plugin/lib/i18n.mjs` y se comparten de forma idéntica en todas las superficies: panel lateral de App, barra de estado y barra lateral de IDE, línea de tokens en chat, alertas de umbral, instrucción de reanudación tras `/compact`, resumen `/context`, **Copiar informe** y **Terminal CLI (`--lang`)**.

### Orden de prioridad en la resolución del idioma

1. **Bandera explícita de CLI** (`cli.mjs --lang <código>`, por ejemplo `--lang es`) — solo para Terminal CLI.
2. **Selección manual del usuario** mediante el selector `ES ▾` / `EN ▾` (almacenada globalmente en `prefs.json` con sincronización bidireccional entre App, IDE y CLI).
3. **Modo `Auto` (`language: "auto"`):** Lee `hostContext.locale` en Antigravity App o `vscode.env.language` en Antigravity IDE, normaliza variantes BCP-47 (`es-ES` / `es-MX` / `es-419` → `es`, `zh-TW` / `zh-HK` / `zh-Hant` → `zh-TW`, `zh-CN` / `zh-SG` → `zh-CN`, `pt-BR` → `pt`, etc.).
4. **Idioma de respaldo:** **English (`en`)** si la configuración regional del host no coincide con ninguno de los 15 idiomas.

### Formato numérico y accesibilidad

- En español y otros 13 idiomas internacionales, las cifras compactas usan `K / M / B` con punto decimal (`328.4K`, `1.48M`, `64.1%`), mientras que los tooltips exactos utilizan el formato nativo `Intl.NumberFormat` (`es-ES`). En vietnamita (`vi`) se emplean `N / Tr / Tỷ` con coma decimal (`328,4 N`).
- El selector de idioma implementa `role="listbox"` con navegación completa por teclado y preservación del foco durante las actualizaciones cada 2 segundos.

---

## 4. Solución de problemas (7 casos frecuentes)

### 1. Después de actualizar, el panel lateral sigue mostrando la versión anterior
- Antigravity mantiene en caché el HTML del panel lateral mientras la pestaña permanece abierta.
- **Solución:** Haz clic en **`×`** para cerrar la pestaña de **Context Monitor** y vuelve a abrirla escribiendo `/context` (o desde `+` → **Context Monitor**).

### 2. macOS: El servidor MCP o los hooks muestran `node: command not found`
- Las aplicaciones gráficas iniciadas desde Finder, Dock o Spotlight en macOS heredan un `PATH` mínimo (`/usr/bin:/bin:/usr/sbin:/sbin`) que excluye Homebrew, `nvm`, `fnm`, `volta`, `mise` y `asdf`.
- **Solución:** Instala siempre con `node "./install.mjs"` (en lugar de copiar la carpeta manualmente). El instalador genera `bin/run-node.sh` y fija la ruta resuelta de Node.js 18+ para el complemento instalado.

### 3. Antigravity IDE: No aparecen la barra de estado ni el icono lateral tras instalar
- **Paso 1:** Recarga la ventana de Antigravity IDE (`Ctrl+Shift+P` en Windows/Linux o `Cmd+Shift+P` en macOS → **Developer: Reload Window**).
- **Paso 2:** Verifica que **View → Appearance → Status Bar** esté activado.
- **Paso 3 (instalación `.vsix` manual):** Abre **Extensions → `...` → Install from VSIX...** y selecciona `ide-extension/dist/context-monitor-ide.vsix` (o el `.vsix` de GitHub Releases).

### 4. Abrir el panel desde `+ → Context Monitor` muestra otra conversación
- Cuando se abre manualmente desde el botón `+`, Antigravity invoca la herramienta sin `conversationId`. A partir de `v3.5.0`, Context Monitor detecta este caso (`bindingSource: 'fallback'`), cambia a `↻ Seguir último chat activo` en lugar de fijarse por error a otro proyecto y ofrece el selector superior para fijar tu chat en un clic (o puedes escribir `/context` directamente en el chat para vincularlo al instante).

### 5. Un chat nuevo no abrió automáticamente el panel porque la ventana estaba minimizada
- Antigravity ignora las solicitudes de apertura de `aux_pane` mientras la ventana principal está minimizada en la barra de tareas o el Dock.
- **Cómo se recupera:** Context Monitor registra `panelConnectedAt` la primera vez que `ui.html` se monta realmente. Mientras no se haya conectado, reintenta en segundo plano con retroceso progresivo (`30s → 60s → 2m → 4m → 8m`, hasta 6 intentos en el turno / 8 intentos totales de usuario) y se detiene definitivamente en cuanto el panel abre por primera vez para respetar tus cierres manuales con `×`. Si una conversación muy corta terminó minimizada, escribe `/context` o usa `+ → Context Monitor`.

### 6. Diagnóstico rápido por línea de comandos antes de abrir un reporte
Ejecuta estos comandos y adjunta el resultado al abrir un Issue en GitHub o escribir a **<contact@metamind.vip>** (también puedes consultar la [Guía de soporte](../../SUPPORT.md) o el canal de Telegram [t.me/metamindvip](https://t.me/metamindvip)):

- **macOS / Linux (Bash):**
  ```bash
  node -v
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang es
  ```
- **Windows (PowerShell):**
  ```powershell
  node -v
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang es
  ```

### 7. Desinstalación y eliminación opcional de datos locales
- **Precedencia de estado:** `CONTEXT_MONITOR_STATE_DIR` → `PLUGIN_DATA` / `ANTIGRAVITY_PLUGIN_DATA` (`~/.gemini/antigravity/plugin_data/context-monitor/`) → `~/.gemini/config/context-monitor-state/`.
- **Desinstalación predeterminada** (`node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"` en Bash o `node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"` en PowerShell): Elimina el complemento de App y la extensión predeterminada del IDE conservando los directorios externos de estado, y migra con verificación SHA-256 cualquier `.state/` heredado (sale con código distinto de `0` y mantiene intactos los originales si ocurre un conflicto, bloqueo o error de copia).
- **Simulación (`--dry-run`):** Ejecuta exactamente las mismas comprobaciones de propiedad, alcance personalizado, estado resuelto y conflictos de `.state/` sin modificar archivos.
- **Eliminación de datos (`--remove-data`):** Borra únicamente el único directorio de estado propio resuelto para esa instalación (más cualquier `.state/` dentro de la carpeta del complemento eliminada) e imprime la ruta de cualquier copia espejo de host o compartida que permanezca intacta. Añade `--keep-prefs` para respaldar el `prefs.json` más reciente con validación JSON y comprobación SHA-256 de lectura antes de borrar (aborta con código distinto de `0` sin borrar nada si falla el respaldo).
- **Destinos personalizados (`--target` / `--ide-ext-dir`):** Afectan solo a esa instalación y rechazan `--remove-data` a menos que `CONTEXT_MONITOR_STATE_DIR` apunte a un directorio dedicado cuya ruta real no se solape con el estado compartido, los datos de plugin del host, directorios protegidos, enlaces simbólicos ni archivos ajenos.
