import * as categoryService from '../services/category.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess, sendCreated } from '../utils/response.js';

export const listCategories = asyncHandler(async (req, res) => {
  const categories = await categoryService.listPublicCategories();
  return sendSuccess(res, { message: 'Categories retrieved', data: categories });
});

export const getCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.getCategory(req.params.id);
  return sendSuccess(res, { message: 'Category retrieved', data: category });
});

export const adminListCategories = asyncHandler(async (req, res) => {
  const categories = await categoryService.listAdminCategories();
  return sendSuccess(res, { message: 'Categories retrieved', data: categories });
});

export const createCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.createCategory({
    data: req.validated.body,
    actorId: req.user.id,
    req,
  });
  return sendCreated(res, { message: 'Category created', data: category });
});

export const updateCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.updateCategory({
    id: req.validated.params.id,
    data: req.validated.body,
    actorId: req.user.id,
    req,
  });
  return sendSuccess(res, { message: 'Category updated', data: category });
});

export const deleteCategory = asyncHandler(async (req, res) => {
  const result = await categoryService.deleteCategory({
    id: req.validated.params.id,
    actorId: req.user.id,
    req,
  });
  return sendSuccess(res, { message: 'Category deleted', data: result });
});
