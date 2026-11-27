import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { edit as editAdminAppearance } from '@/routes/appearance';
import { edit as editAdminUser } from '@/routes/users';
import { show as showAdminTwoFactor } from '@/routes/admin/two-factor';
import { edit as editProfile } from '@/routes/profile';
import { edit as editSettingsAppearance } from '@/routes/settings/appearance';
import { edit as editSettingsPassword } from '@/routes/password';
import { show as showSettingsTwoFactor } from '@/routes/two-factor';
import { type NavItem, type SharedData, type User } from '@/types';
import { Link, usePage } from '@inertiajs/react';
import { type PropsWithChildren } from 'react';
import { getEffectiveUser, hasPermission, isAdmin, isDev } from '@/lib/roles';
import { FileSignature, InfoIcon, Menu } from 'lucide-react';
import { DatabaseAccessIcon } from '@/lib/icons';
import { PageHeader } from '@/components/page-header';
import { SectionNav } from '@/components/section-nav';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useIsMobile } from '@/hooks/use-mobile';
import { useI18n } from '@/lib/i18n';

// sidebarNavItems are built inside the component to access `auth` for user-specific routes

export default function SettingsLayout({ children }: PropsWithChildren) {
    const { t } = useI18n();
    const pageProps = usePage<SharedData & { editingUser?: User }>().props;
    const { auth, editingUser } = pageProps;
    const effectiveUser = getEffectiveUser(auth);
    const isStrictImpersonation = Boolean(auth?.impersonation_strict_mode);
    const privilegedUser = isStrictImpersonation ? effectiveUser : (auth?.impersonator ?? effectiveUser);
    const userAbilities = (pageProps.userAbilities as { manage_db?: boolean; can_access_contracts?: boolean } | undefined) ?? {};
    useIsMobile();

    // When server-side rendering, we only render the layout on the client...
    if (typeof window === 'undefined') {
        return null;
    }

    const userId = editingUser ? editingUser.id : auth.user!.id;
    const isSelf = !editingUser || editingUser.id === auth.user!.id;
    const isImpersonating = Boolean(auth?.impersonate_from || auth?.impersonator);

    const sidebarNavItems: NavItem[] = [
        {
            title: t('Profile'),
            href: isSelf ? editProfile() : editAdminUser(userId),
            icon: InfoIcon,
        },
    ];

    const canAccessContracts = isSelf
        ? Boolean(auth.can_access_contracts)
        : Boolean(userAbilities.can_access_contracts);

    if (canAccessContracts) {
        sidebarNavItems.push({
            title: t('Contract'),
            href: isSelf ? `/settings/contracts` : `/admin/users/${userId}/contracts`,
            icon: FileSignature,
        });
    }

    const isDirectParentOfEditingUser = Boolean(
        editingUser && auth.user && editingUser.parent_id === auth.user.id,
    );
    const canManageChildSections = isAdmin(privilegedUser) || isDev(privilegedUser) || isDirectParentOfEditingUser;
    const canManageSensitiveChildSections = isAdmin(privilegedUser) || isDev(privilegedUser);

    if (isSelf) {
        sidebarNavItems.push(
            {
                title: t('Password'),
                href: editSettingsPassword(),
                icon: null,
            },
            {
                title: t('Two-Factor Auth'),
                href: showSettingsTwoFactor(),
                icon: null,
            },
            {
                title: t('Appearance'),
                href: editSettingsAppearance(),
                icon: null,
            },
        );

    } else if (canManageChildSections) {
        sidebarNavItems.push(
            {
                title: t('Permissions'),
                href: `/admin/users/${userId}/permissions`,
                icon: null,
            },
        );

        if (canManageSensitiveChildSections) {
            sidebarNavItems.push(
                {
                    title: t('Two-Factor Auth'),
                    href: showAdminTwoFactor(userId),
                    icon: null,
                },
                {
                    title: t('Appearance'),
                    href: editAdminAppearance(userId),
                    icon: null,
                }
            );
        }

    }
    const currentPath = window.location.pathname;

    // Ajout de lien base de donnees quand l'utilisateur y a acces
    const isPrivilegedAdminDev = isAdmin(privilegedUser) || isDev(privilegedUser);
    const canAccessDatabaseSection = ((isImpersonating || (hasPermission(privilegedUser, 'users.db_products.access') && !isSelf)) || isPrivilegedAdminDev);

    //  if (userAbilities.manage_db && canAccessDatabaseSection) {
    if (canAccessDatabaseSection) {
        sidebarNavItems.push({
            title: t('Suppliers'),
            href: `/admin/users/${userId}/db`,
            icon: DatabaseAccessIcon,
        });

        // sidebarNavItems.push({
        //     title: 'Margin settings',
        //     href: '#',
        //     icon: null,
        // });
    }


    const sectionDescription =
        currentPath === `/admin/users/${userId}/db` ? t('Manage suppliers') :
            currentPath === `/admin/users/${userId}/permissions` ? t('Manage user permissions') :
                currentPath === `/admin/users/${userId}/appearance` ? t('Manage user appearance settings') :
                    currentPath === `/admin/users/${userId}/two-factor` ? t('Manage two-factor authentication settings') :
                        currentPath === `/admin/users/${userId}/edit` ? t('Edit user information') :
                            '';

    return (
        <div className="p-2 lg:p-4">
            {/* Header */}
            <PageHeader
                className="settings-sticky"
                title={editingUser ? editingUser.name : t('Settings')}
                description={sectionDescription || undefined}
                nav={
                    <div className="hidden md:block">
                        <SectionNav
                            label={t('Settings')}
                            active={currentPath}
                            items={sidebarNavItems.map((item) => {
                                const href = typeof item.href === 'string' ? item.href : item.href.url;
                                return { id: href, label: item.title, icon: item.icon, href };
                            })}
                        />
                    </div>
                }
            >
                    <div className='md:hidden'>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Menu size={30} />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                                className="min-w-80 rounded-lg overflow-visible flex flex-col gap-1"
                                align="end"
                                side={'bottom'}
                            >
                                {sidebarNavItems.map((item, index) => {
                                    const href = typeof item.href === 'string' ? item.href : item.href.url;
                                    const isActive = currentPath === href;
                                    return (
                                        <Link
                                            key={`${href}-${index}`}
                                            href={item.href}
                                            className={cn(
                                                buttonVariants({ variant: "ghost", size: "sm" }),
                                                'justify-start w-full',
                                                isActive && 'bg-accent'
                                            )}
                                        >
                                            {item.icon && <item.icon className="h-4 w-4" />}
                                            {item.title}
                                        </Link>
                                    );
                                })}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
            </PageHeader>

            {/* {editingUser && (
                <div className="mt-2 flex items-center gap-2">
                    <span className="inline-block rounded px-2 py-0.5 text-xs font-medium bg-amber-100 text-amber-800">{`Editing user`}</span>
                    <span className="text-sm text-muted-foreground">{editingUser.email}</span>
                </div>
            )} */}

            <div>
                {children}
            </div>
        </div>
    );
}
