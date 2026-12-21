<?php

namespace App\Http\Controllers;

use App\Models\BbmProduct;
use App\Models\BbmTransaction;
use App\Services\AuditService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class BbmController extends Controller
{
    public function index(Request $request): Response
    {
        Gate::authorize('menu.bbm');
        Gate::authorize('bbm.view');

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

        return Inertia::render('Bbm/Index', [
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
            'canManage' => auth()->user()?->can('bbm.manage') ?? false,
        ]);
    }

    public function saveBbmProduct(Request $request, ?BbmProduct $product = null)
    {
        Gate::authorize('bbm.manage');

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
        Gate::authorize('bbm.manage');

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
                throw ValidationException::withMessages([
                    'qty_liters' => 'Stok '.$product->name.' tidak mencukupi. Tersedia '
                        .number_format((float) $product->stock_liters, 2, ',', '.').' liter, diminta '
                        .number_format($qty, 2, ',', '.').' liter.',
                ]);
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
        Gate::authorize('bbm.manage');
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
        Gate::authorize('menu.bbm');
        Gate::authorize('bbm.view');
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
