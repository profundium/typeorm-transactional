import { DataSource, EntityManager } from 'typeorm';

import { getDataSourceFromEntityManager } from '../src/utils';

describe('getDataSourceFromEntityManager', () => {
  it('prefers the TypeORM 1.x dataSource property', () => {
    const dataSource = {} as DataSource;
    const connection = {} as DataSource;
    const entityManager = { dataSource, connection } as unknown as EntityManager;

    expect(getDataSourceFromEntityManager(entityManager)).toBe(dataSource);
  });

  it('falls back to the TypeORM 0.3 connection property', () => {
    const connection = {} as DataSource;
    const entityManager = { connection } as unknown as EntityManager;

    expect(getDataSourceFromEntityManager(entityManager)).toBe(connection);
  });
});
