# Guide détaillé, fonctionnement interne et dépannage — Context Monitor (`v3.4.2`)

[← Aperçu et démarrage rapide](./README.md) | [English Technical Guide](../HOW_IT_WORKS.md) | [Tiếng Việt](../vi/HUONG_DAN_CHI_TIET.md)

Ce guide explique de manière claire et **techniquement exacte** comment **Context Monitor** mesure les tokens dans Google Antigravity, ce que représente chaque zone de l'interface, comment fonctionne la synchronisation des 15 langues et comment résoudre les situations courantes.

---

## 1. Comment Context Monitor lit et calcule exactement les tokens

Context Monitor **n'intercepte aucun trafic réseau**, **n'altère aucun appel API** et **ne lance aucun appel IA en arrière-plan**. Il agit exclusivement en lecture seule sur les journaux locaux (`transcript.jsonl`) déjà produits par Google Antigravity sur votre machine :

1. **Confinement strict sur 3 répertoires racines (`realpathSync`) :**
   - Inspecte uniquement les trois répertoires de journaux de Google Antigravity :
     - `~/.gemini/antigravity/brain/` (Antigravity App)
     - `~/.gemini/antigravity-ide/brain/` (Antigravity IDE)
     - `~/.gemini/antigravity-cli/brain/` (Antigravity CLI)
   - Privilégie systématiquement le fichier compact `transcript.jsonl` plutôt que `transcript_full.jsonl` (2× à 3× plus léger).
   - Chaque chemin candidat est vérifié sur le **fichier résolu final** avec `fs.realpathSync()` pour garantir son confinement strict dans ces trois racines ; tout lien symbolique ou jonction Windows pointant à l'extérieur est rejeté.
2. **Parseur incrémental par décalage d'octets (`parseTranscriptCached`) :**
   - Sur une longue session (ex. 8,6 Mo / 14 000 lignes), le moteur ne relit pas le fichier depuis le début toutes les 2 secondes. Il met en cache `(mtimeMs, size, ino)` ainsi que les empreintes de fin et de milieu de fichier, puis se positionne directement au dernier saut de ligne validé pour ne décoder que les nouveaux octets ajoutés (`~4–6 ms`). En cas de troncature ou de réécriture, une lecture complète propre est déclenchée automatiquement.
3. **Formule exacte d'occupation du contexte (`PLANNER_RESPONSE`) :**
   - Retient la dernière étape `PLANNER_RESPONSE` dont le contexte est strictement positif (`input_tokens + cache_read_tokens > 0`), en ignorant les étapes transitoires ou en erreur à `0` token afin d'éviter tout clignotement à zéro :
     - **Contexte actif exact :** `currentContextTokens = input_tokens + cache_read_tokens`
     - **Taux de succès du cache :** `(cache_read_tokens / currentContextTokens) × 100%`
     - **Pourcentage utilisé :** `(currentContextTokens / limite effective) × 100%`
4. **Répartition à somme exacte et cycle `CHECKPOINT` :**
   - Les composants statiques (`Mémoire / Rules` mesurés 1:1 depuis `GEMINI.md`, `AGENTS.md` et `.agents/rules/` jusqu'au budget de `20K` d'Antigravity, plus `Skills`, `Agents personnalisés`, `Prompt système` et schémas `MCP`) restent à leur mesure réelle.
   - Les catégories dynamiques (`Messages`, `Outils MCP`, `Outils système`, `Résumé Checkpoint` et `Depuis dernière maj`) sont ajustées proportionnellement pour que la somme des lignes actives corresponde à `currentContextTokens` à l'entier près.
   - En mode plafond natif du modèle (`Auto`), une **Marge de compactage de 8 %** bornée à l'espace disponible est affichée pour que la barre empilée ne dépasse jamais 100 %.
   - Lorsqu'une compactation `/compact` produit un événement `CHECKPOINT` (ou une chute inférée `> 35 %` au-dessus de `60K`), les compteurs dynamiques sont remis à zéro et `awaitingPostCheckpoint` retient les alertes de seuil jusqu'à la première mesure positive du nouveau cycle.
5. **Formatage universel des modèles et détection d'Orchestrator :**
   - Normalise automatiquement les modèles actuels et futurs (`Gemini 4 Neon (XHigh)` = `512K`, autres Gemini = `1M`, `GPT-4.1` = `1M`, `GPT-5` = `400K`, `Claude` = `200K`) avec un garde-fou adaptatif (`> 1.18×`) évitant de doubler par erreur la fenêtre lors d'un léger dépassement avant compactation, et détecte les relais multi-modèles **Orchestrator** (`Planner → Executor`).

