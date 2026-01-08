'use client';

import React, { useState, useCallback } from 'react';
import { Upload, FileText, AlertCircle, CheckCircle, XCircle, Loader2, Download } from 'lucide-react';

interface AIAnalysisResult {
  pages: number;
  textPages: number;
  imagePages: number;
  blankPages: number;
  suspectedLabReports: number;
  suspectedRadiologyReports: number;
  suspectedPrescriptions: number;
  suspectedBills: number;
  suspectedDischargeSummaries: number;
  detectedComponents: {
    admissionRecord: 'present' | 'missing' | 'uncertain';
    dischargeSummary: 'present' | 'missing' | 'uncertain';
    labReports: 'present' | 'missing' | 'uncertain';
    radiologyReports: 'present' | 'missing' | 'uncertain';
    prescription: 'present' | 'missing' | 'uncertain';
    finalBill: 'present' | 'missing' | 'uncertain';
    itemizedBill: 'present' | 'missing' | 'uncertain';
    insuranceForm: 'present' | 'missing' | 'uncertain';
  };
  completenessScore: number;
  warnings: string[];
}

interface AnalysisResponse {
  success: boolean;
  data?: AIAnalysisResult;
  error?: string;
  metadata?: {
    fileName: string;
    fileSize: number;
    analyzedAt: string;
  };
}

