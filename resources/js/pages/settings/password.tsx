import InputError from '@/components/ui/input-error';
import { SaveIcon } from '@/lib/icons';
import AppLayout from '@/layouts/app-layout';
import SettingsLayout from '@/layouts/settings/layout';
import { useI18n } from '@/lib/i18n';
import { type BreadcrumbItem } from '@/types';
import { Transition } from '@headlessui/react';
import { Form, Head } from '@inertiajs/react';
import { useRef } from 'react';
import { SaveButton } from '@/components/save-button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { edit as editAdminPassword, update as updateAdminPassword } from '@/routes/admin/password';
import { edit as editSettingsPassword, update as updateSettingsPassword } from '@/routes/password';
import { usePage } from '@inertiajs/react';
import { Card } from '@/components/ui/card';

export default function Password() {
    const { t } = useI18n();
    const passwordInput = useRef<HTMLInputElement>(null);
    const currentPasswordInput = useRef<HTMLInputElement>(null);
    const pageProps = usePage<{ auth: { user: { id: number } }, editingUser?: { id: number } }>().props;
    const { auth, editingUser } = pageProps;
    const userId = editingUser ? editingUser.id : auth.user.id;
    const isSelf = !editingUser || editingUser.id === auth.user.id;

    const breadcrumbs: BreadcrumbItem[] = [
        {
            title: t('Password settings'),
            href: (isSelf ? editSettingsPassword() : editAdminPassword(userId)).url,
        },
    ];

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={t('Password settings')} />

            <SettingsLayout>
                <Card className="flex-1 w-full max-w-[600px] mx-auto p-6 space-y-4">
                    {/* <HeadingSmall
                        title={t('Update password')}
                        description={t('Ensure your account is using a long, random password to stay secure')}
                    /> */}

                    <Form
                        {...(isSelf ? updateSettingsPassword.form() : updateAdminPassword.form(userId))}
                        options={{
                            preserveScroll: true,
                        }}
                        resetOnError={[
                            'password',
                            'password_confirmation',
                            'current_password',
                        ]}
                        resetOnSuccess
                        onError={(errors) => {
                            if (errors.password) {
                                passwordInput.current?.focus();
                            }

                            if (errors.current_password) {
                                currentPasswordInput.current?.focus();
                            }
                        }}
                        className="space-y-6"
                    >
                        {({ errors, processing, recentlySuccessful, isDirty }) => (
                            <>
                                <div className="grid gap-2">
                                    <Label htmlFor="current_password">
                                        {t('Current password')}
                                    </Label>

                                    <Input
                                        id="current_password"
                                        ref={currentPasswordInput}
                                        name="current_password"
                                        type="password"
                                        className="mt-1 block w-full"
                                        autoComplete="current-password"
                                        placeholder={t('Current password')}
                                    />

                                    <InputError
                                        message={errors.current_password}
                                    />
                                </div>

                                <div className="grid gap-2">
                                    <Label htmlFor="password">
                                        {t('New password')}
                                    </Label>

                                    <Input
                                        id="password"
                                        ref={passwordInput}
                                        name="password"
                                        type="password"
                                        className="mt-1 block w-full"
                                        autoComplete="new-password"
                                        placeholder={t('New password')}
                                    />

                                    <InputError message={errors.password} />
                                </div>

                                <div className="grid gap-2">
                                    <Label htmlFor="password_confirmation">
                                        {t('Confirm password')}
                                    </Label>

                                    <Input
                                        id="password_confirmation"
                                        name="password_confirmation"
                                        type="password"
                                        className="mt-1 block w-full"
                                        autoComplete="new-password"
                                        placeholder={t('Confirm password')}
                                    />

                                    <InputError
                                        message={errors.password_confirmation}
                                    />
                                </div>

                                <div className="flex items-center gap-4">
                                    <SaveButton
                                        saving={processing}
                                        dirty={isDirty}
                                        data-test="update-password-button"
                                    >
                                        <SaveIcon />
                                        {t('Save password')}
                                    </SaveButton>

                                    <Transition
                                        show={recentlySuccessful}
                                        enter="transition ease-in-out"
                                        enterFrom="opacity-0"
                                        leave="transition ease-in-out"
                                        leaveTo="opacity-0"
                                    >
                                        <p className="text-sm text-neutral-600">
                                            {t('Saved')}
                                        </p>
                                    </Transition>
                                </div>
                            </>
                        )}
                    </Form>
                </Card>
            </SettingsLayout>
        </AppLayout>
    );
}
