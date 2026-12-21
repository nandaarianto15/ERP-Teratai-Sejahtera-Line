<?php

namespace Database\Seeders;

use App\Models\FuelLog;
use App\Models\InventoryBalance;
use App\Models\InventoryItem;
use App\Models\InventoryMovement;
use App\Models\PoItem;
use App\Models\PurchaseOrder;
use App\Models\Service;
use App\Models\ServiceItem;
use App\Models\Supplier;
use App\Models\VesselCondition;
use App\Models\VesselPosition;
use App\Models\Voyage;
use App\Services\FuelAnalysisService;
use Database\Seeders\Concerns\SeedsTerataiData;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Auth;

class OperationalSeeder extends Seeder
{
    use SeedsTerataiData;

    public function run(): void
    {
        $ops = $this->user('kepala_operasional');
        Auth::login($ops);
        $tug = $this->tug();
        $barge = $this->barge();

        $this->seedPositions($tug, $barge);
        $this->seedConditions($ops->id, $tug, $barge);
        $this->seedServices($tug, $barge);
        $this->seedFuelLogs($ops->id, $tug);
        $this->seedServiceItemsAndTransfers($ops->id, $tug);
        $this->seedPurchaseOrders($tug);

        Auth::logout();
    }

    private function seedPositions($tug, $barge): void
    {
        if (VesselPosition::count() > 0) {
            return;
        }
        $base = [
            [$tug, -0.5020000, 117.1530000, 4.5],
            [$barge, -0.4980000, 117.1610000, 0.0],
        ];
        foreach ($base as [$vessel, $lat, $lng, $speed]) {
            foreach (range(1, 8) as $k) {
                VesselPosition::create([
                    'vessel_id' => $vessel->id,
                    'lat' => $lat + ($k * 0.004),
                    'lng' => $lng + ($k * 0.006),
                    'speed_knots' => $speed > 0 ? max(0.5, $speed - $k * 0.3) : 0,
                    'heading' => 45,
                    'recorded_at' => now()->subHours($k * 3),
                    'source' => $speed > 0 ? 'AIS-sim' : 'GPS-manual',
                ]);
            }
            VesselPosition::create([
                'vessel_id' => $vessel->id,
                'lat' => $lat,
                'lng' => $lng,
                'speed_knots' => $speed,
                'heading' => 45,
                'recorded_at' => now()->subMinutes($vessel->id === $tug->id ? 12 : 25),
                'source' => $speed > 0 ? 'AIS-sim' : 'GPS-manual',
            ]);
        }
    }

    private function seedConditions(int $opsId, $tug, $barge): void
    {
        if (VesselCondition::count() > 0) {
            return;
        }
        $checklistTug = fn ($score) => [
            'mesin' => $score > 80 ? 'baik' : 'cukup',
            'navigasi' => 'baik',
            'keselamatan' => $score > 75 ? 'baik' : 'cukup',
            'dek' => 'cukup',
            'kamar' => 'baik',
        ];
        $checklistBarge = fn ($score) => [
            'mesin' => 'tidak berlaku',
            'navigasi' => 'baik',
            'keselamatan' => $score > 75 ? 'baik' : 'cukup',
            'dek' => $score > 85 ? 'baik' : 'cukup',
            'kamar' => 'cukup',
        ];

        foreach (range(1, 4) as $k) {
            $score = 92 - $k * 4;
            VesselCondition::create([
                'vessel_id' => $tug->id,
                'checked_at' => now()->subDays($k * 14),
                'checklist' => $checklistTug($score),
                'score' => $score,
                'notes' => $score < 80 ? 'Perlu pengecekan pompa pendingin & filter.' : null,
                'checked_by' => $opsId,
            ]);
        }
        foreach (range(1, 3) as $k) {
            $score = 90 - $k * 3;
            VesselCondition::create([
                'vessel_id' => $barge->id,
                'checked_at' => now()->subDays($k * 15),
                'checklist' => $checklistBarge($score),
                'score' => $score,
                'notes' => $score < 85 ? 'Perlu pengecekan tambang & fender.' : null,
                'checked_by' => $opsId,
            ]);
        }
    }

