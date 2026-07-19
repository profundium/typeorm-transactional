import { AsyncLocalStorageDriver } from './driver/async-local-storage';

export class Storage {
  private driver?: AsyncLocalStorageDriver;

  public create() {
    if (this.driver) {
      return this.driver;
    }

    this.driver = new AsyncLocalStorageDriver();

    return this.driver;
  }

  public get() {
    if (!this.driver) {
      throw new Error(
        'No storage driver defined in your app ... please call initializeTransactionalContext() before application start.',
      );
    }

    return this.driver;
  }
}
