import { describe, expect, it } from 'vitest';

import { apply } from '../src/container-tools.js';
import type { ContainerToolService } from '../src/container/service.js';

interface FakeDefinition {
  name: string;
  execute(args: unknown, exec: { name: string; agent?: { id: string } }): Promise<unknown>;
}

interface FakeRegistry {
  names: string[];
  definitions: Map<string, FakeDefinition>;
  guard?: (exec: { name: string }) => string | undefined;
}

type FakeService = ContainerToolService & { triggerAvailable(): void };

function fakeService(available: boolean): FakeService {
  const listeners = new Set<() => void>();
  return {
    ready: Promise.resolve(),
    available,
    status: () => ({ available }),
    runBash: async () => ({ stdout: 'pwd\n', stderr: '', exitCode: 0, timedOut: false }),
    runFs: async () => ({}),
    onAvailable(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    triggerAvailable() {
      for (const listener of [...listeners]) listener();
    }
  } as unknown as FakeService;
}

function setup(available: boolean) {
  const registry: FakeRegistry = { names: [], definitions: new Map() };
  const service = fakeService(available);
  const ctx = {
    discordBotContainers: service,
    effect(execute: () => () => void) {
      execute();
    },
    tools: {
      register(definition: FakeDefinition) {
        registry.names.push(definition.name);
        registry.definitions.set(definition.name, definition);
        return () => undefined;
      },
      guard(guard: (exec: { name: string }) => string | undefined) {
        registry.guard = guard;
        return () => undefined;
      }
    },
    logger: { info() {}, warn() {}, error() {} }
  };
  return { ctx, registry, service };
}

describe('container tools preset', () => {
  it('registers only the expected container tools and creates an allowlist guard', async () => {
    const { ctx, registry } = setup(true);
    await apply(ctx as never);
    expect(registry.names.sort()).toEqual([
      'container_bash',
      'container_edit',
      'container_glob',
      'container_grep',
      'container_list',
      'container_read',
      'container_write'
    ]);
    expect(registry.guard?.({ name: 'web_fetch' })).toBeUndefined();
    expect(registry.guard?.({ name: 'container_bash' })).toBeUndefined();
    expect(registry.guard?.({ name: 'bash' })).toMatch(/not allowed/);

    const bash = registry.definitions.get('container_bash');
    await expect(
      bash?.execute({ command: 'pwd' }, { name: 'container_bash', agent: { id: 'session-1' } })
    ).resolves.toMatchObject({ stdout: 'pwd\n', exitCode: 0 });
  });

  it('defers container tools until an engine becomes available', async () => {
    const { ctx, registry, service } = setup(false);
    await apply(ctx as never);
    expect(registry.names).toEqual([]);
    expect(registry.guard?.({ name: 'web_search' })).toBeUndefined();
    expect(registry.guard?.({ name: 'container_bash' })).toBeUndefined();

    service.triggerAvailable();
    expect(registry.names.sort()).toEqual([
      'container_bash',
      'container_edit',
      'container_glob',
      'container_grep',
      'container_list',
      'container_read',
      'container_write'
    ]);
    service.triggerAvailable();
    expect(registry.names).toHaveLength(7);
  });
});
