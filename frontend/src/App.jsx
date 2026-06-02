import React, { useState, useEffect } from 'react'
import { Sidebar } from './components/Sidebar'
import Header from './components/Header'
import { Navigate, Routes, Route, useLocation } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import Dashboard from './pages/Dashboard'
import SearchPage from './pages/Search'
import UploadPage from './pages/Upload'
import PreviewPage from './pages/PreviewPage'
import CadPreview from './pages/CadPreview'
import OfficePreview from './pages/OfficePreview'
import AdminPanel from './pages/AdminPanel'
import RecentFiles from './pages/RecentFiles'
import ClientsPage, { ClientFolderPage } from './pages/Clients'
import ProjectsPage, { ProjectFolderPage } from './pages/Projects'
import SettingsPage from './pages/Settings'
import Login from './pages/Login'
import HelpPage from './pages/Help'
import RoleProtectedRoute from './components/RoleProtectedRoute'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Toaster } from 'react-hot-toast'
import useUploadStore from './store/useUploadStore'
import { Loader2, CheckCircle, ChevronDown, ChevronUp, X, Sparkles } from 'lucide-react'

function UploadProgressFloat() {
    const { uploadStatuses, batchSummary, clearBatch } = useUploadStore()
    const location = useLocation()
    const [minimized, setMinimized] = useState(false)

    // Don't show on the upload page — it already shows inline
    if (location.pathname === '/upload') return null

    const processingFiles = uploadStatuses.filter(f => f.status === 'processing')
    const queuePending = uploadStatuses.filter(f => f.queueState === 'pending' || f.status === 'processing').length
    const queueDone = uploadStatuses.filter(f => f.status === 'completed').length
    const queueFailed = uploadStatuses.filter(f => f.status === 'failed').length
    const uploadProgress = processingFiles.length > 0
        ? Math.round(processingFiles.reduce((s, f) => s + (Number(f.progress) || 0), 0) / processingFiles.length)
        : 0

    const hasUploadActivity = processingFiles.length > 0 || queuePending > 0
    const hasBatch = batchSummary && batchSummary.total > 0
    const batchDone = hasBatch && batchSummary.pending === 0 && batchSummary.processing === 0

    if (!hasUploadActivity && !hasBatch) return null

    return (
        <div className="fixed bottom-4 right-4 z-50 w-72 shadow-2xl rounded-xl border border-slate-200 bg-white overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-3 py-2 bg-primary/5 border-b border-slate-200">
                <div className="flex items-center gap-2">
                    {batchDone
                        ? <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
                        : <Loader2 className="w-3.5 h-3.5 text-primary animate-spin" />}
                    <span className="text-xs font-semibold text-slate-700">
                        {batchDone ? 'Ingestion complete' : 'Uploading in background…'}
                    </span>
                </div>
                <div className="flex items-center gap-1">
                    <button onClick={() => setMinimized(m => !m)} className="p-1 text-slate-400 hover:text-slate-700 transition-colors">
                        {minimized ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    {batchDone && (
                        <button onClick={clearBatch} className="p-1 text-slate-400 hover:text-red-500 transition-colors">
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>
            </div>

            {!minimized && (
                <div className="px-3 py-3 space-y-3">
                    {/* Upload queue bar */}
                    {hasUploadActivity && (
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] text-slate-500">Transfer</span>
                                <span className="text-[11px] font-mono text-primary">{uploadProgress}%</span>
                            </div>
                            <div className="h-1 bg-slate-200 rounded-full overflow-hidden">
                                <div className="h-full bg-primary transition-all duration-700 rounded-full" style={{ width: `${uploadProgress}%` }} />
                            </div>
                            <div className="flex items-center gap-3 text-[10px] text-slate-500">
                                <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block" />{queuePending} queued</span>
                                <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-primary inline-block" />{queueDone} done</span>
                                {queueFailed > 0 && <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-red-400 inline-block" />{queueFailed} failed</span>}
                            </div>
                        </div>
                    )}

                    {/* Batch ingestion bar */}
                    {hasBatch && (
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-1">
                                    <Sparkles className="w-3 h-3 text-primary" />
                                    <span className="text-[11px] text-slate-500">Ingestion</span>
                                </div>
                                <span className="text-[11px] font-mono text-primary">{batchSummary.progress}%</span>
                            </div>
                            <div className="h-1 bg-slate-200 rounded-full overflow-hidden">
                                <div className="h-full bg-primary transition-all duration-500 rounded-full" style={{ width: `${batchSummary.progress}%` }} />
                            </div>
                            <div className="flex items-center gap-3 text-[10px] text-slate-500">
                                <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block" />{batchSummary.pending} pending</span>
                                <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-blue-400 inline-block" />{batchSummary.processing} processing</span>
                                <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />{batchSummary.completed} done</span>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}



function App() {
    const location = useLocation();
    const isLoginPage = location.pathname === '/login';

    const [isSidebarOpen, setIsSidebarOpen] = useState(!isLoginPage);

    useEffect(() => {
        setIsSidebarOpen(!isLoginPage);
    }, [isLoginPage]);

    if (isLoginPage) {
        return (
            <div className="min-h-screen bg-slate-50">
                <Toaster position="top-right" />
                <Routes>
                    <Route path="/login" element={<Login />} />
                    <Route path="*" element={<Navigate to="/login" replace />} />
                </Routes>
            </div>
        );
    }

    return (
        <div className="flex h-screen bg-premium-gradient overflow-hidden">
            <Toaster position="top-right" reverseOrder={false} />
            <UploadProgressFloat />
            <Sidebar isOpen={isSidebarOpen} />

            <div className={`flex-1 flex flex-col min-h-0 transition-all duration-300 ${isSidebarOpen ? 'ml-60' : 'ml-0'}`}>
                <Header onMenuClick={() => setIsSidebarOpen(p => !p)} />

                <main className="flex-1 overflow-y-auto p-6">
                    <ErrorBoundary>
                        <Routes>
                            <Route path="/"          element={<RoleProtectedRoute><ErrorBoundary><Dashboard /></ErrorBoundary></RoleProtectedRoute>} />
                            <Route path="/search"    element={<RoleProtectedRoute><ErrorBoundary><SearchPage /></ErrorBoundary></RoleProtectedRoute>} />
                            <Route path="/upload"    element={<RoleProtectedRoute><ErrorBoundary><UploadPage /></ErrorBoundary></RoleProtectedRoute>} />
                            <Route path="/preview/:id"       element={<RoleProtectedRoute><ErrorBoundary><PreviewPage /></ErrorBoundary></RoleProtectedRoute>} />
                            <Route path="/cad-preview/:fileId" element={<RoleProtectedRoute><ErrorBoundary><CadPreview /></ErrorBoundary></RoleProtectedRoute>} />
                            <Route path="/office-preview/:fileId" element={<RoleProtectedRoute><ErrorBoundary><OfficePreview /></ErrorBoundary></RoleProtectedRoute>} />
                            <Route path="/help"      element={<RoleProtectedRoute><ErrorBoundary><HelpPage /></ErrorBoundary></RoleProtectedRoute>} />
                            <Route path="/recent"    element={<RoleProtectedRoute><ErrorBoundary><RecentFiles /></ErrorBoundary></RoleProtectedRoute>} />
                            <Route path="/clients"   element={<RoleProtectedRoute><ErrorBoundary><ClientsPage /></ErrorBoundary></RoleProtectedRoute>} />
                            <Route path="/clients/:clientName" element={<RoleProtectedRoute><ErrorBoundary><ClientFolderPage /></ErrorBoundary></RoleProtectedRoute>} />
                            <Route path="/clients/:clientName/folder/:folderId" element={<RoleProtectedRoute><ErrorBoundary><ClientFolderPage /></ErrorBoundary></RoleProtectedRoute>} />
                            <Route path="/projects"  element={<RoleProtectedRoute><ErrorBoundary><ProjectsPage /></ErrorBoundary></RoleProtectedRoute>} />
                            <Route path="/projects/:projectName" element={<RoleProtectedRoute><ErrorBoundary><ProjectFolderPage /></ErrorBoundary></RoleProtectedRoute>} />
                            <Route path="/projects/:projectName/folder/:folderId" element={<RoleProtectedRoute><ErrorBoundary><ProjectFolderPage /></ErrorBoundary></RoleProtectedRoute>} />
                            <Route path="/admin"     element={<RoleProtectedRoute allowedRoles={['admin']}><ErrorBoundary><AdminPanel /></ErrorBoundary></RoleProtectedRoute>} />
                            <Route path="/settings"  element={<RoleProtectedRoute allowedRoles={['admin']}><ErrorBoundary><SettingsPage /></ErrorBoundary></RoleProtectedRoute>} />
                            <Route path="*"          element={<Navigate to="/" replace />} />
                        </Routes>
                    </ErrorBoundary>
                </main>
            </div>
        </div>
    );
}

export default App;
