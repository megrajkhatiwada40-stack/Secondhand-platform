import * as salespersonService from '../services/salesperson.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const getMyProfile = asyncHandler(async (req, res) => {
  const profile = await salespersonService.getMyProfile(req.user.id);
  return sendSuccess(res, { message: 'Salesperson profile retrieved', data: profile });
});

export const updateMyProfile = asyncHandler(async (req, res) => {
  const profile = await salespersonService.updateMyProfile(req.user.id, req.validated.body);
  return sendSuccess(res, { message: 'Salesperson profile updated', data: profile });
});

export const submitMyProfile = asyncHandler(async (req, res) => {
  const profile = await salespersonService.submitMyProfile(req.user.id);
  return sendSuccess(res, {
    message: profile.alreadyPending
      ? 'Your application is already pending review'
      : 'Application submitted for review',
    data: profile,
  });
});

export const getMyDashboard = asyncHandler(async (req, res) => {
  const dashboard = await salespersonService.getMyDashboard(req.user.id);
  return sendSuccess(res, { message: 'Dashboard retrieved', data: dashboard });
});

export const getMyEarnings = asyncHandler(async (req, res) => {
  const earnings = await salespersonService.getMyEarnings(req.user.id);
  return sendSuccess(res, { message: 'Earnings retrieved', data: earnings });
});

export const getPublicSalesperson = asyncHandler(async (req, res) => {
  const salesperson = await salespersonService.getPublicSalesperson(req.params.id);
  return sendSuccess(res, { message: 'Salesperson retrieved', data: salesperson });
});
