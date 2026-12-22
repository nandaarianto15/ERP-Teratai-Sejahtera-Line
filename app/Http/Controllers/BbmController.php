<?php

namespace App\Http\Controllers;

use App\Models\BbmProduct;
use App\Models\BbmTransaction;
use App\Models\CashAccount;
use App\Models\CashTransaction;
use App\Models\Customer;
use App\Models\Invoice;
use App\Models\InvoiceItem;
use App\Models\Payment;
use App\Services\AuditService;
use App\Services\JournalService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class BbmController extends Controller
{
    public const PAYMENT_STATUS_LABELS = [
        'belum_ditagihkan' => 'Belum Ditagihkan',
        'menunggu_pembayaran' => 'Menunggu Pembayaran',
        'sebagian_dibayar' => 'Dibayar Sebagian',
        'lunas' => 'Lunas',
        'jatuh_tempo' => 'Jatuh Tempo',
    ];

    public function index(Request $request): Response
    {
        Gate::authorize('menu.bbm');
        Gate::authorize('bbm.view');

        $this->syncOverdueStatuses();
        $bbmProducts = BbmProduct::orderBy('name')->get();
        $bbmFilters = [
            'from' => $request->string('from')->toString(),
            'to' => $request->string('to')->toString(),
            'period' => $request->string('period')->toString(),
            'type' => $request->string('type')->toString(),
            'product_id' => $request->string('product_id')->toString(),
        ];
        if (in_array($bbmFilters['period'], ['hari_ini', 'sebulan', 'setahun'], true)) {
            $periodEnd = now()->toDateString();
            $bbmFilters['from'] = match ($bbmFilters['period']) {
                'hari_ini' => $periodEnd,
                'sebulan' => now()->subMonth()->toDateString(),
                'setahun' => now()->subYear()->toDateString(),
            };
            $bbmFilters['to'] = $periodEnd;
        } else {
            $bbmFilters['period'] = '';
        }
        $bbmQuery = BbmTransaction::with(['product', 'user', 'invoice'])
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
                    'payment_status' => $t->payment_status ?? ($t->type === 'purchase' ? 'lunas' : 'belum_ditagihkan'),
                    'payment_status_label' => self::PAYMENT_STATUS_LABELS[$t->payment_status ?? 'belum_ditagihkan'] ?? $t->payment_status,
                    'paid_at' => $t->paid_at?->toDateString(),
                    'invoice_id' => $t->invoice_id,
                    'invoice_number' => $t->invoice?->number,
                    'invoice_status' => $t->invoice?->status,
                    'invoice_due_date' => $t->invoice?->due_date?->toDateString(),
                    'invoice_total' => $t->invoice ? (float) $t->invoice->total : null,
                    'invoice_paid_amount' => $t->invoice ? (float) $t->invoice->paid_amount : null,
                    'invoice_remaining' => $t->invoice ? max(0, (float) $t->invoice->total - (float) $t->invoice->paid_amount) : null,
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
            'paymentStatuses' => collect(self::PAYMENT_STATUS_LABELS)
                ->map(fn ($label, $code) => ['code' => $code, 'label' => $label])->values(),
            'cashAccounts' => CashAccount::with('account')->orderBy('name')->get()
                ->map(fn (CashAccount $cash) => [
                    'id' => $cash->id,
                    'name' => $cash->name,
                    'type' => $cash->type,
                    'account_number' => $cash->account_number,
                    'account_code' => $cash->account?->code,
                ])->values(),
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
                'payment_status' => $data['type'] === 'sale' ? 'belum_ditagihkan' : 'lunas',
                'paid_at' => $data['type'] === 'purchase' ? $data['date'] : null,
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
        if ($transaction->invoice_id) {
            return back()->with('error', 'Transaksi BBM sudah memiliki invoice tertaut. Hapus/batalkan invoice terlebih dahulu di modul Keuangan.');
        }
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

    public function updatePaymentStatus(Request $request, BbmTransaction $transaction)
    {
        Gate::authorize('bbm.manage');

        if ($transaction->type !== 'sale') {
            return back()->withErrors(['payment_status' => 'Status pembayaran hanya berlaku untuk transaksi penjualan BBM.']);
        }

        $data = $request->validate([
            'payment_status' => ['required', 'in:belum_ditagihkan,menunggu_pembayaran,sebagian_dibayar,lunas,jatuh_tempo'],
            'amount' => ['nullable', 'numeric', 'min:0.01'],
            'cash_account_id' => ['nullable', 'exists:cash_accounts,id'],
            'method' => ['nullable', 'in:transfer,cash,giro'],
            'date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        DB::transaction(function () use ($data, $transaction) {
            $transaction = BbmTransaction::with('product')->lockForUpdate()->findOrFail($transaction->id);
            $target = $data['payment_status'];
            $date = $data['date'] ?? now()->toDateString();

            if ($target === 'belum_ditagihkan') {
                if ($transaction->invoice_id) {
                    throw ValidationException::withMessages(['payment_status' => 'Invoice sudah terbit untuk transaksi ini. Status tidak dapat dikembalikan ke Belum Ditagihkan.']);
                }
                $transaction->update(['payment_status' => 'belum_ditagihkan', 'paid_at' => null]);

                return;
            }

            $invoice = $transaction->invoice_id
                ? Invoice::withTrashed()->lockForUpdate()->find($transaction->invoice_id)
                : null;

            if (! $invoice) {
                $invoice = $this->createBbmInvoice($transaction, $date);
                $transaction->update(['invoice_id' => $invoice->id]);
            }

            if ($target === 'menunggu_pembayaran') {
                if ($invoice->status === 'paid') {
                    throw ValidationException::withMessages(['payment_status' => 'Invoice sudah lunas.']);
                }
                if ((float) $invoice->paid_amount > 0.01) {
                    throw ValidationException::withMessages(['payment_status' => 'Invoice sudah memiliki pembayaran; gunakan status Dibayar Sebagian atau Lunas.']);
                }
                $invoice->update(['status' => 'unpaid']);
                $transaction->update(['payment_status' => 'menunggu_pembayaran', 'paid_at' => null]);

                return;
            }

            if ($target === 'jatuh_tempo') {
                if ($invoice->status === 'paid') {
                    throw ValidationException::withMessages(['payment_status' => 'Invoice sudah lunas, tidak dapat ditandai jatuh tempo.']);
                }
                $transaction->update(['payment_status' => 'jatuh_tempo']);

                return;
            }

            // sebagian_dibayar / lunas -> catat pembayaran nyata pada invoice tertaut.
            if ($invoice->status === 'paid') {
                $transaction->update(['payment_status' => 'lunas', 'paid_at' => $invoice->paid_at?->toDateString() ?? $date]);

                return;
            }

            $remaining = round((float) $invoice->total - (float) $invoice->paid_amount, 2);
            if ($remaining <= 0.01) {
                $transaction->update(['payment_status' => 'lunas', 'paid_at' => $date]);

                return;
            }

            $amount = isset($data['amount']) ? round((float) $data['amount'], 2) : ($target === 'lunas' ? $remaining : 0.0);
            if ($target === 'sebagian_dibayar') {
                if ($amount <= 0) {
                    throw ValidationException::withMessages(['amount' => 'Nominal pembayaran wajib diisi untuk status Dibayar Sebagian.']);
                }
                if ($amount >= $remaining - 0.01) {
                    throw ValidationException::withMessages(['amount' => 'Nominal mencapai sisa tagihan. Gunakan status Lunas untuk pelunasan penuh.']);
                }
            }
            if ($amount <= 0) {
                throw ValidationException::withMessages(['amount' => 'Nominal pembayaran tidak valid.']);
            }
            if ($amount > $remaining + 0.01) {
                throw ValidationException::withMessages(['amount' => 'Nominal pembayaran melebihi sisa tagihan (Rp '.number_format($remaining, 0, ',', '.').').']);
            }
            if ($target === 'lunas' && $amount < $remaining - 0.01) {
                throw ValidationException::withMessages(['amount' => 'Nominal pelunasan harus sama dengan sisa tagihan (Rp '.number_format($remaining, 0, ',', '.').').']);
            }

            $cashAccountId = $data['cash_account_id'] ?? CashAccount::orderBy('id')->value('id');
            if (! $cashAccountId) {
                throw ValidationException::withMessages(['cash_account_id' => 'Rekening kas/bank belum tersedia.']);
            }
            $cash = CashAccount::with('account')->lockForUpdate()->findOrFail($cashAccountId);
            $method = $data['method'] ?? 'transfer';
            $reference = 'BBM-'.$transaction->id;

            $payment = Payment::create([
                'invoice_id' => $invoice->id,
                'date' => $date,
                'amount' => $amount,
                'method' => $method,
                'reference' => $reference,
                'cash_account_id' => $cash->id,
                'notes' => $data['notes'] ?? ('Pembayaran BBM transaksi #'.$transaction->id),
            ]);

            $paid = round((float) $invoice->paid_amount + $amount, 2);
            $isPaid = $paid >= (float) $invoice->total - 0.01;
            $invoice->update([
                'paid_amount' => $paid,
                'status' => $isPaid ? 'paid' : 'partial',
                ...($isPaid ? [
                    'paid_at' => $date,
                    'paid_method' => $method,
                    'paid_ref' => $reference,
                ] : []),
            ]);

            $cash->increment('balance', $amount);
            $cashTx = CashTransaction::create([
                'cash_account_id' => $cash->id,
                'direction' => 'in',
                'amount' => $amount,
                'gross_amount' => $amount,
                'fee_amount' => 0,
                'date' => $date,
                'category' => 'pendapatan',
                'reference' => $invoice->number,
                'notes' => 'Pembayaran invoice BBM '.$invoice->number.' (transaksi #'.$transaction->id.')',
                'created_by' => auth()->id(),
            ]);

            $entry = app(JournalService::class)->post(
                [
                    ['account' => $cash->account?->code ?? '1002', 'debit' => $amount],
                    ['account' => '1100', 'credit' => $amount],
                ],
                "Pembayaran invoice BBM {$invoice->number}",
                'payment',
                $invoice->id,
                $date,
            );
            $payment->update(['journal_entry_id' => $entry->id]);
            $cashTx->update(['journal_entry_id' => $entry->id]);

            $transaction->update([
                'payment_status' => $isPaid ? 'lunas' : 'sebagian_dibayar',
                'paid_at' => $isPaid ? $date : null,
            ]);
        });

        $label = self::PAYMENT_STATUS_LABELS[$transaction->fresh()->payment_status] ?? $transaction->fresh()->payment_status;

        return back()->with('success', "Status BBM diperbarui: {$label}.");
    }

    private function createBbmInvoice(BbmTransaction $transaction, string $fallbackDate): Invoice
    {
        $name = trim((string) ($transaction->party_name ?: 'Pelanggan BBM Umum'));
        $customer = Customer::whereRaw('LOWER(name) = ?', [mb_strtolower($name)])->first();
        if (! $customer) {
            $customer = Customer::create([
                'name' => $name,
                'notes' => 'Customer otomatis dari transaksi BBM #'.$transaction->id,
            ]);
        }

        $issueDate = $transaction->date?->toDateString() ?? $fallbackDate;
        $dueDate = \Carbon\Carbon::parse($issueDate)->addDays(14)->toDateString();
        $number = $this->nextBbmInvoiceNumber();
        $total = (float) $transaction->total;
        $productName = $transaction->product?->name ?? 'BBM';
        $desc = 'Penjualan '.$productName.' '.number_format((float) $transaction->qty_liters, 2, ',', '.').' L @ Rp '.number_format((float) $transaction->price_per_liter, 0, ',', '.');

        $invoice = Invoice::create([
            'number' => $number,
            'customer_id' => $customer->id,
            'issue_date' => $issueDate,
            'due_date' => $dueDate,
            'status' => 'unpaid',
            'subtotal' => $total,
            'jasa_total' => $total,
            'material_total' => 0,
            'dpp' => $total,
            'ppn_rate' => 0,
            'ppn_amount' => 0,
            'pph_rate' => 0,
            'pph23_amount' => 0,
            'total' => $total,
            'paid_amount' => 0,
            'invoice_kind' => 'umum',
            'notes' => 'Invoice otomatis dari penjualan BBM #'.$transaction->id.' ('.$productName.')',
            'created_by' => auth()->id(),
        ]);

        InvoiceItem::create([
            'invoice_id' => $invoice->id,
            'description' => $desc,
            'qty' => 1,
            'price' => $total,
            'amount' => $total,
            'kind' => 'jasa',
        ]);

        app(JournalService::class)->post(
            [
                ['account' => '1100', 'debit' => $total],
                ['account' => '4300', 'credit' => $total],
            ],
            "Invoice BBM {$number}",
            'invoice',
            $invoice->id,
            $issueDate,
        );

        AuditService::log('created', 'invoice', $invoice->id, null, ['bbm_transaction_id' => $transaction->id], "Invoice BBM {$number} terbit dari transaksi #{$transaction->id}");

        return $invoice;
    }

    private function nextBbmInvoiceNumber(): string
    {
        $prefix = 'INV-BBM-'.now()->format('Ymd').'-';
        $last = Invoice::withTrashed()
            ->where('number', 'like', $prefix.'%')
            ->pluck('number')
            ->map(fn ($n) => (int) substr((string) $n, strlen($prefix)))
            ->max() ?? 0;

        return $prefix.str_pad((string) ($last + 1), 4, '0', STR_PAD_LEFT);
    }

    private function syncOverdueStatuses(): void
    {
        BbmTransaction::where('type', 'sale')
            ->whereNotNull('invoice_id')
            ->whereIn('payment_status', ['menunggu_pembayaran', 'sebagian_dibayar'])
            ->whereHas('invoice', function ($query) {
                $query->where('status', '!=', 'paid')
                    ->whereNotNull('due_date')
                    ->whereDate('due_date', '<', now()->toDateString());
            })
            ->update(['payment_status' => 'jatuh_tempo']);
    }

    public function exportBbm(Request $request)
    {
        Gate::authorize('menu.bbm');
        Gate::authorize('bbm.view');
        $from = $request->string('from')->toString();
        $to = $request->string('to')->toString();
        $period = $request->string('period')->toString();
        if (in_array($period, ['hari_ini', 'sebulan', 'setahun'], true)) {
            $to = now()->toDateString();
            $from = match ($period) {
                'hari_ini' => $to,
                'sebulan' => now()->subMonth()->toDateString(),
                'setahun' => now()->subYear()->toDateString(),
            };
        }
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
