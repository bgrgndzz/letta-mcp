#!/usr/bin/env node

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const BASE_URL = 'https://api.letta.com';
const apiKey = process.env.LETTA_API_KEY;

if (!apiKey) {
  console.error('LETTA_API_KEY environment variable is required');
  process.exit(1);
}

const headers = {
  Authorization: `Bearer ${apiKey}`,
  'Content-Type': 'application/json',
};

const api = async (path) => {
  const res = await fetch(`${BASE_URL}${path}`, { method: 'GET', headers, signal: AbortSignal.timeout(120_000) });
  const text = await res.text();

  if (!res.ok) {
    throw new Error(`Letta API error (${res.status}): ${text.substring(0, 500)}`);
  }

  return JSON.parse(text);
};

const server = new McpServer({
  name: 'letta-mcp',
  version: '1.0.0',
});

server.tool(
  'list-agents',
  'List all Letta agents, optionally filtered by name prefix',
  { name_prefix: z.string().optional().describe('Filter agents by name prefix') },
  async ({ name_prefix }) => {
    let url = '/v1/agents';
    if (name_prefix) url += `?name=${encodeURIComponent(name_prefix)}`;
    const data = await api(url);
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'get-agent',
  'Get details of a specific Letta agent by ID',
  { agent_id: z.string().describe('The agent ID') },
  async ({ agent_id }) => {
    const data = await api(`/v1/agents/${agent_id}`);
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'get-blocks',
  'Get core memory blocks of a Letta agent',
  { agent_id: z.string().describe('The agent ID') },
  async ({ agent_id }) => {
    const data = await api(`/v1/agents/${agent_id}/core-memory/blocks`);
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'list-conversations',
  'List all conversations for a Letta agent',
  { agent_id: z.string().describe('The agent ID') },
  async ({ agent_id }) => {
    const data = await api(`/v1/conversations?agent_id=${agent_id}`);
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'get-messages',
  'Get messages from a specific conversation',
  {
    conversation_id: z.string().describe('The conversation ID'),
    limit: z.number().optional().default(50).describe('Max messages to return (default 50)'),
    order: z.enum(['asc', 'desc']).optional().default('asc').describe('Sort order by created_at (default asc)'),
  },
  async ({ conversation_id, limit, order }) => {
    const data = await api(`/v1/conversations/${conversation_id}/messages?limit=${limit}&order=${order}&order_by=created_at`);
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  'send-message',
  'Send a message to a Letta agent in a conversation. Useful for debugging agent behavior by asking the agent questions about why it took certain actions.',
  {
    agent_id: z.string().describe('The agent ID'),
    message: z.string().describe('The message to send to the agent'),
  },
  async ({ agent_id, message }) => {
    const res = await fetch(`${BASE_URL}/v1/agents/${agent_id}/messages`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        messages: [{ role: 'user', content: message }],
      }),
      signal: AbortSignal.timeout(120_000),
    });
    const text = await res.text();

    if (!res.ok) {
      throw new Error(`Letta API error (${res.status}): ${text.substring(0, 500)}`);
    }

    const data = JSON.parse(text);
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
