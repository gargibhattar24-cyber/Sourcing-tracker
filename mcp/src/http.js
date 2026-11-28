// Public Streamable HTTP transport for the Sourcing Desk MCP tools.
// Mounted by backend/src/server.js at /mcp so Claude (claude.ai custom connector,
// Claude Desktop, Claude Code) can connect over the internet with just the URL.
// Stateless: every POST builds a fresh server, so it works behind Render's proxy
// and across restarts without sticky sessions. No authentication (demo data).
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { buildServer } from './tools.js';

export function createMcpHandler({ apiUrl, actor }) {
  return async function mcpHandler(req, res) {
    if (req.method !== 'POST') {
      res.set('Allow', 'POST');
      return res.status(405).json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed. Send MCP JSON-RPC requests with POST.' }, id: null });
    }
    const server = buildServer({ apiUrl, actor, allowLocalFiles: false });
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => { transport.close(); server.close(); });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      console.error('MCP request failed:', err);
      if (!res.headersSent) res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal server error' }, id: null });
    }
  };
}