---

## 2. Visite guidée des 4 zones de l'interface

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Context Monitor — Aperçu complet du panneau latéral en thèmes sombre et clair" width="100%" />
</p>

### Zone 1 — Environnement et consommation locale (`Environnement`)
- **Identité Meta Mind et isolation par fenêtre :** La pastille **`🔒 Ce chat`** confirme que le panneau est verrouillé sur la fenêtre de chat en cours et ne basculera pas sur un autre projet ouvert.
- **Sélecteur de langue (`FR ▾` / `EN ▾`) :** Cliquez ou utilisez le clavier (`ArrowUp`, `ArrowDown`, `Home`, `End`, `Enter`, `Space`, `Escape`) pour basculer entre `Auto (Synchro Antigravity)` et l'une des 15 langues.
- **Carte `⚡ Orchestrator` :** Apparaît automatiquement lorsque Antigravity orchestre plusieurs modèles (`Planner → Executor`), en affichant le nombre de relais et le plafond partagé.
- **Carte `Conso. locale (tous projets)` (7 j et 5 h) :** Cumule les tokens réels de toutes les sessions locales de l'appareil, avec le panneau **`Répartition par projet & modèle`**. *(Précision : il s'agit de totaux locaux calculés depuis vos journaux de session, et non du `%` de quota officiel de votre compte Google AI.)*
- **Deux interrupteurs pratiques :**
  - `Ligne de tokens dans le chat` : Affiche une ligne de progression compacte dans le fil de conversation sans l'envoyer au modèle (`0` token IA).
  - `Ouvrir sur nouveau chat` : Ouvre automatiquement le panneau latéral au tour 1 de chaque nouveau chat racine dans Antigravity App (ignore IDE, CLI, sous-agents et workers `/swarm`).

### Zone 2 — Centre de contrôle Subagents et `/swarm` (`Subagents (ce chat)`)
- S'affiche automatiquement dès que la session active lance des sous-agents ou un `/swarm`.
- Lit directement `.system_generated/swarm/members.json`, `.system_generated/subagents/*.json` et les journaux enfants via un cache LRU-64.
- Indique le statut en direct (`Actif`, `En attente`, `Terminé`, `Arrêté`), le rôle, la dernière action, le modèle, le nombre de tours, la durée, la jauge de contexte par agent et les totaux cumulés (`Enfants` et `Équipe`).
- **Exemption complète du garde-seuil :** L'appartenance parent-enfant est vérifiée dans tous les répertoires `brain/` avant toute inspection de tour, garantissant que les sous-agents et workers `/swarm` ne sont jamais mis en pause par vos seuils.

### Zone 3 — Contexte de cette session (`Contexte de cette session`)
- **Barre empilée multicolore et prévision (`+X/tour · ~N tours avant compact`) :** Calcule la vitesse moyenne de croissance filtrée (médiane pondérée) et estime le nombre de tours restants avant le seuil ou la compactation.
- **Contrôles `Seuil cible` et `Au seuil` :**
  - Définissez un seuil propre à ce chat ou cliquez sur **`Définir par défaut`** pour l'appliquer aux prochains chats.
  - Par défaut, **`Conseil concis & rappel /compact (sans compactage)`** n'interrompt jamais la conversation.
  - L'option **`Mettre en pause au seuil`** suspend uniquement les boucles d'outils internes (`invocationNum >= 1`) une fois par cycle de checkpoint et **ne bloque jamais** vos propres messages (`invocationNum === 0`).
  - L'option **`Avertir seulement (sans pause)`** affiche une alerte rouge sans aucune intervention.
- **Trois cartes KPI :** `Nouvel input` (tokens neufs hors cache du dernier tour), `Cache lu` (tokens lus depuis le cache + taux courant et moyenne `Moy`, avec alerte en cas de chute brutale) et `Output (chat)` (dernier tour et cumul de la session).
- **Boutons `Copier /compact & suivre` et `Compact /arrêt` :**
  - **`Copier /compact & suivre`** copie exactement les 8 caractères `/compact` (sans espace final) et arme un indicateur unique valable 15 minutes dans `conv/<id>.json`. Collez (`Ctrl+V` sous Windows/Linux ou `⌘V` sous macOS) pour faire apparaître la puce bleue native `compact`, appuyez sur `Entrée` pour la sélectionner puis `Entrée` pour compacter. Une fois `CHECKPOINT` terminé, le hook `Stop` consomme l'indicateur et invite automatiquement l'agent à poursuivre la tâche en cours.
  - **`Compact /arrêt`** copie `/compact` et désarme la reprise automatique afin que l'agent s'arrête après la compactation.

