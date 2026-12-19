# Context Monitor pour Google Antigravity (`v3.5.1`) — par Meta Mind

[English](../../README.md) | [Tiếng Việt](../../README.vi.md) | [简体中文](../zh-CN/README.md) | [繁體中文](../zh-TW/README.md) | [日本語](../ja/README.md) | [한국어](../ko/README.md) | [Español](../es/README.md) | **Français** | [Deutsch](../de/README.md) | [Português](../pt/README.md) | [Italiano](../it/README.md) | [Polski](../pl/README.md) | [Bahasa Indonesia](../id/README.md) | [ไทย](../th/README.md) | [हिन्दी](../hi/README.md)

[![Version](https://img.shields.io/badge/version-3.5.1-4f8ff7)](#documentation)
[![Google Antigravity](https://img.shields.io/badge/Google%20Antigravity-Plugin%20%2B%20MCP%20App%20(SEP--1865)-34a853)](#comment-fonctionne-context-monitor)
[![Langues](https://img.shields.io/badge/langues-15%20packs%20%2B%20Auto--Sync-9b72f2)](#système-multilingue-15-langues)
[![Plateformes](https://img.shields.io/badge/plateformes-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-52525b)](#installation-et-désinstallation)
[![Confidentialité](https://img.shields.io/badge/confidentialit%C3%A9-100%25%20local%20%C2%B7%200%20t%C3%A9l%C3%A9m%C3%A9trie-16794b)](../../PRIVACY.md)
[![Licence](https://img.shields.io/badge/licence-PolyForm--Noncommercial--1.0.0-e87d35)](../../LICENSE)

> **Auteur :** David Pham · **Marque :** [Meta Mind](https://metamind.vip) · **Contact :** <contact@metamind.vip> · **Telegram :** [t.me/metamindvip](https://t.me/metamindvip) · **Licence :** [PolyForm Noncommercial License 1.0.0](../../LICENSE)

Moniteur **temps réel**, en **15 langues**, **sans `npm`** et **strictement local** pour suivre la fenêtre de contexte, le *prompt cache* et la consommation de tokens des sous-agents et de `/swarm` dans **Google Antigravity App**, **Antigravity IDE**, **Antigravity CLI** et **Terminal CLI** sous Windows, macOS et Linux.

[Fonctionnalités clés](#fonctionnalités-clés) · [Comment ça fonctionne](#comment-fonctionne-context-monitor) · [15 langues](#système-multilingue-15-langues) · [Installation et désinstallation](#installation-et-désinstallation) · [Terminal CLI](#mode-terminal-cli) · [Limites et confidentialité](#limites-de-la-plateforme-et-confidentialité) · [Compiler depuis les sources](#contribuer-et-compiler-depuis-les-sources) · [Licence](#auteur-licence-et-mentions-légales)

---

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Context Monitor pour Google Antigravity — Panneau latéral complet sans recadrage en thèmes sombre et clair" width="100%" />
</p>
<p align="center">
  <em>Vues complètes non recadrées 2× Retina générées directement depuis <code>plugin/server/ui.html</code> — consulter les captures pleine résolution : <a href="../assets/widget-full-dark.png">Thème sombre</a> · <a href="../assets/widget-full-light.png">Thème clair</a> · <a href="../assets/widget-diagnostics-expanded.png">Diagnostics dépliés</a>.</em>
</p>

---

## Un seul cœur sur 4 surfaces

Context Monitor fournit des bundles précompilés sans aucune dépendance externe qui partagent un même moteur d'analyse (`lib/analyzer.mjs`), un dictionnaire 15 langues (`lib/i18n.mjs`), une interface mono-fichier (`ui.html`) et un état local unifié :

| Surface | Ce que vous obtenez | Coût en tokens |
|---|---|---|
| **Antigravity App** | Panneau latéral interactif (`aux_pane`) et barre latérale globale MCP App (`context-monitor_cm`), ouverture automatique au tour 1 avec récupération si la fenêtre est réduite, ligne de statut optionnelle dans le chat sans consommation de tokens, `Copier /compact & suivre` et commande `/context`. | **`0` token** pour les rafraîchissements toutes les 2 s et la ligne dans le chat |
| **Antigravity IDE** | Extension native de l'IDE (dossier décompressé et `.vsix` autonome) : barre d'état permanente (`64.1% · 328.4K/512K` avec alertes orange/rouge), panneau latéral localisé, correspondance d'URI Remote SSH/WSL et prise en charge du mode restreint (*Restricted Mode*). | **`0` token** |
| **Antigravity CLI (`agy`)** | Outil en lecture seule `open_context_monitor` filtré par capacités SEP-1865 (masque et rejette les outils d'écriture réservés à l'interface sur les clients texte), skill `/context` et hooks de cycle de vie. | Résumé minimal de 10 clés uniquement à l'appel |
| **Terminal CLI (`cli.mjs`)** | Tableau de bord temps réel autonome (`--watch`, `--oneline`, `--list`, `--json`) pour PowerShell, Windows Terminal, macOS Terminal/iTerm2 et Linux/tmux. | **`0` token** |

---

## Fonctionnalités clés

- **Télémétrie exacte en temps réel et parseur incrémental par décalage d'octets :** Lit `input_tokens`, `cache_read_tokens`, `output_tokens` et les événements `CHECKPOINT` directement dans le fichier local `transcript.jsonl` d'Antigravity. Les processus persistants MCP et IDE ne décodent que les nouveaux octets ajoutés (`~4,1–6,4 ms` mesurés sur un journal synthétique de 8,6 Mo / 14 000 lignes).
- **15 langues avec synchronisation automatique de la locale :** Mode `Auto` par défaut (se synchronise avec la langue d'Antigravity App ou IDE, avec repli sur **English**) accompagné d'un sélecteur WAI-ARIA navigable au clavier (`FR ▾` / `EN ▾`). Utilise les unités `K / M / B` à l'international et `N / Tr / Tỷ` en vietnamien.
- **Répartition à somme exacte et gestion des `CHECKPOINT` :** Affiche une barre empilée multicolore et une légende exacte (`Messages`, `Outils MCP`, `Outils système`, `Résumé Checkpoint`, `Prompt système`, `Skills`, `Agents personnalisés`, `Mémoire / Rules`, `Depuis dernière maj`, `Marge de compactage` de 8 %, `Espace libre`) qui réinitialise les compteurs dynamiques à chaque `CHECKPOINT`.
- **Centre de contrôle Subagents et `/swarm` en direct :** Lit `.system_generated/swarm/members.json`, `.system_generated/subagents/*.json` et les journaux enfants pour afficher le statut réel (`Actif`, `En attente`, `Terminé`, `Arrêté`), la jauge de contexte par agent, l'action en cours, les totaux cumulés de l'équipe et une exemption stricte afin que les seuils utilisateur ne coupent jamais les workers en arrière-plan.
- **Détection universelle des modèles et d'Orchestrator :** Normalise les identifiants de modèles (`Gemini 4 Neon (XHigh)`, `GPT-5.4`, `Claude` et futurs identifiants) avec des plafonds calibrés (`512K`, `1M`, `400K`, `200K`), une extension adaptative (`> 1.18×`) et le suivi des relais **Orchestrator** (`Planner → Executor`).
- **Suite complète de diagnostics :** Prévision de consommation (`~N tours avant compact`), **Étapes les plus lourdes** avec fichier ou commande en cause, santé du **Prompt Cache** et alertes de chute de cache, **Conso. locale 5 h / 7 j** (par projet et modèle) et **Inspecteur d'environnement** (serveurs MCP, budget Rules, Skills, agents personnalisés, historique Checkpoint, croissance par tour, événements de seuil).
- **Ouverture automatique au tour 1 avec récupération après réduction :** Ouvre discrètement le panneau latéral au tour 1 de chaque nouveau chat racine dans Antigravity App (ignore IDE, CLI, sous-agents, workers `/swarm` et commandes `/context` explicites). Si la fenêtre était réduite au tour 1, réessaie avec temporisation progressive jusqu'à 8 tentatives puis s'arrête définitivement dès le premier montage afin de respecter une fermeture manuelle via `×`.
- **`Copier /compact & suivre` intelligent et hook `Stop` :** Copie exactement `/compact` (8 caractères, **sans espace final**) afin que le collage ouvre immédiatement la puce bleue native `compact` d'Antigravity (`Entrée` → `Entrée` déclenche la compactation `CHECKPOINT` native), tout en armant un indicateur à usage unique valable 15 minutes pour que le hook `Stop` demande automatiquement la reprise de la tâche juste après la compactation.
- **Isolation par fenêtre et par conversation :** Chaque fenêtre de chat maintient son propre verrouillage (`🔒 Ce chat`), ses préférences indépendantes, son fichier d'état `conv/<id>.json` et un verrou inter-processus (`withStateLock`). Lors d'une ouverture manuelle via `+ → Context Monitor`, l'extension détecte l'absence d'identifiant (`bindingSource: 'fallback'`) et bascule sur le suivi du dernier chat actif plutôt que de se verrouiller sur un autre projet.
- **Thèmes Sombre, Clair et Contraste élevé WCAG-AA :** Se synchronise avec le thème de l'hôte, maintient un ratio de contraste `>= 4.5:1` dans tous les modes (y compris *Forced Colors*), intègre l'identité visuelle **Meta Mind** et s'adapte aux panneaux étroits de `220–360px` sans débordement horizontal.

---

## Comment fonctionne Context Monitor

Context Monitor fonctionne entièrement en local avec une séparation stricte entre l'analyse en lecture seule et la persistance minimale côté hôte. Pour une explication détaillée en français, consultez le [Guide détaillé, fonctionnement interne et dépannage](./GUIDE.md), ainsi que le [Guide technique en anglais](../HOW_IT_WORKS.md), l'[Architecture système](../ARCHITECTURE.md) et les [Contrats de données et schémas](../DATA_CONTRACTS.md).

```mermaid
flowchart TB
  subgraph Host["Google Antigravity (App · IDE · CLI)"]
    CHAT["Fenêtres de chat, Subagents et Swarm"]
    PANEL["Panneau latéral App / Barre latérale IDE / Terminal CLI"]
  end

  subgraph Brain["Journaux locaux et fichiers d'espace de travail (lecture seule)"]
    TR["~/.gemini/antigravity*/brain/<id>/.system_generated/logs/transcript.jsonl"]
    SW["swarm/members.json et subagents/*.json"]
    ENV["Rules (GEMINI.md / AGENTS.md), Skills, Agents, config MCP"]
  end

  subgraph Plugin["Moteur Context Monitor (100 % local · 0 télémétrie)"]
    AN["lib/analyzer.mjs\n(Parseur incrémental lecture seule + i18n 15 langues)"]
    MCP["server/mcp-server.bundle.mjs\n(MCP App SEP-1865 · CSP stricte · Liste blanche 10 clés)"]
    HK["hooks/track-context.mjs\n(SessionStart · PreInvocation · PostInvocation · Stop)"]
    ST["État unifié ($PLUGIN_DATA ↔ ~/.gemini/config/context-monitor-state/)\nprefs.json · active.json · guard-history.json · conv/<id>.json"]
  end

  CHAT -- "Événements de cycle de vie" --> HK
  PANEL <-- "Pont JSON-RPC / Webview (0 token IA)" --> MCP
  MCP --> AN
  HK --> AN
  AN -- "Lecture seule (confinement realpathSync)" --> TR & SW & ENV
  HK -- "Écritures atomiques verrouillées" --> ST
  MCP -- "Préférences / Garde-seuil / Compact-Continue uniquement" --> ST
```

### Mécanique opérationnelle étape par étape

1. **Mesure exacte du contexte (`PLANNER_RESPONSE`) :**
   - Antigravity enregistre chaque tour modèle dans un journal JSONL local sous `~/.gemini/antigravity/brain/`, `~/.gemini/antigravity-ide/brain/` ou `~/.gemini/antigravity-cli/brain/`. Chaque chemin candidat est vérifié sur le **fichier résolu final** via un confinement `realpathSync` dans ces trois répertoires (tout lien symbolique ou jonction sortant de ce périmètre est rejeté).
   - L'occupation active de la fenêtre de contexte est lue directement depuis la dernière étape `PLANNER_RESPONSE` non nulle :
     `currentContextTokens = input_tokens + cache_read_tokens`
   - `analyzeConversation()` est strictement en lecture seule : les rafraîchissements toutes les 2 secondes (8 s en arrière-plan) n'effectuent **aucune écriture disque** et **aucun appel LLM**.
2. **Répartition à somme exacte et cycles `CHECKPOINT` :**
   - La charge statique (`Rules` mesurées 1:1 jusqu'au budget de `20K` d'Antigravity, `Skills`, `Agents personnalisés`, `Prompt système` et schémas `MCP`) reste non mise à l'échelle.
   - Les catégories dynamiques (`Messages`, `Outils MCP`, `Outils système`, `Résumé Checkpoint` et `Depuis dernière maj`) sont ajustées proportionnellement afin que les lignes actives totalisent `currentContextTokens` à l'entier exact.
   - Lorsqu'un `CHECKPOINT` natif s'exécute, les compteurs dynamiques sont réinitialisés et `awaitingPostCheckpoint` suspend les alertes jusqu'à la première mesure positive du nouveau cycle.
3. **`Copier /compact & suivre` compatible avec le champ de saisie Antigravity :**
   - Antigravity ne lance la compactation native `CHECKPOINT` que si `/compact` est sélectionné dans sa puce bleue de commande slash (coller `/compact ` avec un espace final ou `/compact <instruction>` envoie du texte brut sans compacter).
   - Cliquer sur **`Copier /compact & suivre`** copie exactement **`/compact`** (8 caractères, sans espace final) afin que le collage ouvre aussitôt le sélecteur bleu (`Entrée` sélectionne la puce → `Entrée` lance la compactation), tout en appelant `app_set_compact_continue` (réservé à l'UI) pour armer un indicateur unique valable 15 minutes dans `conv/<id>.json`. Dès que `CHECKPOINT` se termine et qu'Antigravity déclenche le hook `Stop`, `hooks/track-context.mjs` consomme atomiquement l'indicateur et renvoie `{"decision": "continue", "reason": "<instruction localisée de reprise>"}`.
4. **Garde-seuil non bloquant et protection des agents enfants :**
   - Le mode par défaut (`auto_compact`) injecte un rappel concis sans jamais bloquer le chat.
   - Le mode optionnel `pause_at_limit` ne peut mettre en pause que les boucles d'outils internes (`invocationNum >= 1`), au plus une fois par cycle de checkpoint — il ne bloque **jamais** `invocationNum === 0` (votre propre message) et exempte **toujours** les sous-agents et workers `/swarm`.
5. **Diagnostics approfondis et Inspecteur d'environnement :**
   - Les 8 tiroirs de diagnostic restent accessibles en un clic sans surcharger la jauge principale :

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Context Monitor — Les 8 tiroirs de diagnostics approfondis et l'Inspecteur d'environnement dépliés" width="480" />
</p>

---

## Système multilingue (15 langues)

Context Monitor embarque **15 packs de langues sans dépendance** dans `plugin/lib/i18n.mjs`, avec synchronisation automatique sur la locale de l'hôte et repli vers l'anglais :

<p align="center">
  <img src="../assets/widget-multilingual-showcase.png" alt="Context Monitor — Sélecteur 15 langues et localisation en direct" width="100%" />
</p>

### Fonctionnement de la synchronisation automatique

1. **Mode `Auto` par défaut (`language: "auto"`) :**
   - Détecte la locale active depuis Antigravity App (`hostContext.locale`) ou Antigravity IDE (`vscode.env.language`), normalise les balises BCP-47 (ex. `fr-FR` / `fr-CA` → `fr`, `zh-Hant-TW` / `zh-HK` → `zh-TW`, `zh-CN` / `zh-SG` → `zh-CN`, `pt-BR` → `pt`) et se replie sur **English (`EN`)** pour toute locale non prise en charge.
2. **Changement manuel en 1 clic (sélecteur `FR ▾` / `EN ▾` dans l'en-tête) :**
   - Menu WAI-ARIA `role="listbox"` accessible au clavier (`ArrowUp`, `ArrowDown`, `Home`, `End`, `Enter`, `Space`, `Escape`) avec maintien du focus lors des rafraîchissements.
   - Stocké globalement dans `prefs.json` et synchronisé de façon bidirectionnelle entre **Antigravity App**, **Antigravity IDE** et **Terminal CLI**.
3. **Localisation unifiée et formatage des nombres :**
   - Traduit toutes les surfaces à partir du même dictionnaire : panneau latéral, barre d'état et infobulle IDE, ligne de tokens dans le chat, alertes de seuil, consigne de reprise après `/compact`, résumé `/context`, **Copier le rapport** et `cli.mjs --lang <code>`.
   - Formate les valeurs compactes avec **`K / M / B`** et point décimal dans 14 langues (`328.4K`, `1.48M`, `64.1%`) et **`N / Tr / Tỷ`** avec virgule décimale en vietnamien (`328,4 N`, `1,48 Tr`, `64,1%`), tout en formatant les entiers exacts dans les infobulles avec `Intl.NumberFormat` (`fr-FR`, `en-US`, etc.).

| Code | Nom natif | Locale (`Intl`) | Unités | Code | Nom natif | Locale (`Intl`) | Unités |
|---|---|---|---|---|---|---|---|
| `EN` | English *(par défaut)* | `en-US` | `K / M / B` | `PT` | Português (Brasil) | `pt-BR` | `K / M / B` |
| `VI` | Tiếng Việt | `vi-VN` | `N / Tr / Tỷ` | `HI` | हिन्दी | `hi-IN` | `K / M / B` |
| `ID` | Bahasa Indonesia | `id-ID` | `K / M / B` | `TH` | ไทย | `th-TH` | `K / M / B` |
| `DE` | Deutsch | `de-DE` | `K / M / B` | `JA` | 日本語 | `ja-JP` | `K / M / B` |
| `ES` | Español | `es-ES` | `K / M / B` | `ZH-CN` | 简体中文 | `zh-CN` | `K / M / B` |
| `FR` | Français | `fr-FR` | `K / M / B` | `ZH-TW` | 繁體中文 | `zh-TW` | `K / M / B` |
| `IT` | Italiano | `it-IT` | `K / M / B` | `KO` | 한국어 | `ko-KR` | `K / M / B` |
| `PL` | Polski | `pl-PL` | `K / M / B` | | | | |

---

## Limites de la plateforme et confidentialité

Context Monitor respecte rigoureusement les limites documentées des plugins Google Antigravity (voir [Limites de la plateforme et retours d'expérience](../PLATFORM_BOUNDARIES.md) et la [Politique de confidentialité](../../PRIVACY.md)) :

| Capacité | Statut | Comportement technique exact |
|---|---|---|
| Tokens de contexte exacts, taux de cache, sortie, `/swarm` et sous-agents en temps réel | **Pris en charge** | Lu directement dans les fichiers locaux `transcript.jsonl`, `swarm/members.json` et `subagents/*.json` d'Antigravity. |
| Totaux locaux glissants sur 5 h et 7 j (par projet et modèle) | **Pris en charge** | Agrégés localement à partir des journaux de session enregistrés sur votre appareil (il ne s'agit pas du `%` de quota officiel de votre compte Google AI). |
| `%` officiel de quota hebdomadaire ou 5 h du compte Google AI | **Non revendiqué** | Information privée de Google sans API publique dans Antigravity. Context Monitor ne sonde jamais d'endpoints internes non documentés ; consultez l'indicateur natif **Usage** dans Antigravity pour le pourcentage de quota de votre compte. |
| Déclencher une compactation native `CHECKPOINT` par bouton ou hook | **Impossible dans l'App** | Vérifié dans Antigravity App : ni `app.sendMessage('/compact')` ni les sidecars ne déclenchent la compactation native. À la place, **Copier /compact & suivre** copie les 8 caractères exacts `/compact` (sans espace final) pour compacter en 2 frappes (`Ctrl+V` / `⌘V` → `Entrée` → `Entrée`) et arme un hook `Stop` à usage unique de 15 minutes pour reprendre automatiquement ensuite. |
| Trafic Internet sortant, télémétrie ou analytique | **Zéro (`0`)** | Aucun endpoint distant ni requête sortante : `_meta.ui.csp` déclare des listes vides (`connectDomains: []`, `resourceDomains: []`, `frameDomains: []`, `baseUriDomains: []`), CSP autonome avec empreinte SHA-256 à la compilation et Zod `jitless: true` (`0` violation CSP vérifiée dans Chrome). Les liens **Meta Mind** en pied de page (`https://t.me/metamindvip` et `https://metamind.vip`) ne s'ouvrent dans le navigateur externe que sur clic explicite de l'utilisateur. |
| Minimisation des données visibles par le modèle (`open_context_monitor`) | **Appliquée** | Ne renvoie au LLM qu'une liste blanche stricte de 10 clés numériques, en excluant les titres de chat, prompts bruts, chemins locaux, noms d'hôtes, commandes/URL MCP et autres conversations. |
| Modification de `~/.gemini/config/config.json` | **Jamais** | Antigravity découvre automatiquement `~/.gemini/config/plugins/context-monitor/` ; Context Monitor lit uniquement `config.json` pour repérer les plugins désactivés. |
| Protection de vos messages et des workers en arrière-plan | **Garantie** | Ne bloque jamais `invocationNum === 0` (votre propre message) et exempte systématiquement les sous-agents enfants et workers `/swarm`. |

---

## Installation et désinstallation

### Prérequis

- **Utilisateurs finaux (runtime précompilé sans `npm`) :** Google Antigravity et **Node.js 18+** (`node -v`). Aucun `npm install` ni outil de compilation requis.
- **Contributeurs compilant depuis les sources :** **Node.js 20+** (requis par `@modelcontextprotocol/ext-apps@1.7.5`, qui déclare `engines.node >= 20`).

Vérifiez d'abord votre version de Node.js :

```bash
node -v
```

**Résultat attendu :** Affiche `v18.x.x` ou plus récent (par exemple `v20.20.2` ou `v22.24.0`).

### Option 1 — Installer depuis un dépôt cloné ou une archive extraite (recommandé)

Cette procédure fonctionne immédiatement depuis tout clone Git local ou archive ZIP/tarball téléchargée depuis GitHub, y compris si le chemin contient des espaces.

1. Ouvrez un terminal et placez-vous dans le dossier cloné ou extrait :
   - **macOS / Linux (Bash) :**
     ```bash
     cd "/path/to/context-monitor"
     ```
   - **Windows (PowerShell) :**
     ```powershell
     Set-Location "C:\path\to\context-monitor"
     ```
2. *(Optionnel)* Prévisualisez toutes les étapes d'installation sans modifier aucun fichier :
   ```bash
   node "./install.mjs" --dry-run
   ```
3. Lancez l'installateur sans `npm` :
   - **macOS / Linux (Bash) :**
     ```bash
     node "./install.mjs"
     ```
   - **Windows (PowerShell) :**
     ```powershell
     node ".\install.mjs"
     ```

**Résultat attendu :** L'installateur prévalide les cibles et le fichier `extensions.json` de l'IDE, prépare et vérifie le bundle dans un répertoire temporaire (fichiers requis non vides, syntaxe JS, contrat MCP stdio en direct `initialize` + `tools/list` avec `1` outil en mode texte seul et `5` outils en mode MCP Apps UI, plus parité `resources/read` avec le `server/ui.html` préparé) avant de le basculer dans `~/.gemini/config/plugins/context-monitor/`, installe l'extension native **Antigravity IDE** si elle est détectée (avec retour arrière automatique App, IDE et registre en cas d'échec de l'enregistrement IDE) et affiche `[install] SUCCESS! Context Monitor is ready.` avec le code de sortie `0`.

**Options facultatives pour `install.mjs` :**
- `--dry-run` : Valide la propriété de la cible et `extensions.json` sans écrire de fichiers.
- `--skip-refresh` : Ignore la notification locale loopback `RefreshMcpServers`.
- `--skip-ide` : Installe uniquement le plugin Antigravity App/CLI.
- `--target <chemin>` : Installe dans un dossier vide ou une installation Context Monitor existante.
- `--ide-ext-dir <chemin>` : Installe l'extension IDE dans un répertoire d'extensions précis.

### Option 2 — Installer directement depuis GitHub (clonage et installation en une étape)

Clone le dépôt officiel dans un dossier temporaire, exécute l'installateur sans `npm`, puis supprime automatiquement le dossier temporaire :

- **macOS / Linux (Bash) :**
  ```bash
  REPO_URL="https://github.com/metamindvip/context-monitor-antigravity.git"
  tmp="$(mktemp -d)"
  git clone --depth 1 "$REPO_URL" "$tmp" && node "$tmp/install.mjs"
  status=$?
  rm -rf "$tmp"
  exit $status
  ```
- **Windows (PowerShell) :**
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

### Option 3 — Installer avec Antigravity CLI (`agy plugin`) ou par copie manuelle

Conformément au [guide Build Plugins de Google Antigravity](https://antigravity.google/docs/build-plugins/), exécutez depuis la racine du dépôt :

```bash
# Valider strictement selon le schéma officiel des plugins Google Antigravity
agy plugin validate --strict ./plugin

# Installer le bundle via la CLI officielle Antigravity
agy plugin install ./plugin

# Vérifier l'installation
agy plugin list
```

Vous pouvez aussi copier manuellement `plugin/` vers :
- **Global (tous les espaces de travail) :** `~/.gemini/config/plugins/context-monitor/`
- **Projet unique (espace de travail courant) :** `.agents/plugins/context-monitor/`

*(Note : réussir le validateur local strict `agy plugin validate --strict ./plugin` contrôle uniquement la conformité technique locale et **n'implique pas** l'approbation sur Google Marketplace. Les installations directes via `agy plugin` ou copie manuelle lancent `"command": "node"` depuis `plugin/mcp_config.json`, ce qui exige Node.js 18+ dans `PATH` ; les hooks embarquent les lanceurs `bin/run-node.cmd` et `bin/run-node.sh`.)*

### Option 4 — Installer l'extension autonome `.vsix` dans Antigravity IDE

1. Dans Antigravity IDE, ouvrez **Extensions → `...` → Install from VSIX...**.
2. Sélectionnez `ide-extension/dist/context-monitor-ide.vsix` (ou le `.vsix` téléchargé depuis GitHub Releases).
3. Exécutez **Developer: Reload Window** (`Ctrl+Shift+P` sous Windows/Linux ou `Cmd+Shift+P` sous macOS).

### Ouvrir Context Monitor après l'installation

- Tapez **`/context`** dans n'importe quel chat Antigravity (ou cliquez sur **`+` → Context Monitor** dans le panneau latéral), ou cliquez sur l'icône **Context Monitor** ou la barre d'état dans Antigravity IDE.
- Vos préférences sont enregistrées dans le répertoire d'état propre au plugin (`~/.gemini/antigravity/plugin_data/context-monitor/` pour les installations Marketplace/`agy` ou `~/.gemini/config/context-monitor-state/` pour GitHub App, IDE et Terminal CLI), avec synchronisation bidirectionnelle de `prefs.json` entre les deux emplacements.

### Désinstallation et suppression optionnelle des données

La désinstallation par défaut retire le code installé du plugin tout en **préservant** vos préférences et données de session — y compris d'anciens fichiers `.state/` issus de versions antérieures — afin qu'une réinstallation ou l'utilisation d'une autre surface (App ou IDE) ne perde aucun réglage.

#### Ordre de résolution de l'état et options de désinstallation

Context Monitor résout son répertoire d'état actif selon cette précédence stricte :

1. `CONTEXT_MONITOR_STATE_DIR` (lorsqu'elle est définie explicitement), sinon
2. `PLUGIN_DATA` ou `ANTIGRAVITY_PLUGIN_DATA` de l'hôte (généralement `~/.gemini/antigravity/plugin_data/context-monitor/` pour les installations Marketplace / `agy plugin`), sinon
3. `~/.gemini/config/context-monitor-state/` (partagé par GitHub App, Antigravity IDE et Terminal CLI).

| Mode ou option | Comportement exact vérifié |
|---|---|
| **Désinstallation par défaut** *(sans `--remove-data`)* | Supprime le plugin App installé et l'extension Antigravity IDE par défaut détectée tout en **préservant** les répertoires d'état externes. Si le dossier du plugin contient encore un ancien dossier `.state/` (`prefs.json`, `sessions.json`, `active.json`, `guard-history.json` ou `conv/*.json`), le désinstalleur copie ces fichiers dans le répertoire d'état résolu (ou dans le dossier frère `<cible>.state-preserved` pour une cible personnalisée sans variable dédiée) et vérifie l'empreinte SHA-256 de chaque fichier avant de supprimer le dossier du plugin. En cas de conflit avec un fichier différent à destination, de verrouillage ou d'erreur de copie/sauvegarde, il se termine avec un code non nul, conserve les originaux intacts et indique ce qui reste à traiter. |
| **`--dry-run`** | Exécute exactement les mêmes contrôles de propriété, de portée de cible personnalisée, d'état résolu et de conflits `.state/` qu'une désinstallation réelle, en affichant le plan d'action sans modifier aucun fichier. |
| **`--remove-data`** | Supprime **uniquement le seul répertoire d'état propre résolu** pour cette installation (selon la précédence en 3 niveaux ci-dessus), ainsi que l'éventuel `.state/` contenu dans le dossier du plugin supprimé. **Remarque sur les copies miroirs hôte/partagées :** Si vous avez utilisé à la fois Marketplace/`agy` (`~/.gemini/antigravity/plugin_data/context-monitor/`) et GitHub App/IDE/CLI (`~/.gemini/config/context-monitor-state/`), exécuter `--remove-data` dans un terminal standard supprime `~/.gemini/config/context-monitor-state/` tout en laissant intact `~/.gemini/antigravity/plugin_data/context-monitor/` (et inversement lorsque `PLUGIN_DATA` ou `ANTIGRAVITY_PLUGIN_DATA` est défini). La commande affiche tout chemin miroir non supprimé afin que vous puissiez le retirer explicitement si vous le souhaitez. |
| **`--keep-prefs`** | Sauvegarde le fichier `prefs.json` lisible le plus récent dans le périmètre ciblé vers `~/.gemini/config/context-monitor-prefs.backup.json` (ou à côté du répertoire/cible personnalisé), vérifie à la fois la validité JSON et la relecture SHA-256 octet par octet, et interrompt l'opération avec un code non nul sans rien supprimer si la sauvegarde échoue. |
| **Cibles personnalisées** (`--target <chemin>`, `--ide-ext-dir <chemin>` ou copie personnalisée auto-installée) | N'affectent **que** leur propre installation (exécuter `--ide-ext-dir` sans `--target` ne touche pas au plugin App par défaut). L'option `--remove-data` sur une cible personnalisée est **refusée** (sortie non nulle avant toute suppression de code ou de données) sauf si `CONTEXT_MONITOR_STATE_DIR` résout via son chemin réel vers un répertoire dédié qui ne chevauche ni l'état partagé (`~/.gemini/config/context-monitor-state/`), ni les données hôte (`~/.gemini/antigravity/plugin_data/context-monitor/`, `PLUGIN_DATA`, `ANTIGRAVITY_PLUGIN_DATA`), ni un répertoire protégé, un lien symbolique ou des fichiers tiers. |

#### Installation depuis GitHub ou copie locale (`node install.mjs`)

`install.mjs` installe un script autonome `uninstall.mjs` dans `~/.gemini/config/plugins/context-monitor/`, ce qui permet de désinstaller même après avoir supprimé le dépôt source.

1. *(Optionnel)* Prévisualisez toutes les actions, la préservation `.state/` et les vérifications de périmètre sans modifier de fichiers :
   - **macOS / Linux (Bash) :**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --dry-run
     ```
   - **Windows (PowerShell) :**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --dry-run
     ```
2. Lancez une désinstallation par défaut (supprime le plugin App et l'extension IDE détectée ; préserve l'état externe et migre l'ancien `.state/` avec vérification SHA-256) :
   - **macOS / Linux (Bash) :**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"
     ```
   - **Windows (PowerShell) :**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"
     ```
3. *(Optionnel)* Supprimez le répertoire d'état propre résolu pendant la désinstallation (ajoutez `--keep-prefs` pour sauvegarder et vérifier par SHA-256 `prefs.json` avant suppression) :
   - **macOS / Linux (Bash) :**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --remove-data --keep-prefs
     ```
   - **Windows (PowerShell) :**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --remove-data --keep-prefs
     ```
   - Si vous avez également utilisé Marketplace/`agy plugin` et souhaitez retirer la copie restante côté hôte, supprimez uniquement `~/.gemini/antigravity/plugin_data/context-monitor/` (ne supprimez jamais le répertoire parent `plugin_data/`).

**Résultat attendu :** En mode par défaut, la commande supprime `~/.gemini/config/plugins/context-monitor/` (et l'entrée de l'extension IDE détectée), conserve ou migre votre état local avec vérification SHA-256 et se termine avec le code `0`. En cas de fichier verrouillé ou de conflit `.state/`, elle retourne un code non nul, préserve les manifestes et données d'origine et indique les chemins restants pour vous permettre de réessayer.

#### Installation via Google Antigravity Marketplace ou `agy plugin`

1. Retirez le plugin dans **Customizations > Installed** ou exécutez :
   ```bash
   agy plugin uninstall context-monitor
   ```
2. *(Optionnel)* Pour supprimer les copies d'état propres à Context Monitor, supprimez uniquement ces répertoires spécifiques (ne supprimez jamais le dossier parent `plugin_data/`) :
   - `~/.gemini/antigravity/plugin_data/context-monitor/`
   - `~/.gemini/config/context-monitor-state/`

#### Installation autonome `.vsix` dans Antigravity IDE

1. Désinstallez **Context Monitor — Meta Mind** depuis la vue Extensions de l'IDE puis rechargez la fenêtre.
2. *(Optionnel)* Pour supprimer l'état local partagé par l'IDE et la CLI, supprimez `~/.gemini/config/context-monitor-state/` (ainsi que `~/.gemini/antigravity/plugin_data/context-monitor/` si vous avez aussi utilisé Marketplace/`agy`).

---

## Mode Terminal CLI

Surveillez la fenêtre de contexte directement dans **PowerShell, Windows Terminal, macOS Terminal/iTerm2 ou Linux/tmux** avec **0 token IA supplémentaire** :

- **macOS / Linux (Bash) :**
  ```bash
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --watch --lang fr
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang fr
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --list --lang fr
  ```
- **Windows (PowerShell) :**
  ```powershell
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --watch --lang fr
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang fr
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --list --lang fr
  ```

| Option | Description |
|---|---|
| `--watch`, `-w` | Actualise en continu le tableau de bord en direct |
| `--interval <1..60>` | Intervalle d'actualisation en secondes pour `--watch` (par défaut : `2`) |
| `--oneline` | Résumé compact sur une ligne pour invites shell ou barres d'état `tmux` |
| `--list` | Liste les conversations utilisateur récentes sur tous les espaces de travail (exclut les workers enfants) |
| `--conv <id>` | Cible une conversation précise par UUID |
| `--lang <code>` | Force la langue d'affichage (`fr`, `en`, `vi`, `es`, `de`, `pt`, `ja`, `ko`, `zh-CN`, etc.) |
| `--json` | Exporte un instantané JSON assaini (secrets masqués, métadonnées MCP limitées à l'origine) |
| `--no-color` | Désactive les couleurs ANSI pour la redirection ou la journalisation |

---

## Performances mesurées

*(Mesuré sous Windows 11 x64, Node.js v26.5.0, sur un journal JSONL synthétique de 8,60 Mo / 14 000 lignes) :*
- **Succès du cache à chaud (fichier inchangé, processus persistant MCP/IDE) :** `~3,5–4,7 ms` (`parseTranscriptCached` évite toute lecture disque via la clé `(mtimeMs, size, ino)`).
- **Ajout incrémental d'une ligne (processus persistant MCP/IDE) :** `~4,1–6,4 ms` (ne lit que les octets ajoutés depuis le dernier saut de ligne validé au lieu de relire 8,60 Mo).
- **Analyse complète à froid (8,60 Mo / 14 000 lignes) :** `~35–53 ms`.
- **Hook de cycle de vie à froid (`node hooks/track-context.mjs` sur 8,60 Mo) :** médiane `~150 ms` (`140–162 ms` sur 5 démarrages à froid, incluant le lancement de Node.js et l'analyse complète).

---

## Contribuer et compiler depuis les sources

**Prérequis pour les contributeurs :** **Node.js 20+** (`@modelcontextprotocol/ext-apps@1.7.5` exige `engines.node >= 20`) et `npm`.

Tous les artefacts prêts à l'emploi (`plugin/server/ui.html`, `plugin/server/mcp-server.bundle.mjs`, `ide-extension/dist/extension.cjs`, `ide-extension/dist/ui.html`, `ide-extension/dist/context-monitor-ide.vsix`) ainsi que `THIRD_PARTY_NOTICES.md` sont précompilés pour que les utilisateurs finaux n'aient jamais à exécuter `npm install`.

GitHub Actions CI applique deux niveaux de vérification :
- **Test de fumée du runtime précompilé sans `npm` :** `windows-latest`, `macos-latest` et `ubuntu-latest` sur **Node 18, 20 et 22**.
- **Compilation depuis les sources, audit, parité octet par octet et suite de non-régression complète :** `windows-latest`, `macos-latest` et `ubuntu-latest` sur **Node 20 et 22**.

Depuis la racine du dépôt :

```bash
# 1. Installer les dépendances verrouillées et recompiler tous les bundles et notices (Node 20+)
cd plugin
npm ci
npm audit --omit=dev --package-lock-only
npm run build
cd ..

# 2. Exécuter la suite complète de tests automatisés
node tests/verify-all.mjs

# 3. Exécuter le validateur local Node de schéma et de parité
node scripts/validate-plugin-fallback.mjs

# 4. Exécuter le validateur strict officiel Antigravity CLI (si agy est installé)
agy plugin validate --strict plugin

# 5. Vérifier le diff et déployer en sécurité sur Antigravity App et IDE locaux
node scripts/diff-with-live.mjs --check
node scripts/deploy-to-antigravity.mjs --dry-run
node scripts/deploy-to-antigravity.mjs
```

---

## Documentation

### Français
- [Guide détaillé, fonctionnement interne et dépannage (Français)](./GUIDE.md)

### Anglais (référence technique principale) et vietnamien
- [README principal en anglais](../../README.md) · [README en vietnamien](../../README.vi.md)
- [Comment fonctionne Context Monitor (guide technique et multilingue)](../HOW_IT_WORKS.md)
- [Architecture du système](../ARCHITECTURE.md)
- [Contrats de données et schémas](../DATA_CONTRACTS.md)
- [Limites de la plateforme et retours d'expérience](../PLATFORM_BOUNDARIES.md)
- [Guide de dépannage](../TROUBLESHOOTING.md)
- [Liste de contrôle Marketplace](../MARKETPLACE_READINESS.md)
- [Guide de publication GitHub et Marketplace](../GITHUB_RELEASE_GUIDE.md)
- [Journal des modifications (Changelog)](../../CHANGELOG.md)

---

## Auteur, licence et mentions légales

- **Auteur et mainteneur :** David Pham — **Meta Mind** (<https://metamind.vip> · <contact@metamind.vip> · Telegram : <https://t.me/metamindvip>)
- **Licence logicielle :** [PolyForm Noncommercial License 1.0.0](../../LICENSE) (`SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0`). Il s'agit d'une licence *source-available* non commerciale, et **non** d'une licence open source approuvée par l'OSI.

| Cas d'usage | Autorisé ? |
|---|---|
| Usage personnel, études, recherche, loisir et projets à but non lucratif | **Oui — Gratuit** |
| Inspecter le code source, signaler des bugs et proposer des pull requests | **Oui** *(voir les [Directives de contribution](../../CONTRIBUTING.md))* |
| Usage non commercial, modification et redistribution en conservant intacts `LICENSE`, `NOTICE`, `TRADEMARK.md` et `THIRD_PARTY_NOTICES.md` | **Oui** *(dans le cadre de la [PolyForm Noncommercial License 1.0.0](../../LICENSE))* |
| Usage commercial, revente, cours ou packs payants, SaaS ou facturation | **Non** — requiert une licence commerciale écrite (<contact@metamind.vip>) |
| Utilisation du nom ou du logo **Meta Mind** sur des forks ou distributions non officielles | **Non** *(voir les [Directives de marque](../../TRADEMARK.md))* |

- [Avis de droit d'auteur et d'attribution](../../NOTICE)
- [Notices des logiciels tiers](../../THIRD_PARTY_NOTICES.md)
- [Politique de confidentialité](../../PRIVACY.md) · [Politique de sécurité](../../SECURITY.md) · [Directives de marque](../../TRADEMARK.md)
- [Directives de contribution](../../CONTRIBUTING.md) · [Code de conduite](../../CODE_OF_CONDUCT.md) · [Guide de support](../../SUPPORT.md)
- **Avertissement :** Projet communautaire indépendant développé par **Meta Mind** ; non affilié, non approuvé et non sponsorisé par Google LLC. Google et Google Antigravity sont des marques déposées de Google LLC.
