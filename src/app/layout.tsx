'use client';

import React from 'react';
import "./globals.css";

interface LayoutProps {
  children: React.ReactNode;
}

export default function RootLayout({ children }: LayoutProps) {
  return (
    <html lang="en">
      <body className="antialiased">
        <div className="min-h-screen bg-slate-950 text-slate-100">
          {/* Taskbar Navigation */}
          <nav className="bg-slate-900 border-b border-slate-800">
            <div className="container mx-auto px-4 py-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-8">
                  <a 
                    href="/document-check" 
                    className="flex items-center space-x-2 px-3 py-2 rounded-lg text-slate-300 hover:bg-slate-800 transition-colors"
                  >
                    <span className="text-xl">📋</span>
                    <span className="font-medium">Document Check</span>
                  </a>
                  <a 
                    href="/document-dashboard" 
                    className="flex items-center space-x-2 px-3 py-2 rounded-lg text-slate-300 hover:bg-slate-800 transition-colors"
                  >
                    <span className="text-xl">📊</span>
                    <span className="font-medium">Dashboard</span>
                  </a>
                  <a 
                    href="/ai-pdf-analyzer" 
                    className="flex items-center space-x-2 px-3 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors"
                  >
                    <span className="text-xl">🤖</span>
                    <span className="font-medium">AI Analyzer</span>
                  </a>
                </div>
                
                <div className="text-sm text-slate-500">
                  Medical Document Completeness System
                </div>
              </div>
            </div>
          </nav>

          {/* Main Content */}
          <main className="flex-1">
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
