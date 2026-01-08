import { DocumentAnalysisResult, PageAnalysis, DetectedComponents, DocumentStatus, CompletenessWeights } from '@/lib/types/documentCheck';

// Rule-based patterns for document detection
const DOCUMENT_PATTERNS = {
  admissionRecord: {
    keywords: ['admission', 'registration', 'patient details', 'uhid', 'patient id', 'opd', 'ipd', 'patient name', 'age', 'gender', 'address', 'phone', 'emergency', 'next of kin', 'guardian', 'date of admission', 'time of admission'],
    patterns: [/admission\s+form/i, /registration\s+card/i, /patient\s+details/i, /patient\s+information/i]
  },
  dischargeSummary: {
    keywords: ['discharge', 'summary', 'final diagnosis', 'treatment summary', 'outcome', 'discharged', 'final report', 'course in hospital', 'condition on discharge', 'advice', 'follow up'],
    patterns: [/discharge\s+summary/i, /final\s+report/i, /treatment\s+summary/i, /discharge\s+certificate/i]
  },
  labReports: {
    keywords: ['lab', 'laboratory', 'blood test', 'pathology', 'biochemistry', 'hematology', 'test results', 'investigation', 'specimen', 'sample', 'report', 'values', 'reference range'],
    patterns: [/lab\s+report/i, /blood\s+test/i, /pathology\s+report/i, /laboratory\s+report/i]
  },
  radiologyReports: {
    keywords: ['x-ray', 'ct scan', 'mri', 'ultrasound', 'radiology', 'imaging', 'scan', 'report', 'findings', 'impression', 'conclusion', 'radiograph', 'sonography'],
    patterns: [/x\s*ray/i, /ct\s+scan/i, /mri/i, /ultrasound/i, /radiology\s+report/i]
  },
  prescription: {
    keywords: ['prescription', 'medicines', 'drugs', 'dosage', 'rx', 'medication', 'tablet', 'capsule', 'syrup', 'injection', 'frequency', 'duration', 'before food', 'after food'],
    patterns: [/prescription/i, /rx\s*/i, /medicines?\s+prescribed/i, /drug\s+prescription/i]
  },
  billingDocuments: {
    keywords: ['bill', 'invoice', 'amount', 'charges', 'payment', 'receipt', 'total', 'subtotal', 'tax', 'discount', 'net amount', 'due', 'paid', 'hospital charges', 'room charges', 'doctor fees'],
    patterns: [/final\s+bill/i, /invoice\s*/i, /total\s+amount/i, /hospital\s+bill/i]
  },
  insuranceForm: {
    keywords: ['insurance', 'claim', 'tpa', 'policy', 'cashless', 'authorization', 'pre-authorization', 'claim form', 'policy number', 'insurance company', 'third party administrator'],
    patterns: [/insurance\s+claim/i, /tpa\s+form/i, /policy\s+details/i, /claim\s+form/i]
  }
};

const COMPLETENESS_WEIGHTS: CompletenessWeights = {
  dischargeSummary: 25, // Critical - required for discharge
  clinicalReports: 20,  // Important - at least one clinical report
  billingDocuments: 25, // Critical - billing is essential
  admissionRecord: 15, // Important - establishes patient context
  insuranceForm: 10,  // Nice to have - for insurance processing
  prescription: 5,     // Nice to have - medication details
};

