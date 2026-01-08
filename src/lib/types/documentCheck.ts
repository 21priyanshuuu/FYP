// Document Completeness Checker Types
// Separate from fraud detection system

export type DocumentStatus = 'present' | 'missing' | 'uncertain';

export interface DetectedComponents {
  admissionRecord: DocumentStatus;
  dischargeSummary: DocumentStatus;
  labReports: DocumentStatus;
  radiologyReports: DocumentStatus;
  prescription: DocumentStatus;
  finalBill: DocumentStatus;
  itemizedBill: DocumentStatus;
  insuranceForm: DocumentStatus;
}

export interface DocumentAnalysisResult {
  pages: number;
  imagePages: number;
  textPages: number;
  blankPages: number;
  suspectedLabReports: number;
  suspectedRadiologyReports: number;
  suspectedPrescriptions: number;
  suspectedBills: number;
  suspectedDischargeSummaries: number;
  corruptedPages: number;
  rawExtractedText: string;
  detectedComponents: DetectedComponents;
  completenessScore: number;
  aiReviewedPages?: number;
  warnings?: string[];
}

export interface AIPageReviewResult {
  pageType: 'discharge_summary' | 'lab_report' | 'radiology_report' | 'admission_note' | 'prescription' | 'billing_document' | 'general_paperwork' | 'unknown' | 'inconclusive';
  confidence: number; // 0-100
  reasoning: string;
}

export interface DocumentCheckRequest {
  file: File;
}

export interface DocumentCheckResponse {
  success: boolean;
  result?: DocumentAnalysisResult;
  errorMessage?: string;
}

export interface PageAnalysis {
  pageNumber: number;
  hasText: boolean;
  hasImages: boolean;
  isBlank: boolean;
  isCorrupted: boolean;
  textContent?: string;
  suspectedType?: string;
}

export interface CompletenessWeights {
  dischargeSummary: number; // 25 points
  clinicalReports: number; // 20 points  
  billingDocuments: number; // 25 points
  admissionRecord: number; // 15 points
  insuranceForm: number; // 10 points
  prescription: number; // 5 points
}
