import { ClaimRecord } from "@/lib/types/claims";

export interface ValidationError {
  field: string;
  message: string;
  value?: unknown;
}

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  warnings: ValidationError[];
}

// Maximum file size: 10MB
export const MAX_FILE_SIZE = 10 * 1024 * 1024;

// Allowed file types
export const ALLOWED_MIME_TYPES = ['text/csv', 'application/csv'];

export function validateFileSize(file: File): ValidationResult {
  const errors: ValidationError[] = [];
  const warnings: ValidationError[] = [];

  if (file.size > MAX_FILE_SIZE) {
    errors.push({
      field: 'file',
      message: `File size ${(file.size / 1024 / 1024).toFixed(2)}MB exceeds maximum allowed size of 10MB`,
      value: file.size
    });
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings
  };
}

export function validateFileType(file: File): ValidationResult {
  const errors: ValidationError[] = [];
  const warnings: ValidationError[] = [];

  if (!ALLOWED_MIME_TYPES.includes(file.type) && !file.name.toLowerCase().endsWith('.csv')) {
    errors.push({
      field: 'file',
      message: 'Invalid file type. Only CSV files are allowed',
      value: file.type
    });
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings
  };
}

export function validateClaimRecord(claim: unknown): ValidationResult {
  const errors: ValidationError[] = [];
  const warnings: ValidationError[] = [];

  // Type guard to ensure claim is an object
  if (!claim || typeof claim !== 'object') {
    errors.push({
      field: 'claim',
      message: 'Claim must be a valid object',
      value: claim
    });
    return { isValid: false, errors, warnings };
  }

  const claimObj = claim as Record<string, unknown>;

  // Required field validation - check for Indian hospital billing fields
  if (!claimObj.HospitalName && !claimObj.Provider) {
    errors.push({
      field: 'HospitalName/Provider',
      message: 'HospitalName or Provider is required and must be a non-empty string',
      value: claimObj.HospitalName || claimObj.Provider
    });
  }

  // Indian hospital billing numeric field validation
  const indianNumericFields = [
    'BedCharges',
    'ConsultationCharges',
    'NursingCharges',
    'OTCharges',
    'ProcedureCharges',
    'ImplantCharges',
    'PharmacyCharges',
    'LabCharges',
    'RadiologyCharges',
    'Consumables',
    'DoctorFees',
    'InvestigationCharges',
    'OtherCharges',
    'Discounts',
    'ClaimedAmount',
    'ApprovedAmount',
    'CoPay',
    'LengthOfStay'
  ];

  // Legacy Medicare fields (for backward compatibility)
  const legacyNumericFields = [
    'InscClaimAmtReimbursed',
    'DeductibleAmtPaid',
    'AdmitForDays',
    'IPAnnualReimbursementAmt',
    'IPAnnualDeductibleAmt',
    'OPAnnualReimbursementAmt',
    'OPAnnualDeductibleAmt',
    'Age'
  ];

  const allNumericFields = [...indianNumericFields, ...legacyNumericFields];

  allNumericFields.forEach(field => {
    if (claimObj[field] !== undefined && claimObj[field] !== null && claimObj[field] !== '') {
      const num = Number(claimObj[field]);
      if (isNaN(num) || !isFinite(num)) {
        errors.push({
          field,
          message: `${field} must be a valid number`,
          value: claimObj[field]
        });
      } else if (num < 0 && field !== 'Discounts' && field !== 'CoPay') {
        errors.push({
          field,
          message: `${field} cannot be negative`,
          value: claimObj[field]
        });
      }
    }
  });

  // Binary field validation
  const binaryFields = [
    'PotentialFraud',
    'WhetherDead'
  ];

  binaryFields.forEach(field => {
    if (claimObj[field] !== undefined && claimObj[field] !== null && claimObj[field] !== '') {
      const num = Number(claimObj[field]);
      if (num !== 0 && num !== 1) {
        errors.push({
          field,
          message: `${field} must be 0 or 1`,
          value: claimObj[field]
        });
      }
    }
  });

  // Date field validation for Indian billing
  const indianDateFields = ['BillDate', 'AdmissionDate', 'DischargeDate'];
  const legacyDateFields = ['ClaimStartDt', 'ClaimEndDt', 'AdmissionDt', 'DischargeDt'];
  const allDateFields = [...indianDateFields, ...legacyDateFields];

  allDateFields.forEach(field => {
    if (claimObj[field] && typeof claimObj[field] === 'string') {
      const date = new Date(claimObj[field] as string);
      if (isNaN(date.getTime())) {
        errors.push({
          field,
          message: `${field} must be a valid date`,
          value: claimObj[field]
        });
      }
    }
  });

  // Logical validation warnings for Indian billing
  if (claimObj.AdmissionDate && claimObj.DischargeDate) {
    const start = new Date(claimObj.AdmissionDate as string);
    const end = new Date(claimObj.DischargeDate as string);
    if (start > end) {
      errors.push({
        field: 'AdmissionDate',
        message: 'Admission date cannot be after discharge date',
        value: claimObj.AdmissionDate
      });
    }
  }

  // Validate claimed vs approved amounts
  if (claimObj.ClaimedAmount && claimObj.ApprovedAmount) {
    const claimed = Number(claimObj.ClaimedAmount);
    const approved = Number(claimObj.ApprovedAmount);
    
    if (approved > claimed) {
      warnings.push({
        field: 'ApprovedAmount',
        message: 'Approved amount exceeds claimed amount',
        value: claimObj.ApprovedAmount
      });
    }
  }

  // Age validation
  if (claimObj.Age !== undefined && typeof claimObj.Age === 'number') {
    if (claimObj.Age < 0) {
      errors.push({
        field: 'Age',
        message: 'Age cannot be negative',
        value: claimObj.Age
      });
    }

    if (claimObj.Age > 120) {
      warnings.push({
        field: 'Age',
        message: 'Age seems unusually high',
        value: claimObj.Age
      });
    }
  }

  // Length of stay validation
  if (claimObj.LengthOfStay !== undefined && typeof claimObj.LengthOfStay === 'number') {
    if (claimObj.LengthOfStay < 0) {
      errors.push({
        field: 'LengthOfStay',
        message: 'Length of stay cannot be negative',
        value: claimObj.LengthOfStay
      });
    }

    if (claimObj.LengthOfStay > 365) {
      warnings.push({
        field: 'LengthOfStay',
        message: 'Length of stay seems unusually long',
        value: claimObj.LengthOfStay
      });
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings
  };
}

// Function to anonymize sensitive identifiers for logging
export function anonymizeClaim(claim: ClaimRecord): ClaimRecord {
  const anonymized = { ...claim };
  
  // Hash sensitive identifiers for Indian billing
  const sensitiveFields = ['PatientID', 'UHID', 'PolicyID', 'ClaimID', 'BillNumber', 'HospitalName'];
  
  // Legacy Medicare fields (for backward compatibility)
  const legacySensitiveFields = ['BeneID', 'Provider'];
  
  const allSensitiveFields = [...sensitiveFields, ...legacySensitiveFields];
  
  allSensitiveFields.forEach(field => {
    if (anonymized[field]) {
      // Simple hash for logging (in production, use proper cryptographic hash)
      anonymized[field] = `HASH_${Buffer.from(anonymized[field] as string).toString('base64').slice(0, 8)}`;
    }
  });

  return anonymized;
}