export class PDFAnalyzer {
  /**
   * Analyze PDF using rule-based logic (no AI)
   */
  static async analyzePDF(buffer: Buffer): Promise<DocumentAnalysisResult> {
    console.log('🔍 PDF Analysis Started');
    console.log('📊 Buffer size:', buffer.length, 'bytes');
    
    try {
      // Extract text from PDF - use a more robust approach
      console.log('📝 Starting text extraction...');
      const text = await this.extractTextFromPDF(buffer);
      console.log('📄 Extracted text length:', text.length, 'characters');
      console.log('📝 First 200 chars:', text.substring(0, 200));
      
      // If no text extracted, create a basic analysis
      if (!text || text.trim().length === 0) {
        console.log('⚠️ No text extracted, creating basic analysis');
        return this.createBasicAnalysis(buffer);
      }
      
      // Better page estimation based on content
      const pageCount = Math.max(1, Math.ceil(text.length / 1500));
      console.log('📄 Estimated page count:', pageCount);
      
      console.log('🔍 Analyzing pages...');
      const pages = this.analyzePages(text, pageCount);
      console.log('📊 Pages analyzed:', pages.length);
      console.log('📊 Page details:', pages.map(p => ({
        page: p.pageNumber,
        hasText: p.hasText,
        isBlank: p.isBlank,
        isCorrupted: p.isCorrupted,
        suspectedType: p.suspectedType
      })));
      
      console.log('🔍 Detecting document types...');
      const detectedComponents = this.detectDocumentTypes(pages);
      console.log('📋 Detected components:', detectedComponents);
      
      console.log('🧮 Calculating completeness score...');
      const completenessScore = this.calculateCompletenessScore(detectedComponents);
      console.log('📊 Completeness score:', completenessScore);
      
      const result = {
        pages: pageCount,
        imagePages: 0, // Would need image extraction to detect
        textPages: pages.filter(p => p.hasText).length,
        blankPages: pages.filter(p => p.isBlank).length,
        suspectedLabReports: detectedComponents.labReports === 'present' ? 1 : 0,
        suspectedRadiologyReports: detectedComponents.radiologyReports === 'present' ? 1 : 0,
        suspectedPrescriptions: detectedComponents.prescription === 'present' ? 1 : 0,
        suspectedBills: detectedComponents.finalBill === 'present' ? 1 : 0,
        suspectedDischargeSummaries: detectedComponents.dischargeSummary === 'present' ? 1 : 0,
        corruptedPages: pages.filter(p => p.isCorrupted).length,
        rawExtractedText: text.substring(0, 500) + '...',
        detectedComponents,
        completenessScore,
        warnings: this.generateWarnings(detectedComponents, pages)
      };
      
      console.log('✅ Final analysis result:', result);
      console.log('🔍 PDF Analysis Completed');
      return result;
    } catch (error) {
      console.error('❌ PDF Analysis Error:', error);
      throw new Error(`PDF analysis failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Extract text from PDF with enhanced regex-based methods
   */
  private static async extractTextFromPDF(buffer: Buffer): Promise<string> {
    console.log('🔧 Starting enhanced PDF text extraction...');
    
    try {
      // Method 1: Try to decode as UTF-8 and filter out PDF structure
      console.log('📝 Method 1: Enhanced UTF-8 decoding...');
      const text = buffer.toString('utf-8');
      
      // Enhanced PDF structure filtering
      let filteredText = text;
      
      // Remove PDF objects and streams
      filteredText = filteredText.replace(/\d+\s+0\s+obj[\s\S]*?endobj/g, '');
      filteredText = filteredText.replace(/stream[\s\S]*?endstream/g, '');
      filteredText = filteredText.replace(/<<[\s\S]*?>>/g, '');
      
      // Remove PDF dictionaries and arrays
      filteredText = filteredText.replace(/\[[\s\S]*?\]/g, '');
      filteredText = filteredText.replace(/\/\w+\s*/g, '');
      
      // Extract text from parentheses and brackets
      const parenText = filteredText.match(/\(([^)]*)\)/g);
      const bracketText = filteredText.match(/\[([^\]]*)\]/g);
      const angleText = filteredText.match(/<([^>]*)>/g);
      
      let extractedText = '';
      
      if (parenText) {
        extractedText += parenText.map(match => match.slice(1, -1)).join(' ');
      }
      if (bracketText) {
        extractedText += bracketText.map(match => match.slice(1, -1)).join(' ');
      }
      if (angleText) {
        extractedText += angleText.map(match => match.slice(1, -1)).join(' ');
      }
      
      // Clean up the extracted text
      extractedText = extractedText.replace(/\\[nrtf]/g, ' ');
      extractedText = extractedText.replace(/\s+/g, ' ').trim();
      
      console.log('📝 Extracted text length:', extractedText.length);
      console.log('📝 Extracted text preview:', extractedText.substring(0, 200));
      
      // Check if we got meaningful text
      if (this.isValidText(extractedText)) {
        console.log('✅ Enhanced extraction successful');
        return extractedText;
      }
      
      console.log('⚠️ Enhanced extraction not sufficient, trying basic methods...');
      return this.fallbackTextExtraction(buffer);
      
    } catch (error) {
      console.error('❌ Enhanced extraction failed:', error);
      console.log('⚠️ Using fallback text extraction...');
      return this.fallbackTextExtraction(buffer);
    }
  }

  /**
   * Fallback text extraction method
   */
  private static fallbackTextExtraction(buffer: Buffer): string {
    console.log('🔧 Using fallback text extraction...');
    
    try {
      // Method 1: Try to decode as UTF-8 (for simple PDFs)
      console.log('📝 Method 1: UTF-8 decoding...');
      const text = buffer.toString('utf-8');
      console.log('📝 UTF-8 text length:', text.length);
      
      // Check if we got meaningful text (not just PDF structure)
      if (this.isValidText(text)) {
        console.log('✅ UTF-8 extraction successful');
        return text;
      }
      
      console.log('⚠️ UTF-8 text not valid, trying Method 2...');
      // Method 2: Try to extract text between stream objects (basic PDF parsing)
      return this.extractFromPDFStreams(buffer);
      
    } catch (error) {
      console.error('❌ Fallback text extraction failed:', error);
      // Fallback: Return empty text to trigger basic analysis
      return '';
    }
  }

  /**
   * Check if extracted text is valid content (not PDF structure)
   */
  private static isValidText(text: string): boolean {
    console.log('🔍 Validating extracted text...');
    
    // Check for PDF header markers first
    if (text.startsWith('%PDF-')) {
      console.log('❌ Text starts with PDF header - invalid');
      return false;
    }
    
    // Filter out PDF-specific markers
    const pdfMarkers = ['obj', 'endobj', 'stream', 'endstream', 'xref', 'trailer', '/Type', '/Subtype', '/Width', '/Height'];
    const markerCount = pdfMarkers.filter(marker => text.includes(marker)).length;
    console.log('📊 PDF marker count:', markerCount);
    
    // If too many PDF markers, it's likely raw PDF content
    if (markerCount > 3) {
      console.log('❌ Too many PDF markers, text is invalid');
      return false;
    }
    
    // Check for binary/encoded content
    const binaryChars = text.match(/[^\x20-\x7E]/g);
    const binaryRatio = binaryChars ? binaryChars.length / text.length : 0;
    console.log('📊 Binary character ratio:', binaryRatio);
    
    if (binaryRatio > 0.3) {
      console.log('❌ Too many binary characters, text is invalid');
      return false;
    }
    
    // Check for meaningful content (words, not just special chars)
    const words = text.match(/\b[a-zA-Z]+\b/g);
    const wordCount = words ? words.length : 0;
    console.log('📊 Word count:', wordCount);
    
    const isValid = !!(words && words.length > 5);
    console.log('✅ Text validation result:', isValid);
    return isValid;
  }

  /**
   * Basic extraction from PDF streams
   */
  private static extractFromPDFStreams(buffer: Buffer): string {
    console.log('🔧 Method 2: PDF stream extraction...');
    const text = buffer.toString('utf-8');
    
    // First, try to find actual text content between PDF operators
    console.log('🔍 Looking for PDF text operators...');
    
    // Method 1: Extract text between BT and ET operators (begin text/end text)
    const textMatches = text.match(/BT\s*([^]*?)\s*ET/g);
    if (textMatches && textMatches.length > 0) {
      console.log('✅ Found BT/ET text matches:', textMatches.length);
      const extracted = textMatches.map(match => match.replace(/BT\s*|\s*ET/g, '')).join(' ');
      console.log('📝 BT/ET extracted text length:', extracted.length);
      console.log('📝 BT/ET text preview:', extracted.substring(0, 200));
      return extracted;
    }
    
    // Method 2: Extract text between parentheses (common in PDFs)
    console.log('🔍 Looking for text in parentheses...');
    const parenMatches = text.match(/\(([^)]+)\)/g);
    if (parenMatches && parenMatches.length > 0) {
      console.log('✅ Found parentheses text matches:', parenMatches.length);
      const extracted = parenMatches.map(match => match.slice(1, -1)).join(' ');
      console.log('📝 Parentheses extracted text length:', extracted.length);
      console.log('📝 Parentheses text preview:', extracted.substring(0, 200));
      return extracted;
    }
    
    // Method 3: Look for text strings (Tj operator)
    console.log('🔍 Looking for Tj text strings...');
    const tjMatches = text.match(/\(([^)]*)\)\s*Tj/g);
    if (tjMatches && tjMatches.length > 0) {
      console.log('✅ Found Tj text matches:', tjMatches.length);
      const extracted = tjMatches.map(match => match.slice(1, -2)).join(' ');
      console.log('📝 Tj extracted text length:', extracted.length);
      console.log('📝 Tj text preview:', extracted.substring(0, 200));
      return extracted;
    }
    
    // Method 4: Try to find readable text by filtering out PDF structure
    console.log('🔍 Trying to filter out PDF structure...');
    let filtered = text;
    
    // Remove common PDF structure elements
    filtered = filtered.replace(/%PDF-\d\.\d\s*/g, '');
    filtered = filtered.replace(/\d+\s+0\s+obj\s*<<.*?>>\s*endobj/g, '');
    filtered = filtered.replace(/stream\s*[\s\S]*?\s*endstream/g, '');
    filtered = filtered.replace(/<<.*?>>/g, '');
    filtered = filtered.replace(/\[.*?\]/g, '');
    filtered = filtered.replace(/\/\w+\s*/g, '');
    
    // Clean up whitespace
    filtered = filtered.replace(/\s+/g, ' ').trim();
    
    if (filtered.length > 50) {
      console.log('✅ Filtered text extraction successful');
      console.log('📝 Filtered text length:', filtered.length);
      console.log('📝 Filtered text preview:', filtered.substring(0, 200));
      return filtered;
    }
    
    console.log('❌ No text found in PDF streams');
    return '';
  }

  /**
   * Create basic analysis when text extraction fails
   */
  private static createBasicAnalysis(buffer: Buffer): DocumentAnalysisResult {
    const pageCount = Math.max(1, Math.floor(buffer.length / 10000)); // Rough estimate
    
    return {
      pages: pageCount,
      imagePages: Math.floor(pageCount * 0.3), // Assume some pages have images
      textPages: Math.floor(pageCount * 0.7), // Assume some have text
      blankPages: 0,
      suspectedLabReports: 0,
      suspectedRadiologyReports: 0,
      suspectedPrescriptions: 0,
      suspectedBills: 0,
      suspectedDischargeSummaries: 0,
      corruptedPages: 0,
      rawExtractedText: 'Unable to extract text from PDF. The document may be scanned or password-protected.',
      detectedComponents: {
        admissionRecord: 'missing',
        dischargeSummary: 'missing',
        labReports: 'missing',
        radiologyReports: 'missing',
        prescription: 'missing',
        finalBill: 'missing',
        itemizedBill: 'missing',
        insuranceForm: 'missing'
      },
      completenessScore: 0,
      warnings: ['Unable to extract text from PDF. The document may be scanned images or password-protected.']
    };
  }

  /**
   * Analyze individual pages for basic properties
   */
  private static analyzePages(fullText: string, pageCount: number): PageAnalysis[] {
    console.log('📄 Starting page analysis...');
    const pages: PageAnalysis[] = [];
    
    // If we have very little text, create fewer pages
    const actualPageCount = Math.min(pageCount, Math.max(1, Math.floor(fullText.length / 500)));
    console.log('📊 Adjusted page count based on text length:', actualPageCount);
    
    // Split text by page (approximate - pdf-parse gives us combined text)
    const estimatedTextPerPage = Math.max(1, Math.floor(fullText.length / actualPageCount));
    console.log('📊 Estimated text per page:', estimatedTextPerPage);
    
    for (let i = 0; i < actualPageCount; i++) {
      const startIdx = i * estimatedTextPerPage;
      const endIdx = Math.min((i + 1) * estimatedTextPerPage, fullText.length);
      const pageText = fullText.substring(startIdx, endIdx);
      
      console.log(`📄 Page ${i + 1}:`, {
        textLength: pageText.length,
        isBlank: pageText.trim().length === 0,
        hasCorruption: pageText.includes('�') || pageText.includes('\x00')
      });
      
      pages.push({
        pageNumber: i + 1,
        hasText: pageText.trim().length > 5, // Reduced threshold for better detection
        hasImages: false, // Would need image extraction library to detect
        isBlank: pageText.trim().length === 0,
        isCorrupted: pageText.includes('�') || pageText.includes('\x00'), // Common corruption indicators
        textContent: pageText,
        suspectedType: this.classifyPageType(pageText)
      });
    }
    
    console.log('✅ Page analysis completed. Total pages:', pages.length);
    return pages;
  }

  /**
   * Classify page type using rule-based heuristics
   */
  private static classifyPageType(text: string): string | undefined {
    if (!text || text.trim().length === 0) {
      return 'blank';
    }

    const lowerText = text.toLowerCase();
    console.log('🔍 Classifying page type. Text preview:', lowerText.substring(0, 100));
    
    // Check each document type with more lenient matching
    for (const [docType, patterns] of Object.entries(DOCUMENT_PATTERNS)) {
      // First check pattern matches (higher confidence)
      for (const pattern of patterns.patterns) {
        if (pattern.test(lowerText)) {
          console.log(`✅ Pattern match found: ${docType} (pattern: ${pattern})`);
          return docType;
        }
      }
      
      // Then check keyword matches (lower threshold - only 1 keyword needed)
      const keywordMatches = patterns.keywords.filter(keyword => lowerText.includes(keyword));
      if (keywordMatches.length >= 1) { // Reduced from 2 to 1 for better detection
        console.log(`✅ Keyword match found: ${docType} (keywords: ${keywordMatches.join(', ')})`);
        return docType;
      }
    }
    
    console.log('❓ No pattern or keyword matches found, returning "unknown"');
    return 'unknown';
  }

  /**
   * Detect document types across all pages
   */
  private static detectDocumentTypes(pages: PageAnalysis[]): DetectedComponents {
    console.log('🔍 Detecting document types from pages...');
    const pageTypes = pages.map(p => p.suspectedType).filter((type): type is string => type !== undefined);
    console.log('📊 All detected page types:', pageTypes);
    
    const typeCounts: { [key: string]: number } = {};
    pageTypes.forEach(type => {
      typeCounts[type] = (typeCounts[type] || 0) + 1;
    });
    console.log('📊 Page type counts:', typeCounts);
    
    const components = {
      admissionRecord: this.getDocumentStatus(pageTypes, ['admissionRecord']),
      dischargeSummary: this.getDocumentStatus(pageTypes, ['dischargeSummary']),
      labReports: this.getDocumentStatus(pageTypes, ['labReports']),
      radiologyReports: this.getDocumentStatus(pageTypes, ['radiologyReports']),
      prescription: this.getDocumentStatus(pageTypes, ['prescription']),
      finalBill: this.getDocumentStatus(pageTypes, ['billingDocuments']),
      itemizedBill: this.getDocumentStatus(pageTypes, ['billingDocuments']),
      insuranceForm: this.getDocumentStatus(pageTypes, ['insuranceForm'])
    };
    
    console.log('📋 Final detected components:', components);
    return components;
  }

  /**
   * Determine document status based on page type detection
   */
  private static getDocumentStatus(pageTypes: string[], targetTypes: string[]): DocumentStatus {
    const matches = pageTypes.filter(type => targetTypes.includes(type));
    console.log(`🔍 Checking status for target types: ${targetTypes.join(', ')}`);
    console.log(`📊 Found matches: ${matches.length} (${matches.join(', ')})`);
    
    if (matches.length === 0) {
      console.log('❌ No matches found -> missing');
      return 'missing';
    } else if (matches.length >= 1) { // Reduced from 2 to 1 for better detection
      console.log('✅ Matches found -> present');
      return 'present';
    } else {
      console.log('❓ Some matches -> uncertain');
      return 'uncertain';
    }
  }

  /**
   * Calculate completeness score (0-100)
   */
  private static calculateCompletenessScore(components: DetectedComponents): number {
    console.log('🧮 Calculating completeness score...');
    let score = 0;
    let maxScore = 0;

    // Calculate score based on weights
    if (components.dischargeSummary === 'present') {
      score += COMPLETENESS_WEIGHTS.dischargeSummary;
      console.log('✅ Discharge summary present: +25');
    }
    if (components.labReports === 'present' || components.radiologyReports === 'present') {
      score += COMPLETENESS_WEIGHTS.clinicalReports;
      console.log('✅ Clinical reports present: +20');
    }
    if (components.finalBill === 'present' || components.itemizedBill === 'present') {
      score += COMPLETENESS_WEIGHTS.billingDocuments;
      console.log('✅ Billing documents present: +25');
    }
    if (components.admissionRecord === 'present') {
      score += COMPLETENESS_WEIGHTS.admissionRecord;
      console.log('✅ Admission record present: +15');
    }
    if (components.insuranceForm === 'present') {
      score += COMPLETENESS_WEIGHTS.insuranceForm;
      console.log('✅ Insurance form present: +10');
    }
    if (components.prescription === 'present') {
      score += COMPLETENESS_WEIGHTS.prescription;
      console.log('✅ Prescription present: +5');
    }

    // Calculate maximum possible score
    maxScore = Object.values(COMPLETENESS_WEIGHTS).reduce((sum, weight) => sum + weight, 0);
    const finalScore = Math.round((score / maxScore) * 100);
    
    console.log(`📊 Score calculation: ${score}/${maxScore} = ${finalScore}%`);
    return finalScore;
  }

  /**
   * Generate warnings based on analysis
   */
  private static generateWarnings(components: DetectedComponents, pages: PageAnalysis[]): string[] {
    console.log('⚠️ Generating warnings...');
    const warnings: string[] = [];

    // Missing essential documents
    if (components.dischargeSummary === 'missing') {
      warnings.push('Discharge summary is missing - essential for treatment completion');
      console.log('⚠️ Added warning: Missing discharge summary');
    }
    if (components.finalBill === 'missing' && components.itemizedBill === 'missing') {
      warnings.push('No billing documents found - essential for claim processing');
      console.log('⚠️ Added warning: Missing billing documents');
    }
    if (components.admissionRecord === 'missing') {
      warnings.push('Admission record not found - important for patient context');
      console.log('⚠️ Added warning: Missing admission record');
    }

    // Quality indicators
    const textPages = pages.filter(p => p.hasText).length;
    if (textPages < pages.length * 0.5) {
      warnings.push('Low text extraction quality - document may contain scanned images');
      console.log('⚠️ Added warning: Low text extraction quality');
    }
    
    const corruptedPages = pages.filter(p => p.isCorrupted).length;
    if (corruptedPages > 0) {
      warnings.push(`${corruptedPages} page(s) appear to be corrupted`);
      console.log(`⚠️ Added warning: ${corruptedPages} corrupted pages`);
    }

    // Uncertain classifications
    const uncertainComponents = Object.entries(components).filter(([, status]) => status === 'uncertain');
    if (uncertainComponents.length > 2) {
      warnings.push('Multiple document types could not be confidently classified');
      console.log('⚠️ Added warning: Multiple uncertain classifications');
    }

    console.log(`⚠️ Generated ${warnings.length} warnings:`, warnings);
    return warnings;
  }
}
