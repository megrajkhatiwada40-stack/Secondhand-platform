import * as authService from '../services/auth.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess, sendCreated } from '../utils/response.js';
import { refreshCookieOptions } from '../utils/tokens.js';

const REFRESH_COOKIE = 'refreshToken';

function setRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE, token, refreshCookieOptions());
}

function clearRefreshCookie(res) {
  const options = refreshCookieOptions();
  delete options.maxAge;
  res.clearCookie(REFRESH_COOKIE, options);
}

export const register = asyncHandler(async (req, res) => {
  const user = await authService.registerUser(req.validated.body);
  return sendCreated(res, { message: 'Account created successfully', data: user });
});

export const registerSalesperson = asyncHandler(async (req, res) => {
  const result = await authService.registerSalesperson(req.validated.body);
  return sendCreated(res, {
    message: 'Salesperson account created. Your application is pending admin approval.',
    data: result,
  });
});

export const login = asyncHandler(async (req, res) => {
  const result = await authService.login({ ...req.validated.body, req });
  setRefreshCookie(res, result.refreshToken);
  return sendSuccess(res, { message: 'Logged in successfully', data: result });
});

export const refresh = asyncHandler(async (req, res) => {
  const refreshToken = req.validated.body?.refreshToken || req.cookies?.[REFRESH_COOKIE];
  const result = await authService.refresh({ refreshToken, req });
  setRefreshCookie(res, result.refreshToken);
  return sendSuccess(res, { message: 'Tokens refreshed', data: result });
});

export const logout = asyncHandler(async (req, res) => {
  const refreshToken = req.validated.body?.refreshToken || req.cookies?.[REFRESH_COOKIE];
  await authService.logout({ refreshToken });
  clearRefreshCookie(res);
  return sendSuccess(res, { message: 'Logged out successfully', data: null });
});

export const logoutAll = asyncHandler(async (req, res) => {
  const result = await authService.logoutAll(req.user.id);
  clearRefreshCookie(res);
  return sendSuccess(res, { message: 'Logged out from all sessions', data: result });
});

export const me = asyncHandler(async (req, res) => {
  const user = await authService.getMe(req.user.id);
  return sendSuccess(res, { message: 'Profile retrieved', data: user });
});

export const updateMe = asyncHandler(async (req, res) => {
  const user = await authService.updateProfile(req.user.id, req.validated.body);
  return sendSuccess(res, { message: 'Profile updated', data: user });
});

export const changePassword = asyncHandler(async (req, res) => {
  const result = await authService.changePassword(req.user.id, req.validated.body);
  clearRefreshCookie(res);
  return sendSuccess(res, {
    message: 'Password changed. Please sign in again.',
    data: result,
  });
});
