fix(helpers): cancel in-flight MCP tool calls when the runner signal aborts

`mcpTool` and `mcpTools` skip calls that are already cancelled. The optional second and third parameters of `MCPClientLike.callTool` let the helper leave the result schema at its default and supply `options.signal`. Clients that implement only the first parameter can still be used, but cannot stop a call in progress through this signal.
