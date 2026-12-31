import PageHeader from '@/Components/ui/PageHeader';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import VoyageForm from '@/Pages/Voyages/VoyageForm';
import { voyageStatusLabel } from '@/Constants/navigation';
import { type PageProps } from '@/types';
import { Head } from '@inertiajs/react';

export default function Edit({
    voyage,
    vessels,
    customers,
}: PageProps<{
    voyage: Record<string, any>;
    vessels: Array<{ id: number; vessel_name: string; vessel_type: string; navigation_type: string }>;
    customers: Array<{ id: number; name: string }>;
}>) {
    return (
        <AuthenticatedLayout>
            <Head title={`Ubah Perjalanan - ${voyage.voyage_code ?? ''}`} />
            <PageHeader
                eyebrow="Ubah Perjalanan"
                title={`Ubah Perjalanan ${voyage.voyage_code ?? ''}`}
                description={`Status saat ini: ${voyageStatusLabel(voyage.voyage_status)}. Setiap perubahan tercatat di jejak audit.`}
            />
            <VoyageForm voyage={voyage} vessels={vessels} customers={customers} isEdit />
        </AuthenticatedLayout>
    );
}
