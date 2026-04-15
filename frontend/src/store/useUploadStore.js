import { create } from 'zustand';
import { getApiUrl, NGROK_HEADERS } from '../config/apiConfig';

const useUploadStore = create((set, get) => ({
  uploadQueue: [],
  bulkProcesses: [],
  isPolling: false,

  // Add a standard upload to tracking
  addUpload: (id, name) => {
    set((state) => ({
      uploadQueue: [...state.uploadQueue, { id, name, progress: 0, status: 'uploading' }]
    }));
  },

  updateProgress: (id, progress) => {
    set((state) => ({
      uploadQueue: state.uploadQueue.map((u) => u.id === id ? { ...u, progress } : u)
    }));
  },

  completeUpload: (id, success, error = null) => {
    set((state) => ({
      uploadQueue: state.uploadQueue.map((u) => 
        u.id === id ? { ...u, status: success ? 'indexed' : 'failed', error, progress: 100 } : u
      )
    }));
  },

  // Bulk Processing Monitor Logic
  startBulkPolling: () => {
    if (get().isPolling) return;
    set({ isPolling: true });
    get().syncWithBackend();
    
    const intervalId = setInterval(() => {
      get().syncWithBackend();
      const state = get();
      
      // Determine if we should keep polling
      const hasActiveBulk = state.bulkProcesses.some(p => 
        p.status === 'pending' || p.status === 'processing' || p.status === 'waiting' || p.status === 'active'
      );
      const hasActiveUploads = state.uploadQueue.some(u => u.status === 'uploading');
      
      if (!hasActiveBulk && !hasActiveUploads) {
        clearInterval(intervalId);
        set({ isPolling: false });
      }
    }, 5000); // Polling every 5 seconds for stability
  },

  syncWithBackend: async () => {
    try {
      const response = await fetch(getApiUrl('/api/upload/status'), {
        headers: NGROK_HEADERS
      });
      
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      
      const data = await response.json();
      if (data && data.processes) {
        // Standardize the status format for the UI
        const activeProcesses = data.processes.map(p => ({
          id: p.id,
          name: p.file_name || (p.data && p.data.metadata && p.data.metadata.fileName) || 'Processing Asset...',
          status: p.status,
          error: p.error_message || p.failedReason,
          timestamp: p.created_at || p.timestamp || Date.now()
        }));
        
        set({ bulkProcesses: activeProcesses });
      }
    } catch (error) {
      console.error('[ZONE_SYNC_ERROR] Error:', error.message);
    }
  },

  clearQueue: () => set({ uploadQueue: [] })
}));

export default useUploadStore;
