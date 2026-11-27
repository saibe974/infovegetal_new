import {
    FileEditorSection,
    FileFormatField,
    FilePreview,
} from '@/components/app/file-template/export-controls';
import {
    AddBlockButton,
    FileBlocksEditor,
    FileEditorProvider,
    FilenameRuleField,
} from '@/components/app/file-template/file-template-editor';
import {
    renderRulePreview,
    uniqueId,
} from '@/components/app/file-template/rules';
import { TemplateLibrary } from '@/components/app/file-template/template-library';
import type {
    FileBlockType,
    FileEditorContextValue,
    FileTemplate,
} from '@/components/app/file-template/types';
import {
    canonicalProductVariable,
    legacyExportVariables,
    sharedDocumentVariables,
} from '@/components/app/file-template/variables';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useI18n } from '@/lib/i18n';
import type { SharedData } from '@/types';
import { usePage } from '@inertiajs/react';
import { ArrowLeft, Download } from 'lucide-react';
import { LoadingIcon } from '@/lib/icons';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ProductsExportQuickFields } from './products-export-quick-fields';

export type ProductExportOptions = {
    columns: {
        key: string;
        label: string;
        type: 'text' | 'decimal' | 'date' | 'image';
    }[];
    defaults: string[];
    template: FileTemplate;
    limits: {
        csv: number;
        xlsx: number;
        xlsx_cells: number;
        xlsx_images: number;
    };
};
type Props = {
    onBack: () => void;
    total: number;
    options: ProductExportOptions;
    catalogUrl: string;
    exportUrl: string;
};
type Format = 'csv' | 'tsv' | 'xlsx';
type ExportView = 'quick' | 'expert';
type Preview = {
    total: number;
    sample_count: number;
    line_count: number;
    image_count: number;
    limit: number;
    too_large: boolean;
    filename: string;
    rows: {
        heading: boolean;
        cells: { value: string; image: string | null }[];
    }[];
    values: Record<string, string | number | null>;
};
const selectClass = 'h-9 rounded-md border bg-background px-3 text-sm';

