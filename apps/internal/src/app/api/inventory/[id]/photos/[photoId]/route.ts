import { NextResponse } from 'next/server';
import { db } from '@starter/auth/db';
import { getSessionUser } from '@/lib/session';
import { deletePhotoFile } from '@/lib/uploads';

type RouteContext = {
  params: Promise<{ id: string; photoId: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id, photoId } = await context.params;
  let body: { makePrimary?: boolean } = {};
  try {
    body = (await request.json()) as { makePrimary?: boolean };
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  if (!body.makePrimary) {
    return NextResponse.json({ error: 'No update action specified.' }, { status: 400 });
  }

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

  const target = item.photos.find((photo) => photo.id === photoId);
  if (!target) {
    return NextResponse.json({ error: 'Photo not found.' }, { status: 404 });
  }

  const reordered = [target, ...item.photos.filter((photo) => photo.id !== photoId)];

  await db.$transaction(
    reordered.map((photo, index) =>
      db.inventoryPhoto.update({
        where: { id: photo.id },
        data: { sortOrder: index },
      }),
    ),
  );

  const updatedItem = await db.inventoryItem.findUnique({
    where: { id },
    include: {
      photos: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      },
    },
  });

  return NextResponse.json({ item: updatedItem });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id, photoId } = await context.params;
  const photo = await db.inventoryPhoto.findFirst({
    where: { id: photoId, itemId: id },
  });

  if (!photo) {
    return NextResponse.json({ error: 'Photo not found.' }, { status: 404 });
  }

  await db.inventoryPhoto.delete({ where: { id: photo.id } });
  await deletePhotoFile(photo.filename);

  return NextResponse.json({ deleted: true, id: photo.id });
}
