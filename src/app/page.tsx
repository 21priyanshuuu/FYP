"use client";

import { useState } from "react";
import { ClaimRecord, FraudAnalysisResult, OCRResult, FileUploadResult } from "@/lib/types/claims";

type UiState = "idle" | "loading" | "success" | "error";

interface ApiSuccessResponse {
  claim: ClaimRecord;
  result: FraudAnalysisResult;
  warnings?: Array<{field: string, message: string, value?: unknown}>;
  analysisTimestamp?: string;
}

export default function Home() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [jsonInput, setJsonInput] = useState<string>("");
  const [uiState, setUiState] = useState<UiState>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [apiResponse, setApiResponse] = useState<ApiSuccessResponse | null>(null);

  // OCR-related state
  const [ocrFile, setOcrFile] = useState<File | null>(null);
  const [ocrResult, setOcrResult] = useState<OCRResult | null>(null);
  const [manualEntryData, setManualEntryData] = useState<Partial<ClaimRecord>>({});
  const [isManualMode, setIsManualMode] = useState(false);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setSelectedFile(file ?? null);
    if (file) {
      setJsonInput("");
    }
    setApiResponse(null);
    setErrorMessage(null);
  };

  const handleJsonChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setJsonInput(event.target.value);
    if (event.target.value.trim()) {
      setSelectedFile(null);
    }
    setApiResponse(null);
    setErrorMessage(null);
  };

  const handleOcrFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setOcrFile(file ?? null);
    setApiResponse(null);
    setErrorMessage(null);
    setOcrResult(null);
    setIsManualMode(false);
  };

  const handleDirectImageAnalysis = async () => {
    if (!ocrFile) return;

    setUiState("loading");
    setErrorMessage(null);
    setApiResponse(null);
    setOcrResult(null);

    try {
      const formData = new FormData();
      formData.append("file", ocrFile);

      const response = await fetch("/api/analyze-image", {
        method: "POST",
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
        // Add timestamp to response
        data.result.analysisTimestamp = new Date().toISOString();
        setApiResponse({
          claim: data.extractedData as ClaimRecord,
          result: data.result,
          analysisTimestamp: data.result.analysisTimestamp
        });
        setUiState("success");
      } else {
        throw new Error(data?.errorMessage || "Direct image analysis failed");
      }
    } catch (error) {
      console.error(error);
      setUiState("error");
      setApiResponse(null);
      setErrorMessage(
        error instanceof Error ? error.message : "Direct image analysis failed."
      );
    }
  };

  const handleOcrUpload = async () => {
    if (!ocrFile) return;

    setUiState("loading");
    setErrorMessage(null);

    try {
      const formData = new FormData();
      formData.append("file", ocrFile);

      const response = await fetch("/api/ocr-upload", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const errorData = (await response.json().catch(() => null)) as
          | { errorMessage?: string }
          | null;
        throw new Error(
          errorData?.errorMessage || `OCR request failed with status ${response.status}.`
        );
      }

      const data = (await response.json()) as FileUploadResult;
      
      if (data.success && data.ocrResult) {
        setOcrResult(data.ocrResult);
        
        // If confidence is LOW or VERY_LOW, switch to manual mode
        if (data.ocrResult.confidence === "LOW" || data.ocrResult.confidence === "VERY_LOW") {
          setIsManualMode(true);
          setManualEntryData(data.ocrResult.extractedData);
        }
      }
      
      setUiState("success");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "OCR processing failed."
      );
      setUiState("error");
    }
  };

  const handleManualInputChange = (field: keyof ClaimRecord, value: string | number) => {
    setManualEntryData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleManualSubmit = async () => {
    setUiState("loading");
    setErrorMessage(null);

    try {
      const response = await fetch("/api/analyze-claim", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          inputType: "json",
          claim: manualEntryData,
        }),
      });

      if (!response.ok) {
        const errorData = (await response.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(
          errorData?.error || `Request failed with status ${response.status}.`
        );
      }

      const data = (await response.json()) as ApiSuccessResponse;
      data.analysisTimestamp = new Date().toISOString();
      setApiResponse(data);
      setUiState("success");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Analysis failed."
      );
      setUiState("error");
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setUiState("loading");
    setErrorMessage(null);
    setApiResponse(null);

    try {
      let response: Response;

      if (selectedFile) {
        const formData = new FormData();
        formData.append("file", selectedFile);
        response = await fetch("/api/analyze-claim", {
          method: "POST",
          body: formData,
        });
      } else if (jsonInput.trim()) {
        let parsed: unknown;
        try {
          parsed = JSON.parse(jsonInput);
        } catch {
          throw new Error("JSON input is not valid JSON.");
        }

        response = await fetch("/api/analyze-claim", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            inputType: "json",
            claim: parsed,
          }),
        });
      } else {
        throw new Error("Please upload a CSV file or provide a JSON claim.");
      }

      if (!response.ok) {
        const errorText = await response.text().catch(() => "");
        let errorMessage = `Request failed with status ${response.status}.`;
        
        try {
          const errorData = JSON.parse(errorText) as { error?: string } | null;
          if (errorData?.error) {
            errorMessage = errorData.error;
          }
        } catch {
          // If JSON parsing fails, use the raw text or default message
          if (errorText) {
            errorMessage = errorText;
          }
        }
        
        throw new Error(errorMessage);
      }

      const data = (await response.json()) as ApiSuccessResponse;
      // Add timestamp to response
      data.analysisTimestamp = new Date().toISOString();
      setApiResponse(data);
      setUiState("success");
    } catch (error) {
      console.error(error);
      setUiState("error");
      setApiResponse(null);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unexpected error while analyzing claim."
      );
    }
  };

  const exampleJson = `{
  "HospitalName": "Apollo Hospitals",
  "HospitalType": "Multispecialty",
  "PatientID": "PT001234",
  "UHID": "UHID567890",
  "PolicyID": "POL987654",
  "ClaimID": "CLM2024001",
  "BillNumber": "BILL12345",
  "BillDate": "2024-01-15",
  "AdmissionDate": "2024-01-12",
  "DischargeDate": "2024-01-15",
  "LengthOfStay": 3,
  "RoomType": "Private Ward",
  "Package": "Cardiology Package",
  "BedCharges": 15000,
  "ConsultationCharges": 5000,
  "NursingCharges": 3000,
  "OTCharges": 25000,
  "ProcedureCharges": 45000,
  "ImplantCharges": 0,
  "PharmacyCharges": 12000,
  "LabCharges": 8000,
  "RadiologyCharges": 5000,
  "Consumables": 7000,
  "DoctorFees": 15000,
  "InvestigationCharges": 6000,
  "OtherCharges": 2000,
  "Discounts": 5000,
  "ClaimedAmount": 148000,
  "ApprovedAmount": 135000,
  "CoPay": 13000,
  "TPA": "MediAssist",
  "Insurer": "Star Health",
  "Diagnosis": "I25.1 - Atherosclerotic heart disease",
  "Procedure": "Coronary Angioplasty with Stent",
  "DischargeStatus": "Recovered",
  "Age": 65,
  "WhetherDead": 0
}`;

  const result = apiResponse?.result;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-slate-50">
      <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-8 px-4 py-10 md:px-8">
        <header className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
              Indian Hospital Billing Fraud Risk Dashboard
            </h1>
            <p className="mt-1 text-sm text-slate-400 md:text-base">
              Upload hospital bills as images, PDFs, CSV, or JSON to get AI-powered
              fraud risk analysis and refund recommendations for Indian healthcare billing.
            </p>
          </div>
          <div className="mt-2 flex items-center gap-3 text-xs text-slate-400 md:mt-0">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-200">
              ● Server-side Gemini 2.5 Flash
            </span>
            <span className="hidden rounded-full border border-slate-700 bg-slate-900/60 px-3 py-1 font-mono md:inline">
              No PHI sent to client
            </span>
          </div>
        </header>

        <section className="grid gap-6 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <form
            onSubmit={handleSubmit}
            className="space-y-6 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-xl shadow-black/40 backdrop-blur-md md:p-6"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-400">
                Claim Input
              </h2>
              <span className="text-[11px] text-slate-500">
                Step 1 – Upload Bill, CSV, or JSON, then Analyze
              </span>
            </div>

            {/* OCR Upload Section */}
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-medium tracking-wide text-slate-300">
                  📷 Upload Hospital Bill (Image/PDF)
                </label>
                <div className="group relative flex cursor-pointer flex-col items-start justify-center gap-2 rounded-xl border border-dashed border-slate-700 bg-slate-900/60 px-4 py-3 text-xs text-slate-400 transition hover:border-emerald-500/60 hover:bg-slate-900">
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.pdf"
                    onChange={handleOcrFileChange}
                    className="absolute inset-0 cursor-pointer opacity-0"
                  />
                  <span className="font-medium text-slate-200">
                    Drag & drop or click to upload bill image
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Supports JPG, PNG, PDF. Advanced AI extracts billing fields and analyzes fraud directly.
                  </span>
                  {ocrFile && (
                    <span className="mt-1 rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-mono text-emerald-300">
                      {ocrFile.name}
                    </span>
                  )}
                </div>
                
                {ocrFile && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleOcrUpload}
                      disabled={uiState === "loading"}
                      className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs font-medium text-emerald-200 transition hover:border-emerald-500/60 hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {uiState === "loading" ? "Processing..." : "📊 Extract & Analyze"}
                    </button>
                    <button
                      type="button"
                      onClick={handleDirectImageAnalysis}
                      disabled={uiState === "loading"}
                      className="rounded-lg border border-blue-500/40 bg-blue-500/10 px-4 py-2 text-xs font-medium text-blue-200 transition hover:border-blue-500/60 hover:bg-blue-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {uiState === "loading" ? "Analyzing..." : "🔍 Direct Fraud Analysis (AI-Powered)"}
                    </button>
                  </div>
                )}
              </div>

              {/* OCR Result Display */}
              {ocrResult && (
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                      OCR Result
                    </h3>
                    <span className={`rounded-full px-2 py-1 text-[10px] font-medium ${
                      ocrResult.confidence === "HIGH" ? "bg-emerald-500/10 text-emerald-200 border border-emerald-500/40" :
                      ocrResult.confidence === "MEDIUM" ? "bg-amber-500/10 text-amber-200 border border-amber-500/40" :
                      ocrResult.confidence === "LOW" ? "bg-orange-500/10 text-orange-200 border border-orange-500/40" :
                      "bg-red-500/10 text-red-200 border border-red-500/40"
                    }`}>
                      {ocrResult.confidence} CONFIDENCE
                    </span>
                  </div>
                  
                  {ocrResult.confidence === "LOW" || ocrResult.confidence === "VERY_LOW" ? (
                    <div className="mb-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
                      <p className="text-xs text-amber-200">
                        ⚠️ OCR quality is low. Some fields couldn&apos;t be read clearly. Please review and correct the extracted fields below.
                      </p>
                    </div>
                  ) : (
                    <div className="mb-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3">
                      <p className="text-xs text-emerald-200">
                        ✅ OCR extraction successful! Most critical fields were captured clearly. Fraud analysis will run automatically.
                      </p>
                    </div>
                  )}

                  {ocrResult.missingFields.length > 0 && (
                    <div className="mb-3">
                      <p className="text-xs text-slate-400">Missing critical fields:</p>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {ocrResult.missingFields.map((field, index) => (
                          <span key={index} className="rounded-full bg-red-500/10 px-2 py-0.5 text-[10px] font-mono text-red-200 border border-red-500/40">
                            {field}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Manual Entry Section (shown when OCR confidence is low) */}
            {isManualMode && (
              <div className="space-y-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
                <h3 className="text-sm font-semibold uppercase tracking-[0.18em] text-amber-200">
                  📝 Manual Entry Mode
                </h3>
                <p className="text-xs text-amber-300">
                  Please review and correct the extracted fields below. Required fields are marked with *.
                </p>
                
                <div className="grid gap-3 md:grid-cols-2">
                  {/* Hospital Information */}
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-slate-300">Hospital Name*</label>
                    <input
                      type="text"
                      value={manualEntryData.HospitalName || ''}
                      onChange={(e) => handleManualInputChange('HospitalName', e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2 text-xs text-slate-100 outline-none focus:border-emerald-500/70"
                      placeholder="Hospital name"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-medium text-slate-300">Patient ID*</label>
                    <input
                      type="text"
                      value={manualEntryData.PatientID || ''}
                      onChange={(e) => handleManualInputChange('PatientID', e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2 text-xs text-slate-100 outline-none focus:border-emerald-500/70"
                      placeholder="Patient ID"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-medium text-slate-300">Bill Number*</label>
                    <input
                      type="text"
                      value={manualEntryData.BillNumber || ''}
                      onChange={(e) => handleManualInputChange('BillNumber', e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2 text-xs text-slate-100 outline-none focus:border-emerald-500/70"
                      placeholder="Bill number"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-medium text-slate-300">Bill Date*</label>
                    <input
                      type="date"
                      value={manualEntryData.BillDate || ''}
                      onChange={(e) => handleManualInputChange('BillDate', e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2 text-xs text-slate-100 outline-none focus:border-emerald-500/70"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-medium text-slate-300">Claimed Amount*</label>
                    <input
                      type="number"
                      value={manualEntryData.ClaimedAmount || ''}
                      onChange={(e) => handleManualInputChange('ClaimedAmount', Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2 text-xs text-slate-100 outline-none focus:border-emerald-500/70"
                      placeholder="0"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-medium text-slate-300">Diagnosis</label>
                    <input
                      type="text"
                      value={manualEntryData.Diagnosis || ''}
                      onChange={(e) => handleManualInputChange('Diagnosis', e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2 text-xs text-slate-100 outline-none focus:border-emerald-500/70"
                      placeholder="Diagnosis code or description"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleManualSubmit}
                  disabled={uiState === "loading"}
                  className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs font-medium text-emerald-200 transition hover:border-emerald-500/60 hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {uiState === "loading" ? "Analyzing..." : "Submit for Fraud Analysis"}
                </button>
              </div>
            )}

            <div className="my-4 border-t border-slate-800"></div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <label className="text-xs font-medium tracking-wide text-slate-300">
                  Upload CSV file
                </label>
                <div className="group relative flex cursor-pointer flex-col items-start justify-center gap-2 rounded-xl border border-dashed border-slate-700 bg-slate-900/60 px-4 py-3 text-xs text-slate-400 transition hover:border-emerald-500/60 hover:bg-slate-900">
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleFileChange}
                    className="absolute inset-0 cursor-pointer opacity-0"
                  />
                  <span className="font-medium text-slate-200">
                    Drag & drop or click to upload
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Uses first data row in the file.
                  </span>
                  {selectedFile && (
                    <span className="mt-1 rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-mono text-emerald-300">
                      {selectedFile.name}
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium tracking-wide text-slate-300">
                  Or paste JSON claim
                </label>
                <textarea
                  rows={6}
                  className="w-full resize-none rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs font-mono text-slate-100 shadow-inner outline-none ring-0 transition placeholder:text-slate-600 focus:border-emerald-500/70 focus:bg-slate-950 focus:ring-1 focus:ring-emerald-500/70"
                  placeholder="Paste a single JSON claim object here..."
                  value={jsonInput}
                  onChange={handleJsonChange}
                />
                <p className="text-[11px] text-slate-500">
                  Providing JSON will clear any selected file, and vice-versa.
                </p>
              </div>
            </div>

            <div className="flex flex-col items-start gap-3 border-t border-slate-800 pt-4 md:flex-row md:items-center md:justify-between">
              <button
                type="submit"
                disabled={uiState === "loading"}
                className="inline-flex items-center justify-center rounded-full bg-emerald-500 px-5 py-2 text-sm font-semibold text-emerald-950 shadow-lg shadow-emerald-500/30 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-emerald-700"
              >
                {uiState === "loading" ? (
                  <span className="flex items-center gap-2">
                    <span className="h-3 w-3 animate-spin rounded-full border-2 border-emerald-900 border-t-emerald-100" />
                    Analyzing claim…
                  </span>
                ) : (
                  "Analyze Claim"
                )}
              </button>

              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                <span
                  className={`h-2 w-2 rounded-full ${
                    uiState === "loading"
                      ? "bg-amber-400"
                      : uiState === "success"
                      ? "bg-emerald-400"
                      : uiState === "error"
                      ? "bg-rose-500"
                      : "bg-slate-600"
                  }`}
                />
                <span>
                  {uiState === "loading" && "Running fraud risk reasoning..."}
                  {uiState === "success" && "Completed with Gemini insight."}
                  {uiState === "error" &&
                    (errorMessage || "Unable to analyze claim.")}
                  {uiState === "idle" &&
                    "Ready to analyze. No data stored on client."}
                </span>
              </div>
            </div>
          </form>

          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 shadow-lg shadow-black/40">
              <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-400">
                Fraud Analysis Result
              </h2>
              <div className="mt-3 space-y-3 text-sm">
                {!result && (
                  <p className="text-xs text-slate-500">
                    Run an analysis to see Gemini&apos;s fraud judgement, risk
                    probability, and recommended refund amount.
                  </p>
                )}

                {result && (
                  <>
                    {/* Show special message for direct image analysis */}
                    {result.ocr_confidence_note && result.ocr_confidence_note.includes("direct image analysis") && (
                      <div className="mb-3 rounded-lg border border-blue-500/40 bg-blue-500/10 p-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-blue-200">
                            🔍 Direct Image Analysis Completed
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2">
                        <div className="text-[11px] uppercase tracking-[0.16em] text-slate-400">
                          Fraud Status
                        </div>
                        <div
                          className={`mt-1 inline-flex items-center gap-2 text-sm font-semibold ${
                            result.fraud_detected
                              ? "text-rose-300"
                              : "text-emerald-300"
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              result.fraud_detected
                                ? "bg-rose-400"
                                : "bg-emerald-400"
                            }`}
                          />
                          {result.fraud_detected ? "YES – Potential Fraud" : "NO – Appears Legitimate"}
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2">
                        <div className="text-[11px] uppercase tracking-[0.16em] text-slate-400">
                          Risk Tier
                        </div>
                        <div className={`mt-1 inline-flex items-center gap-2 text-sm font-semibold ${
                          result.risk_tier === "HIGH" ? "text-rose-300" :
                          result.risk_tier === "MEDIUM" ? "text-amber-300" :
                          "text-emerald-300"
                        }`}>
                          <span className={`h-2 w-2 rounded-full ${
                            result.risk_tier === "HIGH" ? "bg-rose-400" :
                            result.risk_tier === "MEDIUM" ? "bg-amber-400" :
                            "bg-emerald-400"
                          }`} />
                          {result.risk_tier}
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2">
                        <div className="text-[11px] uppercase tracking-[0.16em] text-slate-400">
                          Fraud Probability
                        </div>
                        <div className="mt-1 flex items-baseline gap-1 text-sm font-semibold text-slate-100">
                          <span>{result.fraud_probability_percent.toFixed(1)}</span>
                          <span className="text-xs text-slate-400">%</span>
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2">
                        <div className="text-[11px] uppercase tracking-[0.16em] text-slate-400">
                          Recommended Refund
                        </div>
                        <div className="mt-1 flex items-baseline gap-1 text-sm font-semibold text-emerald-300">
                          <span className="text-xs text-emerald-500/80">
                            $
                          </span>
                          <span>
                            {result.recommended_refund_amount.toLocaleString(
                              undefined,
                              {
                                maximumFractionDigits: 2,
                              }
                            )}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 space-y-3">
                      <div className="text-[11px] uppercase tracking-[0.18em] text-slate-400">
                        Explanation
                      </div>
                      <ExplanationList explanation={result.explanation} />
                      
                      {result.billing_anomalies_detected && result.billing_anomalies_detected.length > 0 && (
                        <div className="mt-3">
                          <div className="text-[11px] uppercase tracking-[0.18em] text-rose-400">
                            Billing Anomalies Detected
                          </div>
                          <BillingAnomaliesList anomalies={result.billing_anomalies_detected} />
                        </div>
                      )}

                      {result.requires_human_audit && (
                        <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-amber-200">
                              ⚠️ Requires Human Audit
                            </span>
                          </div>
                        </div>
                      )}

                      {result.ocr_confidence_note && (
                        <div className="mt-3 rounded-lg border border-blue-500/40 bg-blue-500/10 p-3">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-blue-200">
                              📷 OCR Note: {result.ocr_confidence_note}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 space-y-2">
                      <div className="text-[11px] uppercase tracking-[0.18em] text-slate-500">
                        Audit Information
                      </div>
                      <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-3">
                        <div className="grid grid-cols-1 gap-2 text-xs">
                          <div className="flex justify-between">
                            <span className="text-slate-400">Claim Reference:</span>
                            <span className="font-mono text-slate-200">
                              {apiResponse.claim?.ClaimID ? `HASH_${apiResponse.claim.ClaimID.slice(0, 8)}` : 
                               apiResponse.claim?.BillNumber ? `HASH_${apiResponse.claim.BillNumber.slice(0, 8)}` : 'N/A'}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Analysis Time:</span>
                            <span className="text-slate-200">
                              {apiResponse.analysisTimestamp ? 
                                new Date(apiResponse.analysisTimestamp).toLocaleString() : 
                                'N/A'
                              }
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Hospital:</span>
                            <span className="font-mono text-slate-200">
                              {apiResponse.claim?.HospitalName ? `HASH_${apiResponse.claim.HospitalName.slice(0, 8)}` : 
                               apiResponse.claim?.Provider ? `HASH_${apiResponse.claim.Provider.slice(0, 8)}` : 'N/A'}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Patient ID:</span>
                            <span className="font-mono text-slate-200">
                              {apiResponse.claim?.PatientID ? `HASH_${apiResponse.claim.PatientID.slice(0, 8)}` : 
                               apiResponse.claim?.UHID ? `HASH_${apiResponse.claim.UHID.slice(0, 8)}` :
                               apiResponse.claim?.BeneID ? `HASH_${apiResponse.claim.BeneID.slice(0, 8)}` : 'N/A'}
                            </span>
                          </div>
                        </div>
                      </div>
                      
                      <CollapsibleAuditBlock data={apiResponse} />
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                  Example Indian Hospital Billing Claim
                </h3>
                <button
                  type="button"
                  onClick={() => setJsonInput(exampleJson)}
                  className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-[11px] font-medium text-slate-200 hover:border-emerald-500/60 hover:text-emerald-200"
                >
                  Use as template
                </button>
              </div>
              <pre className="mt-2 max-h-56 overflow-auto rounded-xl bg-slate-900/80 p-3 text-[11px] text-slate-200">
                {exampleJson}
              </pre>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

function ExplanationList({ explanation }: { explanation: string[] }) {
  if (!explanation || explanation.length === 0) {
    return (
      <p className="text-xs text-slate-400">
        No detailed explanation was provided by Gemini.
      </p>
    );
  }

  return (
    <ul className="list-disc space-y-1 pl-4 text-xs text-slate-200">
      {explanation.map((line, index) => (
        <li key={index}>{line}</li>
      ))}
    </ul>
  );
}

function BillingAnomaliesList({ anomalies }: { anomalies: string[] }) {
  if (!anomalies || anomalies.length === 0) {
    return null;
  }

  return (
    <ul className="list-disc space-y-1 pl-4 text-xs text-rose-200">
      {anomalies.map((anomaly, index) => (
        <li key={index}>{anomaly}</li>
      ))}
    </ul>
  );
}

function CollapsibleAuditBlock({ data }: { data: ApiSuccessResponse | null }) {
  const [isExpanded, setIsExpanded] = useState(false);

  if (!data) return null;

  return (
    <div className="rounded-lg border border-slate-800 bg-slate-900/50">
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex w-full items-center justify-between p-3 text-left hover:bg-slate-800/50 transition-colors"
      >
        <span className="text-xs font-medium text-slate-300">
          Full Analysis JSON (Audit Trail)
        </span>
        <span className="text-xs text-slate-400">
          {isExpanded ? '▼' : '▶'}
        </span>
      </button>
      {isExpanded && (
        <div className="border-t border-slate-800 p-3">
          <pre className="max-h-96 overflow-auto rounded bg-slate-950 p-3 text-[10px] text-slate-300 font-mono">
            {JSON.stringify(data, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}

