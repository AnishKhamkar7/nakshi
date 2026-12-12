import { NextResponse } from 'next/server';
import { db } from '@starter/auth/db';
import { getStockStatus, parseInventoryRequest } from '@/lib/inventory';
import { getSessionUser } from '@/lib/session';
import {
  deletePhotoFile,
  MAX_PHOTOS_PER_UPLOAD,
  savePhotoFile,
  validatePhotoFile,
  type SavedPhoto,
} from '@/lib/uploads';

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q')?.trim().toLowerCase() ?? '';
  const category = searchParams.get('category')?.trim() ?? '';
  const stockFilter = searchParams.get('stock')?.trim() ?? 'all';

  const allItems = await db.inventoryItem.findMany({
    include: {
      photos: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      },
    },
    orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
  });

  const categories = Array.from(
    new Set(
      allItems
        .map((item) => item.category)
        .filter((cat): cat is string => Boolean(cat && cat.trim())),
    ),
  ).sort((a, b) => a.localeCompare(b));

  let totalUnits = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  for (const item of allItems) {
    totalUnits += item.quantity;
    const status = getStockStatus(item.quantity, item.minStock);
    if (status === 'low_stock') lowStockCount += 1;
    if (status === 'out_of_stock') outOfStockCount += 1;
  }

  const filteredItems = allItems.filter((item) => {
    if (category && item.category !== category) {
      return false;
    }

    if (stockFilter !== 'all') {
      const status = getStockStatus(item.quantity, item.minStock);
      if (stockFilter === 'in' && status !== 'in_stock') return false;
      if (stockFilter === 'low' && status !== 'low_stock') return false;
      if (stockFilter === 'out' && status !== 'out_of_stock') return false;
    }

    if (query) {
      const haystack = [
        item.name,
        item.sku,
        item.category,
        item.location,
        item.description,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      if (!haystack.includes(query)) {
        return false;
      }
    }

    return true;
  });

  return NextResponse.json({
    items: filteredItems,
    summary: {
      totalItems: allItems.length,
      totalUnits,
      lowStockCount,
      outOfStockCount,
      categories,
    },
  });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const parsed = await parseInventoryRequest(request, { requireName: true });
  if (parsed.error || !parsed.data || !parsed.data.name) {
    return NextResponse.json({ error: parsed.error ?? 'Invalid payload.' }, { status: 400 });
  }

  const { photos, ...fields } = parsed.data;

  if (photos.length > MAX_PHOTOS_PER_UPLOAD) {
    return NextResponse.json(
      { error: `You can upload at most ${MAX_PHOTOS_PER_UPLOAD} photos at once.` },
      { status: 400 },
    );
  }

  for (const file of photos) {
    const fileError = validatePhotoFile(file);
    if (fileError) {
      return NextResponse.json({ error: fileError }, { status: 400 });
    }
  }

  const savedPhotos: SavedPhoto[] = [];
  try {
    for (const file of photos) {
      savedPhotos.push(await savePhotoFile(file));
    }

    const item = await db.inventoryItem.create({
      data: {
        name: fields.name!,
        sku: fields.sku ?? null,
        category: fields.category ?? null,
        quantity: fields.quantity ?? 0,
        unit: fields.unit ?? 'pcs',
        minStock: fields.minStock ?? null,
        unitPrice: fields.unitPrice ?? null,
        location: fields.location ?? null,
        description: fields.description ?? null,
        userId: user.id,
        photos: {
          create: savedPhotos.map((photo, index) => ({
            filename: photo.filename,
            originalName: photo.originalName,
            mimeType: photo.mimeType,
            size: photo.size,
            url: photo.url,
            sortOrder: index,
          })),
        },
      },
      include: {
        photos: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        },
      },
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    await Promise.allSettled(savedPhotos.map((photo) => deletePhotoFile(photo.filename)));

    if ((error as { code?: string })?.code === 'P2002') {
      return NextResponse.json(
        { error: 'An inventory item with that SKU already exists.' },
        { status: 409 },
      );
    }

    console.error('Failed to create inventory item:', error);
    return NextResponse.json({ error: 'Failed to create inventory item.' }, { status: 500 });
  }
}
