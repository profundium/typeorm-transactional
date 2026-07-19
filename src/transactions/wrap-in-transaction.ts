import { EntityManager } from 'typeorm';
import {
  DataSourceName,
  getDataSourceByName,
  getEntityManagerByDataSourceName,
  getHookInContext,
  getTransactionalContext,
  setEntityManagerByDataSourceName,
} from '../common';

import { IsolationLevel } from '../enums/isolation-level';
import { Propagation } from '../enums/propagation';
import { runInNewHookContext } from '../hooks';
import { TransactionalError } from '../errors/transactional';

const SAVEPOINT_OWNER_KEY_PREFIX = '@transactional/savepoint-owner/';
const savepointOwners = new WeakMap<object, symbol>();

export interface WrapInTransactionOptions {
  connectionName?: DataSourceName;

  propagation?: Propagation;

  isolationLevel?: IsolationLevel;

  name?: string | symbol;
}

export const wrapInTransaction = <Fn extends (this: any, ...args: any[]) => ReturnType<Fn>>(
  fn: Fn,
  options?: WrapInTransactionOptions,
) => {
  // eslint-disable-next-line func-style
  function wrapper(this: unknown, ...args: unknown[]) {
    const context = getTransactionalContext();
    if (!context) {
      throw new Error(
        'No transactional context defined in your app ... please call initializeTransactionalContext() before application start.',
      );
    }

    const connectionName = options?.connectionName ?? 'default';

    const dataSource = getDataSourceByName(connectionName);
    if (!dataSource) {
      throw new Error(
        'No data sources defined in your app ... please call addTransactionalDataSources() before application start.',
      );
    }

    const propagation = options?.propagation ?? Propagation.REQUIRED;
    const isolationLevel = options?.isolationLevel;

    const runOriginal = () => fn.apply(this, args);
    const runWithNewHook = () => runInNewHookContext(context, runOriginal);

    const transactionCallback = async (entityManager: EntityManager) => {
      setEntityManagerByDataSourceName(context, connectionName, entityManager);

      try {
        const result = await runOriginal();

        return result;
      } finally {
        setEntityManagerByDataSourceName(context, connectionName, null);
      }
    };

    const runWithNewTransaction = () => {
      if (isolationLevel) {
        return runInNewHookContext(context, () => {
          return dataSource.transaction(isolationLevel, transactionCallback);
        });
      } else {
        return runInNewHookContext(context, () => {
          return dataSource.transaction(transactionCallback);
        });
      }
    };

    const runWithNestedTransaction = async (currentTransaction: EntityManager) => {
      const queryRunner = currentTransaction.queryRunner;
      if (!queryRunner) {
        throw new TransactionalError(
          "No QueryRunner found for transaction marked with propagation 'NESTED'",
        );
      }

      const ownerKey = SAVEPOINT_OWNER_KEY_PREFIX + connectionName;
      const parentOwner = context.get<symbol>(ownerKey);
      if (savepointOwners.get(queryRunner) !== parentOwner) {
        throw new TransactionalError(
          'Concurrent nested transactions are not supported on the same transaction',
        );
      }

      const owner = Symbol();
      savepointOwners.set(queryRunner, owner);
      context.set(ownerKey, owner);

      try {
        return await runInNewHookContext(
          context,
          () => currentTransaction.transaction(transactionCallback),
          getHookInContext(context),
        );
      } finally {
        if (parentOwner) {
          savepointOwners.set(queryRunner, parentOwner);
        } else {
          savepointOwners.delete(queryRunner);
        }
      }
    };

    const runWithNestedPropagation = (currentTransaction: EntityManager | null) =>
      currentTransaction ? runWithNestedTransaction(currentTransaction) : runWithNewTransaction();

    return context.run(async () => {
      const currentTransaction = getEntityManagerByDataSourceName(context, connectionName);
      switch (propagation) {
        case Propagation.MANDATORY:
          if (!currentTransaction) {
            throw new TransactionalError(
              "No existing transaction found for transaction marked with propagation 'MANDATORY'",
            );
          }

          return runOriginal();

        case Propagation.NESTED:
          return runWithNestedPropagation(currentTransaction);

        case Propagation.NEVER:
          if (currentTransaction) {
            throw new TransactionalError(
              "Found an existing transaction, transaction marked with propagation 'NEVER'",
            );
          }

          return runWithNewHook();

        case Propagation.NOT_SUPPORTED:
          if (currentTransaction) {
            setEntityManagerByDataSourceName(context, connectionName, null);
            const result = await runWithNewHook();
            setEntityManagerByDataSourceName(context, connectionName, currentTransaction);

            return result;
          }

          return runOriginal();

        case Propagation.REQUIRED:
          if (currentTransaction) {
            return runOriginal();
          }

          return runWithNewTransaction();

        case Propagation.REQUIRES_NEW:
          return runWithNewTransaction();

        case Propagation.SUPPORTS:
          return currentTransaction ? runOriginal() : runWithNewHook();
      }
    });
  }

  return wrapper as Fn;
};
