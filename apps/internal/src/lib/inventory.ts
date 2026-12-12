export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export interface InventoryPhotoDTO {
  id: string;
  itemId: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  url: string;
  sortOrder: number;
  createdAt: string;
}

export interface InventoryItemDTO {
  id: string;
  name: string;
  sku: string | null;
  category: string | null;
  quantity: number;
  unit: string;
  minStock: number | null;
  unitPrice: number | null;
  location: string | null;
  description: string | null;
  userId: string | null;
  photos: InventoryPhotoDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface InventorySummaryDTO {
  totalItems: number;
  totalUnits: number;
  lowStockCount: number;
  outOfStockCount: number;
  categories: string[];
}

export function getStockStatus(quantity: number, minStock: number | null): StockStatus {
  if (quantity <= 0) return 'out_of_stock';
  if (minStock !== null && quantity <= minStock) return 'low_stock';
  return 'in_stock';
}

export interface ParsedInventoryPayload {
  name?: string;
  sku?: string | null;
  category?: string | null;
  quantity?: number;
  quantityDelta?: number;
  unit?: string;
  minStock?: number | null;
  unitPrice?: number | null;
  location?: string | null;
  description?: string | null;
  removePhotoIds?: string[];
  photos: File[];
}

function cleanOptionalText(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseOptionalInt(
  value: unknown,
  fieldLabel: string,
  { min = 0, allowNegative = false }: { min?: number; allowNegative?: boolean } = {},
): { value?: number | null; error?: string } {
  if (value === undefined) return { value: undefined };
  if (value === null || String(value).trim() === '') return { value: null };

  const num = Number(value);
  if (!Number.isInteger(num)) {
    return { error: `${fieldLabel} must be a whole number.` };
  }
  if (!allowNegative && num < min) {
    return { error: `${fieldLabel} must be at least ${min}.` };
  }
  return { value: num };
}

function parseOptionalFloat(
  value: unknown,
  fieldLabel: string,
): { value?: number | null; error?: string } {
  if (value === undefined) return { value: undefined };
  if (value === null || String(value).trim() === '') return { value: null };

  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    return { error: `${fieldLabel} must be a valid non-negative number.` };
  }
  return { value: Math.round(num * 100) / 100 };
}

export async function parseInventoryRequest(
  request: Request,
  { requireName }: { requireName: boolean },
): Promise<{ data?: ParsedInventoryPayload; error?: string }> {
  const contentType = request.headers.get('content-type') ?? '';
  let raw: Record<string, unknown> = {};
  const photos: File[] = [];
  let removePhotoIds: string[] | undefined;

  if (contentType.includes('multipart/form-data')) {
    const formData = await request.formData();

    for (const key of [
      'name',
      'sku',
      'category',
      'quantity',
      'quantityDelta',
      'unit',
      'minStock',
      'unitPrice',
      'location',
      'description',
    ]) {
      if (formData.has(key)) {
        raw[key] = formData.get(key);
      }
    }

    const photoEntries = formData.getAll('photos');
    for (const entry of photoEntries) {
      if (entry instanceof File && entry.size > 0) {
        photos.push(entry);
      }
    }

    const removeEntries = formData.getAll('removePhotoIds');
    if (removeEntries.length > 0) {
      removePhotoIds = removeEntries
        .flatMap((entry) => String(entry).split(','))
        .map((id) => id.trim())
        .filter(Boolean);
    }
  } else {
    try {
      raw = (await request.json()) as Record<string, unknown>;
    } catch {
      return { error: 'Invalid request body.' };
    }
    if (Array.isArray(raw.removePhotoIds)) {
      removePhotoIds = raw.removePhotoIds.map((id) => String(id).trim()).filter(Boolean);
    }
  }

  let name: string | undefined;
  if (raw.name !== undefined || requireName) {
    const cleaned = String(raw.name ?? '').trim();
    if (!cleaned) {
      return { error: 'Item name is required.' };
    }
    if (cleaned.length > 160) {
      return { error: 'Item name must be 160 characters or fewer.' };
    }
    name = cleaned;
  }

  const quantityRes = parseOptionalInt(raw.quantity, 'Quantity', { min: 0 });
  if (quantityRes.error) return { error: quantityRes.error };

  const quantityDeltaRes = parseOptionalInt(raw.quantityDelta, 'Quantity adjustment', {
    allowNegative: true,
  });
  if (quantityDeltaRes.error) return { error: quantityDeltaRes.error };

  const minStockRes = parseOptionalInt(raw.minStock, 'Low stock threshold', { min: 0 });
  if (minStockRes.error) return { error: minStockRes.error };

  const unitPriceRes = parseOptionalFloat(raw.unitPrice, 'Unit price');
  if (unitPriceRes.error) return { error: unitPriceRes.error };

  const unitRaw = cleanOptionalText(raw.unit);

  return {
    data: {
      name,
      sku: cleanOptionalText(raw.sku),
      category: cleanOptionalText(raw.category),
      quantity: quantityRes.value === null ? 0 : quantityRes.value,
      quantityDelta: quantityDeltaRes.value ?? undefined,
      unit: unitRaw === undefined ? undefined : unitRaw ?? 'pcs',
      minStock: minStockRes.value,
      unitPrice: unitPriceRes.value,
      location: cleanOptionalText(raw.location),
      description: cleanOptionalText(raw.description),
      removePhotoIds,
      photos,
    },
  };
}
