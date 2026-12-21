export const category = {
  id: 'cat-electronics',
  name: 'Electronics',
  slug: 'electronics',
  description: 'Phones, laptops, cameras and gadgets.',
  imageUrl: 'https://example.com/electronics.jpg',
  isActive: true,
  parentId: null,
  productCount: 1,
  children: [
    {
      id: 'cat-phones',
      name: 'Phones',
      slug: 'phones',
      description: 'Smartphones and feature phones.',
      imageUrl: 'https://example.com/phones.jpg',
      isActive: true,
      parentId: 'cat-electronics',
      productCount: 3,
      children: [],
    },
    {
      id: 'cat-laptops',
      name: 'Laptops',
      slug: 'laptops',
      description: 'Laptops and notebooks.',
      imageUrl: 'https://example.com/laptops.jpg',
      isActive: true,
      parentId: 'cat-electronics',
      productCount: 2,
      children: [],
    },
  ],
};

export const homeCategory = {
  id: 'cat-home',
  name: 'Home & Living',
  slug: 'home-living',
  description: 'Furniture, kitchenware and home decor.',
  imageUrl: 'https://example.com/home.jpg',
  isActive: true,
  parentId: null,
  productCount: 1,
  children: [
    {
      id: 'cat-furniture',
      name: 'Furniture',
      slug: 'furniture',
      description: 'Tables, chairs and storage.',
      imageUrl: 'https://example.com/furniture.jpg',
      isActive: true,
      parentId: 'cat-home',
      productCount: 4,
      children: [],
    },
  ],
};

export const categories = [category, homeCategory];

export const sellerProfile = {
  id: 'sp-1',
  userId: 'seller-1',
  businessName: 'Naya Bazar Electronics & Books',
  description: 'Trusted local seller of quality secondhand electronics, books and home essentials.',
  businessAddress: 'New Road, Kathmandu',
  city: 'Kathmandu',
  phone: '+9779822222222',
  status: 'APPROVED',
  approvedAt: '2024-01-02T00:00:00.000Z',
  verificationDocuments: ['https://example.com/document.jpg'],
};

export const product = {
  id: 'product-1',
  sellerId: 'seller-1',
  categoryId: 'cat-electronics',
  title: 'iPhone 13 128GB',
  slug: 'iphone-13-128gb',
  description: 'Pre-owned iPhone 13 in good condition with minor signs of use on the frame.',
  brand: 'Apple',
  model: 'A2633',
  condition: 'GOOD',
  price: 62000,
  originalPrice: 85000,
  negotiable: true,
  location: 'Kathmandu',
  stock: 3,
  availability: true,
  status: 'APPROVED',
  isHidden: false,
  ratingAvg: 4.5,
  reviewCount: 2,
  viewsCount: 40,
  soldCount: 5,
  wishlistCount: 9,
  images: [
    { id: 'img-1', url: 'https://example.com/iphone-front.jpg', alt: 'iPhone front' },
    { id: 'img-2', url: 'https://example.com/iphone-back.jpg', alt: 'iPhone back' },
  ],
  specifications: [{ id: 'spec-1', name: 'Storage', value: '128GB' }],
  category: {
    id: 'cat-electronics',
    name: 'Electronics',
    slug: 'electronics',
    parentId: null,
  },
  seller: {
    id: 'seller-1',
    fullName: 'Sita Maharjan',
    avatarUrl: 'https://example.com/sita.jpg',
    status: 'ACTIVE',
    createdAt: '2024-01-01T00:00:00.000Z',
    salespersonProfile: sellerProfile,
  },
  createdAt: '2026-01-01T00:00:00.000Z',
};

export const outOfStockProduct = {
  ...product,
  id: 'product-2',
  title: 'Canon EOS 200D Camera',
  slug: 'canon-eos-200d-camera',
  stock: 0,
  availability: true,
  price: 48000,
  originalPrice: null,
  condition: 'FAIR',
  categoryId: 'cat-phones',
  category: { id: 'cat-phones', name: 'Phones', slug: 'phones', parentId: 'cat-electronics' },
  images: [],
  specifications: [],
};

