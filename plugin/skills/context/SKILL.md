---
name: context
description: Open the live Context Monitor widget in the side panel and report exact context window token usage, cache hit rate, and category breakdown for the current conversation.
---

# Context Monitor (`/context`)

When the user invokes `/context` or asks to inspect context window / token usage:

1. Call the MCP tool `open_context_monitor` on MCP server `context-monitor_cm` using `call_mcp_tool`.
   - Pass `conversationId` from `<user_information>` (the current Conversation ID) if available (avoid passing unnecessary local filesystem paths).
   - Because `open_context_monitor` declares an `aux_pane` entrypoint, finishing this call opens or refreshes the interactive **Context Monitor** widget in the Side Panel on the right.
2. Reply concisely in the user's language summarizing the key exact numbers returned by the tool (current context tokens vs target/max limit, percentage used, cache hit rate, output tokens, and active Rules/Skills/MCP counts) and remind them they can **Pin Tab** on the Side Panel to keep it visible continuously.
