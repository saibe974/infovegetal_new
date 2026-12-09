import { usePage } from '@inertiajs/react'
import { useCallback } from 'react'

type I18nMap = Record<string, string>

type SharedWithI18n = {
    i18n?: I18nMap
    locale?: string
}

export function useI18n() {
    const { i18n, locale } = usePage().props as SharedWithI18n

    // Stable identity (tant que la table de traduction ne change pas) : `t`
    // figure dans les dépendances de useMemo/useCallback (ex. colonnes de
    // DataTable) ; une nouvelle fonction à chaque rendu remonterait les cellules.
    const t = useCallback(
        (key: string, defaultText?: string): string =>
            i18n?.[key] ?? defaultText ?? key,
        [i18n],
    )

    return { t, locale: (locale as string | undefined) ?? 'en' }
}
