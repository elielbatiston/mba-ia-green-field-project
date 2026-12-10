import { getEnv, loadEnv } from './env';

describe('env', () => {
  const validSource = {
    DB_HOST: 'db',
    DB_USERNAME: 'streamtube',
    DB_PASSWORD: 'secret',
    DB_DATABASE: 'streamtube',
    APP_FRONTEND_URL: 'http://localhost:3001',
    MAIL_HOST: 'mailpit',
    MAIL_FROM: 'noreply@streamtube.local',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'r'.repeat(32),
  };

  describe('loadEnv', () => {
    it('should return numeric PORT/DB_PORT and apply defaults', () => {
      const env = loadEnv(validSource);

      expect(env.PORT).toBe(3000);
      expect(env.DB_PORT).toBe(5432);
      expect(env.NODE_ENV).toBe('development');
      expect(env.MAIL_PORT).toBe(1025);
      expect(env.MAIL_SECURE).toBe(false);
    });

    it.each(['APP_FRONTEND_URL', 'MAIL_HOST', 'MAIL_FROM'])(
      'should report a missing %s',
      (key) => {
        expect(() => loadEnv({ ...validSource, [key]: undefined })).toThrow(
          key,
        );
      },
    );

    it('should reject a refresh secret equal to the access secret', () => {
      expect(() =>
        loadEnv({
          ...validSource,
          JWT_REFRESH_SECRET: validSource.JWT_ACCESS_SECRET,
        }),
      ).toThrow('JWT_REFRESH_SECRET');
    });

    it('should reject an access secret shorter than 32 characters', () => {
      expect(() =>
        loadEnv({ ...validSource, JWT_ACCESS_SECRET: 'short' }),
      ).toThrow('JWT_ACCESS_SECRET');
    });

    it('should reject a non-numeric THROTTLE_LIMIT', () => {
      expect(() => loadEnv({ ...validSource, THROTTLE_LIMIT: 'abc' })).toThrow(
        'THROTTLE_LIMIT',
      );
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
        'APP_FRONTEND_URL',
        'AUTH_CONFIRMATION_TOKEN_TTL',
        'AUTH_RESET_TOKEN_TTL',
        'DB_DATABASE',
        'DB_HOST',
        'DB_PASSWORD',
        'DB_PORT',
        'DB_USERNAME',
        'JWT_ACCESS_SECRET',
        'JWT_ACCESS_TTL',
        'JWT_REFRESH_SECRET',
        'JWT_REFRESH_TTL',
        'MAIL_FROM',
        'MAIL_HOST',
        'MAIL_PORT',
        'MAIL_SECURE',
        'NODE_ENV',
        'PORT',
        'THROTTLE_LIMIT',
        'THROTTLE_STRICT_LIMIT',
        'THROTTLE_TTL_MS',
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
