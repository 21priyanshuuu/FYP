export interface ClaimRecord {
  // Indian Hospital Billing Fields
  HospitalName?: string;
  HospitalType?: string;
  PatientID?: string;
  UHID?: string;
  PolicyID?: string;
  ClaimID?: string;
  BillNumber?: string;
  BillDate?: string;
  AdmissionDate?: string;
  DischargeDate?: string;
  LengthOfStay?: number;
  RoomType?: string;
  Package?: string;
  NonPackage?: string;
  BedCharges?: number;
  ConsultationCharges?: number;
  NursingCharges?: number;
  OTCharges?: number;
  ProcedureCharges?: number;
  ImplantCharges?: number;
  PharmacyCharges?: number;
  LabCharges?: number;
  RadiologyCharges?: number;
  Consumables?: number;
  DoctorFees?: number;
  InvestigationCharges?: number;
  OtherCharges?: number;
  Discounts?: number;
  ClaimedAmount?: number;
  ApprovedAmount?: number;
  CoPay?: number;
  TPA?: string;
  Insurer?: string;
  Diagnosis?: string;
  Procedure?: string;
  DischargeStatus?: string;
  Age?: number;
  WhetherDead?: 0 | 1;
  
  // Additional fields for enhanced OCR
  Currency?: string;
  TotalBillAmount?: number;
  
  // Legacy Medicare fields (for backward compatibility)
  Provider?: string;
  PotentialFraud?: 0 | 1;
  BeneID?: string;
  ClaimStartDt?: string;
  ClaimEndDt?: string;
  InscClaimAmtReimbursed?: number;
  AttendingPhysician?: string;
  OperatingPhysician?: string;
  OtherPhysician?: string;
  ClmDiagnosisCode_1?: string;
  ClmDiagnosisCode_2?: string;
  ClmDiagnosisCode_3?: string;
  ClmDiagnosisCode_4?: string;
  ClmDiagnosisCode_5?: string;
  ClmDiagnosisCode_6?: string;
  ClmDiagnosisCode_7?: string;
  ClmDiagnosisCode_8?: string;
  ClmDiagnosisCode_9?: string;
  ClmDiagnosisCode_10?: string;
  ClmProcedureCode_1?: string;
  ClmProcedureCode_2?: string;
  ClmProcedureCode_3?: string;
  ClmProcedureCode_4?: string;
  ClmProcedureCode_5?: string;
  ClmProcedureCode_6?: string;
  DeductibleAmtPaid?: number;
  ClmAdmitDiagnosisCode?: string;
  AdmissionDt?: string;
  DischargeDt?: string;
  DiagnosisGroupCode?: string;
  AdmitForDays?: number;
  ChronicCond_Alzheimer?: 0 | 1;
  ChronicCond_Heartfailure?: 0 | 1;
  ChronicCond_KidneyDisease?: 0 | 1;
  ChronicCond_Cancer?: 0 | 1;
  ChronicCond_ObstrPulmonary?: 0 | 1;
  ChronicCond_Depression?: 0 | 1;
  ChronicCond_Diabetes?: 0 | 1;
  ChronicCond_IschemicHeart?: 0 | 1;
  ChronicCond_Osteoporasis?: 0 | 1;
  ChronicCond_rheumatoidarthritis?: 0 | 1;
  ChronicCond_stroke?: 0 | 1;
  IPAnnualReimbursementAmt?: number;
  IPAnnualDeductibleAmt?: number;
  OPAnnualReimbursementAmt?: number;
  OPAnnualDeductibleAmt?: number;
  
  // Allow additional fields
  [key: string]: string | number | boolean | undefined;
}

export interface FraudAnalysisResult {
  fraud_detected: boolean;
  fraud_probability_percent: number;
  risk_tier: "LOW" | "MEDIUM" | "HIGH";
  explanation: string[];
  recommended_refund_amount: number;
  billing_anomalies_detected: string[];
  requires_human_audit: boolean;
  ocr_confidence_note?: string;
}

export interface OCRResult {
  success: boolean;
  confidence: "HIGH" | "MEDIUM" | "LOW" | "VERY_LOW";
  extractedData: Partial<ClaimRecord>;
  missingFields: string[];
  lowConfidenceFields: string[];
  rawText?: string;
  errorMessage?: string;
}

export interface FileUploadResult {
  success: boolean;
  ocrResult?: OCRResult;
  errorMessage?: string;
}

