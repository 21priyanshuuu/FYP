'use client';

import React, { useState } from 'react';
import { DocumentAnalysisResult, DocumentStatus } from '@/lib/types/documentCheck';

interface DocumentCheckState {
  file: File | null;
  result: DocumentAnalysisResult | null;
  loading: boolean;
  error: string | null;
}

export default function DocumentCheckPage() {
  const [state, setState] = useState<DocumentCheckState>({
    file: null,
    result: null,
    loading: false,
    error: null,
  });

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setState(prev => ({
      ...prev,
      file: file ?? null,
      result: null,
      error: null,
    }));
  };

  const handleAnalyze = async () => {
    if (!state.file) return;

    setState(prev => ({ ...prev, loading: true, error: null }));

    try {
      const formData = new FormData();
      formData.append('file', state.file);

      const response = await fetch('/api/document-check', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => "");
        let errorMessage = `Request failed with status ${response.status}.`;
        
        try {
          const errorData = JSON.parse(errorText) as { errorMessage?: string } | null;
          if (errorData?.errorMessage) {
            errorMessage = errorData.errorMessage;
          }
        } catch {
          if (errorText) {
            errorMessage = errorText;
          }
        }
        
        throw new Error(errorMessage);
      }

      const data = await response.json();
      
      if (data.success && data.result) {
        setState(prev => ({
          ...prev,
          result: data.result,
          loading: false,
        }));
        
        // Save to localStorage for dashboard
        const savedAnalyses = localStorage.getItem('documentAnalyses');
        const analyses = savedAnalyses ? JSON.parse(savedAnalyses) : [];
        const newAnalysis = {
          id: Date.now().toString(),
          timestamp: new Date().toISOString(),
          completenessScore: data.result.completenessScore,
          fileName: state.file?.name || 'Unknown'
        };
        analyses.push(newAnalysis);
        localStorage.setItem('documentAnalyses', JSON.stringify(analyses.slice(-20))); // Keep last 20 analyses
      } else {
        throw new Error(data?.errorMessage || "Document analysis failed");
      }
    } catch (error) {
      console.error(error);
      setState(prev => ({
        ...prev,
        loading: false,
        error: error instanceof Error ? error.message : "Document analysis failed.",
      }));
    }
  };

  const getStatusIcon = (status: DocumentStatus) => {
    switch (status) {
      case 'present': return '✅';
      case 'missing': return '❌';
      case 'uncertain': return '⚠️';
      default: return '❓';
    }
  };

  const getStatusColor = (status: DocumentStatus) => {
    switch (status) {
      case 'present': return 'text-emerald-300';
      case 'missing': return 'text-red-300';
      case 'uncertain': return 'text-amber-300';
      default: return 'text-slate-400';
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 80) return 'text-emerald-300';
    if (score >= 60) return 'text-amber-300';
    if (score >= 40) return 'text-orange-300';
    return 'text-red-300';
  };

  const getScoreLabel = (score: number) => {
    if (score >= 80) return 'Complete';
    if (score >= 60) return 'Good';
    if (score >= 40) return 'Fair';
    return 'Poor';
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-slate-100 mb-2">
            📋 Medical PDF Completeness Checker
          </h1>
          <p className="text-slate-400 text-lg">
            Evaluate whether hospital medical records contain all required documents
          </p>
        </div>

        {/* Upload Section */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 mb-8 shadow-lg">
          <h2 className="text-xl font-semibold mb-4 text-slate-200">
            Upload Medical PDF
          </h2>
          
          <div className="space-y-4">
            <div className="group relative flex cursor-pointer flex-col items-start justify-center gap-2 rounded-xl border border-dashed border-slate-700 bg-slate-900/60 px-4 py-3 text-slate-400 transition hover:border-emerald-500/60 hover:bg-slate-900">
              <input
                type="file"
                accept=".pdf"
                onChange={handleFileChange}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
              <span className="font-medium text-slate-200">
                Drag & drop or click to upload medical PDF
              </span>
              <span className="text-sm text-slate-500">
                Supports PDF files up to 15MB. Analyzes document structure and completeness.
              </span>
              {state.file && (
                <span className="mt-2 rounded-full bg-emerald-500/10 px-3 py-1 text-sm font-mono text-emerald-300">
                  {state.file.name}
                </span>
              )}
            </div>

            {state.file && (
              <button
                onClick={handleAnalyze}
                disabled={state.loading}
                className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-6 py-3 text-sm font-medium text-emerald-200 transition hover:border-emerald-500/60 hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {state.loading ? "Analyzing..." : "🔍 Analyze Document"}
              </button>
            )}
          </div>

          {/* Error Display */}
          {state.error && (
            <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 p-4">
              <p className="text-red-200 font-medium">❌ {state.error}</p>
            </div>
          )}
        </div>

        {/* Results Section */}
        {state.result && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-lg">
            <h2 className="text-xl font-semibold mb-6 text-slate-200">
              Document Completeness Report
            </h2>

            {/* Summary Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
                <div className="text-sm text-slate-400 mb-1">Total Pages</div>
                <div className="text-2xl font-bold text-slate-200">{state.result.pages}</div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
                <div className="text-sm text-slate-400 mb-1">Text Pages</div>
                <div className="text-2xl font-bold text-slate-200">{state.result.textPages}</div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
                <div className="text-sm text-slate-400 mb-1">Image Pages</div>
                <div className="text-2xl font-bold text-slate-200">{state.result.imagePages}</div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
                <div className="text-sm text-slate-400 mb-1">Blank Pages</div>
                <div className="text-2xl font-bold text-slate-200">{state.result.blankPages}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
                <div className="text-sm text-slate-400 mb-1">Corrupted Pages</div>
                <div className="text-2xl font-bold text-slate-200">{state.result.corruptedPages}</div>
              </div>
              {state.result.aiReviewedPages !== undefined && (
                <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
                  <div className="text-sm text-slate-400 mb-1">AI Reviewed Pages</div>
                  <div className="text-2xl font-bold text-slate-200">{state.result.aiReviewedPages}</div>
                </div>
              )}
            </div>

            {/* Completeness Score */}
            <div className="text-center mb-6">
              <div className="inline-flex items-center gap-4 rounded-lg border border-slate-800 bg-slate-900/50 px-6 py-4">
                <span className="text-sm text-slate-400">Document Completeness Score:</span>
                <span className={`text-3xl font-bold ${getScoreColor(state.result.completenessScore)}`}>
                  {state.result.completenessScore} / 100
                </span>
                <span className={`ml-2 px-3 py-1 rounded-full text-sm font-medium ${getScoreColor(state.result.completenessScore)}`}>
                  {getScoreLabel(state.result.completenessScore)}
                </span>
              </div>
            </div>

            {/* Component Checklist */}
            <div className="mb-6">
              <h3 className="text-lg font-semibold mb-4 text-slate-200">Component Checklist</h3>
              <div className="rounded-lg border border-slate-800 bg-slate-900/50 overflow-hidden">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-slate-800">
                      <th className="text-left p-3 text-sm font-medium text-slate-400">Component</th>
                      <th className="text-center p-3 text-sm font-medium text-slate-400">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      { name: 'Admission Record', status: state.result.detectedComponents.admissionRecord },
                      { name: 'Discharge Summary', status: state.result.detectedComponents.dischargeSummary },
                      { name: 'Lab Reports', status: state.result.detectedComponents.labReports },
                      { name: 'Radiology Reports', status: state.result.detectedComponents.radiologyReports },
                      { name: 'Prescription', status: state.result.detectedComponents.prescription },
                      { name: 'Final Bill', status: state.result.detectedComponents.finalBill },
                      { name: 'Itemized Bill', status: state.result.detectedComponents.itemizedBill },
                      { name: 'Insurance Form', status: state.result.detectedComponents.insuranceForm },
                    ].map((component, index) => (
                      <tr key={index} className="border-b border-slate-800">
                        <td className="p-3 text-sm text-slate-300">{component.name}</td>
                        <td className={`text-center p-3 text-sm font-medium ${getStatusColor(component.status)}`}>
                          <span className="mr-2">{getStatusIcon(component.status)}</span>
                          {component.status.charAt(0).toUpperCase() + component.status.slice(1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Warning Banners */}
            {state.result.warnings && state.result.warnings.length > 0 && (
              <div className="space-y-3">
                {state.result.warnings.map((warning, index) => (
                  <div key={index} className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4">
                    <div className="flex items-center gap-2">
                      <span className="text-amber-200 font-medium">⚠️ {warning}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Raw Text Sample */}
            <div className="mt-6">
              <h3 className="text-lg font-semibold mb-3 text-slate-200">Extracted Text Sample</h3>
              <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
                <pre className="text-xs text-slate-400 font-mono whitespace-pre-wrap">
                  {state.result.rawExtractedText}
                </pre>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
