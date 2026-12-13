// Required Notice: Copyright (c) 2026 David Pham — Meta Mind (https://metamind.vip | contact@metamind.vip)
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import { config } from 'zod/v4/core';

// Disable Zod v4's JIT eval probe (`new Function("")`) before @modelcontextprotocol/ext-apps
// evaluates any schema so strict-CSP webviews/sandboxes emit zero eval violation reports.
config({ jitless: true });
