import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { type PageProps } from '@/types';
import { Head, usePage } from '@inertiajs/react';
import AdministratorDashboard from './Dashboard/AdministratorDashboard';
import DeveloperDashboard from './Dashboard/DeveloperDashboard';
import DirekturDashboard from './Dashboard/DirekturDashboard';
import FinanceDashboard from './Dashboard/FinanceDashboard';
import HrDashboard from './Dashboard/HrDashboard';
import InventoryDashboard from './Dashboard/InventoryDashboard';
import OperationsDashboard from './Dashboard/OperationsDashboard';

export default function Dashboard({
    role,
    dashboard,
    generatedAt,
}: PageProps<{
    role: string;
    dashboard: Record<string, any>;
    generatedAt: string;
}>) {
    const { auth } = usePage<PageProps>().props;
    const user = auth.user;

    const renderByRole = () => {
        switch (role) {
            case 'administrator':
                return <AdministratorDashboard data={dashboard} user={user} />;
            case 'hr':
                return <HrDashboard data={dashboard} user={user} />;
            case 'inventory':
                return <InventoryDashboard data={dashboard} user={user} />;
            case 'kepala_operasional':
                return <OperationsDashboard data={dashboard} user={user} />;
            case 'finance':
                return <FinanceDashboard data={dashboard} user={user} />;
            case 'developer':
                return <DeveloperDashboard data={dashboard} user={user} />;
            case 'direktur':
            default:
                return <DirekturDashboard data={dashboard} user={user} />;
        }
    };

    return (
        <AuthenticatedLayout>
            <Head title="Dashboard" />
            {renderByRole()}
            <p className="mt-5 text-right font-mono text-[10px] text-[#8A94A6]">
                Diperbarui {new Date(generatedAt.replace(' ', 'T')).toLocaleString('id-ID')} WITA
            </p>
        </AuthenticatedLayout>
    );
}
