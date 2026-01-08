import { NextRequest, NextResponse } from "next/server";
import { PDFAnalyzer } from "@/lib/documentCheck/pdfAnalyzer";
import { AIReviewHelper } from "@/lib/documentCheck/aiReviewHelper";
import { DocumentCheckResponse } from "@/lib/types/documentCheck";
import { apiRateLimiter } from "@/lib/rateLimiting/rateLimiter";

// File size limit: 15MB for PDFs (larger than images)
const MAX_FILE_SIZE = 15 * 1024 * 1024;
// Only allow PDF files for document completeness check
const ALLOWED_MIME_TYPES = ['application/pdf'];

export async function POST(request: NextRequest) {
  try {
    // Apply rate limiting
    const clientIdentifier = request.headers.get('x-forwarded-for') || 
                       request.headers.get('x-real-ip') || 
                       'unknown-client';
    const rateLimitResult = apiRateLimiter.isAllowed(clientIdentifier);
    
    if (!rateLimitResult.allowed) {
      return NextResponse.json({
        success: false,
        errorMessage: `Rate limit exceeded. Try again in ${Math.ceil((rateLimitResult.resetTime || 0 - Date.now()) / 1000)} seconds.`
      }, { 
        status: 429,
        headers: {
          'X-RateLimit-Limit': String(10),
          'X-RateLimit-Remaining': String(rateLimitResult.remaining || 0),
          'X-RateLimit-Reset': String(rateLimitResult.resetTime || 0)
        }
      });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({
        success: false,
        errorMessage: "No file provided"
      }, { status: 400 });
    }

    // Validate file size
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({
        success: false,
        errorMessage: `File size ${(file.size / 1024 / 1024).toFixed(2)}MB exceeds maximum allowed size of 15MB`
      }, { status: 400 });
    }

    // Validate file type (PDF only for document check)
    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      return NextResponse.json({
        success: false,
        errorMessage: `Invalid file type: ${file.type}. Only PDF files are allowed for document completeness analysis.`
      }, { status: 400 });
    }

    // Convert file to buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // LAYER 1: Non-AI PDF Analysis
    console.log("Starting Layer 1: PDF analysis...");
    const analysisResult = await PDFAnalyzer.analyzePDF(buffer);
    
    // LAYER 2: Selective AI Review (only if needed)
    let aiReviewedPages = 0;
    if (AIReviewHelper.shouldUseAIReview(analysisResult)) {
      console.log("Starting Layer 2: AI review for uncertain pages...");
      
      // Extract pages for AI review
      const pagesForReview = [];
      for (let i = 0; i < analysisResult.pages; i++) {
        // Simple page text extraction (would need proper PDF library for production)
        const pageText = analysisResult.rawExtractedText.substring(
          i * 500, 
          Math.min((i + 1) * 500, analysisResult.rawExtractedText.length)
        );
        
        pagesForReview.push({
          pageNumber: i + 1,
          hasText: pageText.trim().length > 10,
          hasImages: false,
          isBlank: pageText.trim().length === 0,
          isCorrupted: false,
          textContent: pageText,
          suspectedType: 'unknown'
        });
      }
      
      const aiReviews = await AIReviewHelper.reviewMultiplePages(pagesForReview, 3);
      aiReviewedPages = aiReviews.length;
      
      // Update analysis result with AI insights
      console.log(`AI reviewed ${aiReviewedPages} pages`);
    }

    // Prepare final response
    const response: DocumentCheckResponse = {
      success: true,
      result: {
        ...analysisResult,
        aiReviewedPages
      }
    };

    return NextResponse.json(response);

  } catch (error) {
    console.error("Document check error:", error);
    
    return NextResponse.json({
      success: false,
      errorMessage: error instanceof Error ? error.message : "Document analysis failed"
    }, { status: 500 });
  }
}
