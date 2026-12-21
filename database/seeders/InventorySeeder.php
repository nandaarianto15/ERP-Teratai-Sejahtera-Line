<?php

namespace Database\Seeders;

use App\Models\InventoryBalance;
use App\Models\InventoryBatch;
use App\Models\InventoryItem;
use Database\Seeders\Concerns\SeedsTerataiData;
use Illuminate\Database\Seeder;

class InventorySeeder extends Seeder
{
    use SeedsTerataiData;

    public function run(): void
    {
        $tug = $this->tug();
        $barge = $this->barge();

        $items = [
            ['SP-OLI-20L', 'Oli Mesin Utama 20L', 'habis_pakai', 'pail', 480000, true, true, 4],
            ['SP-OLI-HYD', 'Oli Hidraulik 20L', 'habis_pakai', 'pail', 520000, true, true, 3],
            ['SP-FILTER-O', 'Filter Oli Mesin', 'sparepart', 'pcs', 350000, false, false, 6],
            ['SP-FILTER-A', 'Filter Udara', 'sparepart', 'pcs', 275000, false, false, 6],
            ['SP-BAKAR-40', 'Bakar Lampu Halogen 40W', 'sparepart', 'pcs', 45000, true, false, 20],
            ['SP-KAWAT-L', 'Kawat Las 2kg', 'sparepart', 'batang', 85000, true, false, 10],
            ['SP-ROPE-22', 'Tali Tambang PP 22mm (20m)', 'sparepart', 'roll', 650000, false, false, 4],
            ['SP-LIFE-JKT', 'Life Jacket Dewasa', 'ppe', 'pcs', 385000, false, false, 24],
            ['SP-APAR-9KG', 'APAR Dry Chemical 9kg', 'ppe', 'pcs', 620000, false, true, 10],
            ['SP-MASKER-R', 'Masker Respirator', 'habis_pakai', 'pcs', 18000, true, true, 50],
            ['SP-GLOVE', 'Sarung Tangan Kerja', 'ppe', 'pasang', 25000, true, false, 30],
            ['SP-BISCUIT', 'Biskuit ABK (karton)', 'konsumsi', 'karton', 95000, true, true, 8],
            ['SP-AIR-MIN', 'Air Mineral Galon 19L', 'konsumsi', 'galon', 21000, true, false, 15],
            ['SP-RAGUM', 'Ragum Kecil', 'sparepart', 'pcs', 875000, false, false, 2],
            ['SP-SEAL-KIT', 'Seal Kit Pompa', 'sparepart', 'set', 1450000, false, false, 3],
            ['SP-COUPON', 'Coupon Valve 1"', 'sparepart', 'pcs', 210000, false, false, 5],
            ['SP-GREASE', 'Grease Teflon (tub)', 'habis_pakai', 'tub', 125000, true, true, 5],
            ['SP-BATTERY', 'Aki Kering 12V', 'sparepart', 'pcs', 1250000, false, true, 4],
        ];

        $itemsBySku = [];
        foreach ($items as [$sku, $name, $category, $unit, $price, $consumable, $perishable, $min]) {
            $item = InventoryItem::updateOrCreate(['sku' => $sku], [
                'name' => $name,
                'category' => $category,
                'unit' => $unit,
                'unit_price' => $price,
                'is_consumable' => $consumable,
                'is_perishable' => $perishable,
                'min_stock' => $min,
            ]);
            $itemsBySku[$sku] = $item;

            if (! InventoryBalance::where('item_id', $item->id)->exists()) {
                $qty = $min * 4;
                InventoryBalance::create([
                    'item_id' => $item->id,
                    'location_type' => 'kantor',
                    'vessel_id' => null,
                    'qty' => $qty,
                ]);
                if ($perishable) {
                    InventoryBatch::updateOrCreate(
                        ['item_id' => $item->id, 'batch_no' => 'TSL-'.substr($sku, -4).'-01'],
                        [
                            'location_type' => 'kantor',
                            'vessel_id' => null,
                            'qty' => (int) ceil($qty / 2),
                            'expires_at' => now()->addDays($sku === 'SP-GREASE' ? 25 : 180)->toDateString(),
                        ]
                    );
                }
            }
        }

        $vesselStock = [
            [$tug, ['SP-OLI-20L' => 6, 'SP-FILTER-O' => 8, 'SP-FILTER-A' => 6, 'SP-ROPE-22' => 3, 'SP-LIFE-JKT' => 18, 'SP-APAR-9KG' => 6]],
            [$barge, ['SP-ROPE-22' => 4, 'SP-LIFE-JKT' => 8, 'SP-APAR-9KG' => 4]],
        ];
        foreach ($vesselStock as [$vessel, $map]) {
            foreach ($map as $sku => $qty) {
                InventoryBalance::updateOrCreate(
                    ['item_id' => $itemsBySku[$sku]->id, 'location_type' => 'vessel', 'vessel_id' => $vessel->id],
                    ['qty' => $qty]
                );
            }
        }
    }
}
