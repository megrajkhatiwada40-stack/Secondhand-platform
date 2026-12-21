import * as messagingService from '../services/messaging.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess, sendCreated } from '../utils/response.js';

export const startConversation = asyncHandler(async (req, res) => {
  const { conversation, created } = await messagingService.startConversation(
    req.user.id,
    req.validated.body
  );
  return sendSuccess(res, {
    status: created ? 201 : 200,
    message: created ? 'Conversation started' : 'Conversation retrieved',
    data: conversation,
  });
});

export const listConversations = asyncHandler(async (req, res) => {
  const { items, meta } = await messagingService.listConversations(
    req.user.id,
    req.validated.query
  );
  return sendSuccess(res, { message: 'Conversations retrieved', data: items, meta });
});

export const getConversation = asyncHandler(async (req, res) => {
  const conversation = await messagingService.getConversation(
    req.user.id,
    req.validated.params.id
  );
  return sendSuccess(res, { message: 'Conversation retrieved', data: conversation });
});

export const listMessages = asyncHandler(async (req, res) => {
  const { items, meta, conversationId } = await messagingService.listMessages(
    req.user.id,
    req.validated.params.id,
    req.validated.query
  );
  return sendSuccess(res, {
    message: 'Messages retrieved',
    data: items,
    meta: { ...meta, conversationId },
  });
});

export const sendMessage = asyncHandler(async (req, res) => {
  const message = await messagingService.sendMessage(
    req.user.id,
    req.validated.params.id,
    req.validated.body
  );
  return sendCreated(res, { message: 'Message sent', data: message });
});

export const markConversationRead = asyncHandler(async (req, res) => {
  const result = await messagingService.markConversationRead(
    req.user.id,
    req.validated.params.id
  );
  return sendSuccess(res, { message: 'Conversation marked as read', data: result });
});
