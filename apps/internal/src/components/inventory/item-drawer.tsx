'use client';

import { useEffect, useRef, useState } from 'react';
import type { InventoryItemDTO, InventoryPhotoDTO } from '@/lib/inventory';
import { CloseIcon, UploadIcon } from './icons';
import type { LightboxPhoto } from './photo-lightbox';

interface PendingPhoto {
  id: string;
  file: File;
  previewUrl: string;
}

const DEFAULT_CATEGORIES = ['Fabrics', 'Hardware', 'Packaging', 'Finished Goods', 'Tools', 'Raw Materials'];
const UNIT_OPTIONS = ['pcs', 'm', 'kg', 'rolls', 'boxes', 'sets', 'liters'];

export function ItemDrawer({
  item,
  existingCategories,
  onClose,
  onSaved,
  onDeleted,
  onOpenLightbox,
}: {
  item: InventoryItemDTO | null;
  existingCategories: string[];
  onClose: () => void;
  onSaved: (saved: InventoryItemDTO, mode: 'create' | 'edit') => void;
  onDeleted: (deletedId: string) => void;
  onOpenLightbox: (photos: LightboxPhoto[], startIndex: number) => void;
}) {
  const isEditing = Boolean(item);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState(item?.name ?? '');
  const [sku, setSku] = useState(item?.sku ?? '');
  const [category, setCategory] = useState(item?.category ?? '');
  const [quantity, setQuantity] = useState(item ? String(item.quantity) : '1');
  const [unit, setUnit] = useState(item?.unit ?? 'pcs');
  const [minStock, setMinStock] = useState(
    item?.minStock !== null && item?.minStock !== undefined ? String(item.minStock) : '',
  );
  const [unitPrice, setUnitPrice] = useState(
    item?.unitPrice !== null && item?.unitPrice !== undefined ? String(item.unitPrice) : '',
  );
  const [location, setLocation] = useState(item?.location ?? '');
  const [description, setDescription] = useState(item?.description ?? '');

  const [existingPhotos, setExistingPhotos] = useState<InventoryPhotoDTO[]>(item?.photos ?? []);
  const [removedPhotoIds, setRemovedPhotoIds] = useState<string[]>([]);
  const [pendingPhotos, setPendingPhotos] = useState<PendingPhoto[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [settingCoverId, setSettingCoverId] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pendingUrlsRef = useRef<PendingPhoto[]>([]);
  useEffect(() => {
    pendingUrlsRef.current = pendingPhotos;
  }, [pendingPhotos]);

  useEffect(() => {
    return () => {
      for (const pending of pendingUrlsRef.current) {
        URL.revokeObjectURL(pending.previewUrl);
      }
    };
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const categorySuggestions = Array.from(new Set([...existingCategories, ...DEFAULT_CATEGORIES]));
  const visibleExistingPhotos = existingPhotos.filter((photo) => !removedPhotoIds.includes(photo.id));

  function addFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setError(null);

    const nextPending: PendingPhoto[] = [];
    for (const file of Array.from(fileList)) {
      if (!file.type.startsWith('image/')) {
        setError(`"${file.name}" is not a supported image file.`);
        continue;
      }
      if (file.size > 8 * 1024 * 1024) {
        setError(`"${file.name}" exceeds the 8 MB size limit.`);
        continue;
      }
      nextPending.push({
        id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    setPendingPhotos((current) => {
      const combined = [...current, ...nextPending];
      if (combined.length > 8) {
        setError('You can attach up to 8 new photos at once.');
        for (const extra of combined.slice(8)) {
          URL.revokeObjectURL(extra.previewUrl);
        }
        return combined.slice(0, 8);
      }
      return combined;
    });
  }

  function removePendingPhoto(id: string) {
    setPendingPhotos((current) => {
      const target = current.find((entry) => entry.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return current.filter((entry) => entry.id !== id);
    });
  }

  async function handleSetCover(photoId: string) {
    if (!item) return;
    setSettingCoverId(photoId);
    setError(null);
    try {
      const response = await fetch(`/api/inventory/${item.id}/photos/${photoId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ makePrimary: true }),
      });
      const payload = (await response.json()) as { item?: InventoryItemDTO; error?: string };
      if (!response.ok || !payload.item) {
        setError(payload.error ?? 'Could not update cover photo.');
        return;
      }
      setExistingPhotos(payload.item.photos);
      onSaved(payload.item, 'edit');
    } catch {
      setError('Could not update cover photo.');
    } finally {
      setSettingCoverId(null);
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Item name is required.');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('name', name.trim());
      formData.append('sku', sku.trim());
      formData.append('category', category.trim());
      formData.append('quantity', quantity.trim() === '' ? '0' : quantity.trim());
      formData.append('unit', unit.trim() || 'pcs');
      formData.append('minStock', minStock.trim());
      formData.append('unitPrice', unitPrice.trim());
      formData.append('location', location.trim());
      formData.append('description', description.trim());

      for (const photoId of removedPhotoIds) {
        formData.append('removePhotoIds', photoId);
      }
      for (const pending of pendingPhotos) {
        formData.append('photos', pending.file);
      }

      const url = isEditing && item ? `/api/inventory/${item.id}` : '/api/inventory';
      const method = isEditing ? 'PATCH' : 'POST';

      const response = await fetch(url, {
        method,
        body: formData,
      });

      const payload = (await response.json()) as { item?: InventoryItemDTO; error?: string };
      if (!response.ok || !payload.item) {
        setError(payload.error ?? 'Failed to save inventory item.');
        return;
      }

      onSaved(payload.item, isEditing ? 'edit' : 'create');
    } catch {
      setError('Network error while saving item.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    if (!item) return;
    setDeleting(true);
    setError(null);
    try {
      const response = await fetch(`/api/inventory/${item.id}`, {
        method: 'DELETE',
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(payload.error ?? 'Failed to delete item.');
        return;
      }
      onDeleted(item.id);
    } catch {
      setError('Network error while deleting item.');
    } finally {
      setDeleting(false);
    }
  }

  const allPreviewLightboxPhotos: LightboxPhoto[] = [
    ...visibleExistingPhotos.map((photo) => ({ url: photo.url, label: photo.originalName })),
    ...pendingPhotos.map((pending) => ({ url: pending.previewUrl, label: pending.file.name })),
  ];

  return (
    <div className="drawer-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <form
        className="drawer-panel"
        onClick={(event) => event.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div className="drawer-header">
          <div>
            <p className="eyebrow" style={{ margin: 0 }}>
              {isEditing ? 'Edit item' : 'New inventory item'}
            </p>
            <h2>{isEditing ? item?.name : 'Add to catalog'}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close panel">
            <CloseIcon size={16} />
          </button>
        </div>

        <div className="drawer-body">
          {error && (
            <div className="alert-banner" role="alert">
              {error}
            </div>
          )}

          {/* Photo upload */}
          <div className="field">
            <span className="field-label">Photos</span>
            <div
              className={`upload-dropzone ${isDragging ? 'is-dragging' : ''}`}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(event) => {
                event.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setIsDragging(false);
                addFiles(event.dataTransfer.files);
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                multiple
                hidden
                onChange={(event) => {
                  addFiles(event.target.files);
                  event.target.value = '';
                }}
              />
              <div style={{ color: 'var(--accent)', display: 'inline-flex' }}>
                <UploadIcon size={22} />
              </div>
              <p>Drop photos here or click to upload</p>
              <span>JPG, PNG, WebP, GIF, AVIF · up to 8 MB per photo</span>
            </div>

            {(visibleExistingPhotos.length > 0 || pendingPhotos.length > 0) && (
              <div className="photo-thumb-grid">
                {visibleExistingPhotos.map((photo, index) => (
                  <div key={photo.id} className="photo-thumb-card">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photo.url}
                      alt={photo.originalName}
                      onClick={() => onOpenLightbox(allPreviewLightboxPhotos, index)}
                    />
                    <div className="photo-thumb-actions">
                      <button
                        type="button"
                        className={`photo-mini-btn ${index === 0 ? 'is-cover' : ''}`}
                        disabled={index === 0 || settingCoverId === photo.id}
                        onClick={() => handleSetCover(photo.id)}
                        title={index === 0 ? 'Cover photo' : 'Make cover photo'}
                      >
                        {index === 0 ? 'Cover' : settingCoverId === photo.id ? '…' : 'Set cover'}
                      </button>
                      <button
                        type="button"
                        className="photo-mini-btn"
                        onClick={() => setRemovedPhotoIds((current) => [...current, photo.id])}
                        aria-label={`Remove ${photo.originalName}`}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}

                {pendingPhotos.map((pending, index) => (
                  <div key={pending.id} className="photo-thumb-card">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={pending.previewUrl}
                      alt={pending.file.name}
                      onClick={() =>
                        onOpenLightbox(
                          allPreviewLightboxPhotos,
                          visibleExistingPhotos.length + index,
                        )
                      }
                    />
                    <div className="photo-thumb-actions">
                      <span />
                      <button
                        type="button"
                        className="photo-mini-btn"
                        onClick={() => removePendingPhoto(pending.id)}
                        aria-label={`Remove ${pending.file.name}`}
                      >
                        ×
                      </button>
                    </div>
                    <span className="photo-new-tag">New</span>
                  </div>
                ))}
              </div>
            )}

            {removedPhotoIds.length > 0 && (
              <div className="field-hint">
                {removedPhotoIds.length} photo{removedPhotoIds.length > 1 ? 's' : ''} marked for
                removal on save.{' '}
                <button
                  type="button"
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    textDecoration: 'underline',
                    cursor: 'pointer',
                    color: 'var(--ink)',
                  }}
                  onClick={() => setRemovedPhotoIds([])}
                >
                  Undo
                </button>
              </div>
            )}
          </div>

          {/* Item details */}
          <div className="form-grid">
            <label className="field field-full">
              <span className="field-label">Item name *</span>
              <input
                className="input"
                type="text"
                placeholder="e.g., Handloom Cotton Weave — Natural"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
              />
            </label>

            <label className="field">
              <span className="field-label">SKU / Code</span>
              <input
                className="input"
                type="text"
                placeholder="e.g., NAK-CTN-014"
                value={sku}
                onChange={(event) => setSku(event.target.value)}
              />
            </label>

            <label className="field">
              <span className="field-label">Category</span>
              <input
                className="input"
                type="text"
                list="inventory-category-suggestions"
                placeholder="e.g., Fabrics"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              />
              <datalist id="inventory-category-suggestions">
                {categorySuggestions.map((option) => (
                  <option key={option} value={option} />
                ))}
              </datalist>
            </label>

            <label className="field">
              <span className="field-label">Quantity *</span>
              <input
                className="input"
                type="number"
                min={0}
                step={1}
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                required
              />
            </label>

            <label className="field">
              <span className="field-label">Unit</span>
              <select
                className="select"
                value={UNIT_OPTIONS.includes(unit) ? unit : 'custom'}
                onChange={(event) => {
                  if (event.target.value !== 'custom') setUnit(event.target.value);
                }}
              >
                {UNIT_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span className="field-label">Low stock alert at</span>
              <input
                className="input"
                type="number"
                min={0}
                step={1}
                placeholder="Optional threshold"
                value={minStock}
                onChange={(event) => setMinStock(event.target.value)}
              />
            </label>

            <label className="field">
              <span className="field-label">Unit price</span>
              <input
                className="input"
                type="number"
                min={0}
                step="0.01"
                placeholder="0.00"
                value={unitPrice}
                onChange={(event) => setUnitPrice(event.target.value)}
              />
            </label>

            <label className="field field-full">
              <span className="field-label">Storage location</span>
              <input
                className="input"
                type="text"
                placeholder="e.g., Studio Rack B · Shelf 2"
                value={location}
                onChange={(event) => setLocation(event.target.value)}
              />
            </label>

            <label className="field field-full">
              <span className="field-label">Notes & details</span>
              <textarea
                className="textarea"
                placeholder="Supplier, dimensions, fabric weight, batch notes…"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </label>
          </div>
        </div>

        <div className="drawer-footer">
          {isEditing && (
            <div>
              {confirmingDelete ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button
                    type="button"
                    className="button button-danger button-sm"
                    disabled={deleting}
                    onClick={handleDelete}
                  >
                    {deleting ? 'Deleting…' : 'Confirm delete'}
                  </button>
                  <button
                    type="button"
                    className="button button-secondary button-sm"
                    onClick={() => setConfirmingDelete(false)}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="button button-danger-ghost button-sm"
                  onClick={() => setConfirmingDelete(true)}
                >
                  Delete
                </button>
              )}
            </div>
          )}

          <div className="drawer-footer-right">
            <button type="button" className="button button-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="button button-accent" disabled={submitting}>
              {submitting ? 'Saving…' : isEditing ? 'Save changes' : 'Create item'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