export const unavailableProduct = {
  ...product,
  id: 'product-3',
  title: 'Vintage Wooden Desk',
  slug: 'vintage-wooden-desk',
  stock: 0,
  availability: false,
  price: 9000,
  originalPrice: null,
  condition: 'FAIR',
  categoryId: 'cat-home',
  category: { id: 'cat-home', name: 'Home & Living', slug: 'home-living', parentId: null },
  images: [],
  specifications: [],
};

export const review = {
  id: 'review-1',
  productId: 'product-1',
  orderId: 'order-1',
  customerId: 'customer-1',
  rating: 5,
  comment: 'Excellent condition and fast handover.',
  createdAt: '2026-02-01T00:00:00.000Z',
  updatedAt: '2026-02-01T00:00:00.000Z',
  customer: { id: 'customer-1', fullName: 'Aarav Sharma', avatarUrl: null },
};

export const wishlistItem = {
  id: 'wishlist-1',
  productId: 'product-1',
  createdAt: '2026-02-02T00:00:00.000Z',
  available: true,
  product,
};

export const unavailableWishlistItem = {
  id: 'wishlist-2',
  productId: 'product-2',
  createdAt: '2026-02-03T00:00:00.000Z',
  available: false,
  product: outOfStockProduct,
};

export const secondProduct = {
  ...product,
  id: 'product-2',
  title: 'Herbal Skincare Set',
  slug: 'herbal-skincare-set',
  price: 1800,
  originalPrice: 2500,
  stock: 4,
  images: [],
  specifications: [],
};

export const cart = {
  id: 'cart-1',
  items: [
    {
      id: 'cart-item-1',
      quantity: 2,
      unitPrice: 62000,
      lineTotal: 124000,
      available: true,
      issue: null,
      addedAt: '2026-02-01T00:00:00.000Z',
      product,
    },
    {
      id: 'cart-item-2',
      quantity: 3,
      unitPrice: 1800,
      lineTotal: 5400,
      available: false,
      issue: { code: 'INSUFFICIENT_STOCK', message: 'Only 2 unit(s) available' },
      addedAt: '2026-02-02T00:00:00.000Z',
      product: secondProduct,
    },
    {
      id: 'cart-item-3',
      quantity: 1,
      unitPrice: 900,
      lineTotal: 900,
      available: true,
      issue: null,
      addedAt: '2026-02-03T00:00:00.000Z',
      product: {
        ...product,
        id: 'product-3',
        title: 'Secondhand Novel',
        slug: 'secondhand-novel',
        price: 900,
        originalPrice: null,
        stock: 1,
        categoryId: 'cat-laptops',
        sellerId: 'seller-2',
        seller: {
          ...product.seller,
          id: 'seller-2',
          fullName: 'Bikash Thapa',
          salespersonProfile: {
            ...sellerProfile,
            id: 'sp-2',
            userId: 'seller-2',
            businessName: 'Pokhara Books & Sports',
            city: 'Pokhara',
          },
        },
      },
    },
  ],
  summary: {
    itemCount: 6,
    lineItemCount: 3,
    availableLineCount: 2,
    unavailableCount: 1,
    subtotal: 124900,
    estimatedDeliveryFee: 100,
    estimatedTotal: 125000,
  },
};

export const emptyCart = {
  id: 'cart-1',
  items: [],
  summary: {
    itemCount: 0,
    lineItemCount: 0,
    availableLineCount: 0,
    unavailableCount: 0,
    subtotal: 0,
    estimatedDeliveryFee: 0,
    estimatedTotal: 0,
  },
};

export const salesperson = {
  id: 'seller-1',
  fullName: 'Sita Maharjan',
  avatarUrl: 'https://example.com/sita.jpg',
  memberSince: '2024-01-01T00:00:00.000Z',
  profile: {
    id: 'sp-1',
    businessName: 'Naya Bazar Electronics & Books',
    description: 'Trusted local seller of quality secondhand electronics, books and home essentials.',
    city: 'Kathmandu',
    approvedAt: '2024-01-02T00:00:00.000Z',
  },
  stats: {
    activeListings: 12,
    itemsSold: 8,
    ratingAvg: 4.7,
    reviewCount: 5,
  },
};

export function pagination(page = 1, totalPages = 1, total = 0, limit = 12) {
  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
  };
}

export function apiError(status, message) {
  return { response: { status, data: { message } }, message };
}
