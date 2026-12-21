import { describe, it, expect } from 'vitest';
import {
  api,
  app,
  API,
  createUser,
  createSalesperson,
  login,
  bearer,
} from './helpers.js';

describe('API error envelope, request IDs and infrastructure validation', () => {
  it('reports health with database status and a request id header', async () => {
    const res = await api().get('/health').set('X-Request-Id', 'health-check-001');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      message: 'OK',
      requestId: 'health-check-001',
      data: { status: 'ok', database: 'up' },
    });
    expect(res.headers['x-request-id']).toBe('health-check-001');
    expect(res.body.data.timestamp).toBeTruthy();
  });

  it('returns a consistent 404 envelope for unknown API and non-API routes', async () => {
    const res = await api()
      .get(`${API}/this-route-does-not-exist`)
      .set('X-Request-Id', 'missing-route-001');
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({
      success: false,
      code: 'ROUTE_NOT_FOUND',
      requestId: 'missing-route-001',
    });
    expect(res.body.message).toContain('GET');
    expect(res.body.message).toContain('/api/v1/this-route-does-not-exist');
    expect(res.headers['x-request-id']).toBe('missing-route-001');

    const root = await api().get('/definitely-not-here');
    expect(root.status).toBe(404);
    expect(root.body).toMatchObject({ success: false, code: 'ROUTE_NOT_FOUND' });

    const wrongMethod = await api()
      .put(`${API}/auth/login`)
      .send({ email: 'x@test.local', password: 'Password@123' });
    expect(wrongMethod.status).toBe(404);
    expect(wrongMethod.body.code).toBe('ROUTE_NOT_FOUND');

    const resNoSuccessShape = await api().get(`${API}/nope`);
    expect(resNoSuccessShape.body).not.toHaveProperty('data');
    expect(Object.keys(resNoSuccessShape.body).sort()).toEqual(
      ['code', 'message', 'requestId', 'success'].sort()
    );
  });

  it('generates request ids when missing or unsafe and propagates valid incoming ids', async () => {
    const generated = await api().get(`${API}/nope`);
    expect(generated.headers['x-request-id']).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
    );
    expect(generated.body.requestId).toBe(generated.headers['x-request-id']);

    const unsafe = await api()
      .get(`${API}/nope`)
      .set('X-Request-Id', 'bad$request$id');
    expect(unsafe.headers['x-request-id']).not.toBe('bad$request$id');
    expect(unsafe.headers['x-request-id']).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
    );
    expect(unsafe.body.requestId).toBe(unsafe.headers['x-request-id']);

    const tooLong = await api()
      .get(`${API}/nope`)
      .set('X-Request-Id', 'a'.repeat(120));
    expect(tooLong.headers['x-request-id']).not.toBe('a'.repeat(120));
  });

  it('handles malformed JSON and oversized payloads without leaking internals', async () => {
    const malformed = await api()
      .post(`${API}/auth/login`)
      .set('Content-Type', 'application/json')
      .set('X-Request-Id', 'bad-json-001')
      .send('{"email": "broken@test.local", ');
    expect(malformed.status).toBe(400);
    expect(malformed.body).toMatchObject({
      success: false,
      code: 'INVALID_JSON',
      requestId: 'bad-json-001',
    });
    expect(malformed.body).not.toHaveProperty('data');
    expect(malformed.body).not.toHaveProperty('stack');

    const oversized = await api()
      .post(`${API}/auth/login`)
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ email: 'a@test.local', password: 'x'.repeat(1024 * 1024 + 200) }));
    expect(oversized.status).toBe(413);
    expect(oversized.body).toMatchObject({ success: false, code: 'PAYLOAD_TOO_LARGE' });
  });

  it('returns structured validation errors with field paths', async () => {
    const res = await api()
      .post(`${API}/auth/login`)
      .send({ email: 'not-an-email', password: '' });
    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(res.body.details)).toBe(true);
    const paths = res.body.details.map((d) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['body.email', 'body.password']));
    for (const detail of res.body.details) {
      expect(detail).toHaveProperty('message');
      expect(typeof detail.message).toBe('string');
    }
    expect(res.body.requestId).toBe(res.headers['x-request-id']);
    expect(res.body).not.toHaveProperty('data');
    expect(res.body).not.toHaveProperty('stack');

    const queryValidation = await api().get(`${API}/products?limit=1000&page=0`);
    expect(queryValidation.status).toBe(422);
    expect(queryValidation.body.code).toBe('VALIDATION_ERROR');
    const queryPaths = queryValidation.body.details.map((d) => d.path);
    expect(queryPaths).toEqual(
      expect.arrayContaining(['query.page', 'query.limit'])
    );

    const notFoundEntity = await api().get(`${API}/products/does-not-exist`);
    expect(notFoundEntity.status).toBe(404);
    expect(notFoundEntity.body).toMatchObject({
      success: false,
      code: expect.any(String),
      message: expect.any(String),
    });
    expect(notFoundEntity.body).not.toHaveProperty('details');
  });

  it('enforces CORS for configured origins', async () => {
    const allowed = await api()
      .get(`${API}/categories`)
      .set('Origin', 'http://localhost:3000');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:3000');

    const disallowed = await api()
      .get(`${API}/categories`)
      .set('Origin', 'https://evil.example');
    expect(disallowed.status).toBe(403);
    expect(disallowed.body).toMatchObject({ success: false, code: 'CORS_NOT_ALLOWED' });
  });

  it('sets security headers and does not expose x-powered-by', async () => {
    const res = await api().get(`${API}/categories`);
    expect(res.status).toBe(200);
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.headers['access-control-expose-headers']).toContain('X-Request-Id');
    expect(res.body).toMatchObject({ success: true, message: 'Categories retrieved' });
    expect(res.body).not.toHaveProperty('requestId');
  });

  it('succeeds with the production app instance created once', async () => {
    expect(app).toBeTruthy();
    const res = await api().get('/openapi.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toMatch(/^3\./);
    expect(Object.keys(res.body.paths).length).toBeGreaterThan(30);
    expect(res.body.paths).toHaveProperty('/auth/login');
    expect(res.body.paths).toHaveProperty('/orders/{id}/payments/online');
  });
});

