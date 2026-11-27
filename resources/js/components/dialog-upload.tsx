import React, { useCallback, useEffect, useRef, useState } from 'react';
import { router } from '@inertiajs/react';
import { ImportIcon } from '@/lib/icons';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';

// FilePond imports
import { FilePond } from 'react-filepond';
import 'filepond/dist/filepond.min.css';
import { Button } from './ui/button';

type PostTreatmentBaseProps = {
    importStatus: ImportStatus;
    importError: string | null;
    progressInfo: ImportProgressPayload | null;
    displayProgress: number;
    handleRetryImport: () => void;
    uploadId: string | null;
    fileSize?: number | null;
    dbProductsId?: number;
    strategy?: string;
    onStartImport?: (settings?: { dbProductsId?: number; strategy?: string }) => void;
};

type DialogUploadProps<TPostTreatmentProps extends PostTreatmentBaseProps = PostTreatmentBaseProps> = {
    title: string;
    description?: string;
    uploadUrl: string;
    successRedirectUrl?: string;
    importProcessUrl?: string;
    importProcessChunkUrl?: string;
    importCancelUrl?: string;
    importPayloadKey?: string;
    importProgressUrl?: (id: string) => string;
    onImportQueued?: (id: string) => void;
    onImportError?: (error: unknown) => void;
    buttonLabel?: string;
    postTreatmentComponent?: React.ComponentType<TPostTreatmentProps>;
    postTreatmentProps?: Partial<TPostTreatmentProps>;
    disableProgressTracking?: boolean;
    finishedLink?: {
        label: string;
        href: string;
    };

};

type ImportStatus =
    | 'idle'
    | 'processing'
    | 'cancelling'
    | 'finished'
    | 'cancelled'
    | 'error';

type ImportProgressPayload = {
    status?: string;
    processed?: number;
    total?: number;
    errors?: number;
    progress?: number;
    current?: {
        line?: number;
        sku?: string | null;
        name?: string | null;
    };
    message?: string;
    report?: string | null;
    next_offset?: number;
    has_more?: boolean;
};

type PondApi = {
    setOptions?: (options: { chunkSize: number }) => void;
};

type PondRef = {
    pond?: PondApi;
    getFilePond?: () => PondApi | undefined;
};

type PondFile = {
    file?: {
        size?: number;
    };
};