export function ProductsExportPanel({
    onBack,
    total,
    options,
    catalogUrl,
    exportUrl,
}: Props) {
    const { t, locale } = useI18n();
    const productsLabel = t('Products');
    const { csrf_token: csrfToken } = usePage<SharedData>().props;
    const [format, setFormat] = useState<Format>('csv');
    const [view, setView] = useState<ExportView>('quick');
    const [quickColumns, setQuickColumns] = useState(options.defaults);
    const [expertInitialized, setExpertInitialized] = useState(false);
    const [expertTemplate, setTemplate] = useState<FileTemplate>(() =>
        structuredClone(options.template),
    );
    const [quickSettings, setQuickSettings] = useState(() => ({
        name: options.template.name,
        filename: options.template.filename,
        delimiter: options.template.delimiter,
    }));
    const quickTemplate = useMemo<FileTemplate>(
        () => ({
            ...options.template,
            ...quickSettings,
            blocks: [
                {
                    id: 'products',
                    name: productsLabel,
                    type: 'items',
                    enabled: true,
                    show_headers: true,
                    columns: quickColumns.map((key) => ({
                        id: key,
                        name:
                            options.columns.find((column) => column.key === key)
                                ?.label ?? key,
                    })),
                    rows: [
                        {
                            id: 'product',
                            cells: Object.fromEntries(
                                quickColumns.map((key) => [
                                    key,
                                    canonicalProductVariable(key),
                                ]),
                            ),
                        },
                    ],
                },
            ],
        }),
        [options.template, options.columns, quickColumns, quickSettings, productsLabel],
    );
    // Keep both drafts: returning to the quick view never flattens expert rules.
    const template = view === 'quick' ? quickTemplate : expertTemplate;
    const emptyQuickSelection = view === 'quick' && quickColumns.length === 0;
    const today = new Date().toISOString().slice(0, 10);
    const filenamePreview = `${renderRulePreview(template.filename, {
        'document.date': today,
        'export.date': today,
        'document.count': String(total),
        'export.count': String(total),
    })}.${format}`;
    const changeView = (next: string) => {
        if (busy || (next !== 'quick' && next !== 'expert')) return;
        if (next === 'expert' && !expertInitialized) {
            setTemplate(structuredClone(quickTemplate));
            setExpertInitialized(true);
        }
        setView(next);
    };
    const [openSection, setOpenSection] = useState<
        'settings' | 'content' | 'preview' | null
    >('preview');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [preview, setPreview] = useState<Preview | null>(null);
    const [previewError, setPreviewError] = useState<string | null>(null);
    const [previewKey, setPreviewKey] = useState('');
    const [previewLoading, setPreviewLoading] = useState(false);
    const previewController = useRef<AbortController | null>(null);
    useEffect(() => () => previewController.current?.abort(), []);
    const headingRef = useRef<HTMLHeadingElement>(null);
    const downloadFrame = useId();
    const number = (value: number) => value.toLocaleString(locale);
    const requestKey = JSON.stringify([view, template, format, catalogUrl]);
    const previewPending = requestKey !== previewKey;
    const currentPreview = preview;
    const totalRows = template.blocks
        .filter((block) => block.enabled)
        .reduce(
            (count, block) =>
                count +
                block.rows.length * (block.type === 'items' ? total : 1),
            0,
        );
    const imageSlots = template.blocks
        .filter((block) => block.enabled)
        .reduce(
            (count, block) =>
                count +
                block.rows.reduce(
                    (sum, row) =>
                        sum +
                        block.columns.filter(
                            (column) =>
                                row.cells[column.id] === '%product.image%',
                        ).length,
                    0,
                ),
            0,
        );
    const limit =
        format === 'csv' || format === 'tsv'
            ? options.limits.csv
            : Math.min(
                  imageSlots ? options.limits.xlsx_images : options.limits.xlsx,
                  Math.max(
                      0,
                      Math.floor(
                          options.limits.xlsx_cells /
                              Math.max(
                                  1,
                                  ...template.blocks
                                      .filter((block) => block.enabled)
                                      .map((block) => block.columns.length),
                              ),
                      ) -
                          template.blocks.filter(
                              (block) => block.enabled && block.show_headers,
                          ).length,
                  ),
              );
    const tooLarge =
        totalRows > limit ||
        (format === 'xlsx' &&
            imageSlots * total > options.limits.xlsx_images) ||
        (!previewPending && currentPreview?.too_large === true);

    const url = useMemo(() => {
        const origin =
            typeof window === 'undefined'
                ? 'http://localhost'
                : window.location.origin;
        const applied = new URL(catalogUrl, origin);
        const target = new URL(exportUrl, origin);
        const filters = new Set([
            'q',
            'active',
            'category',
            'country',
            'pot',
            'height',
            'image',
            'promo',
            'cart',
            'sort',
            'dir',
        ]);
        applied.searchParams.forEach((value, key) => {
            if (filters.has(key.split('[')[0]))
                target.searchParams.append(key, value);
        });
        return target.toString();
    }, [catalogUrl, exportUrl]);

    useEffect(() => {
        headingRef.current?.focus({ preventScroll: true });
        headingRef.current?.scrollIntoView({ block: 'start' });
    }, []);
    const refreshPreview = async (
        nextTemplate: FileTemplate = template,
        nextFormat: Format = format,
        nextView: ExportView = view,
    ) => {
        previewController.current?.abort();
        const controller = new AbortController();
        previewController.current = controller;
        setPreviewLoading(true);
        setPreviewError(null);
        try {
            const response = await fetch(url, {
                method: 'POST',
                signal: controller.signal,
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': csrfToken ?? '',
                },
                body: JSON.stringify({
                    template: nextTemplate,
                    format: nextFormat,
                    preview: true,
                }),
            });
            if (!response.ok) throw new Error(await responseError(response, t));
            if (
                !response.headers
                    .get('Content-Type')
                    ?.includes('application/json')
            )
                throw new Error(t('Your session has expired. Reload the page.'));
            const result = (await response.json()) as Preview;
            if (!controller.signal.aborted) {
                setPreview(result);
                setPreviewKey(
                    JSON.stringify([
                        nextView,
                        nextTemplate,
                        nextFormat,
                        catalogUrl,
                    ]),
                );
            }
        } catch (exception) {
            if (!controller.signal.aborted)
                setPreviewError(
                    exception instanceof Error
                        ? exception.message
                        : t('Preview unavailable.'),
                );
        } finally {
            if (!controller.signal.aborted) setPreviewLoading(false);
        }
    };
    useEffect(() => {
        setError(null);
        setNotice(null);
    }, [requestKey]);
    useEffect(() => {
        if (openSection === 'preview' && !emptyQuickSelection)
            void refreshPreview();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const editorContext = useMemo<FileEditorContextValue>(
        () => ({
            blockLabels: {
                header: 'Header',
                items: 'Product list',
                footer: 'File footer',
            },
            variablesForBlock: (type: FileBlockType) => [
                ...sharedDocumentVariables,
                ...legacyExportVariables,
                ...(type === 'items'
                    ? [
                          ...options.columns.map((column) =>
                              canonicalProductVariable(column.key),
                          ),
                          '%product.ref%',
                      ]
                    : []),
            ],
            variableFormatType: (name: string) => {
                if (name === 'document.date' || name === 'export.date')
                    return 'date';
                if (name === 'document.count' || name === 'export.count')
                    return 'decimal';
                const type = options.columns.find(
                    (column) =>
                        `product.${column.key}` === name ||
                        (column.key === 'ref' && name === 'product.reference'),
                )?.type;
                return type === 'decimal' || type === 'date' ? type : null;
            },
            previewValue: (rule: string) =>
                renderRulePreview(
                    rule,
                    Object.fromEntries(
                        Object.entries(preview?.values ?? {}).map(
                            ([key, value]) => [key, String(value ?? '')],
                        ),
                    ),
                    true,
                ),
        }),
        [options.columns, preview?.values],
    );

    const addField = (key: string) => {
        const field = options.columns.find((column) => column.key === key);
        const blockId = template.blocks.find(
            (block) => block.type === 'items' && block.columns.length < 40,
        )?.id;
        if (!field || !blockId) return;
        const id = uniqueId('column');
        setTemplate({
            ...template,
            blocks: template.blocks.map((block) =>
                block.id !== blockId
                    ? block
                    : {
                          ...block,
                          columns: [
                              ...block.columns,
                              { id, name: field.label },
                          ],
                          rows: block.rows.map((row, index) => ({
                              ...row,
                              cells: {
                                  ...row.cells,
                                  [id]:
                                      index === 0
                                          ? canonicalProductVariable(key)
                                          : '',
                              },
                          })),
                      },
            ),
        });
    };

    const download = async () => {
        if (busy || tooLarge || total === 0 || emptyQuickSelection) return;
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            const headers = {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'X-CSRF-TOKEN': csrfToken ?? '',
            };
            const check = await fetch(url, {
                method: 'POST',
                headers,
                body: JSON.stringify({ template, format, check: true }),
            });
            if (!check.ok) throw new Error(await responseError(check, t));
            if (
                !check.headers.get('Content-Type')?.includes('application/json')
            )
                throw new Error(t('Your session has expired. Reload the page.'));
            const checked = (await check.json()) as { filename: string };
            if (format === 'csv' || format === 'tsv') {
                // Native POST download: never accumulate the CSV in a JS Blob.
                const form = document.createElement('form');
                form.method = 'POST';
                form.action = url;
                form.target = downloadFrame;
                form.hidden = true;
                for (const [name, value] of Object.entries({
                    _token: csrfToken ?? '',
                    template: JSON.stringify(template),
                    format,
                })) {
                    const input = document.createElement('input');
                    input.type = 'hidden';
                    input.name = name;
                    input.value = value;
                    form.appendChild(input);
                }
                document.body.appendChild(form);
                form.submit();
                form.remove();
            } else {
                const response = await fetch(url, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({ template, format }),
                });
                if (!response.ok)
                    throw new Error(await responseError(response, t));
                if (
                    !response.headers
                        .get('Content-Type')
                        ?.includes('spreadsheetml.sheet')
                )
                    throw new Error(
                        t('Unable to prepare the export. Reload the page.'),
                    );
                const blobUrl = URL.createObjectURL(await response.blob());
                const link = document.createElement('a');
                link.href = blobUrl;
                link.download = checked.filename;
                document.body.appendChild(link);
                link.click();
                link.remove();
                window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
            }
            setNotice(
                t(
                    'Download started. Keep this view open while the file is being prepared.',
                ),
            );
        } catch (exception) {
            setError(
                exception instanceof Error
                    ? exception.message
                    : t('Unable to export.'),
            );
        } finally {
            setBusy(false);
        }
    };

    const previewNode = (
        <FilePreview
            rows={preview?.rows}
            stale={previewPending}
            loading={previewLoading}
            error={previewError}
            filename={preview?.filename}
            caption={
                preview
                    ? `${preview.sample_count} ${t('actual products out of')} ${number(preview.total)}. ${t('Preview limited to 5 products.')}`
                    : t('Preview limited to 5 actual products.')
            }
        />
    );

    return (
        <FileEditorProvider value={editorContext}>
            <section
                aria-labelledby="products-export-title"
                className="min-w-0 space-y-6 rounded-xl border bg-background p-4 lg:p-6"
            >
                <header className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-2">
                        <h1
                            ref={headingRef}
                            id="products-export-title"
                            tabIndex={-1}
                            className="scroll-mt-24 text-xl font-semibold outline-none"
                        >
                            {t('Export products')}
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            <strong className="text-foreground">
                                {number(total)}
                            </strong>{' '}
                            {t('filtered products')} · {number(totalRows)}{' '}
                            {t('data rows')}
                        </p>
                    </div>
                    <Button
                        type="button"
                        variant="outline"
                        disabled={busy}
                        onClick={onBack}
                    >
                        <ArrowLeft className="size-4" />
                        {t('Back to products')}
                    </Button>
                </header>
                <TemplateLibrary
                    template={template}
                    format={format}
                    formats={['csv', 'tsv', 'xlsx']}
                    variables={editorContext.variablesForBlock}
                    disabled={busy}
                    onChange={(value) => {
                        if (view === 'quick')
                            setQuickSettings({
                                name: value.name,
                                filename: value.filename,
                                delimiter: value.delimiter,
                            });
                        else setTemplate(value);
                    }}
                    onLoad={(saved) => {
                        const nextTemplate = saved.template;
                        const nextFormat = saved.format as Format;
                        setTemplate(nextTemplate);
                        setFormat(nextFormat);
                        setExpertInitialized(true);
                        setView('expert');
                        if (openSection === 'preview')
                            void refreshPreview(
                                nextTemplate,
                                nextFormat,
                                'expert',
                            );
                    }}
                />
                <FileEditorSection
                    title={t('File settings')}
                    summary={filenamePreview}
                    open={openSection === 'settings'}
                    onOpenChange={(open) =>
                        setOpenSection(open ? 'settings' : null)
                    }
                >
                    <div className="flex flex-wrap items-end gap-4">
                        <div className="w-1/2 min-w-64 space-y-2">
                            <p className="text-sm font-medium">
                                {t('File name')}
                            </p>
                            <FilenameRuleField
                                value={template.filename}
                                disabled={busy}
                                scope="header"
                                onChange={(filename) => {
                                    if (view === 'quick')
                                        setQuickSettings({
                                            ...quickSettings,
                                            filename,
                                        });
                                    else setTemplate({ ...template, filename });
                                }}
                            />
                        </div>
                        <FileFormatField
                            value={format}
                            formats={['csv', 'tsv', 'xlsx', 'pdf'] as const}
                            disabledFormats={['pdf']}
                            disabled={busy}
                            onChange={(value) => {
                                if (value === 'pdf') return;
                                setFormat(value);
                                const delimiter =
                                    value === 'tsv'
                                        ? '\t'
                                        : value === 'csv' &&
                                            ['\t', '|'].includes(
                                                template.delimiter,
                                            )
                                          ? ';'
                                          : template.delimiter;
                                if (value === 'csv' || value === 'tsv') {
                                    if (view === 'quick')
                                        setQuickSettings({
                                            ...quickSettings,
                                            delimiter,
                                        });
                                    else
                                        setTemplate({
                                            ...template,
                                            delimiter,
                                        });
                                }
                            }}
                        />
                        {(format === 'csv' || format === 'tsv') && (
                            <label className="flex items-center gap-3 text-sm">
                                {t('Delimiter')}
                                <select
                                    aria-label={t('CSV delimiter')}
                                    disabled={busy}
                                    className={selectClass}
                                    value={template.delimiter}
                                    onChange={(event) => {
                                        const delimiter = event.target
                                            .value as FileTemplate['delimiter'];
                                        if (view === 'quick')
                                            setQuickSettings({
                                                ...quickSettings,
                                                delimiter,
                                            });
                                        else
                                            setTemplate({
                                                ...template,
                                                delimiter,
                                            });
                                    }}
                                >
                                    {format === 'csv' ? (
                                        <>
                                            <option value=";">;</option>
                                            <option value=",">,</option>
                                        </>
                                    ) : (
                                        <>
                                            <option value={'\t'}>
                                                {t('Tab')}
                                            </option>
                                            <option value="|">|</option>
                                        </>
                                    )}
                                </select>
                            </label>
                        )}
                    </div>
                </FileEditorSection>
                <FileEditorSection
                    title={t('File content')}
                    summary={`${template.blocks.length} ${t('blocks')}`}
                    open={openSection === 'content'}
                    onOpenChange={(open) =>
                        setOpenSection(open ? 'content' : null)
                    }
                    actions={
                        openSection === 'content' ? (
                            <AddBlockButton
                                blocks={template.blocks}
                                disabled={busy}
                                onChange={(blocks) =>
                                    setTemplate({ ...template, blocks })
                                }
                            />
                        ) : null
                    }
                >
                    <Tabs
                        value={view}
                        onValueChange={changeView}
                        className="space-y-5"
                    >
                        <TabsList aria-label={t('Export view')}>
                            <TabsTrigger value="quick" disabled={busy}>
                                {t('Quick')}
                            </TabsTrigger>
                            <TabsTrigger value="expert" disabled={busy}>
                                {t('Expert')}
                            </TabsTrigger>
                        </TabsList>
                        <TabsContent value="quick">
                            <ProductsExportQuickFields
                                columns={options.columns}
                                selected={quickColumns}
                                onSelectionChange={setQuickColumns}
                                disabled={busy}
                            />
                        </TabsContent>
                        <TabsContent value="expert" className="space-y-4">
                            <select
                                aria-label={t('Add a product field')}
                                className={selectClass}
                                value=""
                                onChange={(event) =>
                                    addField(event.target.value)
                                }
                                disabled={
                                    busy ||
                                    !template.blocks.some(
                                        (block) =>
                                            block.type === 'items' &&
                                            block.columns.length < 40,
                                    )
                                }
                            >
                                <option value="">
                                    {t('Add a product field…')}
                                </option>
                                {options.columns.map((column) => (
                                    <option key={column.key} value={column.key}>
                                        {t(column.label)}
                                    </option>
                                ))}
                            </select>
                            <FileBlocksEditor
                                blocks={template.blocks}
                                canManage={!busy}
                                initiallyOpen
                                onChange={(blocks) =>
                                    setTemplate({ ...template, blocks })
                                }
                            />
                        </TabsContent>
                    </Tabs>
                </FileEditorSection>
                <FileEditorSection
                    title={t('Preview')}
                    open={openSection === 'preview'}
                    onOpenChange={(open) => {
                        setOpenSection(open ? 'preview' : null);
                        if (open && !emptyQuickSelection)
                            void refreshPreview();
                    }}
                >
                    {previewNode}
                </FileEditorSection>
                <footer className="space-y-3 border-t pt-4">
                    {total === 0 && (
                        <p
                            role="status"
                            className="text-sm text-muted-foreground"
                        >
                            {t('No products to export.')}
                        </p>
                    )}
                    {tooLarge && (
                        <p
                            role="alert"
                            className="rounded-md bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400"
                        >
                            {t(
                                'The model exceeds the limits. Refine the filters, reduce the rows or images, or choose CSV.',
                            )}
                        </p>
                    )}
                    {error && (
                        <p role="alert" className="text-sm text-destructive">
                            {error}
                        </p>
                    )}
                    {notice && (
                        <p
                            role="status"
                            className="text-sm text-muted-foreground"
                        >
                            {notice}
                        </p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-xs text-muted-foreground">
                            {t('Limit:')} {number(limit)}{' '}
                            {t('data rows')}
                            {format === 'xlsx' &&
                                ` · ${number(options.limits.xlsx_images)} ${t('maximum thumbnails')}`}
                        </p>
                        <Button
                            type="button"
                            disabled={
                                busy ||
                                tooLarge ||
                                total === 0 ||
                                emptyQuickSelection
                            }
                            onClick={download}
                        >
                            {busy ? (
                                <LoadingIcon className="size-4 animate-spin" />
                            ) : (
                                <Download className="size-4" />
                            )}
                            {t(busy ? 'Preparing…' : 'Export')}
                        </Button>
                    </div>
                </footer>
                <iframe
                    title={t('CSV download')}
                    name={downloadFrame}
                    className="hidden"
                />
            </section>
        </FileEditorProvider>
    );
}

async function responseError(
    response: Response,
    t: (key: string) => string,
): Promise<string> {
    const payload = (await response.json().catch(() => null)) as {
        errors?: Record<string, string[]>;
        message?: string;
    } | null;
    return (
        Object.values(payload?.errors ?? {}).flat()[0] ??
        payload?.message ??
        t('Unable to prepare the file. Reload the page or reduce the selection.')
    );
}
