import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { useToast } from '@/app/ToastProvider';
import { buildDefaultSettingValues, type ToolWorkspaceProfile } from '@/data/toolPresets';
import { ApiClientError } from '@/services/apiClient';
import {
  buildServerImageSettings,
  cancelToolJob,
  createIdempotencyKey,
  createToolJob,
  createToolUploadSession,
  describeServerPipelinePlan,
  describeToolError,
  getToolDownload,
  getToolJob,
  isServerToolId,
  uploadFileToSignedTarget,
  type ToolJob,
  type ToolJobStatus,
} from '@/services/tools';
import {
  buildEngineCommandPreview,
  formatBytes,
  processImageInBrowser,
  type SettingValues,
} from '@/utils/toolProcessors';
import { AdvancedSettingsPanel } from './AdvancedSettingsPanel';

type QueuedStatus = 'ready' | 'uploading' | 'queued' | 'processing' | 'done' | 'error';

interface QueuedFile {
  id: string;
  file: File;
  previewUrl?: string;
  status: QueuedStatus;
  error?: string;
  errorCode?: string;
  outputUrl?: string;
  outputExt?: string;
  outputSize?: number;
  outputDims?: string;
  palette?: string[];
  // Server pipeline bookkeeping
  jobId?: string;
  jobProgress?: number;
  jobStage?: string;
  uploadId?: string;
  idempotencyKey?: string;
  idempotencyFingerprint?: string;
}

interface FileConverterWorkspaceProps {
  slug: string;
  name: string;
  profile: ToolWorkspaceProfile;
  availability: string;
  creditCost?: number;
}

interface ActiveRun {
  token: number;
  controller: AbortController;
}

const SERVER_POLL_TIMEOUT_MS = 5 * 60 * 1000;

function isTerminalJobStatus(status: ToolJobStatus): boolean {
  return status === 'succeeded' || status === 'failed' || status === 'cancelled' || status === 'expired';
}

