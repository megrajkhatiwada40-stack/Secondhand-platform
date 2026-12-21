import prisma from '../src/config/prisma.js';
import env from '../src/config/env.js';
import { hashPassword } from '../src/utils/password.js';
import { defaultSettings, SETTING_DEFINITIONS } from '../src/services/settings.service.js';

async function upsertUser({ email, password, fullName, role, phone }) {
  const passwordHash = await hashPassword(password);
  return prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      passwordHash,
      fullName,
      role,
      phone,
      status: 'ACTIVE',
    },
  });
}

async function seed() {
  const admin = await upsertUser({
    email: 'admin@hamronayabazar.local',
    password: env.SEED_ADMIN_PASSWORD,
    fullName: 'Platform Admin',
    role: 'ADMIN',
    phone: '+9779800000000',
  });

  const customer = await upsertUser({
    email: 'customer@hamronayabazar.local',
    password: 'Customer@12345',
    fullName: 'Aarav Sharma',
    role: 'USER',
    phone: '+9779811111111',
  });

  const seller = await upsertUser({
    email: 'seller@hamronayabazar.local',
    password: 'Seller@12345',
    fullName: 'Sita Maharjan',
    role: 'SALESPERSON',
    phone: '+9779822222222',
  });

  const sellerProfile = await prisma.salespersonProfile.upsert({
    where: { userId: seller.id },
    update: { status: 'APPROVED', approvedById: admin.id, approvedAt: new Date() },
    create: {
      userId: seller.id,
      businessName: 'Naya Bazar Electronics & Books',
      description: 'Trusted local seller of quality secondhand electronics, books and home essentials.',
      businessAddress: 'New Road, Kathmandu',
      city: 'Kathmandu',
      phone: '+9779822222222',
      verificationDocuments: ['https://placehold.co/900x600?text=Verification+Document'],
      status: 'APPROVED',
      approvedById: admin.id,
      approvedAt: new Date(),
    },
  });

  const pendingSeller = await prisma.user.upsert({
    where: { email: 'pending.seller@hamronayabazar.local' },
    update: {},
    create: {
      email: 'pending.seller@hamronayabazar.local',
      passwordHash: await hashPassword('Seller@12345'),
      fullName: 'Bikash Thapa',
      role: 'SALESPERSON',
      phone: '+9779833333333',
      status: 'ACTIVE',
      salespersonProfile: {
        create: {
          businessName: 'Bikash Sports & Outdoors',
          description: 'Secondhand sports gear in great condition.',
          businessAddress: 'Lakeside, Pokhara',
          city: 'Pokhara',
          phone: '+9779833333333',
          verificationDocuments: ['https://placehold.co/900x600?text=Verification+Document'],
          status: 'PENDING',
        },
      },
    },
    include: { salespersonProfile: true },
  });

  const categoryDefs = [
    { name: 'Electronics', slug: 'electronics', icon: 'devices', description: 'Phones, laptops, cameras and gadgets.' },
    { name: 'Fashion', slug: 'fashion', icon: 'apparel', description: 'Clothing, shoes, bags and accessories.' },
    { name: 'Home & Living', slug: 'home-living', icon: 'home', description: 'Furniture, kitchenware and home decor.' },
    { name: 'Books & Stationery', slug: 'books-stationery', icon: 'book', description: 'Books, textbooks and stationery.' },
    { name: 'Sports & Outdoors', slug: 'sports-outdoors', icon: 'sports', description: 'Fitness gear, bicycles and outdoor equipment.' },
    { name: 'Toys & Games', slug: 'toys-games', icon: 'toys', description: 'Toys, puzzles and board games.' },
  ];

  const categories = {};
  for (let i = 0; i < categoryDefs.length; i += 1) {
    const def = categoryDefs[i];
    categories[def.slug] = await prisma.category.upsert({
      where: { slug: def.slug },
      update: {},
      create: {
        name: def.name,
        slug: def.slug,
        description: def.description,
        imageUrl: `https://placehold.co/600x400?text=${encodeURIComponent(def.name)}`,
        isActive: true,
        sortOrder: i,
      },
    });
  }

  const settings = defaultSettings();
  for (const [key, value] of Object.entries(settings)) {
    await prisma.platformSetting.upsert({
      where: { key },
      update: {},
      create: {
        key,
        value,
        description: SETTING_DEFINITIONS[key].description,
        updatedById: admin.id,
      },
    });
  }

  const productDefs = [
    {
      slug: 'iphone-13-128gb-good-condition',
      category: 'electronics',
      title: 'iPhone 13 128GB (Good Condition)',
      description:
        'Pre-owned iPhone 13 in good condition with minor signs of use on the frame. Battery health around 87%. Includes original box and a 20W charger. Fully factory reset and ready for a new owner.',
      brand: 'Apple',
      model: 'A2633',
      condition: 'GOOD',
      price: 62000,
      originalPrice: 85000,
      negotiable: true,
      location: 'Kathmandu',
      stock: 1,
      images: ['https://placehold.co/900x700?text=iPhone+13+Front', 'https://placehold.co/900x700?text=iPhone+13+Back'],
      specifications: [
        { name: 'Storage', value: '128GB' },
        { name: 'Battery Health', value: '87%' },
        { name: 'Color', value: 'Midnight' },
      ],
      viewsCount: 24,
    },
    {
      slug: 'dell-inspiron-15-i5-11th-gen',
      category: 'electronics',
      title: 'Dell Inspiron 15 Laptop (i5 11th Gen)',
      description:
        'Lightly used Dell Inspiron 15 with 11th Gen Intel Core i5, 16GB RAM and 512GB NVMe SSD. Ideal for students and office work. Comes with original charger and laptop bag.',
      brand: 'Dell',
      model: 'Inspiron 3511',
      condition: 'LIKE_NEW',
      price: 58000,
      originalPrice: 72000,
      negotiable: true,
      location: 'Lalitpur',
      stock: 2,
      images: ['https://placehold.co/900x700?text=Dell+Inspiron+15'],
      specifications: [
        { name: 'Processor', value: 'Intel Core i5-1135G7' },
        { name: 'RAM', value: '16GB DDR4' },
        { name: 'Storage', value: '512GB NVMe SSD' },
        { name: 'Display', value: '15.6 inch FHD' },
      ],
      viewsCount: 18,
    },
    {
      slug: 'harry-potter-paperback-box-set',
      category: 'books-stationery',
      title: 'Harry Potter Paperback Box Set (7 Books)',
      description:
        'Complete 7-book paperback box set by J.K. Rowling. Pages are clean with no markings or folds. Box has slight shelf wear, books are in great reading condition.',
      brand: 'Bloomsbury',
      model: null,
      condition: 'GOOD',
      price: 4500,
      originalPrice: 6500,
      negotiable: false,
      location: 'Bhaktapur',
      stock: 1,
      images: ['https://placehold.co/900x700?text=Harry+Potter+Box+Set'],
      specifications: [
        { name: 'Language', value: 'English' },
        { name: 'Format', value: 'Paperback' },
        { name: 'Books', value: '7' },
      ],
      viewsCount: 11,
    },
    {
      slug: 'nike-air-zoom-running-shoes',
      category: 'sports-outdoors',
      title: 'Nike Air Zoom Running Shoes (Size 42)',
      description:
        'Nike Air Zoom Pegasus running shoes used for one season. Outsole has plenty of tread left and uppers are clean. Size EU 42 / UK 8.',
      brand: 'Nike',
      model: 'Air Zoom Pegasus',
      condition: 'EXCELLENT',
      price: 7500,
      originalPrice: 11000,
      negotiable: true,
      location: 'Pokhara',
      stock: 3,
      images: ['https://placehold.co/900x700?text=Nike+Air+Zoom'],
      specifications: [
        { name: 'Size', value: 'EU 42 / UK 8' },
        { name: 'Color', value: 'Black / White' },
      ],
      viewsCount: 9,
    },
    {
      slug: 'wooden-study-table-with-drawer',
      category: 'home-living',
      title: 'Wooden Study Table with Drawer',
      description:
        'Sturdy sheesham wood study table with one drawer and a lower shelf. Minor scratches on the top surface, structurally solid. Pickup from Baneshwor or local delivery can be arranged.',
      brand: null,
      model: null,
      condition: 'GOOD',
      price: 8500,
      originalPrice: 12000,
      negotiable: true,
      location: 'Kathmandu',
      stock: 1,
      images: ['https://placehold.co/900x700?text=Wooden+Study+Table'],
      specifications: [
        { name: 'Material', value: 'Sheesham Wood' },
        { name: 'Dimensions', value: '110cm x 60cm x 75cm' },
      ],
      viewsCount: 7,
    },
  ];

  let createdProducts = 0;
  for (const def of productDefs) {
    const existing = await prisma.product.findUnique({ where: { slug: def.slug } });
    if (existing) continue;
    await prisma.product.create({
      data: {
        sellerId: seller.id,
        categoryId: categories[def.category].id,
        title: def.title,
        slug: def.slug,
        description: def.description,
        brand: def.brand,
        model: def.model,
        condition: def.condition,
        price: def.price,
        originalPrice: def.originalPrice,
        negotiable: def.negotiable,
        location: def.location,
        stock: def.stock,
        availability: true,
        status: 'APPROVED',
        approvedAt: new Date(),
        approvedById: admin.id,
        viewsCount: def.viewsCount,
        images: {
          create: def.images.map((url, index) => ({
            url,
            alt: def.title,
            sortOrder: index,
            isPrimary: index === 0,
          })),
        },
        specifications: { create: def.specifications },
        moderationHistory: {
          create: {
            adminId: admin.id,
            action: 'APPROVED',
            reason: 'Seeded sample product',
          },
        },
      },
    });
    createdProducts += 1;
  }

  // eslint-disable-next-line no-console
  console.log('Seed completed:');
  // eslint-disable-next-line no-console
  console.log(`  Admin:    ${admin.email} / ${env.SEED_ADMIN_PASSWORD}`);
  // eslint-disable-next-line no-console
  console.log('  Customer: customer@hamronayabazar.local / Customer@12345');
  // eslint-disable-next-line no-console
  console.log('  Seller:   seller@hamronayabazar.local / Seller@12345 (APPROVED)');
  // eslint-disable-next-line no-console
  console.log(`  Pending salesperson: ${pendingSeller.email} / Seller@12345`);
  // eslint-disable-next-line no-console
  console.log(`  Salesperson profile: ${sellerProfile.businessName}`);
  // eslint-disable-next-line no-console
  console.log(`  Categories: ${Object.keys(categories).length}`);
  // eslint-disable-next-line no-console
  console.log(`  Products created: ${createdProducts} (${productDefs.length - createdProducts} already existed)`);
  // eslint-disable-next-line no-console
  console.log(`  Customer account ready: ${customer.email}`);
}

seed()
  .catch((error) => {
    // eslint-disable-next-line no-console
    console.error('Seed failed', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