    private function seedServices($tug, $barge): void
    {
        $services = [
            [
                'vessel_id' => $tug->id,
                'type' => 'rutin',
                'title' => 'Servis rutin mesin utama & filter',
                'start_date' => now()->subMonths(2)->toDateString(),
                'end_date' => now()->subMonths(2)->addDays(3)->toDateString(),
                'workshop' => 'Bengkel Kapal Teluk Bajo',
                'cost' => 18500000,
                'status' => 'selesai',
                'notes' => 'Ganti oli, filter, dan pengecekan sistem pendingin (DEMO DATA).',
            ],
            [
                'vessel_id' => $tug->id,
                'type' => 'drydock',
                'title' => 'Docking tahunan & perbaikan lambung TB Syukur 01',
                'start_date' => now()->subMonths(5)->toDateString(),
                'end_date' => now()->subMonths(5)->addDays(7)->toDateString(),
                'workshop' => 'Galangan Kapal Teluk Bajo',
                'cost' => 78500000,
                'status' => 'selesai',
                'notes' => 'Drydock tahunan (DEMO DATA).',
            ],
            [
                'vessel_id' => $barge->id,
                'type' => 'drydock',
                'title' => 'Drydock & perawatan lambung tongkang',
                'start_date' => now()->subMonths(3)->toDateString(),
                'end_date' => now()->subMonths(3)->addDays(6)->toDateString(),
                'workshop' => 'Galangan Kapal Teluk Bajo',
                'cost' => 56000000,
                'status' => 'selesai',
                'notes' => 'Perawatan lambung & pengecatan (DEMO DATA).',
            ],
            [
                'vessel_id' => $tug->id,
                'type' => 'rutin',
                'title' => 'Servis berkala 250 jam mesin utama',
                'start_date' => now()->addDays(14)->toDateString(),
                'end_date' => now()->addDays(16)->toDateString(),
                'workshop' => 'Bengkel Kapal Teluk Bajo',
                'cost' => 12500000,
                'status' => 'rencana',
                'notes' => 'Dijadwalkan setelah perjalanan berikutnya.',
            ],
        ];
        foreach ($services as $service) {
            Service::updateOrCreate(['title' => $service['title']], $service);
        }
    }

    private function seedFuelLogs(int $opsId, $tug): void
    {
        if (FuelLog::count() > 0) {
            return;
        }
        $analyzer = app(FuelAnalysisService::class);
        $routes = [
            ['Samarinda - Bontang', 6], ['Samarinda - Balikpapan', 9],
            ['Samarinda - Sangatta', 14], ['Samarinda - Taboneo', 22],
            ['Samarinda - Marunda', 18], ['Bontang - Samarinda', 6],
        ];
        $completedVoyages = Voyage::whereIn('voyage_status', ['completed', 'arrived', 'voyage_closure'])->orderByDesc('id')->get();
        $baseline = (float) $tug->fuel_baseline_lph;

        for ($t = 0; $t < 12; $t++) {
            [$route, $hours] = $routes[$t % count($routes)];
            $hours += ($t % 5) * 0.5;
            $anomaly = $t % 7 === 3;
            $factor = $anomaly ? 1.35 : [0.94, 0.98, 1.0, 1.04, 1.08][$t % 5];
            $liters = round($baseline * $factor * $hours, 1);
            $analysis = $analyzer->analyze($liters, $hours, $baseline);
            $tripDate = now()->subDays(4 + $t * 12);
            $voyage = $completedVoyages->get($t % max($completedVoyages->count(), 1));

            FuelLog::create([
                'vessel_id' => $tug->id,
                'voyage_id' => $voyage?->id,
                'trip_date' => $tripDate->toDateString(),
                'route' => str_replace('-', ' -> ', $route),
                'cargo_type' => $anomaly ? 'batu_bara' : ['batu_bara', 'semen', 'sawit'][$t % 3],
                'duration_hours' => $hours,
                'distance_nm' => round($hours * 7.2, 1),
                'liters' => $liters,
                'cost' => round($liters * 12500),
                'baseline_lph_snapshot' => $baseline,
                'analysis_status' => $analysis['status'],
                'analysis_diff_pct' => $analysis['diff_pct'],
                'explanation_note' => $anomaly ? 'Arus deras di muara Mahakam dan muatan penuh.' : null,
                'created_by' => $opsId,
            ]);
        }
    }

