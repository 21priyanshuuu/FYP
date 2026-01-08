'use client';

import React, { useState, useEffect, useRef } from 'react';
import { DocumentAnalysisResult } from '@/lib/types/documentCheck';

interface DashboardStats {
  totalAnalyses: number;
  averageCompleteness: number;
  highCompletenessCount: number;
  lowCompletenessCount: number;
  recentAnalyses: {
    id: string;
    timestamp: string;
    completenessScore: number;
    fileName: string;
  }[];
}

export default function DocumentDashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const statsRef = useRef(setStats);
  const loadingRef = useRef(setLoading);

  // Load dashboard stats from localStorage - this is safe for client-side only data
  const loadDashboardStats = () => {
    const savedAnalyses = localStorage.getItem('documentAnalyses');
    if (savedAnalyses) {
      const analyses = JSON.parse(savedAnalyses);
      const totalAnalyses = analyses.length;
      const averageCompleteness = totalAnalyses > 0 
        ? Math.round(analyses.reduce((sum: number, a: DocumentAnalysisResult) => sum + a.completenessScore, 0) / totalAnalyses)
        : 0;
      const highCompletenessCount = analyses.filter((a: DocumentAnalysisResult) => a.completenessScore >= 80).length;
      const lowCompletenessCount = analyses.filter((a: DocumentAnalysisResult) => a.completenessScore < 40).length;
      
      const newStats = {
        totalAnalyses,
        averageCompleteness,
        highCompletenessCount,
        lowCompletenessCount,
        recentAnalyses: analyses.slice(-5).reverse() // Last 5 analyses
      };
      statsRef.current(newStats);
    }
    loadingRef.current(false);
  };

  useEffect(() => {
    loadDashboardStats();
  }, []); // Empty dependency array since we're only reading from localStorage

  const getCompletenessColor = (score: number) => {
    if (score >= 80) return 'text-emerald-300';
    if (score >= 60) return 'text-amber-300';
    if (score >= 40) return 'text-orange-300';
    return 'text-red-300';
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Dashboard Content */}
      <div className="container mx-auto px-4 py-8">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-slate-100 mb-2">
            📊 Document Analysis Dashboard
          </h1>
          <p className="text-slate-400 text-lg">
            Overview of document completeness analyses and statistics
          </p>
        </div>

        {loading ? (
          <div className="text-center py-12">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-500"></div>
            <p className="mt-4 text-slate-400">Loading dashboard data...</p>
          </div>
        ) : stats ? (
          <div className="space-y-6">
            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-6">
                <div className="text-sm text-slate-400 mb-1">Total Analyses</div>
                <div className="text-3xl font-bold text-slate-200">{stats.totalAnalyses}</div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-6">
                <div className="text-sm text-slate-400 mb-1">Average Completeness</div>
                <div className={`text-3xl font-bold ${getCompletenessColor(stats.averageCompleteness)}`}>
                  {stats.averageCompleteness}%
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-6">
                <div className="text-sm text-slate-400 mb-1">High Completeness (80%+)</div>
                <div className="text-3xl font-bold text-emerald-300">{stats.highCompletenessCount}</div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-6">
                <div className="text-sm text-slate-400 mb-1">Low Completeness (&lt;40%)</div>
                <div className="text-3xl font-bold text-red-300">{stats.lowCompletenessCount}</div>
              </div>
            </div>

            {/* Recent Analyses Table */}
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-6">
              <h2 className="text-xl font-semibold mb-4 text-slate-200">Recent Document Analyses</h2>
              
              {stats.recentAnalyses.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-800">
                        <th className="text-left p-3 text-slate-400">File Name</th>
                        <th className="text-center p-3 text-slate-400">Score</th>
                        <th className="text-center p-3 text-slate-400">Status</th>
                        <th className="text-left p-3 text-slate-400">Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.recentAnalyses.map((analysis, index) => (
                        <tr key={index} className="border-b border-slate-800">
                          <td className="p-3 text-slate-300">{analysis.fileName}</td>
                          <td className={`text-center p-3 font-medium ${getCompletenessColor(analysis.completenessScore)}`}>
                            {analysis.completenessScore}%
                          </td>
                          <td className="text-center p-3">
                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                              analysis.completenessScore >= 80 ? 'bg-emerald-500/10 text-emerald-200' :
                              analysis.completenessScore >= 60 ? 'bg-amber-500/10 text-amber-200' :
                              analysis.completenessScore >= 40 ? 'bg-orange-500/10 text-orange-200' :
                              'bg-red-500/10 text-red-200'
                            }`}>
                              {analysis.completenessScore >= 80 ? 'Complete' :
                               analysis.completenessScore >= 60 ? 'Good' :
                               analysis.completenessScore >= 40 ? 'Fair' : 'Poor'}
                            </span>
                          </td>
                          <td className="p-3 text-slate-400">{new Date(analysis.timestamp).toLocaleDateString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-8 text-slate-400">
                  <p>No document analyses found. Upload a PDF to get started.</p>
                  <a 
                    href="/document-check" 
                    className="inline-flex items-center space-x-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors"
                  >
                    <span>📋 Upload First Document</span>
                  </a>
                </div>
              )}
            </div>

            {/* Quick Actions */}
            <div className="text-center">
              <a 
                href="/document-check" 
                className="inline-flex items-center space-x-2 px-6 py-3 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors text-lg font-medium"
              >
                <span>📋 Analyze New Document</span>
              </a>
            </div>
          </div>
        ) : (
          <div className="text-center py-12">
            <div className="text-slate-400">
              <p className="mb-4">Unable to load dashboard data.</p>
              <button 
                onClick={() => window.location.reload()}
                className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors"
              >
                Retry
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
