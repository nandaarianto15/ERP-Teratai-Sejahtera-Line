<?php

namespace Database\Seeders;

use App\Models\BbmProduct;
use App\Models\BbmTransaction;
use Database\Seeders\Concerns\SeedsTerataiData;
use Illuminate\Database\Seeder;

class BbmSeeder extends Seeder
{
    use SeedsTerataiData;

    public function run(): void
    {
        $ops = $this->user('kepala_operasional');

        $products = [
            'SOLAR' => [
                'name' => 'Solar Marine (HSD)',
                'unit' => 'Liter',
                'price_per_liter' => 13500,
                'cost_per_liter' => 12500,
                'stock_liters' => 5000,
                'min_stock' => 1000,
                'is_active' => true,
            ],
            'MDO' => [
                'name' => 'Marine Diesel Oil (MDO)',
                'unit' => 'Liter',
                'price_per_liter' => 14800,
                'cost_per_liter' => 13800,
                'stock_liters' => 2000,
                'min_stock' => 500,
                'is_active' => true,
            ],
        ];

        foreach ($products as $code => $attrs) {
            $product = BbmProduct::firstOrCreate(['code' => $code], $attrs);
            // Stok & transaksi hanya diisi sekali agar seeder idempoten.
            if (BbmTransaction::where('bbm_product_id', $product->id)->exists()) {
                continue;
            }

            $history = $code === 'SOLAR'
                ? [
                    ['purchase', 40, 3000, 12500, 'PT Borneo Fuel Energy', 'transfer', 'Pembelian stok BBM (DEMO DATA)'],
                    ['sale', 25, 400, null, 'TB Syukur 01 - Trip Samarinda/Bontang', 'internal', 'Penjualan BBM ke kapal (DEMO DATA)'],
                    ['sale', 12, 250, null, 'TB Syukur 01 - Trip Samarinda/Taboneo', 'internal', 'Penjualan BBM ke kapal (DEMO DATA)'],
                    ['purchase', 10, 2000, 12600, 'PT Borneo Fuel Energy', 'transfer', 'Pembelian stok BBM (DEMO DATA)'],
                ]
                : [
                    ['purchase', 35, 1000, 13800, 'PT Borneo Fuel Energy', 'transfer', 'Pembelian stok BBM (DEMO DATA)'],
                    ['sale', 20, 150, null, 'TB Syukur 01 - Genset & mesin bantu', 'internal', 'Penjualan BBM ke kapal (DEMO DATA)'],
                ];

            $stock = (float) $product->stock_liters;
            foreach ($history as [$type, $daysAgo, $qty, $price, $party, $method, $note]) {
                $unitPrice = $price ?? (float) $product->price_per_liter;
                BbmTransaction::create([
                    'bbm_product_id' => $product->id,
                    'type' => $type,
                    'date' => now()->subDays($daysAgo)->toDateString(),
                    'qty_liters' => $qty,
                    'price_per_liter' => $unitPrice,
                    'total' => round($qty * $unitPrice, 2),
                    'party_name' => $party,
                    'payment_method' => $method,
                    'payment_status' => $type === 'sale' ? 'belum_ditagihkan' : 'lunas',
                    'paid_at' => $type === 'purchase' ? now()->subDays($daysAgo)->toDateString() : null,
                    'notes' => $note,
                    'user_id' => $ops->id,
                    'created_at' => now()->subDays($daysAgo),
                    'updated_at' => now()->subDays($daysAgo),
                ]);
                $stock += $type === 'purchase' ? $qty : -$qty;
            }

            $product->update(['stock_liters' => $stock]);
        }
    }
}
