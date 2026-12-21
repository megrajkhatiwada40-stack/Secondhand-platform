import { describe, it, expect } from 'vitest';
import { api, API, prisma, createUser, login, DEFAULT_PASSWORD, bearer, uid } from './helpers.js';

const validRegistration = (overrides = {}) => ({
  email: `new-${uid()}@test.local`,
  password: DEFAULT_PASSWORD,
  fullName: 'New Customer',
  phone: '+9779800012345',
  ...overrides,
});

describe('Auth', () => {
  it('registers a customer, hides password hash and normalizes email', async () => {
    const email = `Mixed.Case-${uid()}@Test.Local`;
    const res = await api().post(`${API}/auth/register`).send(validRegistration({ email }));

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.email).toBe(email.toLowerCase());
    expect(res.body.data.role).toBe('USER');
    expect(res.body.data.status).toBe('ACTIVE');
    expect(res.body.data.passwordHash).toBeUndefined();
    expect(res.body.data.failedLoginAttempts).toBeUndefined();
    expect(res.body.data.lockedUntil).toBeUndefined();
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  it('rejects duplicate emails and invalid registration input', async () => {
    const user = await createUser();

    const duplicate = await api()
      .post(`${API}/auth/register`)
      .send(validRegistration({ email: user.email.toUpperCase() }));
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('EMAIL_IN_USE');

    const weak = await api()
      .post(`${API}/auth/register`)
      .send(validRegistration({ password: 'password' }));
    expect(weak.status).toBe(422);
    expect(weak.body.code).toBe('VALIDATION_ERROR');

    const badEmail = await api()
      .post(`${API}/auth/register`)
      .send(validRegistration({ email: 'not-an-email' }));
    expect(badEmail.status).toBe(422);

    const badPhone = await api()
      .post(`${API}/auth/register`)
      .send(validRegistration({ phone: 'abc' }));
    expect(badPhone.status).toBe(422);
  });

  it('returns EMAIL_IN_USE for concurrent registrations with the same email', async () => {
    const email = `race-${uid()}@test.local`;
    const [first, second] = await Promise.all([
      api().post(`${API}/auth/register`).send(validRegistration({ email })),
      api().post(`${API}/auth/register`).send(validRegistration({ email })),
    ]);
    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([201, 409]);
    const conflict = first.status === 409 ? first : second;
    expect(conflict.body.code).toBe('EMAIL_IN_USE');
    expect(await prisma.user.count({ where: { email } })).toBe(1);
  });

  it('logs in, returns access + refresh tokens and sets an httpOnly refresh cookie', async () => {
    const user = await createUser({ fullName: 'Login User' });
    const res = await api()
      .post(`${API}/auth/login`)
      .send({ email: user.email, password: DEFAULT_PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.refreshToken).toBeTruthy();
    expect(res.body.data.tokenType).toBe('Bearer');
    expect(res.body.data.user.email).toBe(user.email);
    expect(res.body.data.user.passwordHash).toBeUndefined();

    const cookies = res.headers['set-cookie'] ?? [];
    expect(cookies.some((cookie) => cookie.startsWith('refreshToken=') && /HttpOnly/i.test(cookie))).toBe(true);

    const me = await api()
      .get(`${API}/auth/me`)
      .set('Authorization', bearer(res.body.data.accessToken));
    expect(me.status).toBe(200);
    expect(me.body.data.email).toBe(user.email);

    const stored = await prisma.refreshToken.findFirst({ where: { userId: user.id } });
    expect(stored).toBeTruthy();
    expect(stored.tokenHash).not.toBe(res.body.data.refreshToken);

    const updated = await prisma.user.findUnique({ where: { id: user.id } });
    expect(updated.lastLoginAt).toBeTruthy();
  });

  it('rejects invalid credentials and locks the account after 5 failed attempts', async () => {
    const user = await createUser();

    const unknown = await api()
      .post(`${API}/auth/login`)
      .send({ email: `missing-${uid()}@test.local`, password: DEFAULT_PASSWORD });
    expect(unknown.status).toBe(401);
    expect(unknown.body.code).toBe('INVALID_CREDENTIALS');

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const res = await api()
        .post(`${API}/auth/login`)
        .send({ email: user.email, password: 'WrongPass123' });
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('INVALID_CREDENTIALS');
      expect(res.body.details.attemptsRemaining).toBe(5 - attempt);
    }

    const fifth = await api()
      .post(`${API}/auth/login`)
      .send({ email: user.email, password: 'WrongPass123' });
    expect(fifth.status).toBe(423);
    expect(fifth.body.code).toBe('ACCOUNT_LOCKED');
    expect(fifth.body.details.retryAfterSeconds).toBeGreaterThan(0);

    const correctWhileLocked = await api()
      .post(`${API}/auth/login`)
      .send({ email: user.email, password: DEFAULT_PASSWORD });
    expect(correctWhileLocked.status).toBe(423);

    const locked = await prisma.user.findUnique({ where: { id: user.id } });
    expect(locked.lockedUntil).toBeTruthy();
    expect(locked.failedLoginAttempts).toBe(0);

    // Simulate expiry of the lockout: the next successful login resets counters.
    await prisma.user.update({
      where: { id: user.id },
      data: { lockedUntil: new Date(Date.now() - 1000) },
    });
    const afterLock = await api()
      .post(`${API}/auth/login`)
      .send({ email: user.email, password: DEFAULT_PASSWORD });
    expect(afterLock.status).toBe(200);
    const unlocked = await prisma.user.findUnique({ where: { id: user.id } });
    expect(unlocked.lockedUntil).toBeNull();
    expect(unlocked.failedLoginAttempts).toBe(0);
  });

  it('blocks suspended users at login and on authenticated requests', async () => {
    const user = await createUser();
    const { token } = await login(user.email);
    await prisma.user.update({ where: { id: user.id }, data: { status: 'SUSPENDED' } });

    const loginRes = await api()
      .post(`${API}/auth/login`)
      .send({ email: user.email, password: DEFAULT_PASSWORD });
    expect(loginRes.status).toBe(403);
    expect(loginRes.body.code).toBe('ACCOUNT_SUSPENDED');

    const meRes = await api().get(`${API}/auth/me`).set('Authorization', bearer(token));
    expect(meRes.status).toBe(403);
    expect(meRes.body.code).toBe('ACCOUNT_SUSPENDED');
  });

  it('requires a valid bearer token on protected endpoints', async () => {
    const missing = await api().get(`${API}/auth/me`);
    expect(missing.status).toBe(401);
    expect(missing.body.code).toBe('MISSING_TOKEN');

    const invalid = await api().get(`${API}/auth/me`).set('Authorization', 'Bearer not-a-jwt');
    expect(invalid.status).toBe(401);
    expect(invalid.body.code).toBe('INVALID_TOKEN');
  });

  it('rotates refresh tokens and revokes the whole family when an old token is reused', async () => {
    const user = await createUser();
    const first = await api()
      .post(`${API}/auth/login`)
      .send({ email: user.email, password: DEFAULT_PASSWORD });
    const rt1 = first.body.data.refreshToken;

    const rotated = await api().post(`${API}/auth/refresh`).send({ refreshToken: rt1 });
    expect(rotated.status).toBe(200);
    const rt2 = rotated.body.data.refreshToken;
    expect(rt2).not.toBe(rt1);
    expect(rotated.body.data.accessToken).toBeTruthy();

    // Old token reuse is detected and revokes the entire family, including rt2.
    const reuse = await api().post(`${API}/auth/refresh`).send({ refreshToken: rt1 });
    expect(reuse.status).toBe(401);
    expect(reuse.body.code).toBe('REFRESH_TOKEN_REUSED');

    const afterReuse = await api().post(`${API}/auth/refresh`).send({ refreshToken: rt2 });
    expect(afterReuse.status).toBe(401);

    const active = await prisma.refreshToken.count({
      where: { userId: user.id, revokedAt: null },
    });
    expect(active).toBe(0);
  });

  it('accepts the refresh token from the httpOnly cookie', async () => {
    const user = await createUser();
    const loginRes = await api()
      .post(`${API}/auth/login`)
      .send({ email: user.email, password: DEFAULT_PASSWORD });
    const cookie = (loginRes.headers['set-cookie'] ?? []).find((c) => c.startsWith('refreshToken='));
    expect(cookie).toBeTruthy();

    const refreshed = await api().post(`${API}/auth/refresh`).set('Cookie', cookie.split(';')[0]);
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.accessToken).toBeTruthy();
  });

  it('immediately revokes access tokens on logout and all sessions on logout-all', async () => {
    const user = await createUser();
    const a = await login(user.email);
    const b = await api()
      .post(`${API}/auth/login`)
      .send({ email: user.email, password: DEFAULT_PASSWORD });
    const tokenB = b.body.data.accessToken;
    const refreshBToken = b.body.data.refreshToken;

    const out = await api().post(`${API}/auth/logout`).send({ refreshToken: a.refreshToken });
    expect(out.status).toBe(200);
    const refreshA = await api().post(`${API}/auth/refresh`).send({ refreshToken: a.refreshToken });
    expect(refreshA.status).toBe(401);

    const revokedA = await api()
      .get(`${API}/auth/me`)
      .set('Authorization', bearer(a.token));
    expect(revokedA.status).toBe(401);
    expect(revokedA.body.code).toBe('TOKEN_REVOKED');
    const otherDeviceRevoked = await api()
      .get(`${API}/auth/me`)
      .set('Authorization', bearer(tokenB));
    expect(otherDeviceRevoked.status).toBe(401);
    expect(otherDeviceRevoked.body.code).toBe('TOKEN_REVOKED');

    // A revoked token replayed to logout must not bump the version again.
    const replayLogout = await api()
      .post(`${API}/auth/logout`)
      .send({ refreshToken: a.refreshToken });
    expect(replayLogout.status).toBe(200);

    // Other devices can refresh their still-active session to get a new version.
    const refreshedB = await api()
      .post(`${API}/auth/refresh`)
      .send({ refreshToken: refreshBToken });
    expect(refreshedB.status).toBe(200);
    const tokenB2 = refreshedB.body.data.accessToken;
    const stillActiveB = await api()
      .get(`${API}/auth/me`)
      .set('Authorization', bearer(tokenB2));
    expect(stillActiveB.status).toBe(200);

    const outAll = await api().post(`${API}/auth/logout-all`).set('Authorization', bearer(tokenB2));
    expect(outAll.status).toBe(200);
    expect(outAll.body.data.revokedSessions).toBe(1);

    const revokedB = await api()
      .get(`${API}/auth/me`)
      .set('Authorization', bearer(tokenB2));
    expect(revokedB.status).toBe(401);
    expect(revokedB.body.code).toBe('TOKEN_REVOKED');
    const refreshB = await api()
      .post(`${API}/auth/refresh`)
      .send({ refreshToken: refreshedB.body.data.refreshToken });
    expect(refreshB.status).toBe(401);
  });

  it('updates profile with validation', async () => {
    const user = await createUser();
    const { token } = await login(user.email);

    const updated = await api()
      .patch(`${API}/auth/me`)
      .set('Authorization', bearer(token))
      .send({ fullName: 'Updated Name', phone: '+9779800099999' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.fullName).toBe('Updated Name');
    expect(updated.body.data.phone).toBe('+9779800099999');

    const empty = await api().patch(`${API}/auth/me`).set('Authorization', bearer(token)).send({});
    expect(empty.status).toBe(422);

    const badAvatar = await api()
      .patch(`${API}/auth/me`)
      .set('Authorization', bearer(token))
      .send({ avatarUrl: 'ftp://example.com/avatar.png' });
    expect(badAvatar.status).toBe(422);
  });

  it('changes password, revokes sessions, and requires the new password afterwards', async () => {
    const user = await createUser();
    const { token, refreshToken } = await login(user.email);

    const wrongCurrent = await api()
      .patch(`${API}/auth/me/password`)
      .set('Authorization', bearer(token))
      .send({ currentPassword: 'Wrong@1234', newPassword: 'NewPassword@456' });
    expect(wrongCurrent.status).toBe(400);
    expect(wrongCurrent.body.code).toBe('INVALID_CURRENT_PASSWORD');

    const samePassword = await api()
      .patch(`${API}/auth/me/password`)
      .set('Authorization', bearer(token))
      .send({ currentPassword: DEFAULT_PASSWORD, newPassword: DEFAULT_PASSWORD });
    expect(samePassword.status).toBe(400);
    expect(samePassword.body.code).toBe('PASSWORD_REUSE');

    const changed = await api()
      .patch(`${API}/auth/me/password`)
      .set('Authorization', bearer(token))
      .send({ currentPassword: DEFAULT_PASSWORD, newPassword: 'NewPassword@456' });
    expect(changed.status).toBe(200);

    const oldAccess = await api()
      .get(`${API}/auth/me`)
      .set('Authorization', bearer(token));
    expect(oldAccess.status).toBe(401);
    expect(oldAccess.body.code).toBe('TOKEN_REVOKED');

    const oldRefresh = await api().post(`${API}/auth/refresh`).send({ refreshToken });
    expect(oldRefresh.status).toBe(401);

    const oldLogin = await api()
      .post(`${API}/auth/login`)
      .send({ email: user.email, password: DEFAULT_PASSWORD });
    expect(oldLogin.status).toBe(401);

    const newLogin = await api()
      .post(`${API}/auth/login`)
      .send({ email: user.email, password: 'NewPassword@456' });
    expect(newLogin.status).toBe(200);
  });

  it('registers a salesperson application as PENDING', async () => {
    const email = `seller-app-${uid()}@test.local`;
    const res = await api().post(`${API}/auth/register/salesperson`).send({
      email,
      password: DEFAULT_PASSWORD,
      fullName: 'New Seller',
      phone: '+9779800022222',
      businessName: 'New Seller Store',
      businessAddress: 'Lakeside Road 12',
      city: 'Pokhara',
      verificationDocuments: ['https://example.com/citizenship.png'],
    });
    expect(res.status).toBe(201);
    expect(res.body.data.role).toBe('SALESPERSON');
    expect(res.body.data.salespersonProfile.status).toBe('PENDING');
    expect(res.body.data.salespersonProfile.verificationDocuments).toHaveLength(1);

    const missingDocs = await api().post(`${API}/auth/register/salesperson`).send({
      email: `seller-app2-${uid()}@test.local`,
      password: DEFAULT_PASSWORD,
      fullName: 'New Seller',
      phone: '+9779800022222',
      businessName: 'New Seller Store',
      businessAddress: 'Lakeside Road 12',
      city: 'Pokhara',
      verificationDocuments: [],
    });
    expect(missingDocs.status).toBe(422);
  });
});
