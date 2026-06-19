import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../..');
const packageJsonPath = resolve(repoRoot, 'package.json');
const extensionPath = resolve(repoRoot, '.omp/extensions/superpowers.ts');
const ompToolsPath = resolve(repoRoot, 'skills/using-superpowers/references/omp-tools.md');

async function readPackageJson() {
  return JSON.parse(await readFile(packageJsonPath, 'utf8'));
}

async function loadExtension() {
  const handlers = new Map();
  const omp = {
    on(event, handler) {
      if (!handlers.has(event)) handlers.set(event, []);
      handlers.get(event).push(handler);
    },
  };
  const mod = await import(pathToFileURL(extensionPath).href + `?cachebust=${Date.now()}-${Math.random()}`);
  mod.default(omp);
  return { handlers };
}

function firstHandler(handlers, event) {
  const eventHandlers = handlers.get(event) ?? [];
  assert.equal(eventHandlers.length, 1, `expected one ${event} handler`);
  return eventHandlers[0];
}

function textOf(message) {
  if (typeof message.content === 'string') return message.content;
  return message.content
    .filter((part) => part.type === 'text')
    .map((part) => part.text)
    .join('\n');
}

test('package.json declares an omp extension and keeps legacy pi wiring', async () => {
  const pkg = await readPackageJson();

  assert.deepEqual(pkg.omp.extensions, ['./.omp/extensions/superpowers.ts']);
  assert.equal(pkg.omp.skills, undefined);
  assert.deepEqual(pkg.pi.extensions, ['./.pi/extensions/superpowers.ts']);
  assert.deepEqual(pkg.pi.skills, ['./skills']);
});

test('omp extension registers stateless context injection only', async () => {
  const { handlers } = await loadExtension();

  assert.equal((handlers.get('context') ?? []).length, 1);
  for (const event of [
    'resources_discover',
    'agent_end',
    'session_start',
    'session_compact',
    'session_switch',
    'session_branch',
    'session_tree',
  ]) {
    assert.equal((handlers.get(event) ?? []).length, 0, `unexpected ${event} handler`);
  }
});

test('context injects OMP bootstrap on every transient provider request', async () => {
  const { handlers } = await loadExtension();
  const context = firstHandler(handlers, 'context');
  const originalMessages = [
    { role: 'user', content: [{ type: 'text', text: 'Let us make a react todo list' }], timestamp: 1 },
  ];

  const result = await context({ type: 'context', messages: originalMessages }, {});

  assert.equal(result.messages.length, 2);
  assert.equal(result.messages[0].role, 'user');
  assert.match(textOf(result.messages[0]), /You have superpowers/);
  assert.match(textOf(result.messages[0]), /OMP tool mapping/);
  assert.match(textOf(result.messages[0]), /read `skill:\/\/<skill-name>`/);
  assert.match(textOf(result.messages[0]), /search/);
  assert.match(textOf(result.messages[0]), /task/);
  assert.match(textOf(result.messages[0]), /todo/);
  assert.equal(result.messages[1], originalMessages[0]);

  const repeatedProviderRequest = await context({ type: 'context', messages: originalMessages }, {});
  assert.equal(repeatedProviderRequest.messages.length, 2);
  assert.match(textOf(repeatedProviderRequest.messages[0]), /You have superpowers/);
  assert.equal(repeatedProviderRequest.messages[1], originalMessages[0]);
});

test('context does not duplicate an existing transient bootstrap', async () => {
  const { handlers } = await loadExtension();
  const context = firstHandler(handlers, 'context');
  const originalMessages = [
    { role: 'user', content: [{ type: 'text', text: 'Let us make a react todo list' }], timestamp: 1 },
  ];
  const result = await context({ type: 'context', messages: originalMessages }, {});

  const alreadyInjected = await context({ type: 'context', messages: result.messages }, {});

  assert.equal(alreadyInjected, undefined);
});

test('compaction summaries stay before the injected bootstrap without lifecycle flags', async () => {
  const { handlers } = await loadExtension();
  const context = firstHandler(handlers, 'context');
  const summary = { role: 'compactionSummary', summary: 'Prior work summary', tokensBefore: 123, timestamp: 1 };
  const user = { role: 'user', content: [{ type: 'text', text: 'Continue' }], timestamp: 2 };

  const result = await context({ type: 'context', messages: [summary, user] }, {});

  assert.equal(result.messages.length, 3);
  assert.equal(result.messages[0], summary);
  assert.equal(result.messages[1].role, 'user');
  assert.match(textOf(result.messages[1]), /You have superpowers/);
  assert.equal(result.messages[2], user);
});

test('omp tools reference documents current OMP mappings', async () => {
  assert.equal(existsSync(ompToolsPath), true, 'omp-tools.md should exist');
  const text = await readFile(ompToolsPath, 'utf8');

  for (const expected of ['skill://<skill-name>', 'read', 'write', 'edit', 'bash', 'search', 'find', 'task', 'todo']) {
    assert.match(text, new RegExp(expected));
  }
  for (const stale of ['pi-subagents', 'TodoWrite', 'Task tool', 'grep when active', 'ls when active']) {
    assert.doesNotMatch(text, new RegExp(stale));
  }
});
