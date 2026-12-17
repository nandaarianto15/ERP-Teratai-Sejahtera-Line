@if (! empty($stats))
    <table class="rpt-summary">
        @foreach (array_chunk($stats, 4) as $chunk)
            <tr>
                @foreach ($chunk as $stat)
                    <td class="stat">
                        <div class="rpt-stat-lbl">{{ $stat['label'] }}</div>
                        <div class="rpt-stat-val">{{ $stat['value'] }}</div>
                    </td>
                @endforeach
                @for ($i = count($chunk); $i < 4; $i++)
                    <td style="border: 0; background: transparent;"></td>
                @endfor
            </tr>
        @endforeach
    </table>
@endif