export default function AIPDFAnalyzerPage() {
  const [file, setFile] = useState<File | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<AnalysisResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFileSelect = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
      setError(null);
      setResult(null);
    }
  }, []);

  const handleDrop = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const droppedFile = event.dataTransfer.files?.[0];
    if (droppedFile) {
      setFile(droppedFile);
      setError(null);
      setResult(null);
    }
  }, []);

  const handleDragOver = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
  }, []);

  const analyzeDocument = useCallback(async () => {
    if (!file) return;

    setAnalyzing(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append('pdf', file);

      const response = await fetch('/api/ai-pdf-analyze', {
        method: 'POST',
        body: formData,
      });

      const data: AnalysisResponse = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Analysis failed');
      }

      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed');
    } finally {
      setAnalyzing(false);
    }
  }, [file]);

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'present':
        return <CheckCircle className="w-5 h-5 text-green-500" />;
      case 'missing':
        return <XCircle className="w-5 h-5 text-red-500" />;
      case 'uncertain':
        return <AlertCircle className="w-5 h-5 text-yellow-500" />;
      default:
        return <AlertCircle className="w-5 h-5 text-gray-500" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'present':
        return 'text-green-600 bg-green-50 border-green-200';
      case 'missing':
        return 'text-red-600 bg-red-50 border-red-200';
      case 'uncertain':
        return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 80) return 'text-green-600';
    if (score >= 60) return 'text-yellow-600';
    if (score >= 40) return 'text-orange-600';
    return 'text-red-600';
  };

  const getScoreLabel = (score: number) => {
    if (score >= 80) return 'Excellent';
    if (score >= 60) return 'Good';
    if (score >= 40) return 'Fair';
    return 'Poor';
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center space-x-3">
              <div className="p-2 bg-blue-100 rounded-lg">
                <FileText className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Medical PDF Direct AI Analyzer</h1>
                <p className="text-sm text-gray-500">AI-powered medical document analysis</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-8">
        {/* Upload Section */}
        <div className="bg-white rounded-lg shadow-md p-6 mb-8">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Upload Medical PDF</h2>
          
          <div
            className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
              file ? 'border-blue-400 bg-blue-50' : 'border-gray-300 hover:border-gray-400'
            }`}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
          >
            <Upload className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            
            {file ? (
              <div className="space-y-2">
                <p className="text-lg font-medium text-gray-900">{file.name}</p>
                <p className="text-sm text-gray-500">
                  {(file.size / 1024 / 1024).toFixed(2)} MB
                </p>
                <button
                  onClick={() => {
                    setFile(null);
                    setResult(null);
                    setError(null);
                  }}
                  className="text-sm text-red-600 hover:text-red-800"
                >
                  Remove file
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-lg font-medium text-gray-900">
                  Drag & drop or click to upload medical PDF
                </p>
                <p className="text-sm text-gray-500">
                  Supports PDF files up to 15MB. AI analyzes document directly.
                </p>
                <input
                  type="file"
                  accept=".pdf"
                  onChange={handleFileSelect}
                  className="hidden"
                  id="pdf-upload"
                />
                <label
                  htmlFor="pdf-upload"
                  className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 cursor-pointer"
                >
                  Select PDF File
                </label>
              </div>
            )}
          </div>

          {file && (
            <div className="mt-6 flex justify-center">
              <button
                onClick={analyzeDocument}
                disabled={analyzing}
                className="inline-flex items-center px-6 py-3 border border-transparent text-base font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                    Analyzing with AI...
                  </>
                ) : (
                  <>
                    <FileText className="w-5 h-5 mr-2" />
                    Analyze Document
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Error Display */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-8">
            <div className="flex items-center">
              <AlertCircle className="w-5 h-5 text-red-500 mr-2" />
              <h3 className="text-lg font-medium text-red-800">Analysis Error</h3>
            </div>
            <p className="mt-2 text-red-700">{error}</p>
          </div>
        )}

        {/* Results Display */}
        {result && result.data && (
          <div className="space-y-8">
            {/* Analysis Summary */}
            <div className="bg-white rounded-lg shadow-md p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-6">AI Analysis Results</h2>
              
              {/* Page Statistics */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-sm text-gray-500">Total Pages</p>
                  <p className="text-2xl font-bold text-gray-900">{result.data.pages}</p>
                </div>
                <div className="bg-blue-50 rounded-lg p-4">
                  <p className="text-sm text-blue-500">Text Pages</p>
                  <p className="text-2xl font-bold text-blue-900">{result.data.textPages}</p>
                </div>
                <div className="bg-green-50 rounded-lg p-4">
                  <p className="text-sm text-green-500">Image Pages</p>
                  <p className="text-2xl font-bold text-green-900">{result.data.imagePages}</p>
                </div>
                <div className="bg-yellow-50 rounded-lg p-4">
                  <p className="text-sm text-yellow-500">Blank Pages</p>
                  <p className="text-2xl font-bold text-yellow-900">{result.data.blankPages}</p>
                </div>
                <div className="bg-purple-50 rounded-lg p-4">
                  <p className="text-sm text-purple-500">Completeness</p>
                  <p className={`text-2xl font-bold ${getScoreColor(result.data.completenessScore)}`}>
                    {result.data.completenessScore}%
                  </p>
                  <p className={`text-sm font-medium ${getScoreColor(result.data.completenessScore)}`}>
                    {getScoreLabel(result.data.completenessScore)}
                  </p>
                </div>
              </div>

              {/* Document Counts */}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-6">
                <div className="border rounded-lg p-4">
                  <p className="text-sm text-gray-500">Lab Reports</p>
                  <p className="text-xl font-bold text-gray-900">{result.data.suspectedLabReports}</p>
                </div>
                <div className="border rounded-lg p-4">
                  <p className="text-sm text-gray-500">Radiology Reports</p>
                  <p className="text-xl font-bold text-gray-900">{result.data.suspectedRadiologyReports}</p>
                </div>
                <div className="border rounded-lg p-4">
                  <p className="text-sm text-gray-500">Prescriptions</p>
                  <p className="text-xl font-bold text-gray-900">{result.data.suspectedPrescriptions}</p>
                </div>
                <div className="border rounded-lg p-4">
                  <p className="text-sm text-gray-500">Bills</p>
                  <p className="text-xl font-bold text-gray-900">{result.data.suspectedBills}</p>
                </div>
                <div className="border rounded-lg p-4">
                  <p className="text-sm text-gray-500">Discharge Summaries</p>
                  <p className="text-xl font-bold text-gray-900">{result.data.suspectedDischargeSummaries}</p>
                </div>
              </div>
            </div>

            {/* Component Status */}
            <div className="bg-white rounded-lg shadow-md p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Component Status</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {Object.entries(result.data.detectedComponents).map(([component, status]) => (
                  <div
                    key={component}
                    className={`border rounded-lg p-4 flex items-center justify-between ${getStatusColor(status)}`}
                  >
                    <div className="flex items-center">
                      {getStatusIcon(status)}
                      <span className="ml-3 font-medium capitalize">
                        {component.replace(/([A-Z])/g, ' $1').trim()}
                      </span>
                    </div>
                    <span className="text-sm font-medium capitalize">{status}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Warnings */}
            {result.data.warnings.length > 0 && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6">
                <h3 className="text-lg font-semibold text-yellow-800 mb-4">Warnings</h3>
                <ul className="space-y-2">
                  {result.data.warnings.map((warning, index) => (
                    <li key={index} className="flex items-start">
                      <AlertCircle className="w-5 h-5 text-yellow-500 mr-2 mt-0.5 flex-shrink-0" />
                      <span className="text-yellow-700">{warning}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Metadata */}
            {result.metadata && (
              <div className="bg-gray-50 rounded-lg p-4">
                <h3 className="text-sm font-medium text-gray-900 mb-2">Analysis Metadata</h3>
                <div className="text-sm text-gray-600 space-y-1">
                  <p><strong>File:</strong> {result.metadata.fileName}</p>
                  <p><strong>Size:</strong> {(result.metadata.fileSize / 1024 / 1024).toFixed(2)} MB</p>
                  <p><strong>Analyzed:</strong> {new Date(result.metadata.analyzedAt).toLocaleString()}</p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
