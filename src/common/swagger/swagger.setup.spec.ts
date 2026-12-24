import { Controller, Get, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { setupSwagger } from './swagger.setup';

@Controller('ping')
class PingController {
  @Get()
  ping(): string {
    return 'pong';
  }
}

describe('setupSwagger', () => {
  let app: INestApplication<App>;

  const makeConfig = (env: string, swaggerEnabled: boolean) =>
    ({
      get: (key: string, fallback: unknown) => {
        if (key === 'app.env') return env;
        if (key === 'app.swaggerEnabled') return swaggerEnabled;
        return fallback;
      },
    }) as unknown as ConfigService;

  const createApp = async (env: string, swaggerEnabled = true) => {
    const moduleRef = await Test.createTestingModule({
      controllers: [PingController],
    }).compile();

    app = moduleRef.createNestApplication({ logger: false });
    app.setGlobalPrefix('api');
    const mounted = setupSwagger(app, makeConfig(env, swaggerEnabled));
    await app.init();

    return mounted;
  };

  afterEach(async () => {
    await app?.close();
  });

  it.each(['development', 'staging', 'dev', 'stg'])(
    'serves the docs in %p',
    async (env) => {
      expect(await createApp(env)).toBe(true);

      const res = await request(app.getHttpServer()).get('/api/docs-json');

      const body = res.body as { openapi?: string; paths?: object };

      expect(res.status).toBe(200);
      expect(typeof body.openapi).toBe('string');
      expect(Object.keys(body.paths ?? {})).toContain('/api/ping');
    },
  );

  it.each(['production', 'test'])(
    'does not serve the docs in %p',
    async (env) => {
      expect(await createApp(env)).toBe(false);

      await request(app.getHttpServer()).get('/api/docs').expect(404);
      await request(app.getHttpServer()).get('/api/docs-json').expect(404);
    },
  );

  it('does not serve the docs when SWAGGER_ENABLED is off', async () => {
    expect(await createApp('development', false)).toBe(false);

    await request(app.getHttpServer()).get('/api/docs').expect(404);
  });
});
