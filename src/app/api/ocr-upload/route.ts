import { NextRequest, NextResponse } from "next/server";
import { extractTextFromImage } from "@/lib/ocr/ocrProcessor";
import { FileUploadResult } from "@/lib/types/claims";

// File size limit: 10MB
const MAX_FILE_SIZE = 10 * 1024 * 1024;
// Allowed file types for OCR
const ALLOWED_OCR_MIME_TYPES = [
  'image/jpeg',
  'image/jpg', 
  'image/png',
  'application/pdf'
];

function validateOCRFileSize(file: File): { isValid: boolean; errorMessage?: string } {
  if (file.size > MAX_FILE_SIZE) {
    return {
      isValid: false,
      errorMessage: `File size ${(file.size / 1024 / 1024).toFixed(2)}MB exceeds maximum allowed size of 10MB`
    };
  }
  return { isValid: true };
}

function validateOCRFileType(file: File): { isValid: boolean; errorMessage?: string } {
  if (!ALLOWED_OCR_MIME_TYPES.includes(file.type)) {
    return {
      isValid: false,
      errorMessage: `Invalid file type: ${file.type}. Only JPG, PNG, and PDF files are allowed`
    };
  }
  return { isValid: true };
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json<FileUploadResult>({
        success: false,
        errorMessage: "No file provided"
      }, { status: 400 });
    }

    // Validate file size
    const sizeValidation = validateOCRFileSize(file);
    if (!sizeValidation.isValid) {
      return NextResponse.json<FileUploadResult>({
        success: false,
        errorMessage: sizeValidation.errorMessage || "File size validation failed"
      }, { status: 400 });
    }

    // Validate file type
    const typeValidation = validateOCRFileType(file);
    if (!typeValidation.isValid) {
      return NextResponse.json<FileUploadResult>({
        success: false,
        errorMessage: typeValidation.errorMessage || "File type validation failed"
      }, { status: 400 });
    }

    // Convert file to buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Process with OCR
    let ocrResult;
    if (file.type === 'application/pdf') {
      // For PDF, we'd need to convert to images first
      // For now, we'll return an error suggesting image upload
      return NextResponse.json<FileUploadResult>({
        success: false,
        errorMessage: "PDF processing not yet implemented. Please upload as JPG or PNG image."
      }, { status: 400 });
    } else {
      ocrResult = await extractTextFromImage(buffer, file.type);
    }

    return NextResponse.json<FileUploadResult>({
      success: true,
      ocrResult
    });

  } catch (error) {
    console.error("OCR processing error:", error);
    return NextResponse.json<FileUploadResult>({
      success: false,
      errorMessage: error instanceof Error ? error.message : "OCR processing failed"
    }, { status: 500 });
  }
}
