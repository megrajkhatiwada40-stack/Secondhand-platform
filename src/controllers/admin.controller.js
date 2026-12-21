import * as adminService from '../services/admin.service.js';
import * as settingsService from '../services/settings.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess, sendCreated } from '../utils/response.js';

// Users
export const listUsers = asyncHandler(async (req, res) => {
  const { items, meta } = await adminService.listUsers(req.validated.query);
  return sendSuccess(res, { message: 'Users retrieved', data: items, meta });
});

export const getUser = asyncHandler(async (req, res) => {
  const user = await adminService.getUserById(req.validated.params.id);
  return sendSuccess(res, { message: 'User retrieved', data: user });
});

export const updateUserStatus = asyncHandler(async (req, res) => {
  const user = await adminService.updateUserStatus(
    req.user.id,
    req.validated.params.id,
    req.validated.body,
    req
  );
  return sendSuccess(res, { message: `User ${req.validated.body.status.toLowerCase()}`, data: user });
});

// Salespeople
export const listSalespeople = asyncHandler(async (req, res) => {
  const { items, meta } = await adminService.listSalespeople(req.validated.query);
  return sendSuccess(res, { message: 'Salespeople retrieved', data: items, meta });
});

export const getSalesperson = asyncHandler(async (req, res) => {
  const profile = await adminService.getSalespersonById(req.validated.params.id);
  return sendSuccess(res, { message: 'Salesperson retrieved', data: profile });
});

export const approveSalesperson = asyncHandler(async (req, res) => {
  const profile = await adminService.approveSalesperson(
    req.user.id,
    req.validated.params.id,
    req.validated.body || {},
    req
  );
  return sendSuccess(res, { message: 'Salesperson approved', data: profile });
});

export const rejectSalesperson = asyncHandler(async (req, res) => {
  const profile = await adminService.rejectSalesperson(
    req.user.id,
    req.validated.params.id,
    req.validated.body,
    req
  );
  return sendSuccess(res, { message: 'Salesperson application rejected', data: profile });
});

export const suspendSalesperson = asyncHandler(async (req, res) => {
  const profile = await adminService.suspendSalesperson(
    req.user.id,
    req.validated.params.id,
    req.validated.body,
    req
  );
  return sendSuccess(res, { message: 'Salesperson suspended', data: profile });
});

export const reactivateSalesperson = asyncHandler(async (req, res) => {
  const profile = await adminService.reactivateSalesperson(
    req.user.id,
    req.validated.params.id,
    req
  );
  return sendSuccess(res, { message: 'Salesperson reactivated', data: profile });
});

// Statistics
export const getStats = asyncHandler(async (req, res) => {
  const stats = await adminService.getPlatformStats();
  return sendSuccess(res, { message: 'Platform statistics retrieved', data: stats });
});

// Settings
export const listSettings = asyncHandler(async (req, res) => {
  const settings = await settingsService.listSettingsAdmin();
  return sendSuccess(res, { message: 'Settings retrieved', data: settings });
});

export const updateSetting = asyncHandler(async (req, res) => {
  const setting = await settingsService.updateSetting({
    key: req.validated.params.key,
    value: req.validated.body.value,
    description: req.validated.body.description,
    actorId: req.user.id,
    req,
  });
  return sendSuccess(res, { message: 'Setting updated', data: setting });
});

// Announcements & audit
export const createAnnouncement = asyncHandler(async (req, res) => {
  const result = await adminService.createAnnouncement(req.user.id, req.validated.body, req);
  return sendCreated(res, { message: 'Announcement sent', data: result });
});

export const listAuditLogs = asyncHandler(async (req, res) => {
  const { items, meta } = await adminService.listAuditLogs(req.validated.query);
  return sendSuccess(res, { message: 'Audit logs retrieved', data: items, meta });
});
