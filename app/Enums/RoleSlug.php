<?php

namespace App\Enums;

enum RoleSlug: string
{
    case Direktur = 'direktur';
    case Administrator = 'administrator';
    case Hr = 'hr';
    case Inventory = 'inventory';
    case KepalaOperasional = 'kepala_operasional';
    case Finance = 'finance';
    case Kapten = 'kapten';
    case Developer = 'developer';
}
