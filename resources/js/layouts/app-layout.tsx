import { AppFooter } from '@/components/app/app-footer';
import { ConfirmDialogHost } from '@/components/confirm-dialog';
import ScrollToTopButton from '@/components/ui/scroll-to-top-btn';
import { Toaster } from '@/components/ui/sonner';
import AppLayoutTemplate from '@/layouts/app/app-sidebar-layout';
import type { BreadcrumbItem, SharedData } from '@/types';
import { usePage } from '@inertiajs/react';
import { type FC, type ReactNode, useEffect } from 'react';
import { toast } from 'sonner';

interface AppLayoutProps {
    children: ReactNode;
    breadcrumbs?: BreadcrumbItem[];
    hideFooterOnInfiniteScroll?: boolean;
    showRightSidebar?: boolean;
}

const AppLayout = ({
    children,
    breadcrumbs,
    hideFooterOnInfiniteScroll = false,
    showRightSidebar = true,
    ...props
}: AppLayoutProps) => {
    const page = usePage<SharedData>();

    useEffect(() => {
        if (page.props.flash.success) {
            toast.success(page.props.flash.success);
        }
        if (page.props.flash.error) {
            toast.error(page.props.flash.error);
        }
        // console.log(page)
    }, [page.props]);

    return (
        <AppLayoutTemplate
            breadcrumbs={breadcrumbs}
            showRightSidebar={showRightSidebar}
            {...props}
        >
            {children}
            <AppFooter hideOnInfiniteScroll={hideFooterOnInfiniteScroll} />

            <Toaster position="top-center" richColors />
            <ConfirmDialogHost />
        </AppLayoutTemplate>
    );
};

export function withAppLayout<T>(
    breadcrumbs: BreadcrumbItem[] | (() => BreadcrumbItem[]),
    hideFooterOnInfiniteScroll: boolean | ((props: T) => boolean) = false,
    component: FC<T>,
    layoutOptions: Pick<AppLayoutProps, 'showRightSidebar'> = {},
) {
    const LayoutWrapper = ({ children }: { children: ReactNode }) => {
        const pageProps = usePage().props as unknown as T;
        const resolvedBreadcrumbs =
            typeof breadcrumbs === 'function' ? breadcrumbs() : breadcrumbs;

        const resolvedHideFooter =
            typeof hideFooterOnInfiniteScroll === 'function'
                ? hideFooterOnInfiniteScroll(pageProps)
                : hideFooterOnInfiniteScroll;

        return (
            <AppLayout
                breadcrumbs={resolvedBreadcrumbs}
                hideFooterOnInfiniteScroll={resolvedHideFooter}
                {...layoutOptions}
            >
                <div className={`p-2 lg:p-4`}>{children}</div>
                <ScrollToTopButton />
            </AppLayout>
        );
    };

    // @ts-expect-error layout exists for inertia
    component.layout = (page: ReactNode) => (
        <LayoutWrapper>{page}</LayoutWrapper>
    );
    return component;
}

export default AppLayout;
