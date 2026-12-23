// Entry point for the Ghost CMS MCP server.
//
// ghost-cms-mcp-server 1.0.0 talks MCP over stdio. Supergateway bridges that to
// Streamable HTTP. Two upstream bugs in 1.0.0 are worked around here without
// patching the published package:
//
// 1. The tool handlers pass `undefined` option values to @tryghost/content-api,
//    which serialises them as the literal string "undefined" and makes Ghost
//    reject the request with "Validation error, cannot list posts."
// 2. GhostAPIClient.getPosts() returns the posts array directly, while the list
//    and search tools destructure `{ posts, meta }` from it, so they throw
//    "Cannot read properties of undefined (reading 'length')".

import { server, ghostClient } from 'ghost-cms-mcp-server';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

function dropUndefined(value) {
  if (Array.isArray(value)) {
    return value.map(dropUndefined);
  }
  if (value && typeof value === 'object') {
    const result = {};
    for (const [key, entry] of Object.entries(value)) {
      if (entry !== undefined) {
        result[key] = dropUndefined(entry);
      }
    }
    return result;
  }
  return value;
}

const contentApi = ghostClient.contentApi;
for (const resource of Object.keys(contentApi)) {
  const entry = contentApi[resource];
  if (!entry || typeof entry !== 'object') continue;
  for (const method of ['browse', 'read']) {
    if (typeof entry[method] !== 'function') continue;
    const original = entry[method].bind(entry);
    entry[method] = (...args) => original(...args.map(dropUndefined));
  }
}

const originalGetPosts = ghostClient.getPosts.bind(ghostClient);
ghostClient.getPosts = async (params) => {
  const response = await originalGetPosts(params);
  const posts = response.data;
  return {
    ...response,
    data: { posts: [...posts], meta: posts.meta },
  };
};

await server.connect(new StdioServerTransport());