    private function seedServiceItemsAndTransfers(int $opsId, $tug): void
    {
        if (ServiceItem::count() === 0) {
            $items = InventoryItem::orderBy('id')->get();
            foreach (Service::where('status', 'selesai')->get() as $service) {
                foreach ($items->take(2)->skip(($service->id * 2) % 6) as $item) {
                    $qty = 1;
                    $balance = InventoryBalance::where('item_id', $item->id)
                        ->where('location_type', 'kantor')->whereNull('vessel_id')->first();
                    if (! $balance || (float) $balance->qty < $qty) {
                        continue;
                    }
                    ServiceItem::create(['service_id' => $service->id, 'item_id' => $item->id, 'qty' => $qty]);
                    $balance->decrement('qty', $qty);
                    InventoryMovement::create([
                        'item_id' => $item->id,
                        'type' => 'keluar',
                        'qty' => $qty,
                        'from_location' => 'kantor',
                        'to_location' => null,
                        'ref_type' => 'service',
                        'ref_id' => $service->id,
                        'movement_date' => $service->end_date ?? now()->toDateString(),
                        'user_id' => $opsId,
                        'notes' => 'Pemakaian untuk servis: '.$service->title,
                    ]);
                }
            }
        }

        $completed = Voyage::where('voyage_status', 'completed')->orderBy('id')->get();
        $services = Service::whereNull('voyage_id')->orderBy('id')->get();
        foreach ($completed->take(2) as $idx => $voyage) {
            $service = $services->get($idx);
            $service?->update(['voyage_id' => $voyage->id]);
        }

        // Mutasi stok manual: transfer kantor -> kapal (stok & mutasi konsisten).
        $item = InventoryItem::where('sku', 'SP-BAKAR-40')->first();
        if ($item && ! InventoryMovement::where('ref_type', 'manual')->exists()) {
            $qty = 4;
            $from = InventoryBalance::where('item_id', $item->id)->where('location_type', 'kantor')->whereNull('vessel_id')->first();
            if ($from && (float) $from->qty >= $qty) {
                $from->decrement('qty', $qty);
                InventoryBalance::updateOrCreate(
                    ['item_id' => $item->id, 'location_type' => 'vessel', 'vessel_id' => $tug->id],
                    ['qty' => 6 + $qty]
                );
                InventoryMovement::create([
                    'item_id' => $item->id,
                    'type' => 'transfer',
                    'qty' => $qty,
                    'from_location' => 'kantor',
                    'to_location' => 'kapal:'.$tug->id,
                    'ref_type' => 'manual',
                    'movement_date' => now()->subDays(3)->toDateString(),
                    'user_id' => $opsId,
                    'notes' => 'Pengiriman lampu cadangan ke TB Syukur 01',
                ]);
            }
        }
    }

    private function seedPurchaseOrders($tug): void
    {
        if (PurchaseOrder::count() > 0) {
            return;
        }
        $inventoryUser = $this->user('inventory');
        $supplier = Supplier::where('category', 'sparepart')->firstOrFail();
        $po1 = PurchaseOrder::create([
            'po_number' => '001/PO-TSL/TB/'.strtoupper(now()->format('M')).'/'.now()->year,
            'order_date' => now()->subDays(20)->toDateString(),
            'supplier_id' => $supplier->id,
            'vessel_id' => $tug->id,
            'dept' => 'ENGINE',
            'status' => 'diterima',
            'receipt_number' => 'GRN-TSL-001',
            'receipt_date' => now()->subDays(16)->toDateString(),
            'received_by' => 'Nurul Hidayah',
            'receipt_notes' => 'Diterima lengkap di gudang kantor.',
            'subtotal' => 0,
            'notes' => 'Pengadaan sparepart mesin TB Syukur 01 (DEMO DATA).',
            'created_by' => $inventoryUser->id,
        ]);
        $this->createPoItems($po1, [
            ['Oli Mesin Utama 20L', 'SP-OLI-20L', 4, 'pail', 480000, InventoryItem::where('sku', 'SP-OLI-20L')->value('id'), true],
            ['Filter Oli Mesin', 'SP-FILTER-O', 6, 'pcs', 350000, InventoryItem::where('sku', 'SP-FILTER-O')->value('id'), false],
        ]);

        $po2 = PurchaseOrder::create([
            'po_number' => '002/PO-TSL/TB/'.strtoupper(now()->format('M')).'/'.now()->year,
            'order_date' => now()->subDays(4)->toDateString(),
            'supplier_id' => Supplier::where('category', 'bengkel')->value('id'),
            'vessel_id' => $tug->id,
            'dept' => 'DECK',
            'status' => 'diambil',
            'subtotal' => 0,
            'notes' => 'Pengadaan tali tambang & fender (DEMO DATA).',
            'created_by' => $inventoryUser->id,
        ]);
        $this->createPoItems($po2, [
            ['Tali Tambang PP 22mm (20m)', 'SP-ROPE-22', 4, 'roll', 650000, InventoryItem::where('sku', 'SP-ROPE-22')->value('id'), false],
        ]);
    }

    private function createPoItems(PurchaseOrder $po, array $rows): void
    {
        $subtotal = 0;
        foreach ($rows as [$name, $code, $qty, $unit, $price, $itemId, $consumable]) {
            $amount = $qty * $price;
            $subtotal += $amount;
            PoItem::create([
                'po_id' => $po->id,
                'item_name' => $name,
                'item_code' => $code,
                'qty' => $qty,
                'unit' => $unit,
                'price' => $price,
                'amount' => $amount,
                'inventory_item_id' => $itemId,
                'is_consumable' => $consumable,
            ]);
        }
        $po->update(['subtotal' => $subtotal]);
    }
}
