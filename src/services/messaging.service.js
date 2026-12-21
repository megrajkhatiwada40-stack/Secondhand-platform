import prisma from '../config/prisma.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, buildMeta } from '../utils/pagination.js';
import { notify } from './notification.service.js';
import { emitToUser } from '../sockets/index.js';

function conversationInclude(userId) {
  return {
    customer: { select: { id: true, fullName: true, avatarUrl: true } },
    seller: {
      select: {
        id: true,
        fullName: true,
        avatarUrl: true,
        salespersonProfile: { select: { businessName: true } },
      },
    },
    messages: {
      orderBy: { createdAt: 'desc' },
      take: 1,
      select: { id: true, body: true, senderId: true, createdAt: true, readAt: true },
    },
    _count: {
      select: {
        messages: { where: { readAt: null, senderId: { not: userId } } },
      },
    },
  };
}

function otherParticipant(conversation, userId) {
  const other = conversation.customerId === userId ? conversation.seller : conversation.customer;
  if (!other) return null;
  return {
    id: other.id,
    fullName: other.fullName,
    avatarUrl: other.avatarUrl,
    role: conversation.customerId === userId ? 'SALESPERSON' : 'USER',
    businessName: other.salespersonProfile?.businessName ?? null,
  };
}

function serializeSummary(conversation, userId) {
  const last = conversation.messages?.[0];
  return {
    id: conversation.id,
    customerId: conversation.customerId,
    sellerId: conversation.sellerId,
    productId: conversation.productId,
    otherParticipant: otherParticipant(conversation, userId),
    lastMessage: last
      ? { id: last.id, body: last.body, senderId: last.senderId, createdAt: last.createdAt, readAt: last.readAt }
      : null,
    unreadCount: conversation._count?.messages ?? 0,
    lastMessageAt: conversation.lastMessageAt,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
  };
}

async function loadConversationForParticipant(userId, conversationId, select) {
  const conversation = await prisma.conversation.findFirst({
    where: {
      id: conversationId,
      OR: [{ customerId: userId }, { sellerId: userId }],
    },
    ...(select ? { select } : {}),
  });
  if (!conversation) throw ApiError.notFound('Conversation not found');
  return conversation;
}