describe('Uploads authorization and validation', () => {
  it('requires authentication, an approved salesperson (or admin) and valid files', async () => {
    const customer = await createUser();
    const seller = await createSalesperson();
    const pendingSeller = await createSalesperson({ profileStatus: 'PENDING' });
    const admin = await createUser({ role: 'ADMIN' });
    const customerAuth = await login(customer.email);
    const sellerAuth = await login(seller.email);
    const pendingAuth = await login(pendingSeller.email);
    const adminAuth = await login(admin.email);

    const unauthenticated = await api().post(`${API}/uploads/images`);
    expect(unauthenticated.status).toBe(401);

    const customerRes = await api()
      .post(`${API}/uploads/images`)
      .set('Authorization', bearer(customerAuth.token));
    expect(customerRes.status).toBe(403);

    const pendingRes = await api()
      .post(`${API}/uploads/images`)
      .set('Authorization', bearer(pendingAuth.token));
    expect(pendingRes.status).toBe(403);

    const noFiles = await api()
      .post(`${API}/uploads/images`)
      .set('Authorization', bearer(sellerAuth.token));
    expect(noFiles.status).toBe(400);
    expect(noFiles.body.code).toBe('NO_FILES');

    const adminNoFiles = await api()
      .post(`${API}/uploads/images`)
      .set('Authorization', bearer(adminAuth.token));
    expect(adminNoFiles.status).toBe(400);
    expect(adminNoFiles.body.code).toBe('NO_FILES');

    const badType = await api()
      .post(`${API}/uploads/images`)
      .set('Authorization', bearer(sellerAuth.token))
      .attach('images', Buffer.from('not an image'), {
        filename: 'evil.txt',
        contentType: 'text/plain',
      });
    expect(badType.status).toBe(400);
    expect(badType.body.code).toBe('INVALID_FILE_TYPE');

    let tooMany = api()
      .post(`${API}/uploads/images`)
      .set('Authorization', bearer(sellerAuth.token));
    for (let i = 0; i < 9; i += 1) {
      tooMany = tooMany.attach('images', Buffer.from([0x89, 0x50, 0x4e, 0x47]), {
        filename: `img-${i}.png`,
        contentType: 'image/png',
      });
    }
    const tooManyRes = await tooMany;
    expect(tooManyRes.status).toBe(400);
    expect(tooManyRes.body.code).toBe('UPLOAD_ERROR');
  });
});
