import { NextResponse } from 'next/server';
import { db } from '@starter/auth/db';
import { parseInventoryRequest } from '@/lib/inventory';
import { getSessionUser } from '@/lib/session';
import {
  deletePhotoFile,
  MAX_PHOTOS_PER_UPLOAD,
  savePhotoFile,
  validatePhotoFile,
  type SavedPhoto,
} from '@/lib/uploads';

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  const item = await db.inventoryItem.findUnique({
    where: { id },
    include: {
      photos: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      },
    },
  });

  if (!item) {
    return NextResponse.json({ error: 'Inventory item not found.' }, { status: 404 });
  }

  return NextResponse.json({ item });
}

export async function PATCH(request: Request, context: RouteContext) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await db.inventoryItem.findUnique({
    where: { id },
    include: {
      photos: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      },
    },
  });

  if (!existing) {
    return NextResponse.json({ error: 'Inventory item not found.' }, { status: 404 });
  }

  const parsed = await parseInventoryRequest(request, { requireName: false });
  if (parsed.error || !parsed.data) {
    return NextResponse.json({ error: parsed.error ?? 'Invalid payload.' }, { status: 400 });
  }

  const { photos, removePhotoIds, quantityDelta, ...fields } = parsed.data;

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

  let nextQuantity = fields.quantity;
  if (quantityDelta !== undefined) {
    nextQuantity = Math.max(0, existing.quantity + quantityDelta);
  }

  const photosToRemove =
    removePhotoIds && removePhotoIds.length > 0
      ? existing.photos.filter((photo) => removePhotoIds.includes(photo.id))
      : [];

  const maxSortOrder = existing.photos.reduce(
    (max, photo) => Math.max(max, photo.sortOrder),
    -1,
  );

  const savedPhotos: SavedPhoto[] = [];
  try {
    for (const file of photos) {
      savedPhotos.push(await savePhotoFile(file));
    }

    const photosMutation =
      photosToRemove.length > 0 || savedPhotos.length > 0
        ? {
            photos: {
              ...(photosToRemove.length > 0
                ? {
                    deleteMany: {
                      id: { in: photosToRemove.map((photo) => photo.id) },
                    },
                  }
                : {}),
              ...(savedPhotos.length > 0
                ? {
                    create: savedPhotos.map((photo, index) => ({
                      filename: photo.filename,
                      originalName: photo.originalName,
                      mimeType: photo.mimeType,
                      size: photo.size,
                      url: photo.url,
                      sortOrder: maxSortOrder + 1 + index,
                    })),
                  }
                : {}),
            },
          }
        : {};

    const item = await db.inventoryItem.update({
      where: { id },
      data: {
        ...(fields.name !== undefined ? { name: fields.name } : {}),
        ...(fields.sku !== undefined ? { sku: fields.sku } : {}),
        ...(fields.category !== undefined ? { category: fields.category } : {}),
        ...(nextQuantity !== undefined ? { quantity: nextQuantity } : {}),
        ...(fields.unit !== undefined ? { unit: fields.unit } : {}),
        ...(fields.minStock !== undefined ? { minStock: fields.minStock } : {}),
        ...(fields.unitPrice !== undefined ? { unitPrice: fields.unitPrice } : {}),
        ...(fields.location !== undefined ? { location: fields.location } : {}),
        ...(fields.description !== undefined ? { description: fields.description } : {}),
        ...photosMutation,
      },
      include: {
        photos: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        },
      },
    });

    await Promise.allSettled(
      photosToRemove.map((photo) => deletePhotoFile(photo.filename)),
    );

    return NextResponse.json({ item });
  } catch (error) {
    await Promise.allSettled(savedPhotos.map((photo) => deletePhotoFile(photo.filename)));

    if ((error as { code?: string })?.code === 'P2002') {
      return NextResponse.json(
        { error: 'An inventory item with that SKU already exists.' },
        { status: 409 },
      );
    }

    console.error('Failed to update inventory item:', error);
    return NextResponse.json({ error: 'Failed to update inventory item.' }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await db.inventoryItem.findUnique({
    where: { id },
    include: { photos: true },
  });

  if (!existing) {
    return NextResponse.json({ error: 'Inventory item not found.' }, { status: 404 });
  }

  await db.inventoryItem.delete({ where: { id } });
  await Promise.allSettled(
    existing.photos.map((photo) => deletePhotoFile(photo.filename)),
  );

  return NextResponse.json({ deleted: true, id });
}