function sleepWithSignal(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export function FileConverterWorkspace({
  slug,
  name,
  profile,
  availability,
  creditCost,
}: FileConverterWorkspaceProps) {
  const { pushToast } = useToast();
  const { firebaseUser, reloadAccountData } = useAuth();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const defaults = useMemo(() => buildDefaultSettingValues(profile.fields), [profile.fields]);
  const [settings, setSettings] = useState<SettingValues>(defaults);
  const [items, setItems] = useState<QueuedFile[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [showRailSpec, setShowRailSpec] = useState(false);

  const isServer = isServerToolId(slug);
  const isBrowserTool = profile.mode === 'browser';
  const isUnavailableEngine = !isBrowserTool && !isServer;
  const allowMultiple = profile.multiple && !isServer;

  const itemsRef = useRef(items);
  itemsRef.current = items;
  const firebaseUserRef = useRef(firebaseUser);
  firebaseUserRef.current = firebaseUser;
  const reloadAccountDataRef = useRef(reloadAccountData);
  reloadAccountDataRef.current = reloadAccountData;
  const mountedRef = useRef(true);
  const activeRunsRef = useRef<Map<string, ActiveRun>>(new Map());
  const runTokenRef = useRef(0);

  const patchItem = (id: string, patch: Partial<QueuedFile>) => {
    if (!mountedRef.current) return;
    setItems((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const beginRun = (itemId: string): ActiveRun => {
    const existing = activeRunsRef.current.get(itemId);
    if (existing) existing.controller.abort();
    const controller = new AbortController();
    const token = ++runTokenRef.current;
    const run: ActiveRun = { token, controller };
    activeRunsRef.current.set(itemId, run);
    return run;
  };

  const isActiveRun = (itemId: string, token: number) =>
    activeRunsRef.current.get(itemId)?.token === token;

  const endRun = (itemId: string, token: number) => {
    if (activeRunsRef.current.get(itemId)?.token === token) {
      activeRunsRef.current.delete(itemId);
    }
  };

  const stopRun = (itemId: string) => {
    const existing = activeRunsRef.current.get(itemId);
    if (existing) {
      existing.controller.abort();
      activeRunsRef.current.delete(itemId);
    }
  };

  const requestCancelServerJob = (jobId: string) => {
    const user = firebaseUserRef.current;
    if (!user) return;
    void user
      .getIdToken()
      .then((token) => cancelToolJob(jobId, token))
      .then(() => reloadAccountDataRef.current?.().catch(() => {}))
      .catch(() => {});
  };

  useEffect(() => {
    // Switching tools abandons local polling and best-effort cancels queued server jobs.
    activeRunsRef.current.forEach((run) => run.controller.abort());
    activeRunsRef.current.clear();
    const user = firebaseUserRef.current;
    const queuedJobs = itemsRef.current.filter((item) => item.jobId && item.status === 'queued');
    if (user && queuedJobs.length > 0) {
      void user
        .getIdToken()
        .then((token) => {
          queuedJobs.forEach((item) => {
            if (item.jobId) void cancelToolJob(item.jobId, token).catch(() => {});
          });
        })
        .catch(() => {});
    }
    setSettings(buildDefaultSettingValues(profile.fields));
    setItems((prev) => {
      prev.forEach((p) => {
        if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
        if (p.outputUrl) URL.revokeObjectURL(p.outputUrl);
      });
      return [];
    });
  }, [slug, profile.fields]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      activeRunsRef.current.forEach((run) => run.controller.abort());
      activeRunsRef.current.clear();
      const user = firebaseUserRef.current;
      const queuedJobs = itemsRef.current.filter((item) => item.jobId && item.status === 'queued');
      if (user && queuedJobs.length > 0) {
        void user
          .getIdToken()
          .then((token) => {
            queuedJobs.forEach((item) => {
              if (item.jobId) void cancelToolJob(item.jobId, token).catch(() => {});
            });
          })
          .catch(() => {});
      }
      itemsRef.current.forEach((p) => {
        if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
        if (p.outputUrl) URL.revokeObjectURL(p.outputUrl);
      });
    };
  }, []);

  const addFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    if (isServer && processing) return;
    const maxBytes = profile.maxSizeMb * 1024 * 1024;
    const incoming: QueuedFile[] = [];
    Array.from(fileList).forEach((file) => {
      if (file.size > maxBytes) {
        pushToast({
          title: `${file.name} exceeds ${profile.maxSizeMb} MB limit`,
          variant: 'warning',
        });
        return;
      }
      const isImg = file.type.startsWith('image/');
      incoming.push({
        id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: isImg ? URL.createObjectURL(file) : undefined,
        status: 'ready',
      });
    });
    if (incoming.length === 0) return;
    if (!allowMultiple) {
      itemsRef.current.forEach((p) => {
        stopRun(p.id);
        if (p.jobId && p.status === 'queued') requestCancelServerJob(p.jobId);
        if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
        if (p.outputUrl) URL.revokeObjectURL(p.outputUrl);
      });
    }
    setItems((prev) => (allowMultiple ? [...prev, ...incoming] : [...incoming.slice(0, 1)]));
  };

  const removeItem = (id: string) => {
    const target = itemsRef.current.find((i) => i.id === id);
    if (target) {
      stopRun(id);
      if (target.jobId && target.status === 'queued') requestCancelServerJob(target.jobId);
    }
    setItems((prev) => {
      const row = prev.find((i) => i.id === id);
      if (row?.previewUrl) URL.revokeObjectURL(row.previewUrl);
      if (row?.outputUrl) URL.revokeObjectURL(row.outputUrl);
      return prev.filter((i) => i.id !== id);
    });
  };

  const clearAll = () => {
    itemsRef.current.forEach((item) => {
      stopRun(item.id);
      if (item.jobId && item.status === 'queued') requestCancelServerJob(item.jobId);
    });
    setItems((prev) => {
      prev.forEach((p) => {
        if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
        if (p.outputUrl) URL.revokeObjectURL(p.outputUrl);
      });
      return [];
    });
  };

  const commandPreview = useMemo(() => {
    if (isServer) {
      return describeServerPipelinePlan(slug as Parameters<typeof describeServerPipelinePlan>[0], settings);
    }
    if (isUnavailableEngine) return undefined;
    return buildEngineCommandPreview(
      profile.family,
      profile.targetFormat,
      settings,
      items[0]?.file.name || `sample.${(profile.sourceFormat || 'file').toLowerCase()}`,
    );
  }, [
    isServer,
    isUnavailableEngine,
    slug,
    profile.family,
    profile.targetFormat,
    profile.sourceFormat,
    settings,
    items,
  ]);

  const customCount = useMemo(() => {
    let count = 0;
    for (const f of profile.fields) {
      const cur = settings[f.key];
      const def = defaults[f.key];
      if (Array.isArray(cur) && Array.isArray(def)) {
        if (cur.length !== def.length || cur.some((v, i) => v !== def[i])) count += 1;
      } else if (cur !== def) {
        count += 1;
      }
    }
    return count;
  }, [profile.fields, settings, defaults]);

  const totalInputBytes = useMemo(() => items.reduce((sum, i) => sum + i.file.size, 0), [items]);
  const totalOutputBytes = useMemo(
    () => items.reduce((sum, i) => sum + (i.status === 'done' ? i.outputSize ?? 0 : 0), 0),
    [items],
  );

  const applyTerminalJob = async (itemId: string, job: ToolJob) => {
    if (job.status === 'succeeded' && job.output) {
      patchItem(itemId, {
        status: 'done',
        jobId: job.id,
        jobProgress: 100,
        jobStage: 'done',
        error: undefined,
        errorCode: undefined,
        outputExt: job.output.ext,
        outputSize: job.output.size,
        outputDims: `${job.output.width}Ã—${job.output.height}`,
      });
      await reloadAccountDataRef.current?.().catch(() => {});
      pushToast({
        title: `${name} conversion complete`,
        description: job.output.filename,
        variant: 'success',
      });
      return;
    }

    const isCancelled = job.status === 'cancelled';
    const code = isCancelled
      ? 'JOB_CANCELLED'
      : job.error?.code ?? (job.status === 'expired' ? 'JOB_TIMEOUT' : 'TOOL_FAILED');
    const baseMessage = isCancelled
      ? 'Job cancelled.'
      : job.error?.message ??
        (job.status === 'expired'
          ? 'The job expired before it could finish.'
          : 'Conversion failed.');
    const message = job.credits.refunded
      ? `${baseMessage} Reserved credits were refunded.`
      : baseMessage;

    patchItem(itemId, {
      status: 'error',
      jobProgress: job.progress,
      jobStage: job.status,
      error: message,
      errorCode: code,
      outputUrl: undefined,
      jobId: undefined,
      uploadId: undefined,
      idempotencyKey: undefined,
      idempotencyFingerprint: undefined,
    });
    await reloadAccountDataRef.current?.().catch(() => {});
    if (!isCancelled) {
      pushToast({
        title: `${name} failed`,
        description: job.credits.refunded ? `${baseMessage} Credits were refunded.` : baseMessage,
        variant: 'error',
      });
    }
  };

  const pollServerJob = async (
    itemId: string,
    jobId: string,
    token: string,
    runToken: number,
    signal: AbortSignal,
  ) => {
    const deadline = Date.now() + SERVER_POLL_TIMEOUT_MS;
    let consecutiveErrors = 0;

    while (Date.now() < deadline) {
      if (signal.aborted || !isActiveRun(itemId, runToken)) return;
      let job: ToolJob;
      try {
        job = await getToolJob(jobId, token, signal);
        consecutiveErrors = 0;
      } catch (err) {
        if (signal.aborted) return;
        const transient =
          !(err instanceof ApiClientError) || err.status === 0 || err.status >= 500;
        if (transient) {
          consecutiveErrors += 1;
          if (consecutiveErrors < 4) {
            await sleepWithSignal(1500, signal);
            continue;
          }
          throw new ApiClientError({
            status: err instanceof ApiClientError ? err.status : 0,
            code: 'POLL_FAILED',
            message: 'Lost connection while checking the conversion status. Press Convert to resume this job.',
          });
        }
        throw err;
      }
      if (signal.aborted || !isActiveRun(itemId, runToken)) return;

      if (isTerminalJobStatus(job.status)) {
        await applyTerminalJob(itemId, job);
        return;
      }

      const nextStatus: QueuedStatus = job.status === 'queued' ? 'queued' : 'processing';
      patchItem(itemId, {
        status: nextStatus,
        jobId: job.id,
        jobProgress: job.progress,
        jobStage: job.stage,
      });
      await sleepWithSignal(nextStatus === 'queued' ? 1500 : 1000, signal);
    }

    throw new ApiClientError({
      status: 408,
      code: 'JOB_POLL_TIMEOUT',
      message: 'This is taking longer than expected. Press Convert to check the job again.',
    });
  };

  const runServerItem = async (
    item: QueuedFile,
    token: string,
    values: SettingValues,
  ) => {
    if (!isServerToolId(slug)) return;

    let serverSettings: ReturnType<typeof buildServerImageSettings>;
    try {
      serverSettings = buildServerImageSettings(values);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid output settings.';
      patchItem(item.id, { status: 'error', error: message, errorCode: 'INVALID_SETTINGS' });
      pushToast({ title: 'Invalid output settings', description: message, variant: 'error' });
      return;
    }

    const fingerprint = JSON.stringify(serverSettings);
    const run = beginRun(item.id);
    const { token: runToken, controller } = run;
    const { signal } = controller;

    try {
      let uploadId = item.uploadId;
      let idempotencyKey =
        item.idempotencyKey && item.idempotencyFingerprint === fingerprint
          ? item.idempotencyKey
          : undefined;
      if (!idempotencyKey) {
        idempotencyKey = createIdempotencyKey();
        patchItem(item.id, { idempotencyKey, idempotencyFingerprint: fingerprint });
      }

      let job: ToolJob | null = null;
      if (item.jobId) {
        try {
          job = await getToolJob(item.jobId, token, signal);
        } catch (err) {
          if (signal.aborted) return;
          if (err instanceof ApiClientError && (err.status === 404 || err.status === 410)) {
            patchItem(item.id, { jobId: undefined });
            job = null;
          } else {
            throw err;
          }
        }
      }

      if (!job) {
        patchItem(item.id, {
          status: 'uploading',
          error: undefined,
          errorCode: undefined,
          jobProgress: 0,
          jobStage: 'uploading',
        });

        let created = false;
        for (let attempt = 0; attempt < 2 && !created; attempt += 1) {
          try {
            if (!uploadId) {
              const session = await createToolUploadSession({
                toolId: slug,
                file: item.file,
                token,
                signal,
              });
              await uploadFileToSignedTarget(session, item.file, signal);
              uploadId = session.uploadId;
              patchItem(item.id, { uploadId });
            }
            if (signal.aborted || !isActiveRun(item.id, runToken)) return;
            job = await createToolJob({
              toolId: slug,
              uploadId,
              settings: serverSettings,
              idempotencyKey,
              token,
              signal,
            });
            created = true;
          } catch (err) {
            if (signal.aborted) return;
            const reclaimable =
              attempt === 0 &&
              err instanceof ApiClientError &&
              (err.code === 'INVALID_UPLOAD' || err.code === 'IDEMPOTENCY_KEY_REUSED');
            if (!reclaimable) throw err;
            // The stored upload expired or was consumed by an earlier request:
            // forget it, take a fresh key, and upload once more.
            uploadId = undefined;
            idempotencyKey = createIdempotencyKey();
            job = null;
            patchItem(item.id, {
              uploadId: undefined,
              idempotencyKey,
              idempotencyFingerprint: fingerprint,
              jobId: undefined,
            });
          }
        }

        if (!job) {
          throw new ApiClientError({
            status: 500,
            code: 'INTERNAL_ERROR',
            message: 'Could not create a conversion job.',
          });
        }
        if (signal.aborted) return;

        patchItem(item.id, {
          jobId: job.id,
          status: job.status === 'queued' ? 'queued' : 'processing',
          jobProgress: job.progress,
          jobStage: job.stage,
        });
        // Reserved credits are now recorded; refresh wallet and activity state.
        void reloadAccountDataRef.current?.().catch(() => {});
      } else {
        patchItem(item.id, {
          status: job.status === 'queued' ? 'queued' : 'processing',
          jobProgress: job.progress,
          jobStage: job.stage,
        });
      }

      if (isTerminalJobStatus(job.status)) {
        await applyTerminalJob(item.id, job);
        return;
      }

      await pollServerJob(item.id, job.id, token, runToken, signal);
    } catch (err) {
      if (signal.aborted) return;
      const described = describeToolError(err);
      patchItem(item.id, { status: 'error', error: described.message, errorCode: described.code });
      pushToast({
        title: `${name} failed`,
        description: described.message,
        variant: 'error',
      });
    } finally {
      endRun(item.id, runToken);
    }
  };

  const handleRun = async () => {
    if (items.length === 0 || processing) return;

    if (isServer) {
      const user = firebaseUser;
      if (!user) {
        pushToast({
          title: 'Sign in required',
          description: 'Server conversions require a signed-in NYRVEN account. Sign in to continue.',
          variant: 'warning',
        });
        return;
      }
      let token: string;
      try {
        token = await user.getIdToken();
      } catch {
        pushToast({
          title: 'Sign in required',
          description: 'Your session could not be verified. Please sign in again.',
          variant: 'error',
        });
        return;
      }
      setProcessing(true);
      try {
        for (const item of itemsRef.current) {
          if (
            item.status === 'done' ||
            item.status === 'uploading' ||
            item.status === 'queued' ||
            item.status === 'processing'
          ) {
            continue;
          }
          await runServerItem(item, token, settings);
        }
      } finally {
        if (mountedRef.current) setProcessing(false);
      }
      return;
    }

    if (!isBrowserTool) {
      // Engine tools without an implemented backend fail honestly and never
      // fabricate spec.json / ffmpeg.txt downloads.
      setItems((prev) =>
        prev.map((row) => ({
          ...row,
          status: 'error',
          error: 'TOOL_NOT_AVAILABLE â€” this server pipeline is not available yet.',
          errorCode: 'TOOL_NOT_AVAILABLE',
          outputUrl: undefined,
          outputExt: undefined,
          outputSize: undefined,
          outputDims: undefined,
        })),
      );
      pushToast({
        title: `${name} is not available yet`,
        description:
          'TOOL_NOT_AVAILABLE: this pipeline is not implemented. No files were uploaded, converted, or downloaded.',
        variant: 'warning',
      });
      return;
    }

    setProcessing(true);
    try {
      for (const item of items) {
        setItems((prev) =>
          prev.map((row) => (row.id === item.id ? { ...row, status: 'processing', error: undefined } : row)),
        );

        try {
          const out = await processImageInBrowser(
            item.file,
            profile.targetFormat,
            settings,
            profile.specialKind === 'palette',
            profile.specialKind === 'favicon',
          );
          setItems((prev) =>
            prev.map((row) => {
              if (row.id !== item.id) return row;
              if (row.outputUrl) URL.revokeObjectURL(row.outputUrl);
              return {
                ...row,
                status: 'done',
                outputUrl: out.url,
                outputExt: out.ext,
                outputSize: out.blob.size,
                outputDims: `${out.width}Ã—${out.height}`,
                palette: out.palette,
              };
            }),
          );
        } catch (err) {
          setItems((prev) =>
            prev.map((row) =>
              row.id === item.id
                ? {
                    ...row,
                    status: 'error',
                    error: err instanceof Error ? err.message : 'Conversion failed.',
                  }
                : row,
            ),
          );
        }
      }

      pushToast({ title: `${name} completed locally in your browser`, variant: 'success' });
    } finally {
      setProcessing(false);
    }
  };

  const downloadServerItem = async (item: QueuedFile) => {
    const jobId = item.jobId;
    if (!jobId) return;
    const user = firebaseUserRef.current;
    if (!user) {
      pushToast({
        title: 'Sign in required',
        description: 'Sign in again to download the converted file.',
        variant: 'warning',
      });
      return;
    }
    try {
      const token = await user.getIdToken();
      const link = await getToolDownload(jobId, token);
      const anchor = document.createElement('a');
      anchor.href = link.url;
      anchor.download = link.filename;
      anchor.rel = 'noopener';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (err) {
      const described = describeToolError(err);
      if (described.code === 'JOB_OUTPUT_EXPIRED' || described.code === 'JOB_NOT_FOUND') {
        pushToast({
          title: 'Output is no longer available',
          description:
            'Converted files are deleted automatically after the retention window. Run the conversion again.',
          variant: 'warning',
        });
      } else {
        pushToast({ title: 'Download failed', description: described.message, variant: 'error' });
      }
    }
  };

  const handleDownloadItem = (item: QueuedFile) => {
    if (isServer && item.jobId) {
      void downloadServerItem(item);
      return;
    }
    if (!item.outputUrl) return;
    const base = item.file.name.replace(/\.[^.]+$/, '') || 'output';
    const suffix = typeof settings.filenameSuffix === 'string' ? settings.filenameSuffix.trim() : '';
    const ext = item.outputExt || 'bin';
    const a = document.createElement('a');
    a.href = item.outputUrl;
    a.download = `${base}${suffix}.${ext}`;
    a.click();
  };

  const handleCancelJob = async (item: QueuedFile) => {
    const jobId = item.jobId;
    if (!jobId) return;
    const user = firebaseUserRef.current;
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const job = await cancelToolJob(jobId, token);
      stopRun(item.id);
      patchItem(item.id, {
        status: 'error',
        error: job.credits.refunded
          ? 'Job cancelled â€” reserved credits were refunded.'
          : 'Job cancelled.',
        errorCode: 'JOB_CANCELLED',
        jobProgress: job.progress,
        jobStage: job.status,
        jobId: undefined,
        uploadId: undefined,
        idempotencyKey: undefined,
        idempotencyFingerprint: undefined,
      });
      await reloadAccountDataRef.current?.().catch(() => {});
      pushToast({
        title: 'Job cancelled',
        description: job.credits.refunded ? 'Reserved credits were refunded.' : undefined,
        variant: 'info',
      });
    } catch (err) {
      const described = describeToolError(err);
      if (described.code === 'JOB_NOT_CANCELLABLE') {
        pushToast({
          title: 'Job can no longer be cancelled',
          description: 'The processor has already picked up this job. It will finish normally.',
          variant: 'warning',
        });
      } else if (described.code === 'JOB_NOT_FOUND') {
        stopRun(item.id);
        patchItem(item.id, {
          status: 'error',
          error: 'This job could not be found. Press Convert to start a new job.',
          errorCode: 'JOB_NOT_FOUND',
          jobId: undefined,
        });
      } else {
        pushToast({ title: 'Could not cancel job', description: described.message, variant: 'error' });
      }
    }
  };

  const completedBrowserItems = items.filter((i) => i.status === 'done' && i.outputUrl);
  const doneCount = items.filter((i) => i.status === 'done').length;
  const hasActiveServerItem = items.some(
    (i) => i.status === 'uploading' || i.status === 'queued' || i.status === 'processing',
  );
  const rowActionsLocked = isServer && processing && hasActiveServerItem;

  return (
    <div className="grid grid-cols-1 items-start gap-lg lg:grid-cols-12">
      {/* LEFT MAIN WORKBENCH (Upload + Queue + Advanced Settings) */}
      <div className="space-y-lg lg:col-span-8">
        <input
          ref={inputRef}
          type="file"
          accept={profile.accept}
          multiple={allowMultiple}
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />

        {/* DESIGNED UPLOAD STAGE */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            if (items.length === 0) inputRef.current?.click();
          }}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && items.length === 0) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            addFiles(e.dataTransfer.files);
          }}
          className={`hero-grid-bg relative overflow-hidden rounded-lg border transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
            dragActive
              ? 'border-accent-cyan bg-accent-cyan/[0.06] shadow-[0_0_0_3px_rgba(54,215,232,0.14)]'
              : items.length === 0
                ? 'cursor-pointer border-dashed border-light-border-strong bg-light-surface hover:border-accent-cyan/60 dark:border-dark-border-strong dark:bg-[#0D1016] dark:hover:border-accent-cyan/50'
                : 'border-light-border bg-light-surface dark:border-dark-border dark:bg-[#0D1016]'
          }`}
        >
          {/* Corner registration reticle marks */}
          <span aria-hidden="true" className="pointer-events-none absolute left-2.5 top-2.5 h-3 w-3 rounded-tl-sm border-l-2 border-t-2 border-accent-cyan/45" />
          <span aria-hidden="true" className="pointer-events-none absolute right-2.5 top-2.5 h-3 w-3 rounded-tr-sm border-r-2 border-t-2 border-accent-cyan/45" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 left-2.5 h-3 w-3 rounded-bl-sm border-b-2 border-l-2 border-accent-cyan/45" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 right-2.5 h-3 w-3 rounded-br-sm border-b-2 border-r-2 border-accent-cyan/45" />

          {items.length === 0 ? (
            <div className="relative z-10 flex flex-col items-center justify-center gap-md px-xl py-2xl text-center sm:py-3xl">
              {/* Format Transfer Graphic */}
              <div className="flex items-center gap-sm">
                <div className="flex h-12 w-12 items-center justify-center rounded-md border border-light-border-strong bg-light-background shadow-sm dark:border-dark-border-strong dark:bg-dark-surface">
                  <span className="material-symbols-outlined text-[24px] text-accent-cyan" aria-hidden="true">
                    {dragActive ? 'downloading' : 'cloud_upload'}
                  </span>
                </div>
                {profile.sourceFormat && profile.targetFormat ? (
                  <div className="flex items-center gap-1.5 rounded-md border border-light-border bg-light-background px-2.5 py-1.5 font-mono text-[11px] font-medium dark:border-dark-border dark:bg-dark-surface">
                    <span className="text-light-on-background dark:text-dark-primary">{profile.sourceFormat}</span>
                    <span className="material-symbols-outlined text-[14px] text-accent-cyan" aria-hidden="true">
                      east
                    </span>
                    <span className="text-accent-cyan">{profile.targetFormat}</span>
                  </div>
                ) : null}
              </div>

              <div className="space-y-1">
                <p className="font-headline text-[17px] font-semibold text-light-on-background dark:text-dark-primary">
                  {dragActive ? 'Drop your files here' : `Drop ${profile.acceptLabel.toLowerCase()} here`}
                </p>
                <p className="font-body text-[13px] text-light-text-secondary dark:text-dark-text-secondary">
                  or click anywhere in this area to browse from your device
                </p>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  inputRef.current?.click();
                }}
                className="nyrven-primary-btn inline-flex h-10 items-center gap-2 rounded-md bg-light-primary px-xl font-label text-label-md text-light-on-primary shadow-sm dark:bg-dark-primary dark:text-dark-on-primary"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  folder_open
                </span>
                <span>Browse Files</span>
              </button>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <span className="inline-flex items-center gap-1 rounded-sm border border-light-border bg-light-background/80 px-2 py-0.5 font-mono text-[10.5px] text-light-text-muted dark:border-dark-border dark:bg-dark-surface/80 dark:text-dark-text-muted">
                  <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                    hard_drive
                  </span>
                  Max {profile.maxSizeMb} MB
                </span>
                {allowMultiple ? (
                  <span className="inline-flex items-center gap-1 rounded-sm border border-light-border bg-light-background/80 px-2 py-0.5 font-mono text-[10.5px] text-light-text-muted dark:border-dark-border dark:bg-dark-surface/80 dark:text-dark-text-muted">
                    <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                      layers
                    </span>
                    Batch Ready
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1 rounded-sm border border-light-border bg-light-background/80 px-2 py-0.5 font-mono text-[10.5px] text-light-text-muted dark:border-dark-border dark:bg-dark-surface/80 dark:text-dark-text-muted">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isBrowserTool
                        ? 'bg-spectral-green'
                        : isServer
                          ? 'bg-accent-cyan'
                          : 'bg-light-text-muted dark:bg-dark-text-muted'
                    }`}
                  />
                  {isBrowserTool ? 'Zero Upload' : isServer ? 'Server Pipeline' : 'Not Available'}
                </span>
              </div>
            </div>
          ) : (
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-md px-lg py-md">
              <div className="flex items-center gap-sm">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded border border-accent-cyan/35 bg-accent-cyan/10 text-accent-cyan">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    inventory_2
                  </span>
                </span>
                <div>
                  <div className="font-headline text-[14px] font-semibold text-light-on-background dark:text-dark-primary">
                    {items.length} file{items.length === 1 ? '' : 's'} ready
                  </div>
                  <div className="font-mono text-[10.5px] text-light-text-muted dark:text-dark-text-muted">
                    {formatBytes(totalInputBytes)} total Â·{' '}
                    {allowMultiple ? 'Drop more to append' : 'Single file per run'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-xs">
                <button
                  type="button"
                  disabled={rowActionsLocked}
                  onClick={() => inputRef.current?.click()}
                  className="inline-flex h-8 items-center gap-1.5 rounded border border-light-border-strong bg-light-background px-3 font-label text-[12px] text-light-on-background transition-colors hover:border-accent-cyan/60 hover:text-accent-cyan disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-border-strong dark:bg-dark-surface dark:text-dark-primary"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    add
                  </span>
                  <span>Add Files</span>
                </button>
                <button
                  type="button"
                  disabled={rowActionsLocked}
                  onClick={clearAll}
                  className="inline-flex h-8 items-center gap-1 rounded border border-light-border bg-light-background px-2.5 font-mono text-[11px] text-light-text-muted transition-colors hover:border-spectral-red/50 hover:text-spectral-red disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-muted"
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    delete_sweep
                  </span>
                  <span>Clear</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* QUEUED FILE ROWS */}
        {items.length > 0 ? (
          <div className="divide-y divide-light-border overflow-hidden rounded-lg border border-light-border bg-light-surface dark:divide-dark-border dark:border-dark-border dark:bg-dark-surface">
            {items.map((item) => {
              const savings =
                item.outputSize && item.file.size > 0 && item.status === 'done'
                  ? Math.round(((item.file.size - item.outputSize) / item.file.size) * 100)
                  : null;
              const extBadge = item.file.name.includes('.')
                ? item.file.name.split('.').pop()?.toUpperCase().slice(0, 5)
                : profile.sourceFormat || 'FILE';
              const statusLabel =
                item.status === 'processing' && typeof item.jobProgress === 'number'
                  ? `processing ${item.jobProgress}%`
                  : item.status;

              return (
                <div key={item.id} className="space-y-sm px-lg py-md transition-colors hover:bg-light-surface-raised/60 dark:hover:bg-white/[0.02]">
                  <div className="flex flex-wrap items-center justify-between gap-md">
                    <div className="flex min-w-0 flex-1 items-center gap-md">
                      {item.previewUrl ? (
                        <img
                          src={
                            item.outputUrl && item.outputExt !== 'pdf' && item.outputExt !== 'json'
                              ? item.outputUrl
                              : item.previewUrl
                          }
                          alt=""
                          className="h-11 w-11 shrink-0 rounded-md border border-light-border bg-light-background object-cover dark:border-dark-border dark:bg-dark-background"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-md border border-light-border bg-light-background dark:border-dark-border dark:bg-dark-background-elevated">
                          <span className="font-mono text-[9px] font-semibold tracking-wider text-accent-cyan">
                            {extBadge}
                          </span>
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="truncate font-label text-[13.5px] font-medium text-light-on-background dark:text-dark-primary">
                          {item.file.name}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                          <span className="tabular-nums">{formatBytes(item.file.size)}</span>
                          {item.outputSize !== undefined && item.status === 'done' ? (
                            <>
                              <span className="text-accent-cyan">â†’</span>
                              <span className="tabular-nums text-light-on-surface dark:text-dark-on-surface">
                                {formatBytes(item.outputSize)}
                              </span>
                              {item.outputDims ? <span>Â· {item.outputDims}</span> : null}
                              {savings !== null && savings !== 0 ? (
                                <span
                                  className={`rounded-sm px-1.5 py-0.5 text-[10px] font-medium ${
                                    savings > 0
                                      ? 'bg-spectral-green/15 text-spectral-green'
                                      : 'bg-spectral-orange/15 text-spectral-orange'
                                  }`}
                                >
                                  {savings > 0 ? `-${savings}%` : `+${Math.abs(savings)}%`}
                                </span>
                              ) : null}
                            </>
                          ) : null}
                          {isServer &&
                          (item.status === 'queued' || item.status === 'processing') &&
                          item.jobStage ? (
                            <span>Â· {item.jobStage}</span>
                          ) : null}
                          {item.error ? <span className="text-spectral-red">{item.error}</span> : null}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                          item.status === 'done'
                            ? 'border-spectral-green/35 bg-spectral-green/10 text-spectral-green'
                            : item.status === 'queued' || item.status === 'uploading'
                              ? 'border-accent-cyan/35 bg-accent-cyan/10 text-accent-cyan'
                              : item.status === 'error'
                                ? 'border-spectral-red/35 bg-spectral-red/10 text-spectral-red'
                                : item.status === 'processing'
                                  ? 'border-spectral-yellow/35 bg-spectral-yellow/10 text-spectral-yellow'
                                  : 'border-light-border bg-light-background text-light-text-muted dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-muted'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            item.status === 'done'
                              ? 'bg-spectral-green'
                              : item.status === 'queued' || item.status === 'uploading'
                                ? 'bg-accent-cyan'
                                : item.status === 'error'
                                  ? 'bg-spectral-red'
                                  : item.status === 'processing'
                                    ? 'animate-pulse bg-spectral-yellow'
                                    : 'bg-light-text-muted dark:bg-dark-text-muted'
                          }`}
                        />
                        {statusLabel}
                      </span>

                      {isServer && item.status === 'queued' && item.jobId ? (
                        <button
                          type="button"
                          onClick={() => void handleCancelJob(item)}
                          className="inline-flex h-8 items-center gap-1 rounded border border-light-border-strong bg-light-background px-2.5 font-label text-[12px] text-light-on-background transition-colors hover:border-spectral-red/50 hover:text-spectral-red dark:border-dark-border-strong dark:bg-dark-surface dark:text-dark-primary"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            cancel
                          </span>
                          <span>Cancel</span>
                        </button>
                      ) : null}

                      {item.outputUrl || (isServer && item.status === 'done' && item.jobId) ? (
                        <button
                          type="button"
                          onClick={() => handleDownloadItem(item)}
                          className="inline-flex h-8 items-center gap-1 rounded border border-accent-cyan/45 bg-accent-cyan/10 px-2.5 font-label text-[12px] text-accent-cyan transition-colors hover:bg-accent-cyan/20"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            download
                          </span>
                          <span>Save</span>
                        </button>
                      ) : null}

                      <button
                        type="button"
                        disabled={rowActionsLocked}
                        onClick={() => removeItem(item.id)}
                        aria-label={`Remove ${item.file.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded border border-transparent text-light-text-muted transition-colors hover:border-light-border hover:bg-light-background hover:text-light-on-background disabled:cursor-not-allowed disabled:opacity-40 dark:text-dark-text-muted dark:hover:border-dark-border dark:hover:bg-dark-background dark:hover:text-dark-on-background"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          close
                        </span>
                      </button>
                    </div>
                  </div>

                  {item.palette && item.palette.length > 0 ? (
                    <div className="flex flex-wrap gap-2 pt-xs">
                      {item.palette.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(hex).catch(() => {});
                            pushToast({ title: `Copied ${hex}`, variant: 'success' });
                          }}
                          className="flex items-center gap-1.5 rounded border border-light-border bg-light-background px-2 py-1 font-mono text-[11px] transition-colors hover:border-accent-cyan dark:border-dark-border dark:bg-dark-background-elevated"
                        >
                          <span className="h-3.5 w-3.5 rounded-sm border border-white/20" style={{ backgroundColor: hex }} />
                          <span>{hex}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}

        {/* DESIGNED ADVANCED SETTINGS PANEL */}
        <AdvancedSettingsPanel
          fields={profile.fields}
          values={settings}
          defaults={defaults}
          onChange={(k, v) => setSettings((prev) => ({ ...prev, [k]: v }))}
          onReset={() => setSettings(defaults)}
          commandPreview={commandPreview}
          previewLabel={isServer ? 'Pipeline Plan' : 'Pipeline Spec'}
          previewHideLabel={isServer ? 'Hide Plan' : 'Hide Spec'}
          previewTitle={isServer ? 'Server Pipeline Plan' : 'Output Pipeline Spec'}
          defaultOpen
        />
      </div>

      {/* RIGHT STICKY SUMMARY & RUN RAIL */}
      <aside className="lg:sticky lg:top-[88px] lg:col-span-4">
        <div className="overflow-hidden rounded-lg border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
          {/* Header */}
          <div className="flex items-center justify-between gap-sm border-b border-light-border px-lg py-md dark:border-dark-border">
            <span className="font-headline text-[15px] font-semibold text-light-on-background dark:text-dark-primary">
              Job Summary
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                isBrowserTool
                  ? 'border-spectral-green/35 bg-spectral-green/10 text-spectral-green'
                  : isServer
                    ? 'border-accent-cyan/35 bg-accent-cyan/10 text-accent-cyan'
                    : 'border-light-border bg-light-background text-light-text-muted dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-muted'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isBrowserTool
                    ? 'bg-spectral-green'
                    : isServer
                      ? 'bg-accent-cyan'
                      : 'bg-light-text-muted dark:bg-dark-text-muted'
                }`}
              />
              {isBrowserTool ? 'Live Local' : isServer ? 'Server Pipeline' : 'Unavailable'}
            </span>
          </div>

          {/* Readout Specs */}
          <div className="divide-y divide-light-border px-lg font-mono text-[12px] dark:divide-dark-border">
            <div className="flex items-center justify-between gap-sm py-3">
              <span className="text-light-text-muted dark:text-dark-text-muted">Conversion</span>
              <span className="font-medium text-light-on-background dark:text-dark-primary">
                {profile.sourceFormat && profile.targetFormat
                  ? `${profile.sourceFormat} â†’ ${profile.targetFormat}`
                  : profile.targetFormat || name}
              </span>
            </div>
            <div className="flex items-center justify-between gap-sm py-3">
              <span className="text-light-text-muted dark:text-dark-text-muted">Files</span>
              <span className="tabular-nums text-light-on-background dark:text-dark-primary">
                {items.length}
                {doneCount > 0 ? ` (${doneCount} done)` : ''}
              </span>
            </div>
            <div className="flex items-center justify-between gap-sm py-3">
              <span className="text-light-text-muted dark:text-dark-text-muted">Input Size</span>
              <span className="tabular-nums text-light-on-background dark:text-dark-primary">
                {formatBytes(totalInputBytes)}
              </span>
            </div>
            {totalOutputBytes > 0 ? (
              <div className="flex items-center justify-between gap-sm py-3">
                <span className="text-light-text-muted dark:text-dark-text-muted">Output Size</span>
                <span className="tabular-nums text-spectral-green">
                  {formatBytes(totalOutputBytes)}
                </span>
              </div>
            ) : null}
            {isServer && typeof creditCost === 'number' ? (
              <div className="flex items-center justify-between gap-sm py-3">
                <span className="text-light-text-muted dark:text-dark-text-muted">Credit Cost</span>
                <span className="tabular-nums text-light-on-background dark:text-dark-primary">
                  {creditCost > 0 ? `${creditCost} / file` : 'Free'}
                </span>
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-sm py-3">
              <span className="text-light-text-muted dark:text-dark-text-muted">Overrides</span>
              <span className={`tabular-nums ${customCount > 0 ? 'text-accent-cyan' : 'text-light-text-secondary dark:text-dark-text-secondary'}`}>
                {customCount} custom
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="space-y-sm border-t border-light-border p-lg dark:border-dark-border">
            {isServer && !firebaseUser ? (
              <div className="flex items-start gap-2 rounded-md border border-spectral-yellow/40 bg-spectral-yellow/10 px-3 py-2.5 text-[11.5px] leading-snug text-spectral-yellow">
                <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px]" aria-hidden="true">
                  lock
                </span>
                <span>
                  Sign in to run server conversions.{' '}
                  <Link
                    to={`/login?redirect=${encodeURIComponent(`/tools/${slug}`)}`}
                    className="font-semibold underline underline-offset-2 hover:text-accent-cyan"
                  >
                    Sign in
                  </Link>
                </span>
              </div>
            ) : null}

            <button
              type="button"
              disabled={items.length === 0 || processing || availability === 'MAINTENANCE'}
              onClick={handleRun}
              className="nyrven-primary-btn inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-light-primary px-lg font-label text-[14px] font-medium text-light-on-primary disabled:cursor-not-allowed disabled:opacity-40 dark:bg-dark-primary dark:text-dark-on-primary"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {processing ? 'progress_activity' : isBrowserTool ? 'bolt' : 'play_arrow'}
              </span>
              <span>
                {processing
                  ? isServer
                    ? 'Converting...'
                    : 'Processing...'
                  : profile.actionLabel}
              </span>
            </button>

            {completedBrowserItems.length > 1 ? (
              <button
                type="button"
                onClick={() => completedBrowserItems.forEach((item) => handleDownloadItem(item))}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border border-accent-cyan/45 bg-accent-cyan/10 px-lg font-label text-[13px] text-accent-cyan transition-colors hover:bg-accent-cyan/20"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  download_for_offline
                </span>
                <span>Download All ({completedBrowserItems.length})</span>
              </button>
            ) : null}

            {!isUnavailableEngine ? (
              <button
                type="button"
                onClick={() => setShowRailSpec((p) => !p)}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-light-border bg-light-background font-mono text-[11px] text-light-text-secondary transition-colors hover:border-light-border-strong dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-secondary dark:hover:border-dark-border-strong"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  terminal
                </span>
                <span>
                  {showRailSpec
                    ? isServer
                      ? 'Hide Pipeline Plan'
                      : 'Hide Command Spec'
                    : isServer
                      ? 'View Pipeline Plan'
                      : 'View Command Spec'}
                </span>
              </button>
            ) : null}

            {!isUnavailableEngine && showRailSpec ? (
              <div className="rounded-md border border-dark-border bg-[#0A0C10] p-3">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="font-mono text-[9.5px] uppercase tracking-widest text-dark-text-muted">
                    {isServer
                      ? 'Server Pipeline'
                      : profile.family === 'video' || profile.family === 'audio'
                        ? 'FFmpeg'
                        : 'Spec JSON'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(commandPreview ?? '').catch(() => {});
                      pushToast({
                        title: isServer ? 'Pipeline plan copied' : 'Spec copied',
                        variant: 'success',
                      });
                    }}
                    className="font-mono text-[10px] text-accent-cyan hover:underline"
                  >
                    Copy
                  </button>
                </div>
                <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all font-mono text-[10.5px] leading-relaxed text-[#A7F3D0]">
                  {commandPreview}
                </pre>
              </div>
            ) : null}
          </div>

          {/* Footer Note */}
          <div className="flex items-start gap-2 border-t border-light-border bg-light-background/50 px-lg py-3 text-[11.5px] leading-snug text-light-text-muted dark:border-dark-border dark:bg-dark-background/40 dark:text-dark-text-muted">
            <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-accent-cyan" aria-hidden="true">
              {isBrowserTool ? 'shield' : isServer ? 'cloud_sync' : 'block'}
            </span>
            <span>
              {isBrowserTool
                ? 'Files stay strictly on your device. Conversion executes locally with zero upload.'
                : isServer
                  ? 'Files upload to private temporary storage, convert on the managed server pipeline, and are deleted automatically. The server confirms the credit cost before the job starts.'
                  : 'This server pipeline is not available yet. No files are uploaded, converted, or downloaded.'}
            </span>
          </div>
        </div>
      </aside>
    </div>
  );
}
