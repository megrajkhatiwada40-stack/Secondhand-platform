import * as userService from '../services/user.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess, sendCreated } from '../utils/response.js';

export const listAddresses = asyncHandler(async (req, res) => {
  const addresses = await userService.listAddresses(req.user.id);
  return sendSuccess(res, { message: 'Addresses retrieved', data: addresses });
});

export const createAddress = asyncHandler(async (req, res) => {
  const address = await userService.createAddress(req.user.id, req.validated.body);
  return sendCreated(res, { message: 'Address created', data: address });
});

export const updateAddress = asyncHandler(async (req, res) => {
  const address = await userService.updateAddress(
    req.user.id,
    req.validated.params.id,
    req.validated.body
  );
  return sendSuccess(res, { message: 'Address updated', data: address });
});

export const deleteAddress = asyncHandler(async (req, res) => {
  const result = await userService.deleteAddress(req.user.id, req.validated.params.id);
  return sendSuccess(res, { message: 'Address deleted', data: result });
});
