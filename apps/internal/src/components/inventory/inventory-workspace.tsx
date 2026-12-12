'use client';

import { useEffect, useState } from 'react';
import {
  getStockStatus,
  type InventoryItemDTO,
  type InventorySummaryDTO,
  type StockStatus,
} from '@/lib/inventory';
import {
  GridIcon,
  ImageIcon,
  ListIcon,
  MinusIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  TagIcon,
} from './icons';
import { ItemDrawer } from './item-drawer';
import { PhotoLightbox, type LightboxPhoto } from './photo-lightbox';

const STOCK_LABELS: Record<StockStatus, string> = {
  in_stock: 'In stock',
  low_stock: 'Low stock',
  out_of_stock: 'Out of stock',
};

function formatPrice(value: number | null): string {
  if (value === null || value === undefined) return '—';
  return value.toLocaleString(undefined, {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export function InventoryWorkspace() {
  const [items, setItems] = useState<InventoryItemDTO[]>([]);
  const [summary, setSummary] = useState<InventorySummaryDTO>({
    totalItems: 0,
    totalUnits: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
    categories: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'in' | 'low' | 'out'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [refreshTick, setRefreshTick] = useState(0);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItemDTO | null>(null);
  const [adjustingIds, setAdjustingIds] = useState<Record<string, boolean>>({});
  const [lightboxState, setLightboxState] = useState<{
    photos: LightboxPhoto[];
    index: number;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadInventory() {
      try {
        const params = new URLSearchParams();
        if (debouncedSearch) params.set('q', debouncedSearch);
        if (categoryFilter) params.set('category', categoryFilter);
        if (stockFilter !== 'all') params.set('stock', stockFilter);

        const queryString = params.toString();
        const response = await fetch(`/api/inventory${queryString ? `?${queryString}` : ''}`, {
          signal: controller.signal,
        });

        const payload = (await response.json()) as {
          items?: InventoryItemDTO[];
          summary?: InventorySummaryDTO;
          error?: string;
        };

        if (!response.ok) {
          setError(payload.error ?? 'Failed to load inventory.');
          return;
        }

        setItems(payload.items ?? []);
        if (payload.summary) setSummary(payload.summary);
        setError(null);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setError('Could not reach inventory service.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadInventory();
    return () => controller.abort();
  }, [debouncedSearch, categoryFilter, stockFilter, refreshTick]);

  function openNewDrawer() {
    setEditingItem(null);
    setDrawerOpen(true);
  }

  function openEditDrawer(item: InventoryItemDTO) {
    setEditingItem(item);
    setDrawerOpen(true);
  }

  function closeDrawer() {
    setDrawerOpen(false);
    setEditingItem(null);
  }

  async function adjustQuantity(item: InventoryItemDTO, delta: number) {
    if (adjustingIds[item.id]) return;
    if (delta < 0 && item.quantity <= 0) return;

    setAdjustingIds((current) => ({ ...current, [item.id]: true }));
    try {
      const response = await fetch(`/api/inventory/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantityDelta: delta }),
      });

      const payload = (await response.json()) as { item?: InventoryItemDTO; error?: string };
      if (!response.ok || !payload.item) {
        setToast(payload.error ?? 'Could not update quantity.');
        return;
      }

      setItems((current) =>
        current.map((entry) => (entry.id === item.id ? payload.item! : entry)),
      );
      setRefreshTick((n) => n + 1);
    } catch {
      setToast('Network error updating quantity.');
    } finally {
      setAdjustingIds((current) => {
        const next = { ...current };
        delete next[item.id];
        return next;
      });
    }
  }

  function handleSaved(saved: InventoryItemDTO, mode: 'create' | 'edit') {
    if (mode === 'create') {
      closeDrawer();
      setToast(`Added "${saved.name}"`);
    } else {
      setEditingItem(saved);
      closeDrawer();
      setToast(`Updated "${saved.name}"`);
    }
    setRefreshTick((n) => n + 1);
  }

  function handleDeleted(deletedId: string) {
    setItems((current) => current.filter((entry) => entry.id !== deletedId));
    closeDrawer();
    setToast('Item removed from inventory');
    setRefreshTick((n) => n + 1);
  }

  function clearFilters() {
    setSearchInput('');
    setDebouncedSearch('');
    setCategoryFilter('');
    setStockFilter('all');
  }

  const hasActiveFilters = Boolean(debouncedSearch || categoryFilter || stockFilter !== 'all');

  return (
    <div className="workspace-main">
      <div className="workspace-header">
        <div>
          <p className="eyebrow" style={{ margin: 0 }}>
            Nakshi · Catalog & Stock
          </p>
          <h1>
            Studio <em>inventory.</em>
          </h1>
        </div>
        <button type="button" className="button button-accent" onClick={openNewDrawer}>
          <PlusIcon size={16} />
          Add item
        </button>
      </div>

      {/* Summary KPI strip */}
      <div className="stats-grid">
        <button
          type="button"
          className={`stat-card ${stockFilter === 'all' ? 'is-active' : ''}`}
          onClick={() => setStockFilter('all')}
        >
          <div className="stat-label">Catalog items</div>
          <div className="stat-value">{summary.totalItems}</div>
        </button>
        <div className="stat-card" style={{ cursor: 'default' }}>
          <div className="stat-label">Total units</div>
          <div className="stat-value">{summary.totalUnits}</div>
        </div>
        <button
          type="button"
          className={`stat-card ${stockFilter === 'low' ? 'is-active' : ''}`}
          onClick={() => setStockFilter((current) => (current === 'low' ? 'all' : 'low'))}
        >
          <div className="stat-label">Low stock</div>
          <div className={`stat-value ${summary.lowStockCount > 0 ? 'is-amber' : ''}`}>
            {summary.lowStockCount}
          </div>
        </button>
        <button
          type="button"
          className={`stat-card ${stockFilter === 'out' ? 'is-active' : ''}`}
          onClick={() => setStockFilter((current) => (current === 'out' ? 'all' : 'out'))}
        >
          <div className="stat-label">Out of stock</div>
          <div className={`stat-value ${summary.outOfStockCount > 0 ? 'is-danger' : ''}`}>
            {summary.outOfStockCount}
          </div>
        </button>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="toolbar">
        <div className="toolbar-left">
          <div className="search-box">
            <span className="search-icon">
              <SearchIcon size={16} />
            </span>
            <input
              className="input search-input"
              type="search"
              placeholder="Search name, SKU, location, notes…"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
            />
          </div>

          <select
            className="select filter-select"
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
            aria-label="Filter by category"
          >
            <option value="">All categories</option>
            {summary.categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <div className="segmented" role="group" aria-label="Filter by stock status">
            {(
              [
                ['all', 'All'],
                ['in', 'In stock'],
                ['low', 'Low'],
                ['out', 'Out'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`segmented-btn ${stockFilter === key ? 'is-active' : ''}`}
                onClick={() => setStockFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="segmented" role="group" aria-label="Switch layout">
          <button
            type="button"
            className={`segmented-btn ${viewMode === 'grid' ? 'is-active' : ''}`}
            onClick={() => setViewMode('grid')}
          >
            <GridIcon size={14} />
            Grid
          </button>
          <button
            type="button"
            className={`segmented-btn ${viewMode === 'table' ? 'is-active' : ''}`}
            onClick={() => setViewMode('table')}
          >
            <ListIcon size={14} />
            List
          </button>
        </div>
      </div>

      {error && (
        <div className="alert-banner" style={{ marginBottom: 18 }} role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="empty-state">
          <p style={{ margin: 0 }}>Loading inventory…</p>
        </div>
      ) : items.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <ImageIcon size={22} />
          </div>
          <h2>{hasActiveFilters ? 'No matching items' : 'Your inventory is empty'}</h2>
          <p>
            {hasActiveFilters
              ? 'Try clearing your search or filters to see all studio items.'
              : 'Add your first item with photos, stock count, location, and notes to start tracking inventory.'}
          </p>
          {hasActiveFilters ? (
            <button type="button" className="button button-secondary" onClick={clearFilters}>
              Clear filters
            </button>
          ) : (
            <button type="button" className="button button-accent" onClick={openNewDrawer}>
              <PlusIcon size={16} />
              Add first item
            </button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="inventory-grid">
          {items.map((item) => {
            const status = getStockStatus(item.quantity, item.minStock);
            const coverPhoto = item.photos[0];
            const isBusy = Boolean(adjustingIds[item.id]);

            return (
              <article key={item.id} className="item-card">
                <div
                  className="item-media"
                  onClick={() => {
                    if (coverPhoto) {
                      setLightboxState({
                        photos: item.photos.map((photo) => ({
                          url: photo.url,
                          label: `${item.name} — ${photo.originalName}`,
                        })),
                        index: 0,
                      });
                    } else {
                      openEditDrawer(item);
                    }
                  }}
                >
                  {coverPhoto ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={coverPhoto.url} alt={item.name} />
                  ) : (
                    <div className="item-media-empty">
                      <ImageIcon size={24} />
                      <span>Add photo</span>
                    </div>
                  )}

                  <div className="media-badges">
                    <span className={`status-badge status-${status}`}>
                      <span className="status-dot-sm" />
                      {STOCK_LABELS[status]}
                    </span>
                    {item.photos.length > 1 && (
                      <span className="photo-count-pill">+{item.photos.length - 1}</span>
                    )}
                  </div>
                </div>

                <div className="item-body">
                  <div className="item-title-row" onClick={() => openEditDrawer(item)}>
                    <h3 className="item-name">{item.name}</h3>
                    {item.sku && <span className="sku-pill">{item.sku}</span>}
                  </div>

                  {(item.category || item.location) && (
                    <div className="item-meta">
                      {item.category && (
                        <span className="item-meta-tag">
                          <TagIcon />
                          {item.category}
                        </span>
                      )}
                      {item.location && (
                        <span className="item-meta-tag">
                          <PinIcon />
                          {item.location}
                        </span>
                      )}
                    </div>
                  )}

                  {item.description && (
                    <p className="item-notes-preview" onClick={() => openEditDrawer(item)}>
                      {item.description}
                    </p>
                  )}

                  <div className="item-footer">
                    <div>
                      <div className="item-price">
                        {item.unitPrice !== null ? formatPrice(item.unitPrice) : '—'}
                      </div>
                      <div className="item-price-muted">
                        {item.unitPrice !== null ? `per ${item.unit}` : 'no price'}
                      </div>
                    </div>

                    <div className="qty-stepper">
                      <button
                        type="button"
                        className="qty-btn"
                        disabled={isBusy || item.quantity <= 0}
                        onClick={() => adjustQuantity(item, -1)}
                        aria-label={`Decrease ${item.name} quantity`}
                      >
                        <MinusIcon size={13} />
                      </button>
                      <span className="qty-readout">
                        {item.quantity} {item.unit}
                      </span>
                      <button
                        type="button"
                        className="qty-btn"
                        disabled={isBusy}
                        onClick={() => adjustQuantity(item, 1)}
                        aria-label={`Increase ${item.name} quantity`}
                      >
                        <PlusIcon size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="table-wrap">
          <table className="inventory-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Category</th>
                <th>Location</th>
                <th>Status</th>
                <th>Stock</th>
                <th>Price</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const status = getStockStatus(item.quantity, item.minStock);
                const coverPhoto = item.photos[0];
                const isBusy = Boolean(adjustingIds[item.id]);

                return (
                  <tr key={item.id}>
                    <td>
                      <div className="table-item-cell" onClick={() => openEditDrawer(item)}>
                        <div className="table-thumb">
                          {coverPhoto ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={coverPhoto.url} alt={item.name} />
                          ) : (
                            <ImageIcon size={16} />
                          )}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600 }}>{item.name}</div>
                          {item.sku && (
                            <div
                              style={{
                                fontFamily: 'DM Mono, monospace',
                                fontSize: 11,
                                color: 'var(--muted)',
                              }}
                            >
                              {item.sku}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>{item.category ?? '—'}</td>
                    <td>{item.location ?? '—'}</td>
                    <td>
                      <span className={`status-badge status-${status}`}>
                        <span className="status-dot-sm" />
                        {STOCK_LABELS[status]}
                      </span>
                    </td>
                    <td>
                      <div className="qty-stepper">
                        <button
                          type="button"
                          className="qty-btn"
                          disabled={isBusy || item.quantity <= 0}
                          onClick={() => adjustQuantity(item, -1)}
                          aria-label={`Decrease ${item.name} quantity`}
                        >
                          <MinusIcon size={13} />
                        </button>
                        <span className="qty-readout">
                          {item.quantity} {item.unit}
                        </span>
                        <button
                          type="button"
                          className="qty-btn"
                          disabled={isBusy}
                          onClick={() => adjustQuantity(item, 1)}
                          aria-label={`Increase ${item.name} quantity`}
                        >
                          <PlusIcon size={13} />
                        </button>
                      </div>
                    </td>
                    <td style={{ fontFamily: 'DM Mono, monospace', fontSize: 13 }}>
                      {formatPrice(item.unitPrice)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="button button-secondary button-sm"
                        onClick={() => openEditDrawer(item)}
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {drawerOpen && (
        <ItemDrawer
          key={editingItem?.id ?? 'new'}
          item={editingItem}
          existingCategories={summary.categories}
          onClose={closeDrawer}
          onSaved={handleSaved}
          onDeleted={handleDeleted}
          onOpenLightbox={(photos, index) => setLightboxState({ photos, index })}
        />
      )}

      {lightboxState && (
        <PhotoLightbox
          photos={lightboxState.photos}
          initialIndex={lightboxState.index}
          onClose={() => setLightboxState(null)}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
