#!/usr/bin/env node
// Sourcing Desk MCP server, local stdio version (e.g. for Claude Desktop).
// The same tools are also served publicly over HTTP at <app>/mcp by the backend.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { buildServer } from './tools.js';

const API = (process.env.SOURCING_API_URL || 'http://localhost:4000').replace(/\/$/, '');
const server = buildServer({ apiUrl: API, actor: process.env.SOURCING_USER, allowLocalFiles: true });
await server.connect(new StdioServerTransport());
console.error(`sourcing-desk MCP connected to ${API}`);
