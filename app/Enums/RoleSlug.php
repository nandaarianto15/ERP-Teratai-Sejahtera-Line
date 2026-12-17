<?php

namespace App\Enums;

enum RoleSlug: string
{
    case Direktur = 'direktur';
    case Administrator = 'administrator';
    case Operasional = 'operasional';
    case Finance = 'finance';
    case HrInventory = 'hr_inventory';
    case Developer = 'developer';
}
