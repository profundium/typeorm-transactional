import { AsyncLocalStorageDriver } from '../src/storage/driver/async-local-storage';

describe('AsyncLocalStorageDriver', () => {
  it('activates storage and keeps values inside run', async () => {
    const driver = new AsyncLocalStorageDriver();

    expect(driver.active).toBe(false);

    await driver.run(async () => {
      expect(driver.active).toBe(true);
      driver.set('value', 'stored');
      expect(driver.get('value')).toBe('stored');
    });

    expect(driver.active).toBe(false);
    expect(driver.get('value')).toBeUndefined();
  });

  it('isolates nested writes and restores parent storage', async () => {
    const driver = new AsyncLocalStorageDriver();

    await driver.run(async () => {
      driver.set('value', 'parent');

      await driver.run(async () => {
        expect(driver.get('value')).toBe('parent');
        driver.set('value', 'child');
        expect(driver.get('value')).toBe('child');
      });

      expect(driver.get('value')).toBe('parent');
    });
  });

  it('isolates concurrent storage', async () => {
    const driver = new AsyncLocalStorageDriver();
    let releaseFirst!: () => void;
    let markFirstReady!: () => void;
    const firstCanFinish = new Promise<void>((resolve) => (releaseFirst = resolve));
    const firstReady = new Promise<void>((resolve) => (markFirstReady = resolve));

    const first = driver.run(async () => {
      driver.set('value', 'first');
      markFirstReady();
      await firstCanFinish;
      expect(driver.get('value')).toBe('first');
    });

    await firstReady;

    const second = driver.run(async () => {
      driver.set('value', 'second');
      expect(driver.get('value')).toBe('second');
      releaseFirst();
    });

    await Promise.all([first, second]);
  });
});
