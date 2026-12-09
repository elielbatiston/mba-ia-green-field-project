import { getEnv, loadEnv } from './env';

describe('env', () => {
  const validSource = {
    DB_HOST: 'db',
    DB_USERNAME: 'streamtube',
    DB_PASSWORD: 'secret',
    DB_DATABASE: 'streamtube',
  };

  describe('loadEnv', () => {
    it('should return numeric PORT/DB_PORT and apply defaults', () => {
      const env = loadEnv(validSource);

      expect(env.PORT).toBe(3000);
      expect(env.DB_PORT).toBe(5432);
      expect(env.NODE_ENV).toBe('development');
    });

    it('should coerce numeric strings to numbers', () => {
      const env = loadEnv({ ...validSource, PORT: '4000', DB_PORT: '6543' });

      expect(env.PORT).toBe(4000);
      expect(env.DB_PORT).toBe(6543);
    });

    it('should report every invalid key in a single error', () => {
      expect.assertions(3);
      try {
        loadEnv({ DB_PORT: 'abc', NODE_ENV: 'staging' });
      } catch (error) {
        const message = (error as Error).message;
        expect(message).toContain('DB_HOST');
        expect(message).toContain('DB_PORT');
        expect(message).toContain('NODE_ENV');
      }
    });

    it('should strip keys that are not declared', () => {
      const env = loadEnv({ ...validSource, PATH: '/usr/bin' });

      expect(env).not.toHaveProperty('PATH');
      expect(Object.keys(env).sort()).toEqual([
        'DB_DATABASE',
        'DB_HOST',
        'DB_PASSWORD',
        'DB_PORT',
        'DB_USERNAME',
        'NODE_ENV',
        'PORT',
      ]);
    });

    it('should return a frozen object', () => {
      const env = loadEnv(validSource);

      expect(Object.isFrozen(env)).toBe(true);
      expect(() => {
        (env as { PORT: number }).PORT = 1;
      }).toThrow(TypeError);
    });
  });

  describe('getEnv', () => {
    it('should return the same instance on repeated calls', () => {
      expect(getEnv()).toBe(getEnv());
    });
  });
});
