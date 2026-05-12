import { create } from 'zustand';
import { getApiUrl, NGROK_HEADERS } from '../config/apiConfig';

// Module-level intervals survive React re-renders and page navigation
let batchPollInterval = null;
let uploadPollInterval = null;

function authHeaders() {
  return { ...NGROK_HEADERS, 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` };
}

const useUploadStore = create((set, get) => ({
  uploadQueue: [],
  bulkProcesses: [],
  isPolling: false,

  // Raw upload-status files (queue bar)
  uploadStatuses: [],

  // Batch ingestion tracking
  batchId: null,
  batchSummary: null,
  batchSessionInfo: null, // { autoDetect, clientName, projectName, totalSelected }

  // Notification bell
  notifications: [],

  // ── Upload-status polling (first bar) ──────────────────────────────────────
  startUploadPolling: () => {
    if (uploadPollInterval) return;
    get().syncUploadStatuses();
    uploadPollInterval = setInterval(async () => {
      await get().syncUploadStatuses();
      const { uploadStatuses } = get();
      const hasActive = uploadStatuses.some(
        f => f.status === 'processing' || f.queueState === 'pending'
      );
      if (!hasActive) {
        clearInterval(uploadPollInterval);
        uploadPollInterval = null;
      }
    }, 3000);
  },

  syncUploadStatuses: async () => {
    try {
      const res = await fetch(getApiUrl('/api/upload-status'), { headers: authHeaders() });
      if (!res.ok) return;
      const data = await res.json();
      if (data.success) {
        const files = Array.isArray(data.files) ? data.files : [];
        set({ uploadStatuses: files });
        set({
          bulkProcesses: files.map(p => ({
            id: p.jobId || p.id,
            name: p.fileName || 'Processing…',
            status: p.status,
            progress: p.progress || 0,
            error: p.error || null,
            timestamp: p.createdAt || p.updatedAt || Date.now()
          }))
        });
      }
    } catch {}
  },

  // ── Batch-summary polling (second bar) ─────────────────────────────────────
  // sessionInfo: { autoDetect, clientName, projectName, totalSelected }
  setBatchActive: (batchId, sessionInfo = {}) => {
    if (batchPollInterval) clearInterval(batchPollInterval);
    // Clear old summary immediately so stale data never shows for the new batch
    set({ batchId, batchSessionInfo: sessionInfo, batchSummary: null });
    get()._pollBatch(batchId);
    batchPollInterval = setInterval(() => get()._pollBatch(batchId), 3000);
  },

  _pollBatch: async (batchId) => {
    try {
      const res = await fetch(
        getApiUrl(`/api/upload/batch-summary/${batchId}`),
        { headers: authHeaders() }
      );
      if (!res.ok) return;
      const data = await res.json();
      if (!data.success) return;

      const prev = get().batchSummary;
      set({ batchSummary: data });

      // Batch just finished — only fire once, when it transitions from active→done
      // prev===null means first poll: server may not have any entries yet, skip
      const wasActive = prev !== null && (prev.pending > 0 || prev.processing > 0);
      const justFinished = wasActive && data.pending === 0 && data.processing === 0 && data.total > 0;

      if (justFinished) {
        clearInterval(batchPollInterval);
        batchPollInterval = null;

        const info = get().batchSessionInfo || {};
        const note = {
          id: Date.now(),
          timestamp: Date.now(),
          batchId,
          completed: data.completed || 0,
          failed: data.failed || 0,
          total: data.total || 0,
          detectionMode: info.autoDetect ? 'auto' : 'manual',
          clientName: info.clientName || null,
          projectName: info.projectName || null,
          read: false
        };
        set(state => ({ notifications: [note, ...state.notifications] }));
      }
    } catch {}
  },

  clearBatch: () => {
    if (batchPollInterval) { clearInterval(batchPollInterval); batchPollInterval = null; }
    set({ batchId: null, batchSummary: null, batchSessionInfo: null });
  },

  markAllRead: () => {
    set(state => ({
      notifications: state.notifications.map(n => ({ ...n, read: true }))
    }));
  },

  removeNotification: (id) => {
    set(state => ({ notifications: state.notifications.filter(n => n.id !== id) }));
  },

  clearAllNotifications: () => set({ notifications: [] }),

  // ── Legacy / existing actions ───────────────────────────────────────────────
  addUpload: (id, name) => {
    set(state => ({
      uploadQueue: [...state.uploadQueue, { id, name, progress: 0, status: 'uploading' }]
    }));
  },

  updateProgress: (id, progress) => {
    set(state => ({
      uploadQueue: state.uploadQueue.map(u => u.id === id ? { ...u, progress } : u)
    }));
  },

  completeUpload: (id, success, error = null) => {
    set(state => ({
      uploadQueue: state.uploadQueue.map(u =>
        u.id === id ? { ...u, status: success ? 'indexed' : 'failed', error, progress: 100 } : u
      )
    }));
  },

  startBulkPolling: () => {
    if (get().isPolling) return;
    set({ isPolling: true });
    get().syncUploadStatuses();
    const intervalId = setInterval(() => {
      get().syncUploadStatuses();
      const state = get();
      const hasActive = state.bulkProcesses.some(
        p => p.status === 'pending' || p.status === 'processing' || p.status === 'waiting' || p.status === 'active'
      );
      const hasActiveUploads = state.uploadQueue.some(u => u.status === 'uploading');
      if (!hasActive && !hasActiveUploads) {
        clearInterval(intervalId);
        set({ isPolling: false });
      }
    }, 5000);
  },

  clearQueue: () => set({ uploadQueue: [] })
}));

export default useUploadStore;
