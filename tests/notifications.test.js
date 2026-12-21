import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/sockets/index.js', () => ({
  emitToUser: vi.fn(),
  emitToUsers: vi.fn(),
}));

import { emitToUser, emitToUsers } from '../src/sockets/index.js';
import { notifyMany } from '../src/services/notification.service.js';
import { createUser, prisma } from './helpers.js';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Bulk notifications', () => {
  it('returns an empty result without writing or emitting when there are no items', async () => {
    await expect(notifyMany([])).resolves.toEqual({ count: 0 });
    expect(emitToUser).not.toHaveBeenCalled();
    expect(emitToUsers).not.toHaveBeenCalled();
  });

  it('persists each notification and emits a real public payload per recipient', async () => {
    const user = await createUser();

    const result = await notifyMany([
      {
        userId: user.id,
        type: 'ADMIN_ANNOUNCEMENT',
        title: 'Scheduled maintenance',
        body: 'The marketplace will be read-only tonight.',
        data: { startsAt: '2026-12-21T20:00:00.000Z' },
      },
      {
        userId: user.id,
        type: 'ADMIN_ANNOUNCEMENT',
        title: 'New feature',
        body: 'Customer notifications are now realtime.',
      },
    ]);

    expect(result).toEqual({ count: 2 });
    expect(emitToUsers).not.toHaveBeenCalled();
    expect(emitToUser).toHaveBeenCalledTimes(2);

    const [first, second] = emitToUser.mock.calls;
    expect(first[0]).toBe(user.id);
    expect(first[1]).toBe('notification:new');
    expect(first[2]).toMatchObject({
      id: expect.any(String),
      type: 'ADMIN_ANNOUNCEMENT',
      title: 'Scheduled maintenance',
      body: 'The marketplace will be read-only tonight.',
      data: { startsAt: '2026-12-21T20:00:00.000Z' },
      isRead: false,
    });
    expect(second[0]).toBe(user.id);
    expect(second[1]).toBe('notification:new');
    expect(second[2]).toMatchObject({
      id: expect.any(String),
      type: 'ADMIN_ANNOUNCEMENT',
      title: 'New feature',
      isRead: false,
    });

    const rows = await prisma.notification.findMany({
      where: { userId: user.id, type: 'ADMIN_ANNOUNCEMENT' },
      orderBy: { createdAt: 'asc' },
    });
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.title).sort()).toEqual(['New feature', 'Scheduled maintenance']);
  });
});
