import * as reportService from '../services/report.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess, sendCreated } from '../utils/response.js';

export const createReport = asyncHandler(async (req, res) => {
  const report = await reportService.createReport(req.user.id, req.validated.body);
  return sendCreated(res, { message: 'Report submitted', data: report });
});

export const listMyReports = asyncHandler(async (req, res) => {
  const { items, meta } = await reportService.listMyReports(req.user.id, req.validated.query);
  return sendSuccess(res, { message: 'Reports retrieved', data: items, meta });
});

export const adminListReports = asyncHandler(async (req, res) => {
  const { items, meta } = await reportService.listAdminReports(req.validated.query);
  return sendSuccess(res, { message: 'Reports retrieved', data: items, meta });
});

export const adminUpdateReport = asyncHandler(async (req, res) => {
  const report = await reportService.updateReportByAdmin(
    req.user.id,
    req.validated.params.id,
    req.validated.body,
    req
  );
  return sendSuccess(res, { message: 'Report updated', data: report });
});
