<?php

namespace App\Enums;

enum VoyageStatus: string
{
    case Planned = 'planned';
    case StandbyBbm = 'standby_bbm';
    case FillingBbm = 'filling_bbm';
    case ToVesselPoint = 'to_vessel_point';
    case FillingVessel = 'filling_vessel';
    case DocumentBbm = 'document_bbm';
    case DocumentVoyage = 'document_voyage';
    case ReadyForDeparture = 'ready_for_departure';
    case Departed = 'departed';
    case InTransit = 'in_transit';
    case Arrived = 'arrived';
    case Completed = 'completed';
    case Delayed = 'delayed';
    case Cancelled = 'cancelled';
}
