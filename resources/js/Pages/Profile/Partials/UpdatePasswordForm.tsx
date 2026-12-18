import PrimaryButton from '@/Components/PrimaryButton';
import { useForm } from '@inertiajs/react';
import { FormEventHandler, useRef } from 'react';
import { Input } from 'antd';

const FormLabel = ({ children }: { children: React.ReactNode }) => (
    <label className="mb-1 block text-sm font-medium text-[#111827]">{children}</label>
);

const FormError = ({ message }: { message?: string }) =>
    message ? <div className="mt-1 text-xs text-[#BA0C2F]">{message}</div> : null;

export default function UpdatePasswordForm({
    className = '',
}: {
    className?: string;
}) {
    const passwordInput = useRef<HTMLInputElement>(null);
    const currentPasswordInput = useRef<HTMLInputElement>(null);

    const {
        data,
        setData,
        errors,
        put,
        reset,
        processing,
        recentlySuccessful,
    } = useForm({
        current_password: '',
        password: '',
        password_confirmation: '',
    });

    const updatePassword: FormEventHandler = (e) => {
        e.preventDefault();

        put(route('password.update'), {
            preserveScroll: true,
            onSuccess: () => reset(),
            onError: (errors) => {
                if (errors.password) {
                    reset('password', 'password_confirmation');
                    passwordInput.current?.focus();
                }

                if (errors.current_password) {
                    reset('current_password');
                    currentPasswordInput.current?.focus();
                }
            },
        });
    };

    return (
        <section className={className}>
            <p className="text-sm leading-relaxed text-[#5B6474]">
                Gunakan kata sandi yang panjang dan unik untuk menjaga keamanan akun Anda.
            </p>

            <form onSubmit={updatePassword} className="mt-5 space-y-4">
                <div>
                    <FormLabel>Kata Sandi Saat Ini</FormLabel>
                    <Input.Password
                        ref={currentPasswordInput as any}
                        value={data.current_password}
                        onChange={(e) => setData('current_password', e.target.value)}
                        autoComplete="current-password"
                    />
                    <FormError message={errors.current_password} />
                </div>

                <div>
                    <FormLabel>Kata Sandi Baru</FormLabel>
                    <Input.Password
                        ref={passwordInput as any}
                        value={data.password}
                        onChange={(e) => setData('password', e.target.value)}
                        autoComplete="new-password"
                        placeholder="Minimal 8 karakter"
                    />
                    <FormError message={errors.password} />
                </div>

                <div>
                    <FormLabel>Konfirmasi Kata Sandi Baru</FormLabel>
                    <Input.Password
                        value={data.password_confirmation}
                        onChange={(e) => setData('password_confirmation', e.target.value)}
                        autoComplete="new-password"
                    />
                    <FormError message={errors.password_confirmation} />
                </div>

                <div className="flex items-center gap-4 pt-1">
                    <PrimaryButton type="submit" disabled={processing} loading={processing}>Simpan Kata Sandi</PrimaryButton>
                    {recentlySuccessful && (
                        <p className="text-sm font-medium text-[#15803D]">Kata sandi tersimpan.</p>
                    )}
                </div>
            </form>
        </section>
    );
}
