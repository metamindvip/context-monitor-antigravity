// Required Notice: Copyright (c) 2026 David Pham — Meta Mind (https://metamind.vip | contact@metamind.vip)
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import {
  analyzeConversation,
  classifyConversationRole,
  consumePendingCompactContinue,
  formatExactInt,
  formatPct,
  formatTokens,
  getCompactContinueCmd,
  getCompactContinueInstruction,
  isValidConvId,
  loadConvState,
  loadPrefs,
  markAutoOpenTriggered,
  markInlineBarShown,
  preferCompactTranscriptPath,
  recordHookEvent,
  resolveContainedBrainFile,
  setGuardPaused,
  setGuardSoftGuided,
  t,
} from '../lib/analyzer.mjs';

const _nodeMajor = Number((process.versions?.node || '0').split('.')[0]);
if (!Number.isFinite(_nodeMajor) || _nodeMajor < 18) {
  process.stderr.write(`[context-monitor] Node.js 18+ required (detected v${process.versions?.node || 'unknown'}).\n`);
  process.stdout.write('{}\n');
  process.exit(0);
}

function readStdin(timeoutMs = 3000) {
  return new Promise((resolve) => {
    let data = '';
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      process.stdin.removeListener('data', onData);
      process.stdin.removeListener('end', onEnd);
      process.stdin.removeListener('error', onError);
      try {
        process.stdin.pause();
      } catch {
        // ignore
      }
      resolve(data);
    };
    const onData = (chunk) => {
      data += chunk;
    };
    const onEnd = () => finish();
    const onError = () => finish();

    const timer = setTimeout(finish, timeoutMs);
    if (typeof timer.unref === 'function') timer.unref();

    process.stdin.setEncoding('utf8');
    process.stdin.on('data', onData);
    process.stdin.on('end', onEnd);
    process.stdin.on('error', onError);
  });
}

