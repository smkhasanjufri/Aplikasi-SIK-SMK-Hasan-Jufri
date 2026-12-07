export type UserRole = 'Admin' | 'Kepala Sekolah' | 'Guru Piket' | 'Tata Usaha';

export interface UserAccount {
  id: string;
  name: string;
  username: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
}

export interface Student {
  id: string;
  nisn: string;
  nis: string;
  name: string;
  className: string;
  major: string;
  parentName: string;
  parentPhone: string;
  address: string;
  active: boolean;
}

export type PermitType = 'SIK' | 'Sakit' | 'Izin Keluarga' | 'Dispensasi';

export type PermitStatus = 'Menunggu' | 'Disetujui' | 'Ditolak';

export interface PermitLetter {
  id: string;
  letterNumber: string;
  sequenceNumber: number;
  studentId: string;
  studentName: string;
  studentNisn: string;
  studentClass: string;
  permitType: PermitType;
  date: string;
  startTime: string;
  endTime: string;
  reason: string;
  escortName: string;
  escortRelation: string;
  status: PermitStatus;
  createdBy: string;
  createdAt: string;
  approvedBy?: string;
  approvedAt?: string;
  rejectionNote?: string;
}

export type PrintPaperFormat = 'thermal-80' | 'thermal-58' | 'a4';

export interface SchoolProfile {
  name: string;
  institutionHeader: string;
  npsn: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  website: string;
  headmasterName: string;
  headmasterNip: string;
  letterUnitCode: string;
  logoUrl: string;
  kopSuratUrl: string;
  gasWebAppUrl: string;
}

export interface PublicSchoolInfo {
  name: string;
  institutionHeader: string;
  city: string;
  logoUrl: string;
  needsSetup: boolean;
  authenticated?: boolean;
}

export interface AppBootstrapData {
  user: UserAccount;
  school: SchoolProfile;
  students: Student[];
  letters: PermitLetter[];
  users: UserAccount[];
}

export type NavSection =
  | 'dashboard'
  | 'create-letter'
  | 'approvals'
  | 'history'
  | 'students'
  | 'users'
  | 'school-profile';
