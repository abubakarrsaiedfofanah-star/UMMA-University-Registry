export type FileStatus = "ACTIVE"|"OUT"|"INCOMPLETE"|"MISSING"|"CLOSED"|"RECONSTRUCTED"|"TRANSFERRED";
export type StudentStatus = "CURRENT"|"PAST"|"SUSPENDED"|"EXPELLED"|"DEFERRED"|"WITHDRAWN"|"DISCONTINUED"|"GRADUATED";
export type ScanStatus = "NOT-SCANNED"|"SCANNED"|"VERIFIED";
export type FilePartCode = "A"|"B"|"C"|"D"|"E"|"F";
export type RegistryRole = "HEAD_OF_REGISTRY"|"RECORDS_OFFICER"|"CLERK"|"BORROWER";
export interface StudentFile { id:string; file_no:string; student_id:string; file_status:FileStatus; student_status:StudentStatus; scan_status:ScanStatus; }