export function DialogUpload<TPostTreatmentProps extends PostTreatmentBaseProps = PostTreatmentBaseProps>({
    title,
    description,
    uploadUrl,
    importProcessUrl,
    importProcessChunkUrl,
    importCancelUrl,
    importProgressUrl,
    importPayloadKey,
    successRedirectUrl,
    onImportQueued,
    onImportError,
    buttonLabel,
    postTreatmentComponent,
    postTreatmentProps,
    disableProgressTracking = false,
    finishedLink,
}: DialogUploadProps<TPostTreatmentProps>) {
    const [open, setOpen] = useState(false);
    const [files, setFiles] = useState<PondFile[]>([]);
    const [uploadComplete, setUploadComplete] = useState(false);
    const [uploadId, setUploadId] = useState<string | null>(null);
    const [importStatus, setImportStatus] = useState<ImportStatus>('idle');
    const [importError, setImportError] = useState<string | null>(null);
    const [progressInfo, setProgressInfo] =
        useState<ImportProgressPayload | null>(null);
    const [isCancellingImport, setIsCancellingImport] = useState(false);

    const isRequestingChunkRef = useRef(false);
    const lastImportSettingsRef = useRef<
        { dbProductsId?: number; strategy?: string } | undefined
    >(undefined);
    const pondRef = useRef<PondRef | null>(null);
    const progressPollRef = useRef<number | null>(null);
    const shouldPollRef = useRef<boolean>(false);

    const hasImportFlow = Boolean(importProcessUrl);
    const hasLargePostTreatment = Boolean(postTreatmentComponent);
    const isProcessingLocked =
        hasImportFlow &&
        uploadComplete &&
        (importStatus === 'idle' ||
            importStatus === 'processing' ||
            importStatus === 'cancelling');

    const [displayProgress, setDisplayProgress] = useState<number>(0);
    const lastRealProgressRef = useRef<number>(0);
    const lastRealProcessedRef = useRef<number>(0);

    const computeChunkSize = useCallback((size: number) => {
        const kb = 1024;
        const mb = 1024 * kb;

        if (size <= 5 * mb) return 512 * kb;
        if (size <= 20 * mb) return 1 * mb;
        if (size <= 100 * mb) return 2 * mb;
        return 4 * mb;
    }, []);

    const stopProgressPolling = useCallback(() => {
        shouldPollRef.current = false;
        if (progressPollRef.current !== null) {
            window.clearInterval(progressPollRef.current);
            progressPollRef.current = null;
        }
    }, []);

    const resetState = useCallback(() => {
        stopProgressPolling();
        setFiles([]);
        setUploadComplete(false);
        setUploadId(null);
        setImportStatus('idle');
        setImportError(null);
        setProgressInfo(null);
        setIsCancellingImport(false);
        shouldPollRef.current = false;
        setDisplayProgress(0);
        lastRealProgressRef.current = 0;
        lastRealProcessedRef.current = 0;
    }, [stopProgressPolling]);

    const handleOpenChange = (nextOpen: boolean) => {
        if (!nextOpen && isProcessingLocked) {
            return;
        }
        setOpen(nextOpen);
        if (!nextOpen) {
            resetState();
        }
    };



    const getCsrfToken = () => {
        const meta = document.querySelector(
            'meta[name="csrf-token"]',
        ) as HTMLMetaElement | null;
        if (meta?.content) return meta.content;
        const match = document.cookie.match(
            /(?:^|; )XSRF-TOKEN=([^;]*)/,
        );
        return match ? decodeURIComponent(match[1]) : null;
    };


    const handleCancel = () => {
        resetState();
        setOpen(false);
    };

    const handleClose = () => {
        const redirectUrl = successRedirectUrl;
        resetState();
        setOpen(false);

        if (redirectUrl) {
            router.visit(redirectUrl);
        }
    };

    const csrfToken = getCsrfToken() || '';

    const startImport = useCallback(
        async (id: string, settings?: { dbProductsId?: number; strategy?: string }) => {
            if (!importProcessUrl) {
                return;
            }

            lastImportSettingsRef.current = settings;

            // console.log('[UsersImport] startImport:', { id, settings });
            setImportError(null);
            setProgressInfo(null);
            setDisplayProgress(0);
            lastRealProgressRef.current = 0;
            lastRealProcessedRef.current = 0;

            // 🔹 Activer le polling tout de suite
            shouldPollRef.current = true;
            setImportStatus('processing');

            try {
                const body: Record<string, unknown> = {
                    [importPayloadKey ?? 'id']: id,
                };

                // Ajouter les paramètres supplémentaires si fournis
                if (typeof settings?.dbProductsId === 'number') {
                    body.db_products_id = settings.dbProductsId;
                }
                if (typeof settings?.strategy === 'string' && settings.strategy !== '') {
                    body.strategy = settings.strategy;
                }

                const response = await fetch(importProcessUrl, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Accept: 'application/json',
                        'X-CSRF-TOKEN': csrfToken,
                        'X-Requested-With': 'XMLHttpRequest',
                    },
                    body: JSON.stringify(body),
                });

                // console.log('[UsersImport] startImport response:', response.status, response.statusText);

                if (!response.ok) {
                    throw new Error(
                        `Import failed with status ${response.status}`,
                    );
                }

                const payload = await response.json().catch(() => null);

                // console.log('[UsersImport] startImport payload:', payload);

                if (payload && typeof payload === 'object') {
                    setProgressInfo(payload as ImportProgressPayload);
                    const status = String(payload.status ?? '').toLowerCase();
                    // console.log('[UsersImport] initial status:', status);
                    if (status === 'done') {
                        // console.log('[UsersImport] completed immediately');
                        stopProgressPolling();
                        setImportStatus('finished');
                    } else if (status === 'error') {
                        // console.log('[UsersImport] error in initial response');
                        stopProgressPolling();
                        setImportStatus('error');
                        setImportError(
                            typeof payload.message === 'string'
                                ? payload.message
                                : 'Import process failed',
                        );
                    } else if (status === 'cancelled') {
                        // console.log('[UsersImport] cancelled in initial response');
                        stopProgressPolling();
                        setImportStatus('cancelled');
                    } else if (status === 'cancelling') {
                        // console.log('[UsersImport] cancellation requested');
                        shouldPollRef.current = true;
                        setImportStatus('cancelling');
                    } else {
                        // console.log('[UsersImport] processing, polling will continue');
                        shouldPollRef.current = true;
                        setImportStatus('processing');
                    }
                } else {
                    // console.log('[UsersImport] empty response, assume processing');
                    shouldPollRef.current = true;
                    setImportStatus('processing');
                }

                onImportQueued?.(id);
            } catch (error) {
                console.error('[UsersImport] failed to start import:', error);
                setImportStatus('error');
                setImportError(
                    error instanceof Error
                        ? error.message
                        : 'Import process failed',
                );
                setProgressInfo(null);
                onImportError?.(error);
                stopProgressPolling();
            }
        },
        [
            importPayloadKey,
            importProcessUrl,
            onImportError,
            onImportQueued,
            csrfToken,
            stopProgressPolling,
        ],
    );

    const handleRetryImport = () => {
        if (uploadId) {
            stopProgressPolling();
            setImportStatus('idle');
            setImportError(null);
            setProgressInfo(null);
            void startImport(uploadId, lastImportSettingsRef.current);
        }
    };

    const handleCancelImport = useCallback(async () => {
        if (!importCancelUrl || !uploadId || isCancellingImport) {
            return;
        }

        setIsCancellingImport(true);
        setFiles([]);
        try {
            const response = await fetch(importCancelUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': csrfToken,
                    'X-Requested-With': 'XMLHttpRequest',
                },
                body: JSON.stringify({
                    [importPayloadKey ?? 'id']: uploadId,
                }),
            });

            if (!response.ok) {
                throw new Error(
                    `Cancellation failed with status ${response.status}`,
                );
            }

            const payload = await response.json().catch(() => null);
            shouldPollRef.current = true;
            setImportStatus('cancelling');
            setImportError(null);
            setProgressInfo((prev) => ({
                ...(prev ?? {}),
                status:
                    typeof payload?.status === 'string'
                        ? payload.status
                        : 'cancelling',
            }));
        } catch (error) {
            console.error('Failed to cancel import:', error);
            setImportError("Impossible d'annuler l'import");
        } finally {
            setIsCancellingImport(false);
        }
    }, [
        importCancelUrl,
        importPayloadKey,
        csrfToken,
        isCancellingImport,
        uploadId,
    ]);

    useEffect(() => {
        if (!importProcessUrl) {
            return;
        }

        if (!uploadComplete || !uploadId) {
            return;
        }

        // Ne pas auto-démarrer si on a un composant de post-traitement
        // (il gérera le démarrage via son formulaire)
        if (postTreatmentComponent) {
            return;
        }

        if (importStatus !== 'idle') {
            return;
        }

        void startImport(uploadId);
    }, [
        importProcessUrl,
        importStatus,
        startImport,
        uploadComplete,
        uploadId,
        postTreatmentComponent,
    ]);

    /*
     * SUIVI DE PROGRESSION TEMPORAIREMENT DESACTIVE
     * ------------------------------------------------
     * - Polling importProgressUrl
     * - Ecoute des statuts backend (processing/done/error/cancelled)
     * - Declenchement automatique de process_chunk
     * - Lissage visuel displayProgress/displayProcessed
     *
     * Ce bloc est conserve en commentaire pour reactivation/correction ulterieure.
     */
    // useEffect(() => {
    //     // console.log('[UsersImport][Polling] useEffect, status=', importStatus);
    //     if (!importProgressUrl || !uploadId) {
    //         stopProgressPolling();
    //         return;
    //     }

    //     const shouldPoll =
    //         importStatus === 'processing' || importStatus === 'cancelling';
    //     if (!shouldPoll) {
    //         // console.log('[UsersImport][Polling] stopped, status=', importStatus);
    //         stopProgressPolling();
    //         return;
    //     }

    //     // if (!shouldPollRef.current) {
    //     // console.log('[UsersImport][Polling] waiting import response, shouldPollRef=', shouldPollRef.current);
    //     // no early return to keep polling readiness
    //     // }

    //     // console.log('[UsersImport][Polling] start for uploadId=', uploadId);
    //     let cancelled = false;
    //     const progressUrl = importProgressUrl!;

    //     const fetchProgress = async () => {
    //         const url = progressUrl(uploadId);
    //         // console.log('[UsersImport][Polling] fetch progress for', uploadId, 'url=', url);
    //         try {
    //             const response = await fetch(url, {
    //                 headers: { Accept: 'application/json' },
    //                 credentials: 'same-origin',
    //             });
    //             // console.log('[UsersImport][Polling] raw response:', response.status, response.statusText);
    //             if (!response.ok) return;

    //             const data: ImportProgressPayload = await response.json();
    //             // console.log('[UsersImport][Polling] payload:', {
    //             //     status: data?.status,
    //             //     processed: data?.processed,
    //             //     total: data?.total,
    //             //     errors: data?.errors,
    //             //     progress: data?.progress,
    //             //     has_more: (data as any)?.has_more,
    //             //     next_offset: (data as any)?.next_offset,
    //             // });
    //             if (cancelled) return;

    //             setProgressInfo(data);

    //             const realProgress =
    //                 typeof data.progress === 'number'
    //                     ? Math.max(0, Math.min(100, data.progress))
    //                     : 0;

    //             const realProcessed =
    //                 typeof data.processed === 'number'
    //                     ? Math.max(0, data.processed)
    //                     : 0;

    //             const realErrors =
    //                 typeof data.errors === 'number' ? Math.max(0, data.errors) : 0;

    //             lastRealProgressRef.current = realProgress;
    //             lastRealProcessedRef.current = realProcessed + realErrors;

    //             const status = String(data.status ?? '').toLowerCase();

    //             // Si le backend indique qu'il reste des chunks, on en declenche un nouveau
    //             if (
    //                 status === 'processing' &&
    //                 data.has_more &&
    //                 importProcessChunkUrl &&
    //                 !isRequestingChunkRef.current
    //             ) {
    //                 try {
    //                     // console.log('[UsersImport][Chunk] requesting next chunk...');
    //                     isRequestingChunkRef.current = true;
    //                     // Ne pas bloquer le polling: fire-and-forget avec gestion d'erreur
    //                     fetch(importProcessChunkUrl, {
    //                         method: 'POST',
    //                         headers: {
    //                             'Content-Type': 'application/json',
    //                             Accept: 'application/json',
    //                             'X-CSRF-TOKEN': csrfToken,
    //                             'X-Requested-With': 'XMLHttpRequest',
    //                         },
    //                         body: JSON.stringify({ id: uploadId }),
    //                     })
    //                         .then(async (resp) => {
    //                             const txt = await resp.text().catch(() => '');
    //                             // console.log('[UsersImport][Chunk] response status=', resp.status, 'body=', txt);
    //                             if (!resp.ok) {
    //                                 console.error('[UsersImport][Chunk] non-OK response, will retry on next poll');
    //                             }
    //                         })
    //                         .catch((e) => {
    //                             console.error('[Import][Chunk] Failed to request next import chunk:', e);
    //                         })
    //                         .finally(() => {
    //                             isRequestingChunkRef.current = false;
    //                         });
    //                     // Sortir immediatement pour laisser le polling continuer pendant le traitement du chunk
    //                     return;
    //                 } catch (e) {
    //                     console.error(
    //                         '[Import][Chunk] Failed to request next import chunk:',
    //                         e,
    //                     );
    //                 } finally {
    //                     // handled in finally of fetch above
    //                 }
    //             }

    //             if (status === 'done') {
    //                 // console.log('[UsersImport][Polling] status: done');
    //                 setImportStatus('finished');
    //                 stopProgressPolling();
    //             } else if (status === 'error') {
    //                 // console.log('[UsersImport][Polling] status: error');
    //                 setImportStatus('error');
    //                 setImportError(
    //                     typeof data.message === 'string'
    //                         ? data.message
    //                         : 'Import process failed',
    //                 );
    //                 stopProgressPolling();
    //             } else if (status === 'cancelled') {
    //                 // console.log('[UsersImport][Polling] status: cancelled');
    //                 setImportStatus('cancelled');
    //                 stopProgressPolling();
    //             } else if (status === 'cancelling') {
    //                 // console.log('[UsersImport][Polling] status: cancelling');
    //                 setImportStatus('cancelling');
    //                 // Garder l'intervalle actuel, pas de recreation ici
    //             } else {
    //                 // console.log('[UsersImport][Polling] status: processing');
    //                 // Garder l'intervalle actuel, pas de recreation ici
    //             }
    //         } catch (error) {
    //             if (cancelled) return;
    //             console.error('[UsersImport][Polling] Failed to fetch import progress:', error);
    //         }
    //     };

    //     fetchProgress();
    //     // Creer un seul intervalle durable si aucun n'existe deja
    //     if (progressPollRef.current === null) {
    //         progressPollRef.current = window.setInterval(fetchProgress, 1000);
    //     }

    //     return () => {
    //         cancelled = true;
    //         stopProgressPolling();
    //     };
    // }, [
    //     importProgressUrl,
    //     importStatus,
    //     stopProgressPolling,
    //     uploadId,
    // ]);

    // useEffect(() => {
    //     if (importStatus !== 'processing') {
    //         setDisplayProgress(lastRealProgressRef.current);
    //         setDisplayProcessed(lastRealProcessedRef.current);
    //         return;
    //     }

    //     const interval = 150; // ms

    //     const id = window.setInterval(() => {
    //         setDisplayProcessed((current) => {
    //             const processedTarget = lastRealProcessedRef.current;
    //             const totalLines = progressInfo?.total ?? 0;

    //             if (totalLines === 0 || current >= processedTarget) {
    //                 return current;
    //             }

    //             const increment = Math.max(
    //                 1,
    //                 Math.ceil((processedTarget - current) / 10),
    //             );
    //             const next = current + increment;
    //             return next > processedTarget ? processedTarget : next;
    //         });

    //         setDisplayProgress((current) => {
    //             const totalLines = progressInfo?.total ?? 0;
    //             const processedTarget = lastRealProcessedRef.current;

    //             if (totalLines === 0) {
    //                 return current;
    //             }

    //             const calculatedProgress =
    //                 (processedTarget / totalLines) * 100;
    //             const effectiveTarget = Math.min(calculatedProgress, 100);

    //             if (current >= effectiveTarget) {
    //                 return current;
    //             }
    //             const increment = 0.3;
    //             const next = current + increment;
    //             return next > effectiveTarget ? effectiveTarget : next;
    //         });
    //     }, interval);

    //     return () => window.clearInterval(id);
    // }, [importStatus, progressInfo?.total]);

    useEffect(() => {
        if (disableProgressTracking) {
            stopProgressPolling();
            return;
        }

        if (!importProgressUrl || !uploadId) {
            stopProgressPolling();
            return;
        }

        const shouldPoll =
            importStatus === 'processing' || importStatus === 'cancelling';
        if (!shouldPoll) {
            stopProgressPolling();
            return;
        }

        let cancelled = false;

        const fetchProgress = async () => {
            try {
                const response = await fetch(importProgressUrl(uploadId), {
                    headers: { Accept: 'application/json' },
                    credentials: 'same-origin',
                });

                if (!response.ok) return;

                const data: ImportProgressPayload = await response.json();
                if (cancelled) return;

                setProgressInfo(data);

                const realProgress =
                    typeof data.progress === 'number'
                        ? Math.max(0, Math.min(100, data.progress))
                        : 0;
                const realProcessed =
                    typeof data.processed === 'number'
                        ? Math.max(0, data.processed)
                        : 0;
                const realErrors =
                    typeof data.errors === 'number' ? Math.max(0, data.errors) : 0;

                lastRealProgressRef.current = realProgress;
                lastRealProcessedRef.current = realProcessed + realErrors;

                const status = String(data.status ?? '').toLowerCase();

                if (
                    status === 'processing' &&
                    data.has_more &&
                    importProcessChunkUrl &&
                    !isRequestingChunkRef.current
                ) {
                    isRequestingChunkRef.current = true;
                    fetch(importProcessChunkUrl, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            Accept: 'application/json',
                            'X-CSRF-TOKEN': csrfToken,
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                        body: JSON.stringify({ id: uploadId }),
                    })
                        .catch((e) => {
                            console.error('[Import][Chunk] Failed to request next import chunk:', e);
                        })
                        .finally(() => {
                            isRequestingChunkRef.current = false;
                        });
                    return;
                }

                if (status === 'done') {
                    setImportStatus('finished');
                    stopProgressPolling();
                } else if (status === 'error') {
                    setImportStatus('error');
                    setImportError(
                        typeof data.message === 'string'
                            ? data.message
                            : 'Import process failed',
                    );
                    stopProgressPolling();
                } else if (status === 'cancelled') {
                    setImportStatus('cancelled');
                    stopProgressPolling();
                } else if (status === 'cancelling') {
                    setImportStatus('cancelling');
                }
            } catch (error) {
                if (cancelled) return;
                console.error('[UsersImport][Polling] Failed to fetch import progress:', error);
            }
        };

        void fetchProgress();
        if (progressPollRef.current === null) {
            progressPollRef.current = window.setInterval(fetchProgress, 1000);
        }

        return () => {
            cancelled = true;
            stopProgressPolling();
        };
    }, [
        disableProgressTracking,
        importProgressUrl,
        importStatus,
        stopProgressPolling,
        uploadId,
        importProcessChunkUrl,
        csrfToken,
    ]);

    useEffect(() => {
        if (disableProgressTracking) {
            return;
        }

        if (importStatus !== 'processing') {
            setDisplayProgress(lastRealProgressRef.current);
            return;
        }

        const id = window.setInterval(() => {
            setDisplayProgress((current) => {
                const totalLines = progressInfo?.total ?? 0;
                const processedTarget = lastRealProcessedRef.current;

                if (totalLines === 0) {
                    return current;
                }

                const effectiveTarget = Math.min((processedTarget / totalLines) * 100, 100);
                if (current >= effectiveTarget) {
                    return current;
                }

                const next = current + 0.3;
                return next > effectiveTarget ? effectiveTarget : next;
            });
        }, 150);

        return () => window.clearInterval(id);
    }, [disableProgressTracking, importStatus, progressInfo?.total]);

    const handleServerResponse = (response: unknown) => {
        const rawResponse =
            typeof response === 'string'
                ? response
                : (response as { responseText?: string })?.responseText ?? '';

        if (!rawResponse) {
            return response;
        }

        try {
            const json = JSON.parse(rawResponse);

            const nextId = json.uploadId ?? json.id ?? null;

            if (json.id || json.file) {
                setUploadComplete(true);
                setUploadId(nextId ? String(nextId) : null);
                setImportError(null);
                if (nextId) {
                    setImportStatus('idle');
                }
            }

            return nextId !== null
                ? String(nextId)
                : json.file ?? rawResponse;
        } catch (error) {
            console.warn(
                'Server response is not valid JSON:',
                rawResponse,
                error,
            );
            return rawResponse || response;
        }
    };

    const handleServerError = (response: unknown) => {
        const rawResponse =
            typeof response === 'string'
                ? response
                : (response as { responseText?: string })?.responseText ?? '';
        console.error('Upload error:', rawResponse || response);
        setImportStatus('error');
        setImportError('Échec du téléversement.');
        return rawResponse || response;
    };

    // console.log(files)

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogTrigger asChild>
                <Button
                    // type="button"
                    // className={
                    //     buttonClassName ??
                    //     'clickable inline-flex items-center border px-3 py-1 rounded text-sm'
                    // }
                    variant={'outline'}
                    size={buttonLabel ? 'default' : 'icon'}
                    title={title}
                    aria-label={title}
                >
                    <ImportIcon />
                    {buttonLabel ?? ''}
                </Button>
            </DialogTrigger>

            <DialogContent
                className={hasLargePostTreatment
                    ? 'flex max-h-[90vh] w-[calc(100vw-2rem)] max-w-6xl flex-col overflow-hidden p-0'
                    : 'sm:max-w-xl'}
                onEscapeKeyDown={(event) => {
                    if (isProcessingLocked) {
                        event.preventDefault();
                    }
                }}
                onInteractOutside={(event) => {
                    if (isProcessingLocked) {
                        event.preventDefault();
                    }
                }}
            >
                <DialogHeader className={hasLargePostTreatment ? 'shrink-0 px-6 pt-6' : undefined}>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription>{description}</DialogDescription>
                </DialogHeader>

                <div className={hasLargePostTreatment ? 'min-h-0 flex-1 overflow-y-auto px-6 py-4' : 'space-y-3'}>
                    {!uploadComplete && importStatus !== 'processing' && importStatus !== 'cancelling' && (
                        <FilePond
                            ref={pondRef as unknown as React.Ref<FilePond>}
                            files={files as unknown as Array<string | Blob | File>}
                            onupdatefiles={(nextFiles: PondFile[]) => {
                                setFiles(nextFiles);
                                const fileSize = nextFiles?.[0]?.file?.size;
                                if (typeof fileSize === 'number' && fileSize > 0) {
                                    const chunkSize = computeChunkSize(fileSize);
                                    const pond =
                                        pondRef.current?.pond ??
                                        pondRef.current?.getFilePond?.();
                                    pond?.setOptions?.({ chunkSize });
                                }
                            }}
                            allowMultiple={false}
                            maxFiles={1}
                            chunkUploads={true}
                            chunkSize={1000000}
                            chunkRetryDelays={[500, 1000, 3000]}
                            server={{
                                url: uploadUrl,
                                process: {
                                    url: '',
                                    method: 'POST',
                                    headers: {
                                        'X-CSRF-TOKEN': csrfToken,
                                    },
                                    onload: handleServerResponse,
                                    onerror: handleServerError,
                                },
                                patch: {
                                    url: '?patch=',
                                    headers: {
                                        'X-CSRF-TOKEN': csrfToken,
                                    },
                                    onload: handleServerResponse,
                                    onerror: handleServerError,
                                },
                                revert: null,
                            }}
                            name="file"
                            labelIdle='Glissez-déposez votre fichier ou <span class="filepond--label-action">Parcourir</span>'
                            acceptedFileTypes={[
                                'text/csv',
                                'application/csv',
                                'application/vnd.ms-excel',
                                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                                '.csv',
                                '.xls',
                                '.xlsx',
                            ]}
                            credits={false}
                        />
                    )}
                    {uploadComplete && (
                        <div className={hasLargePostTreatment ? 'w-full space-y-3 py-2' : 'space-y-3 py-4 text-center'}>
                            {postTreatmentComponent && (
                                React.createElement(postTreatmentComponent, {
                                    ...postTreatmentProps,
                                    importStatus,
                                    importError,
                                    progressInfo,
                                    displayProgress,
                                    handleRetryImport,
                                    uploadId,
                                    fileSize: files?.[0]?.file?.size ?? null,
                                    onStartImport: (settings?: { dbProductsId?: number; strategy?: string }) => {
                                        // Déclencher l'import avec les paramètres choisis
                                        if (uploadId) {
                                            void startImport(uploadId, settings);
                                        }
                                    },
                                } as TPostTreatmentProps)
                            )}
                        </div>
                    )}
                </div>

                <DialogFooter className={hasLargePostTreatment ? 'shrink-0 border-t px-6 py-4' : 'flex items-center justify-between gap-2'}>
                    {uploadComplete ? (
                        <>
                            {importProcessUrl &&
                                importCancelUrl &&
                                (importStatus === 'processing' ||
                                    importStatus === 'cancelling') && (
                                    <button
                                        type="button"
                                        onClick={handleCancelImport}
                                        className="inline-flex items-center border px-3 py-1 rounded text-sm"
                                        disabled={isCancellingImport}
                                    >
                                        {isCancellingImport
                                            ? 'Annulation…'
                                            : "Annuler l'import"}
                                    </button>
                                )}
                            {importStatus === 'finished' && finishedLink && (
                                <a
                                    href={finishedLink.href}
                                    className="inline-flex items-center border px-3 py-1 rounded text-sm"
                                >
                                    {finishedLink.label}
                                </a>
                            )}
                            <button
                                type="button"
                                onClick={handleClose}
                                className="inline-flex items-center border px-3 py-1 rounded text-sm bg-primary text-primary-foreground disabled:opacity-70"
                                disabled={Boolean(
                                    importProcessUrl &&
                                    (importStatus === 'processing' ||
                                        importStatus === 'cancelling'),
                                )}
                            >
                                Fermer
                            </button>
                        </>
                    ) : (
                        <button
                            type="button"
                            onClick={handleCancel}
                            className="inline-flex items-center border px-3 py-1 rounded text-sm"
                        >
                            Annuler
                        </button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
