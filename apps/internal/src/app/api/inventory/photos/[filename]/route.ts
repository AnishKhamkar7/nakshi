import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/session';
import { readPhotoFile } from '@/lib/uploads';

type RouteContext = {
  params: Promise<{ filename: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { filename } = await context.params;
  const decoded = decodeURIComponent(filename);
  const file = await readPhotoFile(decoded);

  if (!file) {
    return NextResponse.json({ error: 'Photo not found.' }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(file.buffer), {
    status: 200,
    headers: {
      'Content-Type': file.mimeType,
      'Cache-Control': 'private, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
