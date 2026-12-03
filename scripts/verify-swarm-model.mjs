// Explicit opt-in real model check: two bounded directives, no fixture fallback.
import { runSwarmCLI } from './swarm-core-demo.mjs';
await runSwarmCLI({ model: true, priority: 'both', language: process.argv.includes('--en') ? 'en' : 'zh' });