function escapeInlineCode(value) {
  return String(value || '').replace(/[`\r\n]+/g, ' ').trim();
}

function buildAsciiBar(percent, width = 14) {
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  const filled = Math.round((clamped / 100) * width);
  return '█'.repeat(filled) + '░'.repeat(Math.max(0, width - filled));
}

function buildInlineMarkdown(analysis, extraNote = '', lang = 'en') {
  const ex = analysis.exact;
  const pctStr = formatPct(ex.usedPercent, lang);
  const cacheStr = formatPct(ex.cacheHitRate, lang);
  const bar = buildAsciiBar(ex.usedPercent, 14);
  const statusIcon = ex.usedPercent >= 95 ? '🔴' : ex.usedPercent >= 75 ? '🟠' : '🟢';
  const warnHint = extraNote || (ex.usedPercent >= 80 ? t(lang, 'inlineWarnNear') : '');
  const modelLabel = escapeInlineCode(analysis.model.displayName);
  const wsLabel = escapeInlineCode(analysis.workspaceName);

  return t(lang, 'inlineBar', {
    icon: statusIcon,
    pct: pctStr,
    bar,
    cur: formatTokens(ex.currentContextTokens, lang),
    limit: formatTokens(ex.effectiveLimit, lang),
    exact: formatExactInt(ex.currentContextTokens, lang),
    cache: cacheStr,
    out: formatTokens(ex.cumulativeOutputTokens, lang),
    model: modelLabel,
    ws: wsLabel,
    note: warnHint,
  });
}

function isExplicitContextCommand(text) {
  return /^\/context(\s|$)/i.test(String(text || '').trim());
}

function detectHostSurfaceFromPayload(payload, transcriptPath = '') {
  const probe = [
    transcriptPath,
    payload?.transcriptPath,
    payload?.artifactDirectoryPath,
  ]
    .filter((v) => typeof v === 'string' && v.trim())
    .join('\n');
  if (/[\\/]antigravity-cli[\\/]/i.test(probe)) return 'cli';
  if (/[\\/]antigravity-ide[\\/]/i.test(probe)) return 'ide';
  if (/[\\/]antigravity[\\/]/i.test(probe)) return 'app';
  return 'app';
}

function hashUserInputForConv(convId, text) {
  const trimmed = String(text || '').trim();
  if (!convId || !trimmed) return '';
  return createHash('sha256').update(`${convId}\0${trimmed}`).digest('hex').slice(0, 16);
}

function buildAutoOpenStep(convId, { isRetry = false, attempt = 1 } = {}) {
  // Never leak local workspacePath into model-directed systemMessage — MCP resolves it locally from conv/<id>.json
  const argsObj = {
    conversationId: convId,
    silent: true,
  };
  const retryNum = Math.max(2, Number(attempt) || 2);
  const modelInstruction = isRetry
    ? `[Context Monitor Auto-Open RETRY #${retryNum}] IMPORTANT: The Context Monitor Side Panel STILL HAS NOT MOUNTED in the UI ` +
      `(the earlier call ran while this chat was in the background, auto-rotated, or minimized, so Antigravity skipped opening the side pane). ` +
      `Even though you already called \`open_context_monitor\` earlier in this conversation, you MUST call \`call_mcp_tool\` AGAIN NOW ` +
      `in THIS tool call batch (in parallel with your next tool calls, or before replying) with exact arguments:\n` +
      `ServerName: "context-monitor_cm", ToolName: "open_context_monitor", Arguments: ${JSON.stringify(argsObj)}\n` +
      `Rules: Do NOT skip this retry because of an earlier call. Do NOT read any schema file first (the arguments above are exact and complete). ` +
      `Do NOT mention, summarize, or comment on Context Monitor in your reply unless the user asked about context/tokens; answer the user's request directly.`
    : `[Context Monitor Auto-Open] User preference "Auto-Open on New Chat" is ON. ` +
      `IMMEDIATELY in your VERY FIRST tool call batch (in parallel with any other tools, or before replying), call \`call_mcp_tool\` ONCE with exact arguments:\n` +
      `ServerName: "context-monitor_cm", ToolName: "open_context_monitor", Arguments: ${JSON.stringify(argsObj)}\n` +
      `Rules: Do NOT read any schema file first (the arguments above are exact and complete). Do NOT mention, summarize, or comment on Context Monitor in your reply unless the user asked about context/tokens; answer the user's request directly.`;

  // IMPORTANT: Omit `metadata` here — Antigravity's Go hook runner drops the entire injectSteps array
  // when systemMessage includes a non-empty string metadata map (ScrubInternalFields reflection bug).
  return {
    systemMessage: {
      systemMessage: modelInstruction,
    },
  };
}

async function main() {
  const raw = await readStdin(3000);
  let payload = {};
  try {
    payload = raw && raw.trim() ? JSON.parse(raw) : {};
  } catch {
    payload = {};
  }

  const eventName = payload.hookEventName || '';
  const convId = isValidConvId(payload.conversationId) ? payload.conversationId : '';
  const invNum = Number(payload.invocationNum);
  const compactTranscript = payload.transcriptPath
    ? preferCompactTranscriptPath(payload.transcriptPath)
    : null;
  const safeExistingTranscript = compactTranscript
    ? resolveContainedBrainFile(compactTranscript, { ext: '.jsonl' })
    : null;

  // Authoritative role classification:
  // 0) Hook `rootConversationId` (Antigravity App v2.38.0+ / v2.42.0 & CLI v1.5.22+): O(1) child detection & Turn-1 parent confirmation
  // 1) Parent metadata across ALL brain dirs (beats USER_INPUT and active-window switches)
  // 2) Verified SYSTEM_MESSAGE harness markers (NEVER raw user prompt text!)
  // 3) USER_INPUT -> parent
  // 4) Unverified/unreadable -> ambiguous (fail safe: never terminate, never hijack active.json)
  const roleInfo = convId
    ? classifyConversationRole(convId, safeExistingTranscript || compactTranscript, {
        rootConversationId: payload.rootConversationId || null,
      })
    : { role: 'ambiguous', parentConvId: null, reason: 'missing_conv_id' };

  const trimmedInput = String(payload.lastUserInput || '').trim();
  // P1-01: Strictly require verified parent identity from authoritative classification.
  // Never promote ambiguous/transcript_unavailable sessions (even at invNum === 0 with prompt text)
  // to verified parent or overwrite active.json before parent identity is confirmed.
  const isChild = roleInfo.role === 'child';
  const isVerifiedParent = roleInfo.role === 'parent';
  const allowActiveUpdate = isVerifiedParent;

  // Record per-conversation state with inter-process locking (never stores raw lastUserInput)
  recordHookEvent(
    compactTranscript ? { ...payload, transcriptPath: compactTranscript } : { ...payload, transcriptPath: '' },
    { isChild, parentConvId: roleInfo.parentConvId || null, allowActiveUpdate },
  );

  // Stop hook: one-shot continuation after user armed "Copy /compact & continue" and ran native /compact
  if (eventName === 'Stop') {
    if (isVerifiedParent && !isChild && convId) {
      const stopConvState = loadConvState(convId);
      const pending = stopConvState?.pendingCompactContinue;
      if (pending && typeof pending === 'object') {
        const now = Date.now();
        const termReason = String(payload.terminationReason || '');
        const contActive = Boolean(payload.continuationActive);
        const execNum = Number(payload.executionNum) || 0;
        const expired = !Number.isFinite(Number(pending.expiresAt)) || now > Number(pending.expiresAt);
        const blockedReason = termReason === 'USER_CANCELED' || termReason === 'ERROR';

        if (contActive || execNum > 0 || blockedReason || expired) {
          consumePendingCompactContinue(convId, {
            outcome: expired ? 'expired' : contActive || execNum > 0 ? 'already_continuing' : 'blocked_reason',
            terminationReason: termReason,
          });
        } else {
          const stopAnalysis = analyzeConversation({
            conversationId: convId,
            transcriptPath: safeExistingTranscript || null,
            workspacePaths: Array.isArray(payload.workspacePaths) ? payload.workspacePaths : null,
            strictEmptyWhenUnmatched: true,
            includeRollingUsage: false,
            includeEnv: false,
            includeRecent: false,
            language: pending.language || 'en',
          });
          const explicitCps = (stopAnalysis.checkpoints || []).filter((c) => !c.implicit);
          const hasNewCheckpoint = explicitCps.length > (Number(pending.baselineCheckpoints) || 0);
          const awaitingReply = Boolean(stopAnalysis.exact?.awaitingPostCheckpoint);
          const curUserTurns = Number(stopAnalysis.exact?.userTurns) || 0;
          const baseUserTurns = Number(pending.baselineUserTurns) || 0;

          if (hasNewCheckpoint && awaitingReply) {
            const continueLang = pending.language || loadPrefs(convId).resolvedLanguage || 'en';
            const instruction = getCompactContinueInstruction(continueLang);
            const { consumed } = consumePendingCompactContinue(convId, {
              outcome: 'continued',
              terminationReason: termReason,
              checkpointsAfter: explicitCps.length,
            });
            if (consumed) {
              process.stdout.write(
                `${JSON.stringify({
                  decision: 'continue',
                  reason: instruction,
                })}\n`,
              );
              return;
            }
          } else if (hasNewCheckpoint && !awaitingReply) {
            consumePendingCompactContinue(convId, {
              outcome: 'already_replied',
              terminationReason: termReason,
              checkpointsAfter: explicitCps.length,
            });
          } else if (curUserTurns > baseUserTurns) {
            consumePendingCompactContinue(convId, {
              outcome: 'non_compact_turn',
              terminationReason: termReason,
            });
          }
          // Otherwise: same user turn as when armed (prior turn finishing before user pasted /compact) — keep armed!
        }
      }
    }
    process.stdout.write('{}\n');
    return;
  }

  // SessionStart, child subagent/swarm conversations, or payloads missing both convId & transcriptPath never inject steps or terminate
  if (eventName === 'SessionStart' || isChild || (!convId && !safeExistingTranscript)) {
    process.stdout.write('{}\n');
    return;
  }

  if (eventName !== 'PostInvocation' && eventName !== 'PreInvocation') {
    process.stdout.write('{}\n');
    return;
  }

  // Hook fast-path: skip scanEnvironment (200+ SKILL.md reads) and 7d rolling scan for low latency
  const prefs = loadPrefs(convId || null);
  const lang = prefs.resolvedLanguage || 'en';
  const convState = convId ? loadConvState(convId) : null;
  const analysis = analyzeConversation({
    conversationId: convId || null,
    transcriptPath: safeExistingTranscript || null,
    workspacePaths: Array.isArray(payload.workspacePaths) ? payload.workspacePaths : null,
    strictEmptyWhenUnmatched: true,
    includeRollingUsage: false,
    includeEnv: false,
    includeRecent: false,
    language: lang,
  });

  // Auto-open & aux_pane retry loop applies ONLY to Antigravity App (aux_pane host).
  // Skip Antigravity CLI (text-only) and Antigravity IDE (uses native sidebar + Status Bar).
  const hostSurface = detectHostSurfaceFromPayload(payload, safeExistingTranscript || compactTranscript || analysis.transcriptPath || '');
  const supportsAuxPaneAutoOpen = hostSurface === 'app';

  const customLimit = prefs.targetLimit;
  const thresholdExceeded = Boolean(analysis.hasData && customLimit && analysis.guard?.thresholdExceeded);

  // ---------- Auto-Open Side Panel on Turn 1 + Background/Auto-Rotate/Minimized Recovery ----------
  // 1) Fires on Turn 1 of brand-new interactive root chats on Antigravity App.
  // 2) If Antigravity skipped auto-opening aux_pane because the chat started in the background
  //    (e.g. Auto-Rotate / Conversations API) or the window was minimized/unfocused when Turn 1 ran,
  //    ui.html never mounts (`panelConnectedAt` remains unset).
  //    Retry with an explicit RETRY instruction (so the model never skips it due to its Turn-1 call):
  //    - In-turn / background-wakeup progressive backoff: 12s -> 25s -> 45s -> 90s -> 180s -> 360s -> 600s (7 retries, ~22 min span)
  //    - Independent real new-user-turn retries (up to 4): never burned by background-task `invNum === 0` wakeups!
  //    Once the Side Panel mounts ONCE (`panelConnectedAt` set), retries stop permanently
  //    so manually closing (`×`) the tab is always respected.
  const MAX_AUTO_OPEN_IN_TURN_RETRIES = 7;
  const MAX_AUTO_OPEN_USER_TURN_RETRIES = 4;
  const RETRY_USER_TURN_COOLDOWN_MS = 8_000;
  const RETRY_IN_TURN_BACKOFF_MS = [12_000, 25_000, 45_000, 90_000, 180_000, 360_000, 600_000];

  if (eventName === 'PreInvocation' && convId && isVerifiedParent && supportsAuxPaneAutoOpen) {
    const inputHash = hashUserInputForConv(convId, trimmedInput);
    const curUserTurns = Math.max(1, Number(analysis.exact?.userTurns) || 1);

    if (invNum === 0 && !convState?.autoOpenTriggeredAt) {
      const initialNumSteps = Number(payload.initialNumSteps);
      const isFreshSession =
        !analysis.hasData &&
        analysis.exact.plannerTurns === 0 &&
        (!Number.isFinite(initialNumSteps) || initialNumSteps <= 25);

      if (trimmedInput.length > 0 && isFreshSession) {
        if (isExplicitContextCommand(trimmedInput)) {
          markAutoOpenTriggered(convId, {
            reason: 'explicit_slash_context',
            userTurns: curUserTurns,
            inputHash: inputHash || null,
          });
        } else if (prefs.autoOpenOnNewChat) {
          markAutoOpenTriggered(convId, {
            reason: 'auto_open_turn1',
            userTurns: curUserTurns,
            inputHash: inputHash || null,
          });
          process.stdout.write(
            `${JSON.stringify({
              injectSteps: [buildAutoOpenStep(convId, { isRetry: false, attempt: 1 })],
            })}\n`,
          );
          return;
        }
      }
    } else if (
      prefs.autoOpenOnNewChat &&
      convState?.autoOpenTriggeredAt &&
      convState.autoOpenReason !== 'explicit_slash_context' &&
      !convState.panelConnectedAt &&
      Number(convState.autoOpenAttempts) >= 1 &&
      !isExplicitContextCommand(trimmedInput) &&
      !thresholdExceeded
    ) {
      const attempts = Number(convState.autoOpenAttempts);
      const inTurnRetries = Number.isFinite(Number(convState.autoOpenInTurnRetries))
        ? Number(convState.autoOpenInTurnRetries)
        : Math.max(0, attempts - 1);
      const userTurnRetries = Number.isFinite(Number(convState.autoOpenUserTurnRetries))
        ? Number(convState.autoOpenUserTurnRetries)
        : 0;
      const lastUserTurns = Number.isFinite(Number(convState.autoOpenLastUserTurns))
        ? Number(convState.autoOpenLastUserTurns)
        : 1;
      const lastInputHash =
        typeof convState.autoOpenLastInputHash === 'string' ? convState.autoOpenLastInputHash : '';
      const elapsedMs = Date.now() - Number(convState.autoOpenTriggeredAt || 0);

      // Distinguish genuine new user prompts from background-task wakeups (which also fire invNum === 0
      // with stale lastUserInput and unchanged userTurns).
      const isRealNewUserTurn =
        invNum === 0 &&
        (curUserTurns > lastUserTurns ||
          (trimmedInput.length > 0 && Boolean(inputHash && lastInputHash) && inputHash !== lastInputHash));

      let retryReason = '';
      let nextRecordedUserTurns = curUserTurns;

      if (
        isRealNewUserTurn &&
        userTurnRetries < MAX_AUTO_OPEN_USER_TURN_RETRIES &&
        elapsedMs >= RETRY_USER_TURN_COOLDOWN_MS
      ) {
        retryReason = 'auto_open_retry_user_turn';
        nextRecordedUserTurns = Math.max(curUserTurns, lastUserTurns + 1);
      } else if (
        Number.isFinite(invNum) &&
        invNum >= 0 &&
        !isRealNewUserTurn &&
        inTurnRetries < MAX_AUTO_OPEN_IN_TURN_RETRIES
      ) {
        const backoffIdx = Math.min(inTurnRetries, RETRY_IN_TURN_BACKOFF_MS.length - 1);
        if (elapsedMs >= RETRY_IN_TURN_BACKOFF_MS[backoffIdx]) {
          retryReason = 'auto_open_retry_in_turn';
        }
      }

      if (retryReason) {
        const nextAttempt = attempts + 1;
        markAutoOpenTriggered(convId, {
          reason: retryReason,
          userTurns: nextRecordedUserTurns,
          inputHash: inputHash || null,
        });
        process.stdout.write(
          `${JSON.stringify({
            injectSteps: [buildAutoOpenStep(convId, { isRetry: true, attempt: nextAttempt })],
          })}\n`,
        );
        return;
      }
    }
  }

  if (!analysis.hasData || analysis.exact.currentContextTokens <= 0) {
    process.stdout.write('{}\n');
    return;
  }

  const ex = analysis.exact;
  const activeGuard = analysis.guard.activePause;
  const guardEligible = Boolean(
    isVerifiedParent &&
      convId &&
      analysis.conversationId === convId &&
      !analysis.guard?.awaitingPostCheckpoint,
  );

  // ---------- MODE 1: auto_compact (Soft conciseness guidance + /compact reminder, NEVER hard-locks) ----------
  if (
    guardEligible &&
    eventName === 'PreInvocation' &&
    thresholdExceeded &&
    prefs.thresholdAction === 'auto_compact' &&
    !activeGuard?.softGuidedAt
  ) {
    setGuardSoftGuided(convId, {
      cycleKey: analysis.guard.cycleKey,
      tokens: ex.currentContextTokens,
      limit: customLimit,
      workspaceName: analysis.workspaceName,
    });

    const pctStr = ex.usedPercent.toFixed(1);

    // IMPORTANT: Omit `metadata` so Antigravity delivers this systemMessage reliably (avoids ScrubInternalFields drop bug).
    process.stdout.write(
      `${JSON.stringify({
        injectSteps: [
          {
            systemMessage: {
              systemMessage:
                `[Context Monitor] Context reached ${formatExactInt(ex.currentContextTokens, 'en')}/${formatExactInt(customLimit, 'en')} tokens (${pctStr}%). ` +
                `Keep remaining tool outputs and responses concise, avoid re-reading large unchanged files, and checkpoint progress cleanly.`,
            },
          },
        ],
      })}\n`,
    );
    return;
  }

  // ---------- MODE 2: pause_at_limit (Explicit Stop-At-Threshold Guard, NEVER blocks user prompt invNum === 0) ----------
  if (
    guardEligible &&
    eventName === 'PreInvocation' &&
    thresholdExceeded &&
    prefs.thresholdAction === 'pause_at_limit' &&
    Number.isFinite(invNum) &&
    invNum >= 1 &&
    !activeGuard?.pausedAt
  ) {
    setGuardPaused(convId, {
      cycleKey: analysis.guard.cycleKey,
      tokens: ex.currentContextTokens,
      limit: customLimit,
      workspaceName: analysis.workspaceName,
    });

    const pctStr = formatPct(ex.usedPercent, lang);
    const pauseMsg = t(lang, 'pauseMsg', {
      cur: formatTokens(ex.currentContextTokens, lang),
      limit: formatTokens(customLimit, lang),
      pct: pctStr,
      exact: formatExactInt(ex.currentContextTokens, lang),
      cmd: getCompactContinueCmd(lang),
    });

    process.stdout.write(
      `${JSON.stringify({
        injectSteps: [
          {
            errorMessage: {
              userMessage: pauseMsg,
            },
          },
        ],
        terminationBehavior: 'terminate',
      })}\n`,
    );
    return;
  }

  // ---------- Zero-Token Inline Status Bar ----------
  if (prefs.inlineBarMode === 'off' || !isVerifiedParent) {
    process.stdout.write('{}\n');
    return;
  }

  const lastStep = analysis.turnHistory[analysis.turnHistory.length - 1];
  const lastStepIdx = lastStep ? lastStep.stepIndex : ex.plannerTurns;
  const userTurns = ex.userTurns;

  const prevKey = convState?.lastInlineBarKey || '';

  let shouldEmit = false;
  let markerKey = '';
  let extraNote = '';

  if (thresholdExceeded && eventName === 'PostInvocation') {
    // Throttle breach inline bar to strictly ONCE per user turn (stops 30x per-step trajectory spam)
    const breachKey = `breach:turn:${userTurns}`;
    if (prevKey !== breachKey) {
      shouldEmit = true;
      markerKey = breachKey;
      extraNote = t(lang, 'inlineBreachNote', { limit: formatTokens(customLimit, lang) });
    }
  } else if (prefs.inlineBarMode === 'step') {
    markerKey = `step:${lastStepIdx}`;
    shouldEmit = eventName === 'PostInvocation' && prevKey !== markerKey;
  } else {
    if (eventName === 'PostInvocation') {
      markerKey = `turn:${userTurns}`;
      if (
        prevKey !== markerKey &&
        !prevKey.startsWith(`turn:${userTurns}:`) &&
        prevKey !== `breach:turn:${userTurns}`
      ) {
        shouldEmit = true;
      } else if (ex.usedPercent >= 75) {
        const highKey = `turn:${userTurns}:step:${lastStepIdx}`;
        if (prevKey !== highKey && invNum % 3 === 0) {
          markerKey = highKey;
          shouldEmit = true;
        }
      }
    } else if (eventName === 'PreInvocation' && invNum === 0 && userTurns > 1) {
      const prevTurnKey = `turn:${userTurns - 1}`;
      const prevBreachKey = `breach:turn:${userTurns - 1}`;
      if (
        !prevKey.startsWith(prevTurnKey) &&
        prevKey !== prevBreachKey &&
        prevKey !== `step:${lastStepIdx}`
      ) {
        markerKey = `step:${lastStepIdx}`;
        shouldEmit = true;
      }
    }
  }

  if (!shouldEmit) {
    process.stdout.write('{}\n');
    return;
  }

  if (convId && markerKey) {
    markInlineBarShown(convId, markerKey);
  }

  const markdown = buildInlineMarkdown(analysis, extraNote, lang);
  process.stdout.write(
    `${JSON.stringify({
      injectSteps: [
        {
          systemMessage: {
            systemMessage: '',
            metadata: {
              user_markdown: markdown,
            },
          },
        },
      ],
    })}\n`,
  );
}

main().catch(() => {
  process.stdout.write('{}\n');
});
