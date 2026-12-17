<div class="rpt-head">
    <div class="rpt-head-main">
        <div class="rpt-kicker">Laporan Resmi Perusahaan</div>
        <div class="rpt-title">{{ $meta['title'] }}</div>
        <div class="rpt-sub">{{ $meta['filter'] }} &middot; {{ $meta['period'] }}</div>
    </div>
    <div class="rpt-id">
        <div class="row"><span class="lbl">Kode Laporan</span><span class="val">{{ $meta['code'] }}</span></div>
        <div class="row"><span class="lbl">Tanggal Cetak</span><span class="val">{{ $meta['generatedAt'] }} WITA</span></div>
        <div class="row"><span class="lbl">Dicetak Oleh</span><span class="val">{{ $meta['generatedBy'] }}</span></div>
    </div>
</div>
