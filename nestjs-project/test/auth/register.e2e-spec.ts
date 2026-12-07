import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, TestApp } from '../support/test-app';
import { register, VALID_PASSWORD } from '../support/auth-helpers';

describe('POST /api/auth/register', () => {
  let ctx: TestApp;
  let app: INestApplication;

  beforeEach(async () => {
    ctx = await createTestApp();
    app = ctx.app;
  });

  afterEach(async () => {
    await app.close();
  });

  it('cria a conta inativa, o canal e envia o e-mail de confirmação', async () => {
    const response = await register(app, 'ana@example.com');

    expect(response.status).toBe(201);
    expect(response.body.message).toEqual(expect.any(String));
    expect(response.body).not.toHaveProperty('accessToken');

    const user = ctx.db.findUserByEmail('ana@example.com');
    expect(user).toBeDefined();
    expect(user?.isEmailConfirmed).toBe(false);
    expect(user?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(user?.passwordHash).not.toContain(VALID_PASSWORD);

    expect(ctx.mail.messagesTo('ana@example.com')).toHaveLength(1);
    expect(ctx.mail.tokenFor('ana@example.com', '/confirm-email')).toEqual(
      expect.any(String),
    );
  });

  it('não cria sessão nem cookie de refresh no cadastro', async () => {
    const response = await register(app, 'ana@example.com');

    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('normaliza o e-mail (espaços e maiúsculas) e usa o prefixo como nome do canal', async () => {
    const response = await register(app, '  Ana.Silva@Example.COM  ');

    expect(response.status).toBe(201);
    expect(ctx.db.findUserByEmail('ana.silva@example.com')).toBeDefined();
    const channel = [...ctx.db.channels.values()][0];
    expect(channel.name).toBe('ana.silva');
    expect(ctx.mail.messagesTo('ana.silva@example.com')).toHaveLength(1);
  });

  it('gera um nome de canal diferente quando o prefixo já está em uso', async () => {
    await register(app, 'ana@example.com');
    const response = await register(app, 'ana@outro.com');

    expect(response.status).toBe(201);
    const names = [...ctx.db.channels.values()]
      .map((channel) => channel.name)
      .sort();
    expect(names).toEqual(['ana', 'ana-2']);
  });

  it('ignora a sub-etiqueta +tag ao derivar o nome do canal', async () => {
    await register(app, 'ana+news@example.com');

    const names = [...ctx.db.channels.values()].map((channel) => channel.name);
    expect(names).toEqual(['ana']);
  });

  it('retorna 409 ao cadastrar um e-mail já existente, mesmo com outra capitalização', async () => {
    await register(app, 'ana@example.com');
    const response = await register(app, 'ANA@example.com');

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('EMAIL_ALREADY_REGISTERED');
    expect(ctx.db.users.size).toBe(1);
  });

  it.each([
    ['e-mail inválido', { email: 'nao-e-email', password: VALID_PASSWORD }],
    ['e-mail ausente', { password: VALID_PASSWORD }],
    ['senha curta', { email: 'ana@example.com', password: 'Abc123' }],
    [
      'senha sem número',
      { email: 'ana@example.com', password: 'SenhaSemNumero' },
    ],
    ['senha sem letra', { email: 'ana@example.com', password: '12345678' }],
    ['senha ausente', { email: 'ana@example.com' }],
    [
      'campo não permitido',
      { email: 'ana@example.com', password: VALID_PASSWORD, role: 'admin' },
    ],
  ])('retorna 400 para payload inválido: %s', async (_label, body) => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send(body);

    expect(response.status).toBe(400);
    expect(ctx.db.users.size).toBe(0);
    expect(ctx.mail.sent).toHaveLength(0);
  });
});
