import React, { useState } from 'react'
import { FileText, Calendar, Eye, Building2, Sparkles, Layers } from 'lucide-react'

/**
 * Shared search-result row used on the main Search page, Clients detail page, and
 * Projects detail page. Renders the file name, highlighted query snippets, optional
 * structured spec table (collapsible), and metadata chips (date / project / category).
 *
 * The parent passes `onPreview` — the handler called when the row is clicked. The
 * parent decides what preview action to take (cad-preview route, office-preview
 * route, or the in-page PreviewModal).
 */
const SearchResult = ({ name, date, client, project, machine_category, power_hp, technical_model, chunk_text, snippets, structured_rows, score, query, onPreview, matchType, matchedTerms, totalTerms }) => {
    const [showSpecs, setShowSpecs] = useState(false)
    const ext = (name || '').split('.').pop().toLowerCase()

    let extColor = 'text-slate-500 border-slate-200 bg-slate-100'
    if (ext === 'pdf') extColor = 'text-red-600 border-red-200 bg-red-50'
    else if (['docx', 'doc'].includes(ext)) extColor = 'text-blue-600 border-blue-200 bg-blue-50'
    else if (['xlsx', 'xls', 'csv'].includes(ext)) extColor = 'text-primary border-primary/20 bg-primary/10'
    else if (ext === 'txt') extColor = 'text-amber-600 border-amber-200 bg-amber-50'
    else if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'tiff', 'tif'].includes(ext)) extColor = 'text-purple-600 border-purple-200 bg-purple-50'
    else if (['dwg', 'dxf', 'sldprt', 'sldasm', 'slddrw', 'prt', 'asm', 'ipt', 'iam', 'catpart', 'catproduct', '3ds', 'sat', 'fbx', 'dae', 'step', 'stp', 'iges', 'igs', 'stl', 'obj'].includes(ext)) extColor = 'text-orange-600 border-orange-200 bg-orange-50'

    const renderHighlightedText = (text, queryStr) => {
        if (!queryStr || !text) return text
        const terms = queryStr.trim().split(/\s+/).map(t => t.replace(/[^a-zA-Z0-9]/g, '')).filter(t => t.length > 2)
        if (terms.length === 0) return text
        const regex = new RegExp(`(${terms.join('|')})`, 'gi')
        const parts = text.split(regex)
        return parts.map((part, i) =>
            regex.test(part)
                ? <span key={i} className="bg-primary/20 text-primary font-semibold px-0.5 rounded">{part}</span>
                : part
        )
    }

    return (
        <div
            className="flex items-center gap-4 px-4 py-3.5 hover:bg-slate-50 transition-colors group cursor-pointer"
            onClick={onPreview}
        >
            <div className="w-9 h-9 bg-slate-100 rounded-lg flex items-center justify-center shrink-0 border border-slate-200">
                <FileText className="w-4 h-4 text-slate-400 group-hover:text-primary transition-colors" />
            </div>
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 mb-1">
                    <h3 className="text-sm text-slate-700 group-hover:text-slate-900 transition-colors truncate font-medium flex-1">{name}</h3>
                    <span className={`text-[10px] font-medium px-2 py-0.5 rounded border shrink-0 ${extColor}`}>{ext.toUpperCase()}</span>
                    {client && <span className="text-[10px] text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded shrink-0 hidden sm:inline">{client}</span>}
                </div>
                {Array.isArray(snippets) && snippets.length > 0 ? (
                    <div className="space-y-1 mb-1">
                        {snippets.slice(0, 3).map((sn, i) => (
                            <p key={i} className="text-xs text-slate-500 italic border-l-2 border-primary/30 pl-2 leading-snug">
                                {renderHighlightedText(sn.text || sn, query)}
                            </p>
                        ))}
                    </div>
                ) : chunk_text ? (
                    <p className="text-xs text-slate-500 italic truncate border-l-2 border-primary/30 pl-2 mb-1">
                        "{renderHighlightedText(chunk_text, query)}"
                    </p>
                ) : null}

                {/* Structured spec table — extracted via pdfplumber from the document's first page */}
                {Array.isArray(structured_rows) && structured_rows.length > 0 && (
                    <div className="mt-1.5 mb-1">
                        <button
                            type="button"
                            onClick={e => { e.stopPropagation(); setShowSpecs(s => !s) }}
                            className="inline-flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-primary hover:text-primary/80 transition-colors"
                        >
                            <Layers className="w-3 h-3" />
                            {showSpecs ? 'Hide' : 'Show'} spec table ({structured_rows.length})
                        </button>
                        {showSpecs && (
                            <div className="mt-1.5 border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
                                <table className="w-full text-[11px]">
                                    <tbody>
                                        {structured_rows.slice(0, 12).map((row, i) => (
                                            <tr key={i} className="border-b border-slate-200 last:border-b-0">
                                                <td className="px-2 py-1 text-slate-500 font-medium align-top w-2/5">
                                                    {renderHighlightedText(row.label || '', query)}
                                                </td>
                                                <td className="px-2 py-1 text-slate-700 align-top">
                                                    {renderHighlightedText(row.value || '', query)}
                                                </td>
                                            </tr>
                                        ))}
                                        {structured_rows.length > 12 && (
                                            <tr><td colSpan={2} className="px-2 py-1 text-[10px] text-slate-400 text-center italic">…and {structured_rows.length - 12} more</td></tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}
                <div className="flex flex-wrap items-center gap-3">
                    <span className="flex items-center gap-1 text-[11px] text-slate-400"><Calendar className="w-3 h-3" />{date}</span>
                    {project && <span className="flex items-center gap-1 text-[11px] text-slate-400"><Building2 className="w-3 h-3" />{project}</span>}
                    {machine_category && machine_category !== 'General Equipment' && (
                        <span className="flex items-center gap-1 text-[10px] text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded">
                            <Sparkles className="w-2.5 h-2.5" />{machine_category}
                        </span>
                    )}
                    {power_hp && <span className="text-[10px] text-blue-600 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">{power_hp} HP</span>}
                    {technical_model && <span className="text-[10px] text-slate-500 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">{technical_model}</span>}
                </div>
            </div>
            <div className="flex items-center gap-3 shrink-0">
                <div className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 group-hover:text-primary group-hover:border-primary/30 transition-all">
                    <Eye className="w-3.5 h-3.5" />
                </div>
            </div>
        </div>
    )
}

export default SearchResult