export async function startConversation(userId, { sellerId, productId }) {
  if (sellerId === userId) {
    throw ApiError.badRequest('You cannot start a conversation with yourself', {
      code: 'CANNOT_MESSAGE_SELF',
    });
  }

  const seller = await prisma.user.findFirst({
    where: {
      id: sellerId,
      role: 'SALESPERSON',
      status: 'ACTIVE',
      salespersonProfile: { is: { status: 'APPROVED' } },
    },
    select: { id: true },
  });
  if (!seller) {
    throw ApiError.notFound('Salesperson not found or not currently active', {
      code: 'SALESPERSON_NOT_FOUND',
    });
  }

  if (productId) {
    const product = await prisma.product.findFirst({
      where: {
        id: productId,
        sellerId,
        status: 'APPROVED',
        isHidden: false,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!product) {
      throw ApiError.unprocessable('This product is not available for this salesperson', {
        code: 'INVALID_PRODUCT',
      });
    }
  }

  const existing = await prisma.conversation.findUnique({
    where: { customerId_sellerId: { customerId: userId, sellerId } },
  });
  if (existing) {
    const hydrated = await prisma.conversation.findUnique({
      where: { id: existing.id },
      include: conversationInclude(userId),
    });
    return { conversation: serializeSummary(hydrated, userId), created: false };
  }

  try {
    const conversation = await prisma.conversation.create({
      data: { customerId: userId, sellerId, productId: productId ?? null },
      include: conversationInclude(userId),
    });
    return { conversation: serializeSummary(conversation, userId), created: true };
  } catch (error) {
    if (error?.code === 'P2002') {
      const conversation = await prisma.conversation.findUnique({
        where: { customerId_sellerId: { customerId: userId, sellerId } },
        include: conversationInclude(userId),
      });
      return { conversation: serializeSummary(conversation, userId), created: false };
    }
    throw error;
  }
}

export async function listConversations(userId, query) {
  const { page, limit, skip, take } = getPagination(query);
  const where = { OR: [{ customerId: userId }, { sellerId: userId }] };

  const [items, total] = await prisma.$transaction([
    prisma.conversation.findMany({
      where,
      include: conversationInclude(userId),
      orderBy: [{ lastMessageAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
      skip,
      take,
    }),
    prisma.conversation.count({ where }),
  ]);

  return {
    items: items.map((conversation) => serializeSummary(conversation, userId)),
    meta: buildMeta({ page, limit, total }),
  };
}

export async function getConversation(userId, conversationId) {
  const conversation = await loadConversationForParticipant(userId, conversationId, null);
  const hydrated = await prisma.conversation.findUnique({
    where: { id: conversation.id },
    include: conversationInclude(userId),
  });
  const product = hydrated.productId
    ? await prisma.product.findUnique({
        where: { id: hydrated.productId },
        select: {
          id: true,
          title: true,
          slug: true,
          price: true,
          images: { where: { isPrimary: true }, take: 1, select: { url: true } },
        },
      })
    : null;
  return {
    ...serializeSummary(hydrated, userId),
    product: product ? { ...product, price: Number(product.price) } : null,
  };
}

export async function listMessages(userId, conversationId, query) {
  await loadConversationForParticipant(userId, conversationId, { id: true });
  const { page, limit, skip, take } = getPagination(query, { defaultLimit: 50, maxLimit: 100 });
  const where = { conversationId };

  const [items, total] = await prisma.$transaction([
    prisma.message.findMany({
      where,
      include: { sender: { select: { id: true, fullName: true, avatarUrl: true } } },
      orderBy: { createdAt: 'asc' },
      skip,
      take,
    }),
    prisma.message.count({ where }),
  ]);

  return {
    conversationId,
    items: items.map((message) => ({
      id: message.id,
      conversationId: message.conversationId,
      senderId: message.senderId,
      body: message.body,
      readAt: message.readAt,
      createdAt: message.createdAt,
      isMine: message.senderId === userId,
      sender: message.sender,
    })),
    meta: buildMeta({ page, limit, total }),
  };
}

export async function sendMessage(userId, conversationId, { body }) {
  const conversation = await loadConversationForParticipant(userId, conversationId, {
    id: true,
    customerId: true,
    sellerId: true,
  });
  const recipientId = conversation.customerId === userId ? conversation.sellerId : conversation.customerId;
  const sender = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, fullName: true, avatarUrl: true },
  });

  const message = await prisma.$transaction(async (tx) => {
    const created = await tx.message.create({
      data: { conversationId, senderId: userId, body },
    });
    await tx.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: created.createdAt },
    });
    return created;
  });

  const payload = {
    id: message.id,
    conversationId: message.conversationId,
    senderId: message.senderId,
    body: message.body,
    readAt: message.readAt,
    createdAt: message.createdAt,
    sender,
  };

  const preview = body.length > 160 ? `${body.slice(0, 157)}...` : body;
  await notify({
    userId: recipientId,
    type: 'MESSAGE_RECEIVED',
    title: `New message from ${sender?.fullName ?? 'a user'}`,
    body: preview,
    data: { conversationId, messageId: message.id, senderId: userId },
  });
  emitToUser(recipientId, 'message:new', payload);
  emitToUser(userId, 'message:sent', payload);

  return { ...payload, isMine: true };
}

export async function markConversationRead(userId, conversationId) {
  const conversation = await loadConversationForParticipant(userId, conversationId, {
    id: true,
    customerId: true,
    sellerId: true,
  });
  const now = new Date();
  const result = await prisma.message.updateMany({
    where: { conversationId, senderId: { not: userId }, readAt: null },
    data: { readAt: now },
  });
  const otherId = conversation.customerId === userId ? conversation.sellerId : conversation.customerId;
  emitToUser(otherId, 'message:read', {
    conversationId,
    readerId: userId,
    readAt: now,
  });
  return { conversationId, markedRead: result.count, readAt: now };
}