### Zone 4 — Les 8 tiroirs de diagnostics approfondis

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Context Monitor — Les 8 tiroirs de diagnostics approfondis dépliés" width="460" />
</p>

1. **Étapes les plus lourdes :** Les 5 étapes ayant le plus augmenté le contexte dans le cycle en cours (fichier lu/modifié ou commande exécutée).
2. **Outils MCP :** Serveurs MCP actifs en précisant le chargement `préchargé` ou `à la demande`.
3. **Mémoire / Rules :** Fichiers `GEMINI.md`, `AGENTS.md` et `.agents/rules/` avec leur poids par rapport au budget de `20K` tokens.
4. **Skills détectés :** Liste des skills dont les métadonnées sont chargées.
5. **Agents personnalisés :** Liste des agents personnalisés détectés dans votre environnement.
6. **Historique Checkpoint :** Historique des compactations réelles (`avant → après`).
7. **Croissance par tour :** Courbe d'évolution du contexte sur les derniers tours du modèle.
8. **Événements de seuil (ce chat) :** Historique strictement isolé des rappels et pauses de cette conversation.

---

## 3. Système multilingue Auto-Sync (15 langues)

<p align="center">
  <img src="../assets/widget-multilingual-showcase.png" alt="Context Monitor — Sélecteur 15 langues et synchronisation automatique" width="100%" />
</p>

Les 15 langues sont regroupées sans dépendance dans `plugin/lib/i18n.mjs` et partagées à l'identique sur toutes les surfaces : panneau latéral App, barre d'état et barre latérale IDE, ligne de tokens dans le chat, alertes de seuil, consigne de reprise après `/compact`, résumé `/context`, **Copier le rapport** et **Terminal CLI (`--lang`)**.

### Ordre de priorité de la langue

1. **Option CLI explicite** (`cli.mjs --lang <code>`, par ex. `--lang fr`) — Terminal CLI uniquement.
2. **Choix manuel dans le sélecteur `FR ▾` / `EN ▾`** (enregistré globalement dans `prefs.json` et synchronisé bidirectionnellement entre App, IDE et CLI).
3. **Mode `Auto` (`language: "auto"`) :** Lit `hostContext.locale` (Antigravity App) ou `vscode.env.language` (Antigravity IDE) et normalise les balises BCP-47 (`fr-FR` / `fr-CA` → `fr`, `zh-TW` / `zh-HK` / `zh-Hant` → `zh-TW`, `zh-CN` / `zh-SG` → `zh-CN`, `pt-BR` → `pt`, etc.).
4. **Repli par défaut :** **English (`en`)** si la locale de l'hôte ne correspond à aucune des 15 langues.

### Formatage des nombres et accessibilité

- En français et dans 13 autres langues internationales, les abréviations compactes utilisent `K / M / B` avec point décimal (`328.4K`, `1.48M`, `64.1%`), tandis que les entiers exacts dans les infobulles respectent la locale `Intl.NumberFormat` (`fr-FR`). Le vietnamien (`vi`) utilise `N / Tr / Tỷ` avec virgule décimale (`328,4 N`).
- Le sélecteur implémente `role="listbox"` conforme WAI-ARIA avec navigation complète au clavier et préservation du focus entre les actualisations de 2 secondes.

---

## 4. Dépannage (7 situations fréquentes)

### 1. Après une mise à jour, le panneau latéral affiche encore l'ancienne version
- Antigravity conserve en cache le HTML d'un onglet latéral tant qu'il reste ouvert.
- **Solution :** Cliquez sur **`×`** pour fermer l'onglet **Context Monitor**, puis rouvrez-le avec `/context` (ou via `+` → **Context Monitor**).

