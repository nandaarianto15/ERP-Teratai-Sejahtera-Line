import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { PageProps } from '@/types';
import { Head, usePage } from '@inertiajs/react';
import UpdatePasswordForm from './Partials/UpdatePasswordForm';
import PageHeader from '@/Components/ui/PageHeader';
import Card from '@/Components/ui/Card';
import Badge from '@/Components/ui/Badge';
import { ROLE_LABELS } from '@/Constants/navigation';

export default function Edit({
    mustVerifyEmail,
    status,
}: PageProps<{ mustVerifyEmail: boolean; status?: string }>) {
    const { auth } = usePage<PageProps>().props;
    const user = auth.user;

    return (
        <AuthenticatedLayout>
            <Head title="Profil Saya" />

            <PageHeader
                eyebrow="Akun Pribadi"
                title="Profil Saya"
                description="Kelola keamanan akun Anda. Perubahan nama, email, role, atau status akun diajukan kepada Developer melalui Administrator."
            />

            <div className="grid max-w-5xl grid-cols-1 gap-5 lg:grid-cols-5">
                <div className="lg:col-span-2">
                    <Card title="Informasi Akun">
                        <dl className="space-y-3 text-sm">
                            <div>
                                <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5B6474]">Nama</dt>
                                <dd className="mt-0.5 font-semibold text-[#111827]">{user.name}</dd>
                            </div>
                            <div>
                                <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5B6474]">Email</dt>
                                <dd className="mt-0.5 break-all text-[#111827]">{user.email}</dd>
                            </div>
                            <div>
                                <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5B6474]">Role</dt>
                                <dd className="mt-1 flex flex-wrap gap-1">
                                    {(user.roles ?? []).map((r) => (
                                        <Badge key={r} tone="info">{ROLE_LABELS[r] ?? r}</Badge>
                                    ))}
                                </dd>
                            </div>
                        </dl>
                        <p className="mt-4 rounded-xl border border-[#E3E8F0] bg-[#F8FAFC] px-3 py-2.5 text-xs leading-relaxed text-[#5B6474]">
                            Ingin mengubah nama, email, role, atau status akun? Ajukan melalui Administrator; perubahan hanya diterapkan setelah disetujui Developer.
                        </p>
                    </Card>
                </div>

                <div className="lg:col-span-3">
                    <Card title="Keamanan & Kata Sandi">
                        <UpdatePasswordForm />
                    </Card>
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
