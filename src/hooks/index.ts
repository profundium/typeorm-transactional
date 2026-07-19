import { EventEmitter } from 'events';

import {
  getHookInContext,
  getTransactionalContext,
  getTransactionalOptions,
  setHookInContext,
} from '../common';
import type { AsyncLocalStorageDriver } from '../storage/driver/async-local-storage';

type HookListener = (...args: unknown[]) => void;

export const getTransactionalContextHook = () => {
  const context = getTransactionalContext();

  const emitter = getHookInContext(context);
  if (!emitter) {
    throw new Error('No hook manager found in context. Are you using @Transactional()?');
  }

  return emitter;
};

export const runAndTriggerHooks = async (
  hook: EventEmitter,
  cb: () => unknown,
  parentHook?: EventEmitter | null,
) => {
  try {
    const result = await Promise.resolve(cb());

    if (parentHook) {
      for (const event of hook.eventNames()) {
        for (const listener of hook.listeners(event)) {
          parentHook.once(event, listener as HookListener);
        }
      }
      hook.removeAllListeners();
    } else {
      setImmediate(() => {
        hook.emit('commit');

        hook.emit('end', undefined);
        hook.removeAllListeners();
      });
    }

    return result;
  } catch (err) {
    setImmediate(() => {
      hook.emit('rollback', err);

      hook.emit('end', err);
      hook.removeAllListeners();
    });

    throw err;
  }
};

export const createEventEmitterInNewContext = (context: AsyncLocalStorageDriver) => {
  const options = getTransactionalOptions();

  const emitter = new EventEmitter();
  emitter.setMaxListeners(options.maxHookHandlers);
  return emitter;
};

export const runInNewHookContext = async (
  context: AsyncLocalStorageDriver,
  cb: () => unknown,
  parentHook?: EventEmitter | null,
) => {
  const hook = createEventEmitterInNewContext(context);

  return await context.run(() => {
    setHookInContext(context, hook);

    return runAndTriggerHooks(hook, cb, parentHook);
  });
};

export const runOnTransactionCommit = (cb: () => void) => {
  getTransactionalContextHook().once('commit', cb);
};

export const runOnTransactionRollback = (cb: (e: Error) => void) => {
  getTransactionalContextHook().once('rollback', cb);
};

export const runOnTransactionComplete = (cb: (e: Error | undefined) => void) => {
  getTransactionalContextHook().once('end', cb);
};