### 2. macOS : le serveur MCP ou les hooks affichent `node: command not found`
- Les applications macOS lancées depuis Finder, le Dock ou Spotlight disposent d'un `PATH` minimal (`/usr/bin:/bin:/usr/sbin:/sbin`) qui n'inclut pas Homebrew, `nvm`, `fnm`, `volta`, `mise` ou `asdf`.
- **Solution :** Installez toujours via `node "./install.mjs"` (plutôt qu'une copie manuelle). L'installateur génère `bin/run-node.sh` et y fige le chemin résolu de Node.js 18+.

### 3. Antigravity IDE : la barre d'état ou l'icône latérale n'apparaît pas après installation
- **Étape 1 :** Rechargez la fenêtre Antigravity IDE (`Ctrl+Shift+P` sous Windows/Linux ou `Cmd+Shift+P` sous macOS → **Developer: Reload Window**).
- **Étape 2 :** Vérifiez que **View → Appearance → Status Bar** est bien activé.
- **Étape 3 (installation `.vsix` manuelle) :** Ouvrez **Extensions → `...` → Install from VSIX...** et choisissez `ide-extension/dist/context-monitor-ide.vsix` (ou le `.vsix` issu de GitHub Releases).

### 4. Rouvrir le panneau via `+ → Context Monitor` affiche une autre conversation
- Lorsque le panneau est ouvert depuis `+`, Antigravity ne transmet pas de `conversationId`. Depuis `v3.4.2`, Context Monitor détecte ce cas (`bindingSource: 'fallback'`), bascule sur `↻ Suivre le dernier chat actif` au lieu de se verrouiller sur un autre projet et propose la liste déroulante en haut pour verrouiller votre chat en un clic (ou tapez `/context` dans le chat pour le lier immédiatement).

### 5. Un nouveau chat n'a pas ouvert le panneau car la fenêtre était réduite
- Antigravity ignore les demandes d'ouverture de `aux_pane` pendant que la fenêtre est réduite dans la barre des tâches ou le Dock.
- **Mécanisme de reprise :** Context Monitor enregistre `panelConnectedAt` au premier montage effectif de `ui.html`. Tant que ce marqueur reste vide, il réessaie silencieusement avec temporisation croissante (`30s → 60s → 2m → 4m → 8m`, jusqu'à 6 essais dans le tour / 8 essais utilisateur au total) puis s'arrête définitivement dès la première ouverture pour respecter vos fermetures via `×`. Si une session courte s'est terminée réduite, lancez `/context` ou `+ → Context Monitor`.

### 6. Vérification rapide en ligne de commande avant de signaler un problème
Exécutez ces commandes et joignez la sortie à votre GitHub Issue ou à votre message envoyé à **<contact@metamind.vip>** (voir aussi le [Guide de support](../../SUPPORT.md) ou Telegram [t.me/metamindvip](https://t.me/metamindvip)) :

- **macOS / Linux (Bash) :**
  ```bash
  node -v
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang fr
  ```
- **Windows (PowerShell) :**
  ```powershell
  node -v
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang fr
  ```

### 7. Désinstallation et suppression optionnelle des données locales
- **Précédence des répertoires d'état :** `CONTEXT_MONITOR_STATE_DIR` → `PLUGIN_DATA` / `ANTIGRAVITY_PLUGIN_DATA` (`~/.gemini/antigravity/plugin_data/context-monitor/`) → `~/.gemini/config/context-monitor-state/`.
- **Désinstallation par défaut** (`node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"` sous Bash ou `node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"` sous PowerShell) : Supprime le plugin App et l'extension IDE par défaut en préservant les répertoires d'état externes, et migre avec vérification SHA-256 tout ancien `.state/` (retourne un code non nul et conserve les originaux en cas de conflit, verrouillage ou erreur de copie).
- **Simulation (`--dry-run`) :** Effectue exactement les mêmes vérifications de propriété, de périmètre personnalisé, d'état résolu et de conflits `.state/` sans modifier aucun fichier.
- **Suppression des données (`--remove-data`) :** Supprime uniquement le seul répertoire d'état propre résolu pour cette installation (plus tout `.state/` interne au dossier du plugin supprimé) et affiche tout chemin miroir hôte/partagé resté intact. Ajoutez `--keep-prefs` pour sauvegarder le `prefs.json` le plus récent avec validation JSON et relecture SHA-256 avant suppression (interrompt avec un code non nul sans rien supprimer si la sauvegarde échoue).
- **Cibles personnalisées (`--target` / `--ide-ext-dir`) :** N'affectent que leur propre installation et refusent `--remove-data` tant que `CONTEXT_MONITOR_STATE_DIR` ne résout pas vers un répertoire dédié sans chevauchement avec l'état partagé, les données plugin de l'hôte, les répertoires protégés, les liens symboliques ou des fichiers tiers.
