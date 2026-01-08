import { NextRequest, NextResponse } from "next/server";
import { analyzeClaimWithGemini } from "@/lib/gemini/client";
import { ClaimRecord } from "@/lib/types/claims";
import { 
  validateFileSize, 
  validateFileType, 
  validateClaimRecord, 
  anonymizeClaim
} from "@/lib/validation/claimValidation";
import { apiRateLimiter, RateLimiter } from "@/lib/rateLimiting/rateLimiter";

type AnalyzeClaimRequestBody =
  | {
      inputType: "json";
      claim: ClaimRecord;
    }
  | {
      inputType: "csv";
      // for csv, the client should POST multipart/form-data to a different handler;
      // in this simplified version we accept only JSON here to keep Next API route
      // fully server-driven. CSV is handled via a dedicated route.
      _unsupported?: true;
    };

export async function POST(req: NextRequest) {
  try {
    // Rate limiting check
    const clientId = RateLimiter.getClientIdentifier(req);
    const rateLimitResult = apiRateLimiter.isAllowed(clientId);
    
    if (!rateLimitResult.allowed) {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      
      if (rateLimitResult.resetTime) {
        headers['Retry-After'] = Math.ceil((rateLimitResult.resetTime - Date.now()) / 1000).toString();
      }
      
      return NextResponse.json(
        {
          error: "Too many requests. Please try again later.",
          message: "Rate limit exceeded. Please wait before making another request."
        },
        { 
          status: 429,
          headers
        }
      );
    }

    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      // CSV upload path – analyze every row in the file
      const formData = await req.formData();
      const file = formData.get("file");

      if (!file || !(file instanceof File)) {
        return NextResponse.json(
          { error: "Missing CSV file in 'file' field." },
          { status: 400 }
        );
      }

      // Validate file size
      const sizeValidation = validateFileSize(file);
      if (!sizeValidation.isValid) {
        return NextResponse.json(
          { 
            error: "File validation failed",
            details: sizeValidation.errors
          },
          { status: 400 }
        );
      }

      // Validate file type
      const typeValidation = validateFileType(file);
      if (!typeValidation.isValid) {
        return NextResponse.json(
          { 
            error: "File validation failed",
            details: typeValidation.errors
          },
          { status: 400 }
        );
      }

      const { parseClaimsCsv } = await import("@/lib/csv/parseClaimsCsv");
      const claims = await parseClaimsCsv(file);

      // Validate each claim
      const validationErrors: Array<{row: number, errors: Array<{field: string, message: string, value?: unknown}>}> = [];
      const validClaims: ClaimRecord[] = [];

      for (let i = 0; i < claims.length; i++) {
        const claim = claims[i];
        const validation = validateClaimRecord(claim);
        
        if (validation.isValid) {
          validClaims.push(claim);
        } else {
          validationErrors.push({
            row: i + 2, // +2 because: header row is row 1, and we're 0-indexed
            errors: validation.errors
          });
        }
      }

      if (validClaims.length === 0) {
        return NextResponse.json(
          { 
            error: "No valid claims found in CSV file",
            details: validationErrors
          },
          { status: 400 }
        );
      }

      const analyses = [];
      for (const claim of validClaims) {
        // Log anonymized claim for audit purposes
        console.log("Analyzing claim:", JSON.stringify(anonymizeClaim(claim)));
        
        const result = await analyzeClaimWithGemini(claim);
        analyses.push({ claim: anonymizeClaim(claim), result });
      }

      return NextResponse.json({ 
        analyses,
        warnings: validationErrors.length > 0 ? validationErrors : undefined
      });
    }

    // JSON path
    let body: AnalyzeClaimRequestBody;
    try {
      body = (await req.json()) as AnalyzeClaimRequestBody;
    } catch {
      return NextResponse.json(
        { error: "Invalid or missing JSON body." },
        { status: 400 }
      );
    }

    if (body.inputType !== "json" || !body.claim) {
      return NextResponse.json(
        { error: "Request must include { inputType: 'json', claim: {...} }." },
        { status: 400 }
      );
    }

    const claim: ClaimRecord = body.claim;

    // Validate claim record
    const validation = validateClaimRecord(claim);
    if (!validation.isValid) {
      return NextResponse.json(
        { 
          error: "Claim validation failed",
          details: validation.errors
        },
        { status: 400 }
      );
    }

    // Log anonymized claim for audit purposes
    console.log("Analyzing claim:", JSON.stringify(anonymizeClaim(claim)));

    const result = await analyzeClaimWithGemini(claim);
    return NextResponse.json({ 
      claim: anonymizeClaim(claim), 
      result,
      warnings: validation.warnings.length > 0 ? validation.warnings : undefined
    });
  } catch (error) {
    console.error("Error analyzing claim:", error);

    if (error instanceof Error && error.message.includes("GEMINI_API_KEY")) {
      return NextResponse.json(
        { error: "Server misconfiguration: Gemini API key is missing." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        error:
          "Failed to analyze claim. Please try again later or contact support.",
      },
      { status: 500 }
    );
  }
}

