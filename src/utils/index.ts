import { DataSource, EntityManager } from 'typeorm';

type EntityManagerWithDataSource = EntityManager & { dataSource?: DataSource };

export const getDataSourceFromEntityManager = (entityManager: EntityManager): DataSource =>
  (entityManager as EntityManagerWithDataSource).dataSource ?? entityManager['connection'];

export const isDataSource = (value: unknown): value is DataSource => {
  if (!value || typeof value !== 'object') {
    return false;
  }

  return value.constructor.name === DataSource.name;
};
