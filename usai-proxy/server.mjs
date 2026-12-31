#!/usr/bin/env node
// USAI_BASE_URL=https://… USAI_API_KEY=… USAI_MODEL=… [USAI_ORIGINS=https://… USAI_PORT=8787] node usai-proxy/server.mjs
// The key is read from this process's environment and nowhere else. Put it in the host's secret store, never in a file here.
import { createServer } from 'node:http';

import { configure, handler } from './proxy.mjs';

const config = configure();
if (config.problem) console.error(`usai-proxy: every question will be refused: ${config.problem}.`);
const log = ({ method, path, status, ms }) => console.log(`${new Date().toISOString()} ${method} ${path} ${status} ${ms}ms`);
const port = Number(process.env.USAI_PORT) || 8787;
createServer(handler({ log })).listen(port, process.env.USAI_HOST ?? '127.0.0.1', () => console.log(`usai-proxy listening on ${port}`));
