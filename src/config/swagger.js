import path from 'node:path';
import { fileURLToPath } from 'node:url';
import swaggerJsdoc from 'swagger-jsdoc';
import env from './env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const options = {
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'Hamro Naya Bazar API',
      version: '1.0.0',
      description:
        'Backend API for a secondhand marketplace with three roles: ADMIN, USER (customer) and SALESPERSON.\n\n' +
        'All protected endpoints use a Bearer access token: `Authorization: Bearer <accessToken>`. ' +
        'Refresh tokens are rotated on every use and are also set as an httpOnly cookie.',
    },
    servers: [{ url: `http://localhost:${env.PORT}${env.API_PREFIX}` }],
    tags: [
      { name: 'Auth' },
      { name: 'Public' },
      { name: 'Addresses' },
      { name: 'Cart' },
      { name: 'Wishlist' },
      { name: 'Orders' },
      { name: 'Payments' },
      { name: 'Reviews' },
      { name: 'Messaging' },
      { name: 'Notifications' },
      { name: 'Reports' },
      { name: 'Seller' },
      { name: 'Uploads' },
      { name: 'Admin' },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
      parameters: {
        PathId: {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string' },
        },
        Page: {
          name: 'page',
          in: 'query',
          schema: { type: 'integer', minimum: 1, default: 1 },
        },
        Limit: {
          name: 'limit',
          in: 'query',
          schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
        },
      },
      schemas: {
        ErrorResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            message: { type: 'string' },
            code: { type: 'string' },
            details: {},
            requestId: { type: 'string' },
          },
        },
        ValidationError: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            message: { type: 'string', example: 'Validation failed' },
            code: { type: 'string', example: 'VALIDATION_ERROR' },
            details: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  path: { type: 'string' },
                  message: { type: 'string' },
                },
              },
            },
          },
        },
        ProductImageInput: {
          type: 'object',
          required: ['url'],
          properties: {
            url: { type: 'string', format: 'uri' },
            publicId: { type: 'string' },
            alt: { type: 'string' },
            isPrimary: { type: 'boolean' },
            sortOrder: { type: 'integer' },
          },
        },
        ProductSpecificationInput: {
          type: 'object',
          required: ['name', 'value'],
          properties: {
            name: { type: 'string' },
            value: { type: 'string' },
          },
        },
        ProductInput: {
          type: 'object',
          required: ['title', 'description', 'categoryId', 'condition', 'price', 'location', 'stock'],
          properties: {
            title: { type: 'string' },
            description: { type: 'string' },
            categoryId: { type: 'string' },
            brand: { type: 'string', nullable: true },
            model: { type: 'string', nullable: true },
            condition: { type: 'string', enum: ['LIKE_NEW', 'EXCELLENT', 'GOOD', 'FAIR'] },
            price: { type: 'number', minimum: 0.01 },
            originalPrice: { type: 'number', nullable: true },
            negotiable: { type: 'boolean' },
            location: { type: 'string' },
            stock: { type: 'integer', minimum: 1 },
            availability: { type: 'boolean' },
            images: { type: 'array', items: { $ref: '#/components/schemas/ProductImageInput' } },
            specifications: {
              type: 'array',
              items: { $ref: '#/components/schemas/ProductSpecificationInput' },
            },
          },
        },
        AddressInput: {
          type: 'object',
          required: ['fullName', 'phone', 'line1', 'city'],
          properties: {
            label: { type: 'string' },
            fullName: { type: 'string' },
            phone: { type: 'string' },
            line1: { type: 'string' },
            line2: { type: 'string', nullable: true },
            city: { type: 'string' },
            state: { type: 'string', nullable: true },
            postalCode: { type: 'string', nullable: true },
            country: { type: 'string' },
            isDefault: { type: 'boolean' },
          },
        },
        CheckoutInput: {
          type: 'object',
          required: ['addressId', 'paymentMethod'],
          properties: {
            addressId: { type: 'string' },
            paymentMethod: { type: 'string', enum: ['COD', 'ONLINE'] },
            notes: { type: 'string' },
            idempotencyKey: { type: 'string', minLength: 8, maxLength: 120 },
          },
        },
        OrderStatus: {
          type: 'string',
          enum: [
            'PENDING',
            'CONFIRMED',
            'PROCESSING',
            'READY_FOR_SHIPMENT',
            'SHIPPED',
            'OUT_FOR_DELIVERY',
            'DELIVERED',
            'CANCELLED',
            'RETURN_REQUESTED',
            'RETURNED',
            'REFUNDED',
            'DISPUTED',
          ],
        },
      },
      responses: {
        Unauthorized: {
          description: 'Missing or invalid access token',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
        },
        Forbidden: {
          description: 'Insufficient role, ownership violation or suspended account',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
        },
        NotFound: {
          description: 'Resource not found',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
        },
        ValidationFailed: {
          description: 'Request validation failed',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ValidationError' } } },
        },
      },
    },
  },
  apis: [path.resolve(__dirname, '../routes/*.js')],
};

export const swaggerSpec = swaggerJsdoc(options);

export default swaggerSpec;
