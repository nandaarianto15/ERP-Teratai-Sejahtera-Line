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
        $tug = $tug->fresh();
        $barge = $barge->fresh();
        $base = [
            [
                $tug,
                (float) ($tug->last_lat ?? -0.5020000),
                (float) ($tug->last_lng ?? 117.1530000),
                4.5,
                $tug->last_position_at,
            ],
            [
                $barge,
                (float) ($barge->last_lat ?? -0.4980000),
                (float) ($barge->last_lng ?? 117.1610000),
                0.0,
                $barge->last_position_at,
            ],
        ];
        foreach ($base as [$vessel, $lat, $lng, $speed, $previousAt]) {
            $latestAt = now();
            if ($previousAt && $latestAt->lessThanOrEqualTo($previousAt)) {
                $latestAt = $previousAt->copy()->addSecond();
            }
            foreach (range(1, 8) as $k) {
                VesselPosition::create([
                    'vessel_id' => $vessel->id,
                    'lat' => $lat - ($k * 0.004),
                    'lng' => $lng - ($k * 0.006),
                    'speed_knots' => $speed > 0 ? max(0.5, $speed - $k * 0.3) : 0,
                    'heading' => 45,
                    'recorded_at' => $latestAt->copy()->subHours($k * 3),
                    'source' => $speed > 0 ? 'AIS-sim' : 'GPS-manual',
                ]);
            }
            VesselPosition::create([
                'vessel_id' => $vessel->id,
                'lat' => $lat,
                'lng' => $lng,
                'speed_knots' => $speed,
                'heading' => 45,
                'recorded_at' => $latestAt,
                'source' => $speed > 0 ? 'AIS-sim' : 'GPS-manual',
            ]);
            $vessel->update([
                'last_lat' => $lat,
                'last_lng' => $lng,
                'last_position_at' => $latestAt,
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
            'mesin' => 'baik',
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
                'notes' => 'Ganti oli, filter, dan pengecekan sistem pendingin.',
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
                'notes' => 'Drydock tahunan.',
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
                'notes' => 'Perawatan lambung & pengecatan.',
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
        $baseline = (float) $tug->fuel_baseline_lph;
        if ($baseline <= 0) {
            return;
        }

        $hoursByDestination = [
            'Bontang' => 6.0,
            'Balikpapan' => 9.0,
            'Sangatta' => 14.0,
            'Taboneo' => 22.0,
            'Marunda' => 18.0,
            'Tanjung Redeb' => 16.0,
            'Tanjung Harapan' => 15.0,
            'Penajam' => 10.0,
        ];
        $factors = [0.94, 1.38, 0.98, 1.04, 1.08, 0.97, 1.02, 1.35, 0.95, 1.06, 0.99, 1.03, 0.96, 1.00];

        $voyages = Voyage::with('cargo')
            ->whereIn('voyage_status', ['completed', 'in_transit'])
            ->orderByRaw("CASE WHEN voyage_status = 'completed' THEN 0 ELSE 1 END")
            ->orderByDesc('planned_departure')
            ->orderByDesc('id')
            ->get();

        foreach ($voyages as $index => $voyage) {
            $isActive = $voyage->voyage_status === 'in_transit';
            $destination = (string) ($voyage->destination ?? '');
            $hours = $isActive ? min($hoursByDestination[$destination] ?? 12.0, 6.0) : ($hoursByDestination[$destination] ?? 12.0);
            $hours = max(1.0, (float) $hours);
            $factor = $isActive ? 1.02 : ($factors[$index % count($factors)] ?? 1.0);
            $anomaly = ! $isActive && in_array($index, [1, 7], true);
            if ($anomaly) {
                $factor = 1.38;
            }
            $liters = round($baseline * $factor * $hours, 1);
            $tripDate = $isActive
                ? now()->toDateString()
                : ($voyage->actual_departure ?? $voyage->planned_departure ?? now()->subDays(4 + $index * 12))->toDateString();
            $cargoType = $voyage->cargo->first()?->commodity_type;
            $route = trim(($voyage->origin ?? '').' -> '.($voyage->destination ?? ''), ' -');
            $distance = round($hours * 7.2, 1);

            $analyzer->record(
                vessel: $tug,
                tripDate: $tripDate,
                route: $route,
                cargoType: $cargoType,
                durationHours: $hours,
                distanceNm: $distance,
                liters: $liters,
                cost: round($liters * 12500),
                explanation: $anomaly ? 'Arus deras dan muatan penuh di jalur pelayaran.' : null,
                voyageId: $voyage->id,
                weatherCondition: $anomaly ? 'Hujan lebat, gelombang tinggi' : 'Cerah, gelombang tenang',
                speedKnots: round($distance / $hours, 1),
                delayHours: $anomaly ? 1.5 : 0.0,
            );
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
            'notes' => 'Pengadaan sparepart mesin TB Syukur 01.',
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
            'notes' => 'Pengadaan tali tambang & fender.',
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
