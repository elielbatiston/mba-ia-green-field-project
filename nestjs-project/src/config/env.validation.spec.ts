import { envValidationSchema } from './env.validation';

describe('envValidationSchema', () => {
  const validEnv = {
    DB_HOST: 'db',
    DB_USERNAME: 'streamtube',
    DB_PASSWORD: 'streamtube',
    DB_DATABASE: 'streamtube',
  };

  it('should accept a valid env and apply defaults', () => {
    const result = envValidationSchema.validate(validEnv);

    expect(result.error).toBeUndefined();
    expect(result.value as unknown).toMatchObject({
      NODE_ENV: 'development',
      PORT: 3000,
      DB_PORT: 5432,
    });
  });

  it('should report all missing required variables at once', () => {
    const { error } = envValidationSchema.validate({}, { abortEarly: false });

    const keys = error?.details.map((d) => d.context?.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        'DB_HOST',
        'DB_USERNAME',
        'DB_PASSWORD',
        'DB_DATABASE',
      ]),
    );
  });

  it('should reject a non-numeric DB_PORT', () => {
    const { error } = envValidationSchema.validate({
      ...validEnv,
      DB_PORT: 'abc',
    });

    expect(error?.message).toContain('DB_PORT');
  });

  it('should reject an unknown NODE_ENV', () => {
    const { error } = envValidationSchema.validate({
      ...validEnv,
      NODE_ENV: 'staging',
    });

    expect(error?.message).toContain('NODE_ENV');
  });
});
