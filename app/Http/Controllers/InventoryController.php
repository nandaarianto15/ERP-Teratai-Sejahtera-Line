<?php

namespace App\Http\Controllers;

use App\Models\BbmProduct;
use App\Models\BbmTransaction;
use App\Models\InventoryBalance;
use App\Models\InventoryBatch;
use App\Models\InventoryItem;
use App\Models\InventoryMovement;
use App\Services\AuditService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class InventoryController extends Controller
{
    public function index(Request $request): Response
    {
        Gate::authorize('menu.inventory');

        $tab = $request->string('tab')->toString() ?: 'katalog';
        $vesselId = $request->integer('vessel_id');

        $allBalances = InventoryBalance::all();
        $vesselNames = \App\Models\Vessel::pluck('vessel_name', 'id');
        $allBatches = InventoryBatch::orderBy('expires_at')->orderBy('id')->get();
        $batchesByItem = $allBatches->groupBy('item_id');
        $balancer = function (int $itemId) use ($tab, $vesselId, $allBalances) {
            $rows = $allBalances->where('item_id', $itemId);
            if ($tab === 'kantor') {
                return $rows->where('location_type', 'kantor')->sum('qty');
            }
            if ($tab === 'kapal' && $vesselId) {
                return $rows->where('location_type', 'vessel')->where('vessel_id', $vesselId)->sum('qty');
            }
            if ($tab === 'gudang' && $vesselId) {
                return $rows->where('location_type', 'vessel')->where('vessel_id', $vesselId)->sum('qty');
            }

            return $rows->sum('qty');
        };

        $items = InventoryItem::orderBy('name')->get()->map(function (InventoryItem $item) use ($balancer, $allBalances, $batchesByItem, $vesselNames) {
            $balance = $balancer($item->id);
            $batches = collect($batchesByItem->get($item->id, []))->map(function ($batch) use ($vesselNames) {
                $expiresAt = $batch->expires_at?->toDateString();
                $vesselName = $batch->vessel_id ? ($vesselNames[$batch->vessel_id] ?? 'Kapal #'.$batch->vessel_id) : null;

                return [
                    'id' => $batch->id,
                    'item_id' => $batch->item_id,
                    'batch_no' => $batch->batch_no,
                    'location_type' => $batch->location_type,
                    'vessel_id' => $batch->vessel_id,
                    'vessel_name' => $vesselName,
                    'location' => $batch->location_type === 'vessel' ? ($vesselName ?? 'Kapal') : 'Gudang Kantor',
                    'qty' => (float) $batch->qty,
                    'expires_at' => $expiresAt,
                    'is_expired' => $batch->expires_at ? $batch->expires_at->isPast() : false,
                ];
            })->values()->all();
            $nearestBatch = collect($batches)
                ->filter(fn ($batch) => $batch['expires_at'] && $batch['qty'] > 0)
                ->sortBy('expires_at')
                ->first();

            return [
                'id' => $item->id,
                'sku' => $item->sku,
                'name' => $item->name,
                'category' => $item->category,
                'unit' => $item->unit,
                'unit_price' => $item->unit_price,
                'is_consumable' => $item->is_consumable,
                'is_perishable' => $item->is_perishable,
                'min_stock' => $item->min_stock,
                'qty' => (float) $balance,
                'stok_kantor' => (float) $allBalances->where('item_id', $item->id)->where('location_type', 'kantor')->sum('qty'),
                'stok_kapal' => (float) $allBalances->where('item_id', $item->id)->where('location_type', 'vessel')->sum('qty'),
                'nilai' => (float) $balance * (float) $item->unit_price,
                'batches' => $batches,
                'nearest_expiry' => $nearestBatch['expires_at'] ?? null,
                'has_expired_batch' => collect($batches)->contains(fn ($batch) => $batch['is_expired'] && $batch['qty'] > 0),
            ];
        });

        $expiringBatches = InventoryBatch::with('item')
            ->whereNotNull('expires_at')
            ->whereDate('expires_at', '<=', now()->addDays(60)->toDateString())
            ->where('qty', '>', 0)
            ->orderBy('expires_at')
            ->get()
            ->map(fn ($b) => [
                'id' => $b->id,
                'item_id' => $b->item_id,
                'item_name' => $b->item?->name,
                'batch_no' => $b->batch_no,
                'location' => $b->location_type === 'vessel' ? ($b->vessel?->vessel_name ?? 'Kapal') : 'Kantor',
                'qty' => $b->qty,
                'expires_at' => $b->expires_at,
                'is_expired' => $b->expires_at->isPast(),
            ]);

        $lowStock = $items->filter(fn ($i) => $i['qty'] > 0 && $i['qty'] < $i['min_stock'])
            ->values();

        // Stok per lokasi/gudang: kantor + tiap kapal, dari balances yang sama.
        $vesselsList = \App\Models\Vessel::orderBy('vessel_name')->get(['id', 'vessel_name']);
        $locationGroups = [];
        $locationGroups['kantor'] = [
            'key' => 'kantor',
            'label' => 'Gudang Kantor',
            'type' => 'kantor',
            'vessel_id' => null,
        ];
        foreach ($vesselsList as $v) {
            $locationGroups['vessel:'.$v->id] = [
                'key' => 'vessel:'.$v->id,
                'label' => $v->vessel_name,
                'type' => 'vessel',
                'vessel_id' => $v->id,
            ];
        }
        $itemsById = InventoryItem::all()->keyBy('id');
        $stockByLocation = collect($locationGroups)->map(function ($group) use ($allBalances, $itemsById) {
            $rows = $allBalances->where('location_type', $group['type'])
                ->when($group['type'] === 'kantor', fn ($c) => $c->whereNull('vessel_id'))
                ->when($group['type'] === 'vessel', fn ($c) => $c->where('vessel_id', $group['vessel_id']))
                ->filter(fn ($b) => (float) $b->qty != 0.0 || $b->location_type === 'kantor')
                ->map(function ($b) use ($itemsById) {
                    $item = $itemsById->get($b->item_id);
                    if (! $item) {
                        return null;
                    }

                    return [
                        'item_id' => $item->id,
                        'sku' => $item->sku,
                        'name' => $item->name,
                        'category' => $item->category,
                        'unit' => $item->unit,
                        'qty' => (float) $b->qty,
                        'min_stock' => (float) $item->min_stock,
                        'unit_price' => (float) $item->unit_price,
                        'nilai' => (float) $b->qty * (float) $item->unit_price,
                    ];
                })->filter()->values();

            return [
                ...$group,
                'total_items' => $rows->count(),
                'total_qty' => (float) $rows->sum('qty'),
                'total_value' => (float) $rows->sum('nilai'),
                'items' => $rows,
            ];
        })->values();

        $bbmProducts = BbmProduct::orderBy('name')->get();
        $bbmFilters = [
            'from' => $request->string('from')->toString(),
            'to' => $request->string('to')->toString(),
            'type' => $request->string('type')->toString(),
            'product_id' => $request->string('product_id')->toString(),
        ];
        $bbmQuery = BbmTransaction::with(['product', 'user'])
            ->when($bbmFilters['from'], fn ($q) => $q->whereDate('date', '>=', $bbmFilters['from']))
            ->when($bbmFilters['to'], fn ($q) => $q->whereDate('date', '<=', $bbmFilters['to']))
            ->when(in_array($bbmFilters['type'], ['sale', 'purchase'], true), fn ($q) => $q->where('type', $bbmFilters['type']))
            ->when($bbmFilters['product_id'], fn ($q) => $q->where('bbm_product_id', (int) $bbmFilters['product_id']));
        $bbmFilteredTotals = (clone $bbmQuery)->selectRaw("COALESCE(SUM(CASE WHEN type = 'sale' THEN total ELSE 0 END),0) as sales_total")
            ->selectRaw("COALESCE(SUM(CASE WHEN type = 'sale' THEN qty_liters ELSE 0 END),0) as sales_liters")
            ->selectRaw("COALESCE(SUM(CASE WHEN type = 'purchase' THEN total ELSE 0 END),0) as purchase_total")
            ->selectRaw("COALESCE(SUM(CASE WHEN type = 'purchase' THEN qty_liters ELSE 0 END),0) as purchase_liters")
            ->first();
        $bbmTransactions = $bbmQuery->orderByDesc('date')->orderByDesc('id')->limit(200)->get();
        $monthBase = BbmTransaction::whereDate('date', '>=', now()->startOfMonth()->toDateString())
            ->whereDate('date', '<=', now()->endOfMonth()->toDateString());
        $monthSalesTotal = (float) (clone $monthBase)->where('type', 'sale')->sum('total');
        $monthSalesLiters = (float) (clone $monthBase)->where('type', 'sale')->sum('qty_liters');
        $monthPurchaseTotal = (float) (clone $monthBase)->where('type', 'purchase')->sum('total');
        $monthPurchaseLiters = (float) (clone $monthBase)->where('type', 'purchase')->sum('qty_liters');
        $todaySale = (float) BbmTransaction::where('type', 'sale')->whereDate('date', now()->toDateString())->sum('total');

        return Inertia::render('Inventory/Index', [
            'tab' => $tab,
            'vesselId' => $vesselId,
            'items' => $items,
            'vessels' => $vesselsList,
            'expiringBatches' => $expiringBatches,
            'lowStock' => $lowStock,
            'stockByLocation' => $stockByLocation,
            'movements' => InventoryMovement::with(['item', 'user'])
                ->orderByDesc('movement_date')->orderByDesc('id')->limit(200)->get()
                ->map(fn ($m) => [
                    'id' => $m->id,
                    'item_name' => $m->item?->name,
                    'item_sku' => $m->item?->sku,
                    'item_unit' => $m->item?->unit,
                    'type' => $m->type,
                    'qty' => $m->qty,
                    'from_location' => $m->from_location,
                    'to_location' => $m->to_location,
                    'ref_type' => $m->ref_type,
                    'movement_date' => $m->movement_date,
                    'user_name' => $m->user?->name,
                    'notes' => $m->notes,
                ]),
            'bbm' => [
                'products' => $bbmProducts->map(fn (BbmProduct $p) => [
                    'id' => $p->id,
                    'code' => $p->code,
                    'name' => $p->name,
                    'unit' => $p->unit,
                    'price_per_liter' => $p->price_per_liter,
                    'cost_per_liter' => $p->cost_per_liter,
                    'stock_liters' => $p->stock_liters,
                    'min_stock' => $p->min_stock,
                    'is_active' => $p->is_active,
                ]),
                'transactions' => $bbmTransactions->map(fn (BbmTransaction $t) => [
                    'id' => $t->id,
                    'product_id' => $t->bbm_product_id,
                    'product_name' => $t->product?->name,
                    'type' => $t->type,
                    'date' => $t->date?->toDateString(),
                    'qty_liters' => $t->qty_liters,
                    'price_per_liter' => $t->price_per_liter,
                    'total' => $t->total,
                    'party_name' => $t->party_name,
                    'payment_method' => $t->payment_method,
                    'notes' => $t->notes,
                    'user_name' => $t->user?->name,
                ]),
                'summary' => [
                    'sales_month' => $monthSalesTotal,
                    'sales_liters_month' => $monthSalesLiters,
                    'purchase_month' => $monthPurchaseTotal,
                    'purchase_liters_month' => $monthPurchaseLiters,
                    'sales_today' => $todaySale,
                    'stock_liters' => (float) $bbmProducts->sum('stock_liters'),
                    'stock_value' => (float) $bbmProducts->sum(fn ($p) => (float) $p->stock_liters * (float) $p->cost_per_liter),
                    'low_stock' => $bbmProducts->filter(fn ($p) => (float) $p->stock_liters <= (float) $p->min_stock)->count(),
                    'filter_sales_total' => (float) ($bbmFilteredTotals->sales_total ?? 0),
                    'filter_sales_liters' => (float) ($bbmFilteredTotals->sales_liters ?? 0),
                    'filter_purchase_total' => (float) ($bbmFilteredTotals->purchase_total ?? 0),
                    'filter_purchase_liters' => (float) ($bbmFilteredTotals->purchase_liters ?? 0),
                ],
                'filters' => $bbmFilters,
            ],
            'canManage' => auth()->user()?->can('operations.manage') ?? false,
        ]);
    }

    public function storeItem(Request $request)
    {
        Gate::authorize('inventory.manage');

        $data = $request->validate([
            'sku' => ['required', 'string', 'max:40', 'unique:inventory_items,sku'],
            'name' => ['required', 'string', 'max:120'],
            'category' => ['required', 'in:sparepart,habis_pakai,konsumsi,ppe'],
            'unit' => ['required', 'string', 'max:20'],
            'unit_price' => ['nullable', 'numeric', 'min:0'],
            'is_consumable' => ['nullable', 'boolean'],
            'is_perishable' => ['nullable', 'boolean'],
            'min_stock' => ['nullable', 'numeric', 'min:0'],
            'stok_awal' => ['nullable', 'numeric', 'min:0'],
        ]);

        $item = InventoryItem::create($data);

        if (($data['stok_awal'] ?? 0) > 0) {
            InventoryBalance::create([
                'item_id' => $item->id,
                'location_type' => 'kantor',
                'qty' => $data['stok_awal'],
            ]);
            InventoryMovement::create([
                'item_id' => $item->id,
                'type' => 'masuk',
                'qty' => $data['stok_awal'],
                'to_location' => 'kantor',
                'ref_type' => 'manual',
                'movement_date' => now()->toDateString(),
                'user_id' => auth()->id(),
                'notes' => 'Stok awal',
            ]);
        }

        AuditService::log('created', 'inventory_item', $item->id, null, $data, "Item baru: {$item->name}");

        return back()->with('success', "Item {$item->sku} ditambahkan.");
    }

    public function storeMovement(Request $request)
    {
        Gate::authorize('inventory.manage');

        $data = $request->validate([
            'item_id' => ['required', 'exists:inventory_items,id'],
            'type' => ['required', 'in:masuk,keluar,transfer,penyesuaian'],
            'qty' => ['required', 'numeric', 'min:0.01'],
            'from_location' => ['nullable', 'string', 'max:80'],
            'to_location' => ['nullable', 'string', 'max:80'],
            'from_vessel_id' => ['nullable', 'exists:vessels,id'],
            'to_vessel_id' => ['nullable', 'exists:vessels,id'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        DB::transaction(function () use ($data) {
            $fromLoc = $this->resolveLocation($data['from_location'] ?? null, isset($data['from_vessel_id']) ? (int) $data['from_vessel_id'] : null);
            $toLoc = $this->resolveLocation($data['to_location'] ?? null, isset($data['to_vessel_id']) ? (int) $data['to_vessel_id'] : null);

            if ($data['type'] === 'keluar' || $data['type'] === 'transfer') {
                abort_unless($fromLoc, 422, 'Lokasi asal wajib.');
                $balance = InventoryBalance::where('item_id', $data['item_id'])
                    ->where('location_type', $fromLoc['location_type'])
                    ->when($fromLoc['vessel_id'], fn ($q) => $q->where('vessel_id', $fromLoc['vessel_id']))
                    ->when(! $fromLoc['vessel_id'], fn ($q) => $q->whereNull('vessel_id'))
                    ->lockForUpdate()
                    ->first();
                abort_unless($balance && (float) $balance->qty >= (float) $data['qty'], 422, 'Stok tidak mencukupi.');
                $balance->decrement('qty', $data['qty']);
            }

            if ($data['type'] === 'masuk' || $data['type'] === 'transfer') {
                abort_unless($toLoc, 422, 'Lokasi tujuan wajib.');
                $balance = InventoryBalance::where('item_id', $data['item_id'])
                    ->where('location_type', $toLoc['location_type'])
                    ->when($toLoc['vessel_id'], fn ($q) => $q->where('vessel_id', $toLoc['vessel_id']))
                    ->when(! $toLoc['vessel_id'], fn ($q) => $q->whereNull('vessel_id'))
                    ->first();
                if (! $balance) {
                    $balance = InventoryBalance::create([
                        'item_id' => $data['item_id'],
                        'location_type' => $toLoc['location_type'],
                        'vessel_id' => $toLoc['vessel_id'],
                        'qty' => 0,
                    ]);
                }
                $balance->increment('qty', $data['qty']);
            }

            InventoryMovement::create([
                'item_id' => $data['item_id'],
                'type' => $data['type'],
                'qty' => $data['qty'],
                'from_location' => $fromLoc ? ($fromLoc['location_type'] === 'kantor' ? 'kantor' : 'kapal:'.$fromLoc['vessel_id']) : null,
                'to_location' => $toLoc ? ($toLoc['location_type'] === 'kantor' ? 'kantor' : 'kapal:'.$toLoc['vessel_id']) : null,
                'ref_type' => 'manual',
                'movement_date' => now()->toDateString(),
                'user_id' => auth()->id(),
                'notes' => $data['notes'] ?? null,
            ]);
        });

        return back()->with('success', 'Mutasi stok tercatat.');
    }

    private function resolveLocation(?string $loc, ?int $vesselId): ?array
    {
        if ($loc === 'kantor') {
            return ['location_type' => 'kantor', 'vessel_id' => null];
        }
        if ($loc === 'kapal' && $vesselId) {
            return ['location_type' => 'vessel', 'vessel_id' => $vesselId];
        }

        return null;
    }

    private function balanceWhere(array $loc): array
    {
        return [
            'location_type' => $loc['location_type'],
            'vessel_id' => $loc['vessel_id'],
        ];
    }

    // ===== CRUD tambahan (Fase A) =====

    public function updateItem(Request $request, InventoryItem $item)
    {
        Gate::authorize('inventory.manage');

        $data = $request->validate([
            'sku' => ['required', 'string', 'max:40', Rule::unique('inventory_items', 'sku')->ignore($item->id)],
            'name' => ['required', 'string', 'max:120'],
            'category' => ['required', 'in:sparepart,habis_pakai,konsumsi,ppe'],
            'unit' => ['required', 'string', 'max:20'],
            'unit_price' => ['nullable', 'numeric', 'min:0'],
            'is_consumable' => ['nullable', 'boolean'],
            'is_perishable' => ['nullable', 'boolean'],
            'min_stock' => ['nullable', 'numeric', 'min:0'],
        ]);

        $before = $item->only(['sku', 'name', 'category', 'unit', 'unit_price', 'min_stock']);
        $item->update($data);

        AuditService::log('updated', 'inventory_item', $item->id, $before, $data, "Item diperbarui: {$item->sku}");

        return back()->with('success', "Item {$item->sku} diperbarui.");
    }

    public function deleteItem(InventoryItem $item)
    {
        Gate::authorize('inventory.manage');

        $hasStock = InventoryBalance::where('item_id', $item->id)->sum('qty');
        if ($hasStock > 0) {
            return back()->with('error', 'Item masih memiliki stok ('.number_format($hasStock, 0).' unit). Kosongkan stok via mutasi sebelum menghapus.');
        }

        AuditService::log('deleted', 'inventory_item', $item->id, $item->toArray(), null, "Item dihapus (soft): {$item->sku}");
        $item->delete();

        return back()->with('success', "Item {$item->sku} dihapus.");
    }

    /** Edit manual movement: efek lama dibalik, efek baru diterapkan. */
    public function updateMovement(Request $request, InventoryMovement $movement)
    {
        Gate::authorize('inventory.manage');

        abort_unless($movement->ref_type === 'manual', 403, 'Mutasi referensi sistem tidak dapat diedit.');

        $data = $request->validate([
            'type' => ['required', 'in:masuk,keluar,transfer,penyesuaian'],
            'qty' => ['required', 'numeric', 'min:0.01'],
            'from_location' => ['nullable', 'string', 'max:80'],
            'to_location' => ['nullable', 'string', 'max:80'],
            'from_vessel_id' => ['nullable', 'integer'],
            'to_vessel_id' => ['nullable', 'integer'],
            'notes' => ['nullable', 'string', 'max:500'],
            'movement_date' => ['required', 'date'],
        ]);

        $fromLoc = $this->resolveLocation($data['from_location'] ?? null, isset($data['from_vessel_id']) ? (int) $data['from_vessel_id'] : null);
        $toLoc = $this->resolveLocation($data['to_location'] ?? null, isset($data['to_vessel_id']) ? (int) $data['to_vessel_id'] : null);

        DB::transaction(function () use ($movement, $data, $fromLoc, $toLoc) {
            // 1. Balikkan efek lama
            $this->reverseMovementEffect($movement);

            // 2. Validasi stok utk efek baru
            if (in_array($data['type'], ['keluar', 'transfer'], true)) {
                abort_unless($fromLoc, 422, 'Lokasi asal wajib.');
                $bal = $this->findBalance($movement->item_id, $fromLoc);
                abort_unless($bal && (float) $bal->qty >= (float) $data['qty'], 422, 'Stok tidak mencukupi untuk nilai baru.');
            }
            if (in_array($data['type'], ['masuk', 'transfer'], true)) {
                abort_unless($toLoc, 422, 'Lokasi tujuan wajib.');
            }

            // 3. Simpan nilai baru + terapkan efek
            $movement->update([
                'type' => $data['type'],
                'qty' => $data['qty'],
                'from_location' => $fromLoc ? ($fromLoc['location_type'] === 'kantor' ? 'kantor' : 'kapal:'.$fromLoc['vessel_id']) : null,
                'to_location' => $toLoc ? ($toLoc['location_type'] === 'kantor' ? 'kantor' : 'kapal:'.$toLoc['vessel_id']) : null,
                'notes' => $data['notes'] ?? null,
                'movement_date' => $data['movement_date'],
            ]);
            $this->applyMovementEffect($movement, $fromLoc, $toLoc);
        });

        AuditService::log('movement_updated', 'inventory_item', $movement->item_id, null, $data, 'Mutasi stok diedit (efek disesuaikan)');

        return back()->with('success', 'Mutasi stok diperbarui & saldo disesuaikan.');
    }

    public function deleteMovement(InventoryMovement $movement)
    {
        Gate::authorize('inventory.manage');

        abort_unless($movement->ref_type === 'manual', 403, 'Mutasi referensi sistem tidak dapat dihapus (jejak transaksi).');

        DB::transaction(function () use ($movement) {
            $this->reverseMovementEffect($movement);
            $movement->delete();
        });

        AuditService::log('movement_deleted', 'inventory_item', $movement->item_id, null, null, 'Mutasi manual dihapus (saldo dibalikkan)');

        return back()->with('success', 'Mutasi dihapus & saldo dibalikkan.');
    }

    public function storeBatch(Request $request)
    {
        Gate::authorize('inventory.manage');

        $data = $request->validate([
            'item_id' => ['required', 'exists:inventory_items,id'],
            'location_type' => ['required', 'in:kantor,vessel'],
            'vessel_id' => ['nullable', 'exists:vessels,id'],
            'batch_no' => ['required', 'string', 'max:60'],
            'qty' => ['required', 'numeric', 'min:0.01'],
            'expires_at' => ['nullable', 'date'],
        ]);

        if ($data['location_type'] === 'vessel' && empty($data['vessel_id'])) {
            return back()->withErrors(['vessel_id' => 'Kapal wajib dipilih untuk batch di kapal.']);
        }

        InventoryBatch::create([...$data, 'vessel_id' => $data['vessel_id'] ?? null]);

        return back()->with('success', 'Batch stok tersimpan.');
    }

    public function updateBatch(Request $request, InventoryBatch $batch)
    {
        Gate::authorize('inventory.manage');

        $data = $request->validate([
            'batch_no' => ['required', 'string', 'max:60'],
            'qty' => ['required', 'numeric', 'min:0'],
            'expires_at' => ['nullable', 'date'],
        ]);

        $before = $batch->only(['batch_no', 'qty', 'expires_at']);
        $batch->update($data);

        AuditService::log('updated', 'inventory_batch', $batch->id, $before, $data, 'Batch stok diperbarui');

        return back()->with('success', 'Batch diperbarui.');
    }

    public function deleteBatch(InventoryBatch $batch)
    {
        Gate::authorize('inventory.manage');

        AuditService::log('deleted', 'inventory_batch', $batch->id, $batch->toArray(), null, 'Batch dihapus');
        $batch->delete();

        return back()->with('success', 'Batch dihapus.');
    }

    private function findBalance(int $itemId, array $loc): ?InventoryBalance
    {
        return InventoryBalance::where('item_id', $itemId)
            ->where('location_type', $loc['location_type'])
            ->when($loc['vessel_id'], fn ($q) => $q->where('vessel_id', $loc['vessel_id']))
            ->when(! $loc['vessel_id'], fn ($q) => $q->whereNull('vessel_id'))
            ->lockForUpdate()
            ->first();
    }

    /** Balikkan efek sebuah mutasi terhadap saldo. */
    private function reverseMovementEffect(InventoryMovement $m): void
    {
        $from = $this->parseLocation($m->from_location);
        $to = $this->parseLocation($m->to_location);
        if ($from) {
            $this->adjustBalance($m->item_id, $from, $m->qty);   // tambah kembali ke asal
        }
        if ($to) {
            $this->adjustBalance($m->item_id, $to, -$m->qty);    // kurangi dari tujuan
        }
    }

    /** Terapkan efek sebuah mutasi terhadap saldo. */
    private function applyMovementEffect(InventoryMovement $m, ?array $fromLoc, ?array $toLoc): void
    {
        if ($fromLoc) {
            $this->adjustBalance($m->item_id, $fromLoc, -$m->qty);
        }
        if ($toLoc) {
            $this->adjustBalance($m->item_id, $toLoc, $m->qty);
        }
    }

    private function parseLocation(?string $raw): ?array
    {
        if (! $raw) {
            return null;
        }
        if ($raw === 'kantor') {
            return ['location_type' => 'kantor', 'vessel_id' => null];
        }
        if (str_starts_with($raw, 'kapal:')) {
            return ['location_type' => 'vessel', 'vessel_id' => (int) substr($raw, 6)];
        }
        if ($raw === 'kapal') {
            return null;
        }
        // Lokasi lama ("kantor"/teks bebas) → anggap kantor
        return ['location_type' => 'kantor', 'vessel_id' => null];
    }

    private function adjustBalance(int $itemId, array $loc, float $delta): void
    {
        $balance = InventoryBalance::where('item_id', $itemId)
            ->where('location_type', $loc['location_type'])
            ->when($loc['vessel_id'], fn ($q) => $q->where('vessel_id', $loc['vessel_id']))
            ->when(! $loc['vessel_id'], fn ($q) => $q->whereNull('vessel_id'))
            ->first();

        if (! $balance) {
            $balance = InventoryBalance::create([
                'item_id' => $itemId,
                'location_type' => $loc['location_type'],
                'vessel_id' => $loc['vessel_id'],
                'qty' => 0,
            ]);
        }

        $newQty = (float) $balance->qty + $delta;
        if ($newQty < -0.0001) {
            abort(422, 'Saldo menjadi negatif - periksa mutasi stok.');
        }
        $balance->update(['qty' => max(0, $newQty)]);
    }

    // ===== BBM POS =====

    public function saveBbmProduct(Request $request, ?BbmProduct $product = null)
    {
        Gate::authorize('inventory.manage');

        $data = $request->validate([
            'code' => ['required', 'string', 'max:30', Rule::unique('bbm_products', 'code')->ignore($product?->id)],
            'name' => ['required', 'string', 'max:120'],
            'unit' => ['nullable', 'string', 'max:12'],
            'price_per_liter' => ['required', 'numeric', 'min:0'],
            'cost_per_liter' => ['nullable', 'numeric', 'min:0'],
            'stock_liters' => ['nullable', 'numeric', 'min:0'],
            'min_stock' => ['nullable', 'numeric', 'min:0'],
            'is_active' => ['nullable', 'boolean'],
        ]);
        $data['unit'] = $data['unit'] ?? 'Liter';
        $data['cost_per_liter'] = $data['cost_per_liter'] ?? ($product?->cost_per_liter ?? 0);
        $data['stock_liters'] = array_key_exists('stock_liters', $data) && $product === null
            ? (float) ($data['stock_liters'] ?? 0)
            : ($product?->stock_liters ?? 0);
        $data['is_active'] = $request->boolean('is_active', true);

        if ($product) {
            $before = $product->toArray();
            unset($data['stock_liters']);
            $product->update($data);
            AuditService::log('updated', 'bbm_product', $product->id, $before, $data, "Produk BBM diperbarui: {$product->name}");
        } else {
            $product = BbmProduct::create($data);
            AuditService::log('created', 'bbm_product', $product->id, null, $data, "Produk BBM baru: {$product->name}");
        }

        return back()->with('success', "Produk BBM {$product->name} tersimpan.");
    }

    public function storeBbmTransaction(Request $request)
    {
        Gate::authorize('inventory.manage');

        $data = $request->validate([
            'bbm_product_id' => ['required', 'exists:bbm_products,id'],
            'type' => ['required', 'in:purchase,sale'],
            'date' => ['required', 'date'],
            'qty_liters' => ['required', 'numeric', 'min:0.01'],
            'price_per_liter' => ['nullable', 'numeric', 'min:0'],
            'party_name' => ['nullable', 'string', 'max:160'],
            'payment_method' => ['nullable', 'string', 'max:30'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $transaction = DB::transaction(function () use ($data) {
            $product = BbmProduct::lockForUpdate()->findOrFail($data['bbm_product_id']);
            $qty = (float) $data['qty_liters'];
            $price = isset($data['price_per_liter']) && $data['price_per_liter'] !== null && $data['price_per_liter'] !== ''
                ? (float) $data['price_per_liter']
                : ($data['type'] === 'sale' ? (float) $product->price_per_liter : (float) $product->cost_per_liter);

            if ($data['type'] === 'sale' && (float) $product->stock_liters < $qty) {
                abort(422, 'Stok BBM tidak mencukupi. Sisa stok: '.number_format((float) $product->stock_liters, 2, ',', '.').' liter.');
            }

            if ($data['type'] === 'purchase') {
                $product->increment('stock_liters', $qty);
                $product->update(['cost_per_liter' => $price]);
            } else {
                $product->decrement('stock_liters', $qty);
            }

            $tx = BbmTransaction::create([
                'bbm_product_id' => $product->id,
                'type' => $data['type'],
                'date' => $data['date'],
                'qty_liters' => $qty,
                'price_per_liter' => $price,
                'total' => round($qty * $price, 2),
                'party_name' => $data['party_name'] ?? null,
                'payment_method' => $data['payment_method'] ?? null,
                'notes' => $data['notes'] ?? null,
                'user_id' => auth()->id(),
            ]);
            AuditService::log($data['type'] === 'sale' ? 'sold' : 'purchased', 'bbm_transaction', $tx->id, null, $tx->toArray(), ($data['type'] === 'sale' ? 'Penjualan' : 'Pembelian')." BBM {$product->name} {$qty} L");

            return $tx;
        });

        return back()->with('success', ($data['type'] === 'sale' ? 'Penjualan' : 'Pembelian').' BBM tercatat: Rp '.number_format((float) $transaction->total, 0, ',', '.').'.');
    }

    public function deleteBbmTransaction(BbmTransaction $transaction)
    {
        Gate::authorize('inventory.manage');
        try {
            DB::transaction(function () use ($transaction) {
                $product = BbmProduct::lockForUpdate()->findOrFail($transaction->bbm_product_id);
                if ($transaction->type === 'sale') {
                    $product->increment('stock_liters', (float) $transaction->qty_liters);
                } else {
                    if ((float) $product->stock_liters < (float) $transaction->qty_liters) {
                        throw new \RuntimeException('Stok tidak cukup untuk membatalkan pembelian ini (sebagian sudah terjual).');
                    }
                    $product->decrement('stock_liters', (float) $transaction->qty_liters);
                }
                AuditService::log('deleted', 'bbm_transaction', $transaction->id, $transaction->toArray(), null, 'Transaksi BBM dibatalkan: '.($transaction->type === 'sale' ? 'Penjualan' : 'Pembelian').' '.$transaction->qty_liters.' L');
                $transaction->delete();
            });
        } catch (\RuntimeException $e) {
            return back()->with('error', $e->getMessage());
        }

        return back()->with('success', 'Transaksi BBM dibatalkan & stok disesuaikan.');
    }

    public function exportBbm(Request $request)
    {
        Gate::authorize('menu.inventory');
        $from = $request->string('from')->toString();
        $to = $request->string('to')->toString();
        $type = $request->string('type')->toString();
        $productId = $request->string('product_id')->toString();
        $transactions = BbmTransaction::with(['product', 'user'])
            ->when($from, fn ($q) => $q->whereDate('date', '>=', $from))
            ->when($to, fn ($q) => $q->whereDate('date', '<=', $to))
            ->when(in_array($type, ['sale', 'purchase'], true), fn ($q) => $q->where('type', $type))
            ->when($productId, fn ($q) => $q->where('bbm_product_id', (int) $productId))
            ->orderByDesc('date')->orderByDesc('id')->limit(5000)->get();
        $filename = 'Laporan_BBM_'.($from ?: 'awal').'_'.($to ?: now()->format('Y-m-d')).'.csv';

        return response()->streamDownload(function () use ($transactions) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Tanggal', 'Tipe', 'Produk', 'Qty (Liter)', 'Harga/Liter', 'Total', 'Pihak', 'Pembayaran', 'Catatan', 'Petugas']);
            $salesTotal = 0.0;
            $salesLiters = 0.0;
            $purchaseTotal = 0.0;
            $purchaseLiters = 0.0;
            foreach ($transactions as $t) {
                if ($t->type === 'sale') {
                    $salesTotal += (float) $t->total;
                    $salesLiters += (float) $t->qty_liters;
                } else {
                    $purchaseTotal += (float) $t->total;
                    $purchaseLiters += (float) $t->qty_liters;
                }
                fputcsv($out, [
                    $t->date?->toDateString(),
                    $t->type === 'sale' ? 'Penjualan' : 'Pembelian',
                    $t->product?->name,
                    (float) $t->qty_liters,
                    (float) $t->price_per_liter,
                    (float) $t->total,
                    $t->party_name,
                    $t->payment_method,
                    $t->notes,
                    $t->user?->name,
                ]);
            }
            fputcsv($out, []);
            fputcsv($out, ['TOTAL', 'Penjualan', '', $salesLiters, '', $salesTotal, '', '', '', '']);
            fputcsv($out, ['TOTAL', 'Pembelian', '', $purchaseLiters, '', $purchaseTotal, '', '', '', '']);
            fputcsv($out, ['SELISIH', '', '', $salesLiters - $purchaseLiters, '', $salesTotal - $purchaseTotal, '', '', '', '']);
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
