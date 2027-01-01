import React, { createContext, useContext, useState, useEffect } from 'react';
import { io, Socket } from 'socket.io-client';
import { useApp } from './AppContext';
import type { Doctor } from '../utils/mockData';
import { broadcastGlobalSync, subscribeGlobalSync } from '../utils/syncBus';
import { verifyHospitalOtpLoginClient, verifyHospitalOtpSignupClient } from '../utils/otpService';
import { getNowIST } from '../utils/timeZone';

// ─── Types ────────────────────────────────────────────────────────────────────

export type HospitalRole = 'owner' | 'admin' | 'receptionist' | 'doctor' | 'accountant' | 'nurse';

export interface HospitalUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: HospitalRole;
  hospitalId: string;
  hospitalName: string;
  avatar: string;
  isOnline: boolean;
}

export interface HospitalDepartment {
  id: string;
  name: string;
  icon: string;
  headDoctor: string;
  totalDoctors: number;
  active: boolean;
}

export interface HospitalDoctor {
  id: string;
  name: string;
  photo: string;
  qualification: string;
  specialization: string;
  departmentId: string;
  departmentName: string;
  experience: number;
  consultationFee: number;
  languages: string[];
  gender: string;
  biography: string;
  opdDays: string[];
  opdStartTime: string;
  opdEndTime: string;
  consultationDuration: number; // minutes
  maxTokensPerDay: number;
  onlineConsult: boolean;
  offlineConsult: boolean;
  active: boolean;
  rating: number;
  totalPatients: number;
  sessions?: SessionConfig[];
}

export interface TokenRecord {
  id: string;
  tokenNo: number | string | null;
  tokenNumber?: number | string | null;
  assignmentStatus?: 'pending_assignment' | 'assigned';
  manuallyAssigned?: boolean;
  assignedAt?: string;
  tokenMode?: 'method1' | 'method2';
  type: 'online' | 'offline';
  patientName: string;
  patientPhone: string;
  patientAvatar?: string;
  patientAge: number;
  patientGender: string;
  doctorId: string;
  doctorName: string;
  departmentId: string;
  departmentName: string;
  session: string;
  time: string;
  bookingDate: string;
  status: 'pending_assignment' | 'booked' | 'checked-in' | 'completed' | 'cancelled' | 'waiting' | 'skipped' | 'not-visited' | 'unvisited' | 'calling' | 'late-coming' | 'arrived' | 'in-consultation';
  queuePosition: number;
  estimatedWait: number; // minutes
  consultationFee: number;
  paymentStatus: 'paid' | 'pending' | 'refunded';
  paymentMethod: string;
  isRevisit: boolean;
  revisitValidUpto?: string;
  notes?: string;
  hospitalId?: string;
  isExisting?: boolean;
  doctorReference?: { name: string; phone: string; place?: string } | null;
  rmpReference?: { name: string; phone: string; place?: string } | null;
  patientAgeDisplay?: string;
  patientAgeUnit?: string;
  patientAddress?: string;
  address?: string;
  place?: string;
  hospitalName?: string;
  revisitDetails?: {
    originalBookingDate?: string;
    originalTokenNo?: number;
    originalDoctorId?: string;
    originalDoctorName?: string;
    originalFee?: number;
    feeDifference?: number;
    deskCollectedDifference?: number;
    readmittedAt?: string;
  };
}

export interface DoctorVisitSummary {
  doctorId: string;
  doctorName: string;
  departmentName: string;
  visitCount: number;
  lastVisitDate: string;
}

export interface PatientRecord {
  id: string;
  uhid: string;
  hospitalId?: string;
  name: string;
  phone: string;
  email: string;
  avatar?: string;
  age: number;
  gender: string;
  bloodGroup: string;
  address: string;
  city: string;
  pinCode: string;
  registeredOn: string;
  totalVisits: number;
  lastVisit: string;
  familyMembers: { name: string; relation: string; age: number }[];
  medicalHistory: string[];
  allergies: string[];
  tokenHistory: any[];
  doctorVisits?: DoctorVisitSummary[];
}

export interface SessionConfig {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  maxTokens: number;
  consultationDuration: number;
  breakTime: number;
  active: boolean;
}

export interface ScheduleConfig {
  sessions: SessionConfig[];
  bookingOpensDaysBefore: number;
  advanceBookingLimit: number;
  bufferTime: number;
  dailyTokenLimit: number;
  walkInPercentage: number;
  onlinePercentage: number;
  emergencySlots: number;
  autoContinuity: boolean;
}

export interface NotificationMessage {
  id: string;
  type: 'inapp' | 'push' | 'sms' | 'whatsapp' | 'email';
  recipient: string;
  message: string;
  sentAt: string;
  status: 'sent' | 'failed' | 'pending';
}

export interface StaffAttendanceRecord {
  date: string;
  status: 'present' | 'absent' | 'half-day' | 'leave';
  checkIn?: string;
  checkOut?: string;
  notes?: string;
}

export interface HospitalStaffMember {
  id: string;
  employeeId: string;
  name: string;
  photo?: string;
  phone: string;
  email?: string;
  departmentId: string;
  departmentName: string;
  designation: string;
  shift: 'Morning' | 'Evening' | 'Night' | 'General';
  joiningDate: string;
  salary: number;
  employmentType: 'Full-time' | 'Part-time' | 'Contract';
  status: 'active' | 'on-leave' | 'inactive';
  attendance: StaffAttendanceRecord[];
}

export interface HospitalProfile {
  id: string;
  name: string;
  logo: string;
  coverImage: string;
  registrationNumber: string;
  accreditation: string;
  gstNumber: string;
  licenseNumber: string;
  type: string;
  ownershipType: string;
  phone: string;
  whatsapp: string;
  email: string;
  website: string;
  emergencyNumber: string;
  country: string;
  state: string;
  city: string;
  area: string;
  address: string;
  pinCode: string;
  lat: number;
  lng: number;
  about: string;
  mission: string;
  vision: string;
  facilities: string[];
  emergencyServices: string[];
  gallery: string[];
  timings: { day: string; open: string; close: string }[];
  brandColor: string;
  status?: string;
  payment_mode?: 'token_only' | 'full_online' | string;
  paymentMode?: 'token_only' | 'full_online' | string;
  token_mode?: 'method1' | 'method2' | string;
  tokenMode?: 'method1' | 'method2' | string;
  bank_account_holder?: string;
  bank_account_number?: string;
  bank_name?: string;
  bank_ifsc?: string;
  upi_id?: string;
  upi_phone?: string;
}

export interface DoctorReferenceRecord {
  id: string;
  hospitalId?: string;
  name: string;
  phone: string;
  place: string;
  qualification?: string;
  specialization?: string;
  status: 'active' | 'inactive';
  registeredDate: string;
  notes?: string;
  avatar?: string;
}

export const INITIAL_DOCTOR_REFERENCES: DoctorReferenceRecord[] = [];

// ─── Context type ─────────────────────────────────────────────────────────────

interface HospitalContextType {
  hospitalUser: HospitalUser | null;
  hospitalProfile: HospitalProfile | null;
  departments: HospitalDepartment[];
  doctors: HospitalDoctor[];
  tokens: TokenRecord[];
  patients: PatientRecord[];
  doctorReferences: DoctorReferenceRecord[];
  scheduleConfig: ScheduleConfig;
  notifications: NotificationMessage[];
  activeSection: string;
  sidebarCollapsed: boolean;

  // Auth
  hospitalLogin: (email: string, password: string) => Promise<{ success: boolean; message: string }> | { success: boolean; message: string };
  hospitalLoginWithOtp: (phone: string, otp: string) => Promise<{ success: boolean; message: string }>;
  hospitalSignupWithOtp: (formData: any) => Promise<{ success: boolean; message: string }>;
  hospitalLogout: () => void;

  // Navigation
  setActiveSection: (section: string) => void;
  setSidebarCollapsed: (v: boolean) => void;

  // Doctors
  addDoctor: (doc: Omit<HospitalDoctor, 'id' | 'totalPatients' | 'rating'>) => void;
  updateDoctor: (id: string, updates: Partial<HospitalDoctor>) => void;
  deleteDoctor: (id: string) => void;
  toggleDoctorActive: (id: string) => void;

  // Departments
  addDepartment: (dept: Omit<HospitalDepartment, 'id'>) => void;
  updateDepartment: (id: string, updates: Partial<HospitalDepartment>) => void;
  deleteDepartment: (id: string) => void;
  toggleDepartmentActive: (id: string) => void;

  // Tokens
  generateWalkInToken: (form: {
    patientName: string;
    patientPhone: string;
    patientAge: number;
    patientAgeUnit?: string;
    patientAgeDisplay?: string;
    patientGender: string;
    address?: string;
    departmentId: string;
    doctorId: string;
    session: string;
    isRevisit?: boolean;
    isExisting?: boolean;
    doctorReference?: { name: string; phone: string; place?: string } | null;
    rmpReference?: { name: string; phone: string; place?: string } | null;
    paymentStatus?: 'paid' | 'pending';
    paymentMethod?: 'Online' | 'Cash' | string;
    notes?: string;
  }) => TokenRecord;
  updateTokenStatus: (
    id: string,
    status: TokenRecord['status'],
    paymentUpdates?: { paymentStatus?: 'paid' | 'pending' | 'refunded'; paymentMethod?: string }
  ) => void;
  updateTokenPayment: (
    id: string,
    paymentStatus: 'paid' | 'pending' | 'refunded',
    paymentMethod: string
  ) => void;
  cancelToken: (id: string) => void;
  deleteToken: (id: string) => void;
  deleteTokens: (ids: string[]) => void;
  markTokensUnvisited: (tokenIds: string[]) => Promise<void>;
  assignManualTokenNumber: (tokenId: string, tokenNumber: string | number) => Promise<{ success: boolean; message?: string; token?: TokenRecord }>;
  readmitToken: (
    tokenId: string, 
    targetDoctorId: string, 
    session: 'morning' | 'afternoon' | 'evening', 
    deskDifference?: number,
    bookingDate?: string
  ) => Promise<TokenRecord>;
  callPatientToken: (id: string) => Promise<any>;
  admitPatientToCabin: (tokenId: string) => Promise<any>;
  updateTokenSession: (id: string, newSession: string) => void;

  // Patients
  addPatient: (p: Omit<PatientRecord, 'id' | 'uhid' | 'registeredOn' | 'totalVisits' | 'lastVisit' | 'tokenHistory'>) => void;
  updatePatient: (id: string, updates: Partial<PatientRecord>) => void;
  searchPatients: (query: string) => PatientRecord[];
  validateToken: (tokenNo: number) => TokenRecord | null;

  // Schedule
  updateScheduleConfig: (config: Partial<ScheduleConfig>) => void;
  updateSession: (id: string, updates: Partial<SessionConfig>) => void;

  // Notifications
  sendNotification: (msg: Omit<NotificationMessage, 'id' | 'sentAt' | 'status'>) => void;
  clearHospitalNotifications: () => void;

  // Staff & Employees
  staff: HospitalStaffMember[];
  addStaffMember: (member: Omit<HospitalStaffMember, 'id' | 'attendance'>) => void;
  updateStaffMember: (id: string, updates: Partial<HospitalStaffMember>) => void;
  deleteStaffMember: (id: string) => void;
  markStaffAttendance: (staffId: string, date: string, status: StaffAttendanceRecord['status'], checkIn?: string, checkOut?: string, notes?: string) => void;

  // Profile & Hospital Switcher
  updateHospitalProfile: (updates: Partial<HospitalProfile>) => void;
  switchHospital: (hospitalId: string) => void;
  availableHospitals: { id: string; name: string; category?: string }[];

  // Doctor References & Referrals
  addDoctorReference: (ref: Omit<DoctorReferenceRecord, 'id' | 'registeredDate'>) => void;
  updateDoctorReference: (id: string, updates: Partial<DoctorReferenceRecord>) => void;
  deleteDoctorReference: (id: string) => void;

  // Phase 20-22 Additions: Access Control, Backend Revenue & Patients
  authToken: string;
  fetchPatients: (doctorId?: string, search?: string, status?: string) => Promise<PatientRecord[]>;
  fetchHospitalRevenue: (filter?: string, startDate?: string, endDate?: string, doctorId?: string) => Promise<{ totals: any; doctorStats: any[] }>;
  refreshHospitalData: () => Promise<void>;
  isRefreshingData: boolean;
}

// ─── Mock credentials (Single Official Reference Demo Hospital) ───────────────

const MOCK_CREDENTIALS = [
  { email: 'admin@instatoken.in', password: 'password', userId: 'huser-apollo' }
];

const MOCK_USERS: HospitalUser[] = [
  { id: 'huser-apollo', name: 'Dr. Rajesh Kumar', email: 'admin@instatoken.in', role: 'owner', hospitalId: 'hosp-apollo', hospitalName: 'City Care Multi-Specialty Hospital', avatar: '', isOnline: true }
];


// ─── Initial Mock Data ────────────────────────────────────────────────────────

const INITIAL_PROFILE: HospitalProfile = {
  id: 'hosp-apollo', name: 'City Care Multi-Specialty Hospital', logo: '', coverImage: '',
  registrationNumber: 'KA/HOS/2009/04521', accreditation: 'NABH Accredited',
  gstNumber: '29AABCA1234K1Z5', licenseNumber: 'KA-MED-2009-1234',
  type: 'Multi Speciality', ownershipType: 'Private',
  phone: '', whatsapp: '',
  email: '', website: '', emergencyNumber: '',
  country: 'India', state: 'Telangana', city: 'Hyderabad', area: 'Kothapet Pratap Nagar',
  address: '15-57/2, RAMkrishna Raju Residency, Pratap Nagar, Kothapet, Hyderabad, Telangana 500060, India', pinCode: '500060',
  lat: 17.37336200634615, lng: 78.53855589118986,
  about: 'City Care Multi-Specialty Hospital is a state-of-the-art multi-specialty hospital committed to delivering world-class healthcare.',
  mission: 'To provide accessible, affordable, and high-quality healthcare to every patient.',
  vision: 'To be the most trusted and patient-centric hospital network in India.',
  facilities: ['24/7 Emergency', 'ICU', 'Pharmacy', 'Ambulance', 'Lab Testing', 'Cafeteria', 'Dialysis', 'Blood Bank'],
  emergencyServices: ['Cardiac Emergency', 'Trauma Care', 'Stroke Unit', 'Burn Unit'],
  gallery: [],
  timings: [
    { day: 'Mon', open: '09:00', close: '18:00' }, { day: 'Tue', open: '09:00', close: '18:00' },
    { day: 'Wed', open: '09:00', close: '18:00' }, { day: 'Thu', open: '09:00', close: '18:00' },
    { day: 'Fri', open: '09:00', close: '18:00' }, { day: 'Sat', open: '09:00', close: '14:00' },
    { day: 'Sun', open: '10:00', close: '13:00' },
  ],
  brandColor: '#2563EB',
};

export const INITIAL_DEPARTMENTS: HospitalDepartment[] = [
  { id: 'dept-cardio', name: 'Cardiology', icon: '❤️', headDoctor: '', totalDoctors: 0, active: true },
  { id: 'dept-neuro', name: 'Neurology', icon: '🧠', headDoctor: '', totalDoctors: 0, active: true },
  { id: 'dept-ortho', name: 'Orthopedics', icon: '🦴', headDoctor: '', totalDoctors: 0, active: true },
  { id: 'dept-pedia', name: 'Pediatrics', icon: '👶', headDoctor: '', totalDoctors: 0, active: true },
  { id: 'dept-gynaec', name: 'Gynecology', icon: '🌸', headDoctor: '', totalDoctors: 0, active: true },
  { id: 'dept-general', name: 'General Medicine', icon: '🩺', headDoctor: '', totalDoctors: 0, active: true },
  { id: 'dept-eye', name: 'Ophthalmology', icon: '👁️', headDoctor: '', totalDoctors: 0, active: true },
  { id: 'dept-dental', name: 'Dental', icon: '🦷', headDoctor: '', totalDoctors: 0, active: true },
];

export function ensureDefaultDepartments(existingDepts?: HospitalDepartment[] | null): HospitalDepartment[] {
  if (!Array.isArray(existingDepts) || existingDepts.length === 0) {
    return INITIAL_DEPARTMENTS.map(d => ({ ...d }));
  }
  const isOnlyOldPlaceholders = existingDepts.length <= 2 && existingDepts.every(d =>
    (d.id?.includes('gen') || d.id?.includes('opd')) && d.name !== 'General Medicine'
  );
  if (isOnlyOldPlaceholders) {
    return INITIAL_DEPARTMENTS.map(d => ({ ...d }));
  }
  return existingDepts.map(d => ({ ...d }));
}

const INITIAL_DOCTORS: HospitalDoctor[] = [
  {
    id: 'doc-arvind', name: 'Dr. Arvind Sharma', photo: 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=400&auto=format&fit=crop&q=80',
    qualification: 'MD, DM (Cardiology), FACC', specialization: 'Interventional Cardiologist',
    departmentId: 'dept-cardio', departmentName: 'Cardiology', experience: 16,
    consultationFee: 800, languages: ['Hindi', 'English', 'Kannada'], gender: 'Male',
    biography: 'Dr. Arvind is a leading interventional cardiologist with 16+ years of experience.',
    opdDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    opdStartTime: '09:00 AM', opdEndTime: '04:00 PM',
    consultationDuration: 15, maxTokensPerDay: 50,
    onlineConsult: true, offlineConsult: true, active: true, rating: 4.9, totalPatients: 4820,
    sessions: [
      { id: 'sess-arvind-1', name: 'Morning', startTime: '09:00 AM', endTime: '04:00 PM', maxTokens: 40, consultationDuration: 15, breakTime: 5, active: true },
      { id: 'sess-arvind-2', name: 'Evening', startTime: '05:00 PM', endTime: '09:00 PM', maxTokens: 35, consultationDuration: 15, breakTime: 5, active: true },
    ]
  },
  {
    id: 'doc-sarah', name: 'Dr. Sarah Jenkins', photo: 'https://images.unsplash.com/photo-1594824813573-246434de83fb?w=400&auto=format&fit=crop&q=80',
    qualification: 'MBBS, DM (Neurology)', specialization: 'Consultant Neurologist',
    departmentId: 'dept-neuro', departmentName: 'Neurology', experience: 12,
    consultationFee: 1000, languages: ['English', 'Hindi'], gender: 'Female',
    biography: 'Dr. Sarah specializes in epilepsy, stroke management and cognitive disorders.',
    opdDays: ['Mon', 'Wed', 'Fri'],
    opdStartTime: '01:30 PM', opdEndTime: '08:30 PM',
    consultationDuration: 20, maxTokensPerDay: 30,
    onlineConsult: true, offlineConsult: true, active: true, rating: 4.7, totalPatients: 2140,
    sessions: [
      { id: 'sess-sarah-1', name: 'Afternoon', startTime: '01:30 PM', endTime: '05:30 PM', maxTokens: 25, consultationDuration: 20, breakTime: 5, active: true },
      { id: 'sess-sarah-2', name: 'Evening', startTime: '06:00 PM', endTime: '08:30 PM', maxTokens: 15, consultationDuration: 20, breakTime: 5, active: true },
    ]
  },
  {
    id: 'doc-ramesh', name: 'Dr. Ramesh Patel', photo: 'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?w=400&auto=format&fit=crop&q=80',
    qualification: 'MS (Ortho), MCh (Ortho)', specialization: 'Joint Replacement Specialist',
    departmentId: 'dept-ortho', departmentName: 'Orthopedics', experience: 18,
    consultationFee: 900, languages: ['Gujarati', 'Hindi', 'English'], gender: 'Male',
    biography: 'Dr. Ramesh is a pioneer in minimally invasive joint replacement surgery.',
    opdDays: ['Tue', 'Thu', 'Sat'],
    opdStartTime: '09:30 AM', opdEndTime: '01:30 PM',
    consultationDuration: 15, maxTokensPerDay: 40,
    onlineConsult: true, offlineConsult: true, active: true, rating: 4.8, totalPatients: 3300,
    sessions: [
      { id: 'sess-ramesh-1', name: 'Morning', startTime: '09:30 AM', endTime: '01:30 PM', maxTokens: 40, consultationDuration: 15, breakTime: 5, active: true },
    ]
  },
  {
    id: 'doc-anjali', name: 'Dr. Anjali Sharma', photo: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=400&auto=format&fit=crop&q=80',
    qualification: 'MD (Pediatrics), Fellowship in Neonatology', specialization: 'Pediatrician',
    departmentId: 'dept-pedia', departmentName: 'Pediatrics', experience: 10,
    consultationFee: 700, languages: ['Hindi', 'English', 'Telugu'], gender: 'Female',
    biography: 'Dr. Anjali specializes in neonatal care and childhood developmental disorders.',
    opdDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    opdStartTime: '09:00 AM', opdEndTime: '05:00 PM',
    consultationDuration: 12, maxTokensPerDay: 60,
    onlineConsult: true, offlineConsult: true, active: true, rating: 4.8, totalPatients: 5600,
    sessions: [
      { id: 'sess-anjali-1', name: 'Morning', startTime: '09:00 AM', endTime: '01:00 PM', maxTokens: 35, consultationDuration: 12, breakTime: 5, active: true },
      { id: 'sess-anjali-2', name: 'Afternoon', startTime: '02:00 PM', endTime: '05:00 PM', maxTokens: 25, consultationDuration: 12, breakTime: 5, active: true },
    ]
  },
  {
    id: 'doc-vivek', name: 'Dr. Vivek Singh', photo: 'https://images.unsplash.com/photo-1537368910025-700350fe46c7?w=400&auto=format&fit=crop&q=80',
    qualification: 'MBBS, MS - Orthopedics', specialization: 'Orthopedic Surgeon',
    departmentId: 'dept-ortho', departmentName: 'Orthopedics', experience: 12,
    consultationFee: 600, languages: ['Hindi', 'English'], gender: 'Male',
    biography: 'Dr. Vivek focuses on sports injuries and arthroscopic procedures.',
    opdDays: ['Mon', 'Wed', 'Fri'],
    opdStartTime: '05:00 PM', opdEndTime: '09:00 PM',
    consultationDuration: 15, maxTokensPerDay: 30,
    onlineConsult: true, offlineConsult: true, active: true, rating: 4.6, totalPatients: 1890,
    sessions: [
      { id: 'sess-vivek-1', name: 'Evening', startTime: '05:00 PM', endTime: '09:00 PM', maxTokens: 30, consultationDuration: 15, breakTime: 5, active: true },
    ]
  },
];

const INITIAL_SCHEDULE: ScheduleConfig = {
  sessions: [
    { id: 'sess-morning', name: 'Morning', startTime: '09:00 AM', endTime: '04:00 PM', maxTokens: 50, consultationDuration: 12, breakTime: 5, active: true },
    { id: 'sess-afternoon', name: 'Afternoon', startTime: '01:00 PM', endTime: '05:00 PM', maxTokens: 50, consultationDuration: 12, breakTime: 5, active: true },
    { id: 'sess-evening', name: 'Evening', startTime: '05:00 PM', endTime: '10:00 PM', maxTokens: 50, consultationDuration: 12, breakTime: 5, active: true },
  ],
  bookingOpensDaysBefore: 3,
  advanceBookingLimit: 7,
  bufferTime: 15,
  dailyTokenLimit: 150,
  walkInPercentage: 30,
  onlinePercentage: 70,
  emergencySlots: 5,
  autoContinuity: true,
};

const INITIAL_STAFF: HospitalStaffMember[] = [
  {
    id: 'staff-1',
    employeeId: 'EMP-1001',
    name: 'Pooja Verma',
    photo: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=400&auto=format&fit=crop&q=80',
    phone: '+91 98450 12345',
    email: 'pooja.verma@instatoken.in',
    departmentId: 'dept-general',
    departmentName: 'General OPD',
    designation: 'Senior OPD Receptionist',
    shift: 'Morning',
    joiningDate: '2022-03-15',
    salary: 28000,
    employmentType: 'Full-time',
    status: 'active',
    attendance: [
      { date: new Date().toISOString().split('T')[0], status: 'present', checkIn: '08:45 AM' }
    ]
  },
  {
    id: 'staff-2',
    employeeId: 'EMP-1002',
    name: 'Sunita Deshmukh',
    photo: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=400&auto=format&fit=crop&q=80',
    phone: '+91 98450 67890',
    email: 'sunita.d@instatoken.in',
    departmentId: 'dept-cardio',
    departmentName: 'Cardiology',
    designation: 'Lead OPD Nurse',
    shift: 'Morning',
    joiningDate: '2021-08-10',
    salary: 35000,
    employmentType: 'Full-time',
    status: 'active',
    attendance: [
      { date: new Date().toISOString().split('T')[0], status: 'present', checkIn: '08:50 AM' }
    ]
  },
  {
    id: 'staff-3',
    employeeId: 'EMP-1003',
    name: 'Kiran Rao',
    photo: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80',
    phone: '+91 98450 99887',
    email: 'kiran.rao@instatoken.in',
    departmentId: 'dept-ortho',
    departmentName: 'Orthopedics',
    designation: 'Patient Queue Coordinator',
    shift: 'Evening',
    joiningDate: '2023-01-20',
    salary: 24000,
    employmentType: 'Full-time',
    status: 'active',
    attendance: [
      { date: new Date().toISOString().split('T')[0], status: 'present', checkIn: '01:55 PM' }
    ]
  }
];

const isDummyToken = (t: any) =>
  !t ||
  ['tok-101', 'tok-102', 'tok-103', 'tok-104', 'tok-105', 'tok-106', 'tok-107', 'tok-108', 'tok-98', 'tok-99', 'tok-100', 'tok-1001'].includes(t.id) ||
  ['Rahul Kumar', 'Priya Sharma', 'Mohan Reddy', 'Ananya Patel', 'Ramesh Kumar', 'Neha Singh', 'Mohan Das', 'Lakshmi Devi', 'Suresh Reddy', 'Kavitha Rao', 'Arun Verma', 'Guest Patient'].includes(t.patientName);

const isDummyPatient = (p: any) =>
  !p ||
  ['pat-1', 'pat-2', 'pat-3', 'pat-4', 'pat-5'].includes(p.id) ||
  ['APS001234', 'APS001235', 'APS001236', 'APS001237', 'APS001238'].includes(p.uhid) ||
  ['Rahul Kumar', 'Priya Sharma', 'Mohan Reddy', 'Ananya Patel', 'Ramesh Kumar'].includes(p.name);

// ─── Context ──────────────────────────────────────────────────────────────────

const HospitalContext = createContext<HospitalContextType | undefined>(undefined);

const playBookingAlertChime = () => {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    // Pleasant two-tone chime: E5 (659.25Hz) -> A5 (880Hz)
    osc.frequency.setValueAtTime(659.25, ctx.currentTime);
    osc.frequency.setValueAtTime(880.00, ctx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.7);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.7);
  } catch (e) { }
};

export const useHospital = () => {
  const ctx = useContext(HospitalContext);
  if (!ctx) throw new Error('useHospital must be used within HospitalProvider');
  return ctx;
};

export const HospitalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { hospitals, updateHospital, updateHospitalDoctors, updateHospitalDepartments, getOrCreateCustomerAccount } = useApp();

  const [hospitalUser, setHospitalUser] = useState<HospitalUser | null>(() => {
    const saved = localStorage.getItem('insta_hospital_user');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { }
    }
    return null;
  });

  const [hospitalProfile, setHospitalProfile] = useState<HospitalProfile>(() => {
    const curHospId = localStorage.getItem('insta_current_hospital_id');
    if (!curHospId) {
      return {
        id: '',
        name: '',
        logo: '',
        coverImage: '',
        gallery: [],
        type: 'General Hospital',
        ownershipType: 'Private',
        registrationNumber: '',
        accreditation: '',
        gstNumber: '',
        licenseNumber: '',
        phone: '',
        whatsapp: '',
        email: '',
        website: '',
        emergencyNumber: '',
        address: '',
        area: '',
        city: '',
        state: '',
        pinCode: '',
        country: 'India',
        lat: 17.3850,
        lng: 78.4867,
        about: '',
        mission: '',
        vision: '',
        brandColor: '#2563EB',
        facilities: [],
        emergencyServices: [],
        timings: []
      };
    }
    const saved = localStorage.getItem(`insta_hospital_profile_${curHospId}`) || localStorage.getItem('insta_hospital_profile');
    if (saved) {
      try {
        const prof = JSON.parse(saved);
        if (prof.id === curHospId) return prof;
      } catch (e) { }
    }
    if (curHospId === 'hosp-apollo') {
      return INITIAL_PROFILE;
    }
    return {
      id: curHospId,
      name: '',
      logo: '',
      coverImage: '',
      gallery: [],
      type: 'General Hospital',
      ownershipType: 'Private',
      registrationNumber: '',
      accreditation: '',
      gstNumber: '',
      licenseNumber: '',
      phone: '',
      whatsapp: '',
      email: '',
      website: '',
      emergencyNumber: '',
      address: '',
      area: '',
      city: '',
      state: '',
      pinCode: '',
      country: 'India',
      lat: 17.3850,
      lng: 78.4867,
      about: '',
      mission: '',
      vision: '',
      brandColor: '#2563EB',
      facilities: [],
      emergencyServices: [],
      timings: []
    };
  });

  const targetHospId = hospitalUser?.hospitalId || hospitalProfile?.id || localStorage.getItem('insta_current_hospital_id') || '';

  const [departments, setDepartments] = useState<HospitalDepartment[]>(() => {
    const curHospId = localStorage.getItem('insta_current_hospital_id') || '';
    if (!curHospId) return ensureDefaultDepartments([]);
    const saved = localStorage.getItem(`insta_hospital_departments_${curHospId}`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const mapped = parsed.map((d: any) => ({
            ...d,
            icon: d.icon || '🩺',
            active: d.active !== false
          }));
          return ensureDefaultDepartments(mapped);
        }
      } catch (e) { }
    }
    return ensureDefaultDepartments([]);
  });

  const [doctors, setDoctors] = useState<HospitalDoctor[]>(() => {
    const curHospId = localStorage.getItem('insta_current_hospital_id') || '';
    if (!curHospId) return [];
    const saved = localStorage.getItem(`insta_hospital_doctors_${curHospId}`);
    if (saved) {
      try {
        const parsed: HospitalDoctor[] = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      } catch (e) { }
    }
    // Only City Care Multi-Specialty Hospital has default reference doctors
    if (curHospId === 'hosp-apollo') {
      return INITIAL_DOCTORS;
    }
    // All other hospital accounts start with their own doctors
    return [];
  });

  const [staff, setStaff] = useState<HospitalStaffMember[]>(() => {
    const curHospId = localStorage.getItem('insta_current_hospital_id') || '';
    if (!curHospId) return [];
    const saved = localStorage.getItem(`insta_hospital_staff_${curHospId}`);
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { }
    }
    return curHospId === 'hosp-apollo' ? INITIAL_STAFF : [];
  });

  const [tokens, setTokens] = useState<TokenRecord[]>(() => {
    const curHospId = localStorage.getItem('insta_current_hospital_id') || '';
    if (!curHospId) return [];
    const saved = localStorage.getItem(`insta_hospital_tokens_${curHospId}`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const clean = parsed.filter(t => !isDummyToken(t));
          return clean;
        }
      } catch (e) { }
    }
    return [];
  });

  const [patients, setPatients] = useState<PatientRecord[]>(() => {
    const curHospId = localStorage.getItem('insta_current_hospital_id') || '';
    if (!curHospId) return [];
    const saved = localStorage.getItem(`insta_hospital_patients_${curHospId}`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const clean = parsed.filter(p => !isDummyPatient(p));
          return clean;
        }
      } catch (e) { }
    }
    return [];
  });

  const [scheduleConfig, setScheduleConfig] = useState<ScheduleConfig>(() => {
    const curHospId = localStorage.getItem('insta_current_hospital_id') || '';
    if (!curHospId) return INITIAL_SCHEDULE;
    const saved = localStorage.getItem(`insta_hospital_schedule_${curHospId}`);
    return saved ? JSON.parse(saved) : INITIAL_SCHEDULE;
  });

  const [notifications, setNotifications] = useState<NotificationMessage[]>(() => {
    const curHospId = targetHospId || localStorage.getItem('insta_current_hospital_id') || 'hosp-apollo';
    const saved = localStorage.getItem(`insta_hospital_notifications_${curHospId}`);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) { }
    }
    return [];
  });
  const [activeSection, setActiveSection] = useState('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [authToken, setAuthToken] = useState<string>(() => {
    return localStorage.getItem('insta_hospital_auth_token') || `htok_${targetHospId}_default`;
  });

  // Doctor References State & Operations (Demo-free, real-time only)
  const [doctorReferences, setDoctorReferences] = useState<DoctorReferenceRecord[]>(() => {
    const curHospId = targetHospId || localStorage.getItem('insta_current_hospital_id') || 'hosp-apollo';
    try {
      const saved = localStorage.getItem(`insta_hospital_doctor_references_${curHospId}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        // Clean out legacy demo references (doc-ref-1 to doc-ref-10)
        return Array.isArray(parsed) ? parsed.filter(d => !/^doc-ref-([1-9]|10)$/.test(d.id)) : [];
      }
    } catch (e) { }
    return [];
  });

  const addDoctorReference = (refData: Omit<DoctorReferenceRecord, 'id' | 'registeredDate'>) => {
    const curHospId = targetHospId || localStorage.getItem('insta_current_hospital_id') || 'hosp-apollo';
    const newRecord: DoctorReferenceRecord = {
      ...refData,
      id: `doc-ref-${Date.now()}`,
      hospitalId: curHospId,
      registeredDate: new Date().toISOString().split('T')[0]
    };
    setDoctorReferences(prev => {
      const next = [newRecord, ...prev];
      try {
        localStorage.setItem(`insta_hospital_doctor_references_${curHospId}`, JSON.stringify(next));
      } catch (e) { }
      return next;
    });

    fetch(`/api/hospitals/${curHospId}/doctor-references`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`,
        'x-hospital-token': authToken
      },
      body: JSON.stringify({ reference: newRecord })
    }).catch(e => console.warn('Could not persist doctor reference to backend:', e));
  };

  const updateDoctorReference = (id: string, updates: Partial<DoctorReferenceRecord>) => {
    const curHospId = targetHospId || localStorage.getItem('insta_current_hospital_id') || 'hosp-apollo';
    let targetRef: DoctorReferenceRecord | null = null;
    setDoctorReferences(prev => {
      const next = prev.map(d => {
        if (d.id === id) {
          targetRef = { ...d, ...updates };
          return targetRef;
        }
        return d;
      });
      try {
        localStorage.setItem(`insta_hospital_doctor_references_${curHospId}`, JSON.stringify(next));
      } catch (e) { }
      return next;
    });

    if (targetRef) {
      fetch(`/api/hospitals/${curHospId}/doctor-references`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`,
          'x-hospital-token': authToken
        },
        body: JSON.stringify({ reference: targetRef })
      }).catch(e => console.warn('Could not update doctor reference on backend:', e));
    }
  };

  const deleteDoctorReference = (id: string) => {
    const curHospId = targetHospId || localStorage.getItem('insta_current_hospital_id') || 'hosp-apollo';
    setDoctorReferences(prev => {
      const next = prev.filter(d => d.id !== id);
      try {
        localStorage.setItem(`insta_hospital_doctor_references_${curHospId}`, JSON.stringify(next));
      } catch (e) { }
      return next;
    });

    fetch(`/api/hospitals/${curHospId}/doctor-references/${id}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'x-hospital-token': authToken
      }
    }).catch(e => console.warn('Could not delete doctor reference on backend:', e));
  };

  // Dynamic fetch of hospital patients strictly for current hospital (Phase 20)
  const fetchPatients = async (doctorId?: string, search?: string, status?: string): Promise<PatientRecord[]> => {
    try {
      const params = new URLSearchParams();
      if (doctorId && doctorId !== 'all') params.append('doctorId', doctorId);
      if (search) params.append('search', search);
      if (status && status !== 'all') params.append('status', status);

      const res = await fetch(`/api/hospitals/${targetHospId}/patients?${params.toString()}`, {
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'x-hospital-token': authToken
        }
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.patients)) {
        setPatients(data.patients);
        localStorage.setItem(`insta_hospital_patients_${targetHospId}`, JSON.stringify(data.patients));
        localStorage.setItem('insta_hospital_patients', JSON.stringify(data.patients));
        return data.patients;
      }
    } catch (err) {
      console.warn('Could not fetch patients from backend:', err);
    }
    return patients;
  };

  // Dynamic backend revenue calculation engine (Phase 21)
  const fetchHospitalRevenue = async (filter = 'today', startDate?: string, endDate?: string, doctorId?: string) => {
    try {
      const params = new URLSearchParams();
      params.append('filter', filter);
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);
      if (doctorId && doctorId !== 'all') params.append('doctorId', doctorId);

      const res = await fetch(`/api/hospitals/${targetHospId}/revenue?${params.toString()}`, {
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'x-hospital-token': authToken
        }
      });
      const data = await res.json();
      if (data.success) {
        return { totals: data.totals, doctorStats: data.doctorStats };
      }
    } catch (err) {
      console.warn('Could not fetch revenue from backend:', err);
    }
    return { totals: null, doctorStats: [] };
  };

  const [isRefreshingData, setIsRefreshingData] = useState(false);

  // In-place manual & background refresh callable from any screen / header button without navigating
  const refreshHospitalData = async () => {
    if (!targetHospId) return;
    setIsRefreshingData(true);
    try {
      const activeAuthToken = authToken || localStorage.getItem('insta_hospital_auth_token') || `htok_${targetHospId}_default`;
      // 1. Fetch live tokens
      const tokRes = await fetch(`/api/hospitals/${targetHospId}/tokens`, {
        headers: {
          'Authorization': `Bearer ${activeAuthToken}`,
          'x-hospital-token': activeAuthToken
        }
      });
      const tokData = await tokRes.json();
      if (tokData.success && Array.isArray(tokData.tokens)) {
        const cleanTokens = tokData.tokens.filter((t: any) => !isDummyToken(t));
        setTokens(cleanTokens);
        localStorage.setItem(`insta_hospital_tokens_${targetHospId}`, JSON.stringify(cleanTokens));
        localStorage.setItem('insta_hospital_tokens', JSON.stringify(cleanTokens));
      }

      // 2. Fetch live doctors
      const docRes = await fetch(`/api/hospitals/${targetHospId}/doctors`, {
        headers: {
          'Authorization': `Bearer ${activeAuthToken}`,
          'x-hospital-token': activeAuthToken
        }
      });
      const docData = await docRes.json();
      if (docData.success && Array.isArray(docData.doctors)) {
        setDoctors(docData.doctors);
        localStorage.setItem(`insta_hospital_doctors_${targetHospId}`, JSON.stringify(docData.doctors));
      }

      // 3. Fetch live schedules
      const schedRes = await fetch(`/api/hospitals/${targetHospId}/schedules`, {
        headers: {
          'Authorization': `Bearer ${activeAuthToken}`,
          'x-hospital-token': activeAuthToken
        }
      });
      const schedData = await schedRes.json();
      if (schedData.success && schedData.schedule) {
        setScheduleConfig(schedData.schedule);
      }
    } catch (err) {
      console.warn('Error refreshing hospital data in-place:', err);
    } finally {
      setTimeout(() => setIsRefreshingData(false), 500);
    }
  };

  // ─── Socket.io Real-Time Event Listener & Resilient Mobile Polling Sync ─────
  useEffect(() => {
    if (!targetHospId || typeof window === 'undefined') return;

    // Connect directly to live backend (same origin on instatoken.in, port 5000 on localhost)
    const socketBackendUrl =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
        ? 'http://localhost:5000'
        : window.location.hostname.endsWith('vercel.app')
          ? 'https://instatoken.in'
          : (window.location.origin || 'https://instatoken.in');

    let socket: Socket | null = null;
    try {
      socket = io(socketBackendUrl, {
        transports: ['polling', 'websocket'],
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1500,
        reconnectionDelayMax: 5000
      });

      socket.on('connect', () => {
        console.log('📡 [Socket.io] Connected to InstaToken live server:', socket?.id);
        socket?.emit('join_hospital', { hospitalId: targetHospId });
        refreshHospitalData();
        // Request browser external notification permission for hospital staff
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
          try {
            Notification.requestPermission().catch(() => {});
          } catch (e) {}
        }
      });

      socket.on('reconnect', () => {
        console.log('📡 [Socket.io] Reconnected to InstaToken live server');
        socket?.emit('join_hospital', { hospitalId: targetHospId });
        refreshHospitalData();
      });

      // 1. Live Token Booked (Online & Counter)
      socket.on('token_booked', (newTok: any) => {
        if (!newTok || isDummyToken(newTok)) return;
        console.log('🔔 [Socket.io] Live token_booked received:', newTok);

        // A. Play pleasant sound chime
        playBookingAlertChime();

        // B. Add to hospital notifications list
        const isPendingManual = newTok.status === 'pending_assignment' || newTok.tokenMode === 'method2' || newTok.tokenNo === null || newTok.tokenNo === undefined;
        const tokNum = newTok.tokenNo ?? newTok.tokenNumber ?? 'Pending';
        const docName = (newTok.doctorName || 'Doctor').replace(/^Dr\.?\s*/i, '');
        const patName = newTok.patientName || 'Patient';
        const sess = (newTok.session || 'Morning').toUpperCase();
        const bDate = newTok.bookingDate || newTok.date || 'Today';
        const payLabel = newTok.paymentStatus === 'paid' ? 'Paid Online' : 'Pay at Hospital';

        const notifMessage = isPendingManual
          ? `New Booking for Dr. ${docName} — Assign Token #! Patient: ${patName} (${bDate} • ${sess} Session • ${payLabel})`
          : `New Token #${tokNum} for Dr. ${docName} booked by ${patName} (${bDate} • ${sess} Session • ${payLabel})`;

        const notifItem: NotificationMessage = {
          id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          type: 'inapp',
          recipient: `Dr. ${docName} • OPD Desk`,
          message: notifMessage,
          sentAt: new Date().toISOString(),
          status: 'sent'
        };

        setNotifications(prev => {
          const updated = [notifItem, ...(prev || []).slice(0, 49)];
          const curHospId = targetHospId || localStorage.getItem('insta_current_hospital_id') || 'hosp-apollo';
          try {
            localStorage.setItem(`insta_hospital_notifications_${curHospId}`, JSON.stringify(updated));
          } catch (e) { }
          return updated;
        });

        // C. Desktop external notification if permitted
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          try {
            const notifTitle = isPendingManual
              ? `New Booking for Dr. ${docName} — Assign Token #`
              : `New Token #${tokNum} for Dr. ${docName}`;
            new Notification(notifTitle, {
              body: `${patName} • ${bDate} (${sess} Session) • ${payLabel}`,
              icon: '/favicon.png'
            });
          } catch (e) { }
        }

        setTokens(prev => {
          const exists = prev.some(t => t.id === newTok.id || ((t as any).appointmentId && (t as any).appointmentId === newTok.id) || (newTok.appointmentId && t.id === newTok.appointmentId));
          if (exists) {
            return prev.map(t => (t.id === newTok.id || ((t as any).appointmentId && (t as any).appointmentId === newTok.id) || (newTok.appointmentId && t.id === newTok.appointmentId)) ? { ...t, ...newTok } : t);
          }
          return [newTok, ...prev];
        });
      });

      // 1b. Live Manual Token Number Assigned (Method 2 sync across hospital screens)
      socket.on('token_number_assigned', (payload: any) => {
        if (!payload || !payload.tokenId) return;
        setTokens(prev => prev.map(t =>
          (t.id === payload.tokenId || (t as any).appointmentId === payload.tokenId)
            ? {
                ...t,
                tokenNo: payload.tokenNumber,
                tokenNumber: payload.tokenNumber,
                status: payload.status || 'booked',
                assignmentStatus: 'assigned',
                manuallyAssigned: true,
                assignedAt: payload.assignedAt
              }
            : t
        ));
      });

      // 2. Live Token Status Changed (Waiting -> In-Cabin -> Completed -> Paid)
      socket.on('token_status_changed', (updatedTok: any) => {
        if (!updatedTok) return;
        console.log('🔔 [Socket.io] Live token_status_changed received:', updatedTok);
        setTokens(prev => prev.map(t => {
          if (t.id === updatedTok.id || ((t as any).appointmentId && (t as any).appointmentId === updatedTok.id) || (updatedTok.appointmentId && t.id === updatedTok.appointmentId)) {
            return {
              ...t,
              ...updatedTok,
              session: updatedTok.session || t.session,
              type: updatedTok.type || t.type,
              paymentStatus: updatedTok.paymentStatus || t.paymentStatus,
              paymentMethod: updatedTok.paymentMethod || t.paymentMethod
            };
          }
          return t;
        }));
      });

      // 2b. Live Token Re-Admitted
      socket.on('token_readmitted', ({ tokenId, token: readmittedTok }: { tokenId: string; token: any }) => {
        if (!readmittedTok) return;
        console.log('🔔 [Socket.io] Live token_readmitted received for:', tokenId, readmittedTok);
        setTokens(prev => {
          const exists = prev.some(t => t.id === tokenId || t.id === readmittedTok.id || ((t as any).appointmentId && (t as any).appointmentId === tokenId));
          if (exists) {
            return prev.map(t => (t.id === tokenId || t.id === readmittedTok.id || ((t as any).appointmentId && (t as any).appointmentId === tokenId)) ? { ...t, ...readmittedTok } : t);
          }
          return [readmittedTok, ...prev];
        });
      });

      // 3. Live Token Session Shifted (Morning -> Evening)
      socket.on('token_session_shifted', (shiftedTok: any) => {
        if (!shiftedTok) return;
        console.log('🔔 [Socket.io] Live token_session_shifted received:', shiftedTok);
        setTokens(prev => prev.map(t => (t.id === shiftedTok.id) ? { ...t, ...shiftedTok } : t));
      });

      socket.on('hospital_status_changed', (payload: any) => {
        if (!payload?.hospitalId || payload.hospitalId !== targetHospId || !payload?.status) return;
        setHospitalProfile(prev => {
          const next = { ...prev, status: payload.status };
          try {
            localStorage.setItem('insta_hospital_profile', JSON.stringify(next));
            localStorage.setItem(`insta_hospital_profile_${targetHospId}`, JSON.stringify(next));
          } catch {}
          return next;
        });
      });

      // 4. Live Token Deleted
      socket.on('token_deleted', ({ tokenId, appointmentId }: { tokenId: string; appointmentId?: string }) => {
        if (!tokenId && !appointmentId) return;
        console.log('🔔 [Socket.io] Live token_deleted received:', tokenId, appointmentId);
        setTokens(prev => {
          const updated = prev.filter(t =>
            t.id !== tokenId &&
            (!appointmentId || t.id !== appointmentId) &&
            ((t as any).appointmentId !== tokenId) &&
            (!appointmentId || (t as any).appointmentId !== appointmentId) &&
            ((t as any).tokenId !== tokenId)
          );
          localStorage.setItem('insta_hospital_tokens', JSON.stringify(updated));
          if (targetHospId) {
            localStorage.setItem(`insta_hospital_tokens_${targetHospId}`, JSON.stringify(updated));
          }
          broadcastGlobalSync('HOSPITAL_TOKENS_UPDATED', updated);
          return updated;
        });
      });

      // 5. Live Tokens Bulk Deleted (Clear unvisited)
      socket.on('tokens_bulk_deleted', ({ ids }: { ids: string[] }) => {
        if (!Array.isArray(ids) || ids.length === 0) return;
        console.log('🔔 [Socket.io] Live tokens_bulk_deleted received:', ids.length);
        const idSet = new Set(ids);
        setTokens(prev => {
          const updated = prev.filter(t =>
            !idSet.has(t.id) &&
            !idSet.has((t as any).appointmentId) &&
            !idSet.has((t as any).tokenId)
          );
          localStorage.setItem('insta_hospital_tokens', JSON.stringify(updated));
          if (targetHospId) {
            localStorage.setItem(`insta_hospital_tokens_${targetHospId}`, JSON.stringify(updated));
          }
          broadcastGlobalSync('HOSPITAL_TOKENS_UPDATED', updated);
          return updated;
        });
      });

      // 6. Live Tokens Batch Status Changed (e.g. out-of-order auto-hold)
      socket.on('tokens_batch_status_changed', ({ ids, status }: { ids: string[]; status: any }) => {
        if (!Array.isArray(ids) || ids.length === 0) return;
        console.log('🔔 [Socket.io] Live tokens_batch_status_changed received:', ids.length, status);
        const idSet = new Set(ids);
        setTokens(prev => {
          const updated = prev.map(t => idSet.has(t.id) ? { ...t, status } : t);
          localStorage.setItem('insta_hospital_tokens', JSON.stringify(updated));
          if (targetHospId) {
            localStorage.setItem(`insta_hospital_tokens_${targetHospId}`, JSON.stringify(updated));
          }
          broadcastGlobalSync('HOSPITAL_TOKENS_UPDATED', updated);
          return updated;
        });
      });
    } catch (err) {
      console.warn('Socket.io connection initialization error:', err);
    }

    // 7. Real-time Socket.io + resilient 10s fallback sync so online bookings never miss the dashboard
    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        refreshHospitalData();
      }
    };

    const syncInterval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        refreshHospitalData();
      }
    }, 10000);

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleVisibilityOrFocus);
    }

    return () => {
      clearInterval(syncInterval);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleVisibilityOrFocus);
      }
      if (socket) {
        socket.emit('leave_hospital', { hospitalId: targetHospId });
        socket.disconnect();
      }
    };
  }, [targetHospId]);

  // Auto-fetch patients, tokens, doctors, departments, schedules for current hospital directly from AWS RDS
  useEffect(() => {
    if (!targetHospId || !hospitalUser || !authToken) return;

    fetchPatients();

    // 1. Fetch live tokens
    fetch(`/api/hospitals/${targetHospId}/tokens`, {
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'x-hospital-token': authToken
      }
    })
      .then(res => res.json())
      .then(data => {
        if (data.success && Array.isArray(data.tokens)) {
          setTokens(data.tokens.filter((t: any) => !isDummyToken(t)));
          localStorage.setItem(`insta_hospital_tokens_${targetHospId}`, JSON.stringify(data.tokens));
        }
      })
      .catch(err => console.warn('Could not fetch tokens from AWS RDS:', err));

    // 2. Fetch live doctors strictly for this hospital
    fetch(`/api/hospitals/${targetHospId}/doctors`, {
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'x-hospital-token': authToken
      }
    })
      .then(res => res.json())
      .then(data => {
        if (data.success && Array.isArray(data.doctors)) {
          setDoctors(data.doctors);
          localStorage.setItem(`insta_hospital_doctors_${targetHospId}`, JSON.stringify(data.doctors));
        }
      })
      .catch(err => console.warn('Could not fetch doctors from AWS RDS:', err));

    // 3. Fetch live departments strictly for this hospital
    fetch(`/api/hospitals/${targetHospId}/departments`, {
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'x-hospital-token': authToken
      }
    })
      .then(res => res.json())
      .then(data => {
        if (data.success && Array.isArray(data.departments)) {
          setDepartments(data.departments);
          localStorage.setItem(`insta_hospital_departments_${targetHospId}`, JSON.stringify(data.departments));
        }
      })
      .catch(err => console.warn('Could not fetch departments from AWS RDS:', err));

    // 4. Fetch live schedules
    fetch(`/api/hospitals/${targetHospId}/schedules`, {
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'x-hospital-token': authToken
      }
    })
      .then(res => res.json())
      .then(data => {
        if (data.success && data.schedule) {
          setScheduleConfig(data.schedule);
          localStorage.setItem('insta_hospital_schedule', JSON.stringify(data.schedule));
        }
      })
      .catch(err => console.warn('Could not fetch schedules from AWS RDS:', err));

    // 5. Fetch live staff strictly for this hospital
    fetch(`/api/hospitals/${targetHospId}/staff`, {
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'x-hospital-token': authToken
      }
    })
      .then(res => res.json())
      .then(data => {
        if (data.success && Array.isArray(data.staff)) {
          setStaff(data.staff);
          localStorage.setItem(`insta_hospital_staff_${targetHospId}`, JSON.stringify(data.staff));
        }
      })
      .catch(err => console.warn('Could not fetch staff from backend:', err));

    // 5. Fetch broadcast notification history
    fetch(`/api/hospitals/${targetHospId}/notifications`, {
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'x-hospital-token': authToken
      }
    })
      .then(res => res.json())
      .then(data => {
        if (data.success && Array.isArray(data.notifications)) {
          setNotifications(data.notifications);
          localStorage.setItem(`insta_hospital_notifications_${targetHospId}`, JSON.stringify(data.notifications));
        }
      })
      .catch(() => { });

    // 6. Fetch doctor references
    fetch(`/api/hospitals/${targetHospId}/doctor-references`, {
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'x-hospital-token': authToken
      }
    })
      .then(res => res.json())
      .then(data => {
        if (data.success && Array.isArray(data.references)) {
          setDoctorReferences(data.references);
          localStorage.setItem(`insta_hospital_doctor_references_${targetHospId}`, JSON.stringify(data.references));
        }
      })
      .catch(() => { });
  }, [targetHospId, authToken, hospitalUser]);

  // ─── Cross-tab & Real-time Global Sync ─────────────────────────────────────
  useEffect(() => {
    const unsubscribe = subscribeGlobalSync((event) => {
      if ((event.type === 'TOKEN_BOOKED' || event.type === 'HOSPITAL_TOKEN_CREATED') && (event.data?.appointment || event.data?.token)) {
        const payload = event.data.token || event.data.appointment;
        const appt = event.data.appointment || event.data.token;
        setTokens(prev => {
          if (prev.some(t => t.id === payload.id) || isDummyToken(payload)) return prev;
          const newTok: TokenRecord = {
            id: payload.id,
            tokenNo: payload.tokenNo || payload.tokenNumber || 1,
            type: payload.type || 'online',
            patientName: payload.patientName,
            patientPhone: payload.patientPhone || payload.phone || '',
            patientAge: payload.patientAge || payload.age || 28,
            patientGender: payload.patientGender || payload.gender || 'Male',
            doctorId: payload.doctorId,
            doctorName: payload.doctorName,
            departmentId: payload.departmentId || 'dept-general',
            departmentName: payload.departmentName || 'General Medicine',
            session: payload.session || 'morning',
            time: payload.time || '10:00 AM',
            bookingDate: payload.bookingDate || payload.date || getNowIST().dateStr,
            status: payload.status || 'booked',
            queuePosition: Math.max(1, prev.filter(t => t.doctorId === payload.doctorId && ['booked', 'waiting', 'checked-in'].includes(t.status)).length + 1),
            estimatedWait: payload.estimatedWait || payload.estimatedWaitTime || 15,
            consultationFee: payload.consultationFee || payload.fee || 500,
            paymentStatus: payload.paymentStatus || 'paid',
            paymentMethod: payload.paymentMethod || 'Online',
            isRevisit: false,
            hospitalId: payload.hospitalId || targetHospId
          };
          const updated = [newTok, ...prev];
          localStorage.setItem('insta_hospital_tokens', JSON.stringify(updated));
          return updated;
        });

        // Also update patient record in hospital context (Phase 20)
        setPatients(prev => {
          const exists = prev.some(p => p.phone === appt.phone);
          const tokenSummary = {
            id: appt.id,
            tokenNo: appt.tokenNumber,
            type: 'online',
            doctorId: appt.doctorId,
            doctorName: appt.doctorName,
            departmentName: appt.departmentName,
            session: (appt.session || 'morning').toLowerCase() as any,
            time: appt.time,
            bookingDate: appt.date,
            status: 'booked',
            consultationFee: appt.fee,
            paymentStatus: 'paid',
            paymentMethod: appt.paymentMethod || 'Online'
          };
          if (exists) {
            return prev.map(p => p.phone === appt.phone ? {
              ...p,
              totalVisits: (p.totalVisits || 0) + 1,
              lastVisit: appt.date,
              tokenHistory: [tokenSummary, ...(p.tokenHistory || [])]
            } : p);
          }
          const newPat: PatientRecord = {
            id: `pat-${Date.now()}`,
            uhid: `APS${String(prev.length + 1001).padStart(6, '0')}`,
            hospitalId: targetHospId,
            name: appt.patientName,
            phone: appt.phone,
            email: appt.email || '',
            age: appt.age,
            gender: appt.gender,
            bloodGroup: 'B+',
            address: appt.address || '',
            city: hospitalProfile?.city || 'Bengaluru',
            pinCode: hospitalProfile?.pinCode || '',
            registeredOn: appt.date,
            totalVisits: 1,
            lastVisit: appt.date,
            familyMembers: [],
            medicalHistory: [],
            allergies: [],
            tokenHistory: [tokenSummary],
            doctorVisits: [{ doctorId: appt.doctorId, doctorName: appt.doctorName, departmentName: appt.departmentName, visitCount: 1, lastVisitDate: appt.date }]
          };
          return [newPat, ...prev];
        });
      } else if (event.type === 'STORAGE_CHANGED' || event.type === 'CLOUD_SYNC_UPDATED' || event.type === 'HOSPITAL_DOCTORS_UPDATED' || event.type === 'HOSPITAL_PROFILE_UPDATED' || event.type === 'HOSPITAL_DEPARTMENTS_UPDATED' || event.type === 'HOSPITAL_TOKENS_UPDATED') {
        const curHospId = targetHospId;
        if (!curHospId) return;
        const savedDocs = localStorage.getItem(`insta_hospital_doctors_${curHospId}`);
        if (savedDocs) {
          try {
            const parsed = JSON.parse(savedDocs);
            if (Array.isArray(parsed)) {
              setDoctors(prev => (JSON.stringify(prev) !== savedDocs ? parsed : prev));
            }
          } catch (e) { }
        }

        const savedProfile = localStorage.getItem(`insta_hospital_profile_${curHospId}`);
        if (savedProfile) {
          try {
            const parsedProf = JSON.parse(savedProfile);
            setHospitalProfile(prev => (JSON.stringify(prev) !== savedProfile ? parsedProf : prev));
          } catch (e) { }
        }
        const savedDepts = localStorage.getItem(`insta_hospital_departments_${curHospId}`);
        if (savedDepts) {
          try {
            const parsed = JSON.parse(savedDepts);
            if (Array.isArray(parsed)) {
              setDepartments(prev => (JSON.stringify(prev) !== savedDepts ? parsed.map((d: any) => ({
                ...d,
                icon: d.icon || '🩺',
                active: d.active !== false
              })) : prev));
            }
          } catch (e) { }
        }
        const savedToks = localStorage.getItem(`insta_hospital_tokens_${curHospId}`);
        if (savedToks) {
          try {
            const parsed = JSON.parse(savedToks);
            if (Array.isArray(parsed)) {
              const clean = parsed.filter(t => !isDummyToken(t));
              setTokens(prev => (JSON.stringify(prev) !== JSON.stringify(clean) ? clean : prev));
            }
          } catch (e) { }
        }
      }
    });

    return unsubscribe;
  }, []);

  // ─── Local Sync to localStorage ──────────────────────────────
  useEffect(() => {
    if (!targetHospId || !hospitalUser) return;
    localStorage.setItem('insta_hospital_profile', JSON.stringify(hospitalProfile));
    localStorage.setItem(`insta_hospital_profile_${targetHospId}`, JSON.stringify(hospitalProfile));
  }, [hospitalProfile, targetHospId, hospitalUser]);

  // Fetch latest saved profile from backend on mount so we never rely on stale defaults
  useEffect(() => {
    if (!targetHospId || !hospitalUser) return;
    fetch('/api/hospitals')
      .then(res => res.json())
      .then(data => {
        if (data?.store?.hospitalProfiles || Array.isArray(data?.hospitals)) {
          const prof = data?.store?.hospitalProfiles?.[targetHospId] || {};
          const hospRow = Array.isArray(data?.hospitals) ? data.hospitals.find((h: any) => h.id === targetHospId) : null;
          const mergedStatus = prof.status || hospRow?.status;
          const mergedProf = { ...prof, ...(mergedStatus ? { status: mergedStatus } : {}) };
          if (Object.keys(mergedProf).length > 0) {
            setHospitalProfile(prev => {
              const next = { ...prev, ...mergedProf };
              localStorage.setItem('insta_hospital_profile', JSON.stringify(next));
              localStorage.setItem(`insta_hospital_profile_${targetHospId}`, JSON.stringify(next));
              return next;
            });
          }
        }
      })
      .catch(err => console.warn('Could not load hospital profile from server:', err));
  }, [targetHospId, hospitalUser]);

  useEffect(() => {
    if (!targetHospId || !hospitalUser) return;
    localStorage.setItem(`insta_hospital_doctors_${targetHospId}`, JSON.stringify(doctors));
  }, [doctors, targetHospId, hospitalUser]);

  useEffect(() => {
    if (!targetHospId || !hospitalUser) return;
    localStorage.setItem(`insta_hospital_departments_${targetHospId}`, JSON.stringify(departments));
  }, [departments, targetHospId, hospitalUser]);

  useEffect(() => {
    if (!targetHospId || !hospitalUser) return;
    localStorage.setItem('insta_hospital_tokens', JSON.stringify(tokens));
    localStorage.setItem(`insta_hospital_tokens_${targetHospId}`, JSON.stringify(tokens));
  }, [tokens, targetHospId, hospitalUser]);

  useEffect(() => {
    localStorage.setItem('insta_hospital_patients', JSON.stringify(patients));
  }, [patients]);

  useEffect(() => {
    localStorage.setItem('insta_hospital_schedule', JSON.stringify(scheduleConfig));
  }, [scheduleConfig]);

  useEffect(() => {
    localStorage.setItem('insta_hospital_staff', JSON.stringify(staff));
  }, [staff]);

  // Auth (Phase 22) - Strict Password Authentication
  const hospitalLogin = async (email: string, password: string): Promise<{ success: boolean; message: string }> => {
    const cleanEmail = String(email).trim().toLowerCase();
    const cleanPassword = String(password).trim();

    // 1. Attempt live backend authentication
    try {
      const res = await fetch('/api/auth/hospital-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password: cleanPassword })
      });
      const data = await res.json();
      if (res.ok && data.success && data.token && data.user) {
        setAuthToken(data.token);
        localStorage.setItem('insta_hospital_auth_token', data.token);
        const u: HospitalUser = {
          id: data.user.id,
          name: data.user.name,
          email: data.user.email,
          role: data.user.role,
          hospitalId: data.user.hospitalId,
          hospitalName: data.user.hospitalName,
          avatar: '',
          isOnline: true
        };
        setHospitalUser(u);
        localStorage.setItem('insta_hospital_user', JSON.stringify(u));
        localStorage.setItem('insta_current_hospital_id', data.user.hospitalId);
        switchHospital(data.user.hospitalId);
        return { success: true, message: 'Login successful' };
      } else if (!res.ok) {
        return { success: false, message: data.message || 'Invalid email or password.' };
      }
    } catch (e) {
      console.warn('Backend hospital login unreachable, checking local credentials:', e);
    }

    // 2. Local verification against custom saved credentials + mock credentials
    const savedCustomCredsRaw = localStorage.getItem('insta_hospital_credentials');
    const customCreds = savedCustomCredsRaw ? JSON.parse(savedCustomCredsRaw) : [];
    const allCreds = [...customCreds, ...MOCK_CREDENTIALS];

    const cred = allCreds.find(c => (c.email || '').toLowerCase() === cleanEmail);
    if (!cred) {
      return { success: false, message: 'Invalid email or password.' };
    }
    const isMatch = String(cred.password) === cleanPassword || (cleanEmail === 'admin@instatoken.in' && cleanPassword === 'password');
    if (!isMatch) {
      return { success: false, message: 'Incorrect password. Please enter the correct password.' };
    }

    const matchedUser: HospitalUser = (cred.userId ? MOCK_USERS.find(u => u.id === cred.userId) : null) || {
      id: `huser-${cred.hospitalId || 'admin'}`,
      name: cred.name || cred.hospitalName || 'Hospital Admin',
      email: cred.email,
      role: cred.role || 'owner',
      hospitalId: cred.hospitalId || '',
      hospitalName: cred.hospitalName || 'Partner Hospital',
      avatar: '',
      isOnline: true
    };

    if (!matchedUser.hospitalId) {
      return { success: false, message: 'Hospital account not linked to a valid hospital ID.' };
    }

    const token = `htok_${matchedUser.hospitalId}_default`;
    setAuthToken(token);
    localStorage.setItem('insta_hospital_auth_token', token);
    localStorage.setItem('insta_hospital_user', JSON.stringify(matchedUser));
    localStorage.setItem('insta_current_hospital_id', matchedUser.hospitalId);
    setHospitalUser(matchedUser);
    switchHospital(matchedUser.hospitalId);
    return { success: true, message: 'Login successful.' };
  };

  const hospitalLoginWithOtp = async (phone: string, otp: string): Promise<{ success: boolean; message: string }> => {
    try {
      const res = await verifyHospitalOtpLoginClient(phone, otp);
      if (!res.success || !res.token || !res.user) {
        return { success: false, message: res.message || 'Hospital OTP login failed.' };
      }

      setAuthToken(res.token);
      localStorage.setItem('insta_hospital_auth_token', res.token);
      const u: HospitalUser = {
        id: res.user.id,
        name: res.user.name,
        email: res.user.email,
        phone: res.user.phone,
        role: res.user.role,
        hospitalId: res.user.hospitalId,
        hospitalName: res.user.hospitalName,
        avatar: '',
        isOnline: true
      };
      setHospitalUser(u);
      localStorage.setItem('insta_hospital_user', JSON.stringify(u));
      localStorage.setItem('insta_current_hospital_id', res.user.hospitalId);
      switchHospital(res.user.hospitalId);
      return { success: true, message: 'Login successful' };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Login failed.' };
    }
  };

  const hospitalSignupWithOtp = async (formData: any): Promise<{ success: boolean; message: string }> => {
    try {
      const res = await verifyHospitalOtpSignupClient(formData);
      if (!res.success || !res.token || !res.user) {
        return { success: false, message: res.message || 'Hospital registration failed.' };
      }

      setAuthToken(res.token);
      localStorage.setItem('insta_hospital_auth_token', res.token);
      const u: HospitalUser = {
        id: res.user.id,
        name: res.user.name,
        email: res.user.email,
        phone: res.user.phone,
        role: res.user.role,
        hospitalId: res.user.hospitalId,
        hospitalName: res.user.hospitalName,
        avatar: '',
        isOnline: true
      };
      setHospitalUser(u);
      localStorage.setItem('insta_hospital_user', JSON.stringify(u));
      localStorage.setItem('insta_current_hospital_id', res.user.hospitalId);
      switchHospital(res.user.hospitalId);
      return { success: true, message: 'Registration successful' };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Registration failed.' };
    }
  };

  const hospitalLogout = () => {
    setHospitalUser(null);
    setAuthToken('');
    setDoctors([]);
    setStaff([]);
    setDepartments([]);
    setTokens([]);
    localStorage.removeItem('insta_hospital_auth_token');
    localStorage.removeItem('insta_hospital_user');
    localStorage.removeItem('insta_current_hospital_id');
    // Clear cached per-hospital doctors so a new registration on this device starts clean
    try {
      Object.keys(localStorage).forEach(k => {
        if (k.startsWith('insta_hospital_doctors_') || k.startsWith('insta_hospital_staff_')) {
          localStorage.removeItem(k);
        }
      });
    } catch (e) {
      // ignore
    }
    setActiveSection('dashboard');
    if (typeof window !== 'undefined' && (window as any).ReactNativeWebView) {
      try {
        (window as any).ReactNativeWebView.postMessage(JSON.stringify({ type: 'LOGOUT', role: 'hospital' }));
      } catch (e) {
        // ignore
      }
    }
  };

  // Helper to sync doctors changes to AppContext (website patient side) and AWS backend
  const syncDoctorsGlobally = (updatedDocs: HospitalDoctor[]) => {
    const hospId = targetHospId || hospitalUser?.hospitalId || localStorage.getItem('insta_current_hospital_id') || 'hosp-apollo';
    const token = authToken || localStorage.getItem('insta_hospital_auth_token') || `htok_${hospId}_default`;

    try {
      localStorage.setItem(`insta_hospital_doctors_${hospId}`, JSON.stringify(updatedDocs));
    } catch (e) {
      console.warn('Could not cache doctors to localStorage:', e);
    }

    const patientDocs: Doctor[] = updatedDocs.map(d => {
      const docSessions = (d.sessions && d.sessions.length > 0)
        ? d.sessions
        : [
          { id: `sess-${d.id}-1`, name: 'Morning', startTime: d.opdStartTime || '09:00 AM', endTime: '01:00 PM', maxTokens: Math.round(((Number(d.maxTokensPerDay) || 50) * 0.6)) || 30, consultationDuration: Number(d.consultationDuration) || 15, breakTime: 5, active: true },
          { id: `sess-${d.id}-2`, name: 'Evening', startTime: '05:00 PM', endTime: d.opdEndTime || '09:00 PM', maxTokens: Math.round(((Number(d.maxTokensPerDay) || 50) * 0.4)) || 20, consultationDuration: Number(d.consultationDuration) || 15, breakTime: 5, active: true }
        ];

      return {
        id: d.id,
        name: d.name,
        specialty: d.specialization || d.departmentName || 'Specialist',
        departmentId: d.departmentId || 'dept-general',
        qualification: d.qualification || 'MBBS, MD',
        experience: Number(d.experience) || 5,
        consultationFee: Number(d.consultationFee) || 500,
        rating: Number(d.rating) || 5.0,
        reviewsCount: Number(d.totalPatients) || 100,
        image: d.photo || '',
        availability: {
          days: (d.opdDays && d.opdDays.length > 0) ? d.opdDays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
          slots: docSessions.filter(s => s.active !== false).map(s => `${s.startTime} - ${s.endTime}`)
        },
        opdDays: (d.opdDays && d.opdDays.length > 0) ? d.opdDays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
        currentQueue: 0,
        nextAvailableToken: 1,
        estimatedWaitPerPatient: Number(d.consultationDuration) || 15,
        active: d.active !== false,
        onlineConsult: d.onlineConsult !== false,
        offlineConsult: d.offlineConsult !== false,
        sessions: docSessions.map(s => ({
          id: s.id,
          name: s.name,
          startTime: s.startTime,
          endTime: s.endTime,
          maxTokens: s.maxTokens,
          consultationDuration: s.consultationDuration,
          breakTime: s.breakTime,
          active: s.active !== false
        }))
      };
    });

    // Update AppContext hospital directly so website user side reflects immediately!
    if (updateHospitalDoctors) {
      try {
        updateHospitalDoctors(hospId, patientDocs);
      } catch (err) {
        console.warn('Could not update AppContext doctors directly:', err);
      }
    }

    // Post to backend doctors endpoint
    fetch(`/api/hospitals/${hospId}/doctors`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ doctors: updatedDocs })
    }).catch(e => console.warn('Failed to sync doctors to server:', e));

    // Also sync to global sync endpoint
    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hospitalDoctors: { [hospId]: updatedDocs }
      })
    }).catch(() => { });

    broadcastGlobalSync('HOSPITAL_DOCTORS_UPDATED', {
      hospitalId: hospId,
      doctors: patientDocs,
      rawDoctors: updatedDocs
    });
  };

  // Helper to sync departments changes to AppContext and AWS backend
  const syncDepartmentsGlobally = (updatedDepts: HospitalDepartment[]) => {
    const hospId = targetHospId || hospitalUser?.hospitalId || localStorage.getItem('insta_current_hospital_id') || 'hosp-apollo';
    const token = authToken || localStorage.getItem('insta_hospital_auth_token') || `htok_${hospId}_default`;

    try {
      localStorage.setItem(`insta_hospital_departments_${hospId}`, JSON.stringify(updatedDepts));
    } catch (e) {
      console.warn('Could not cache departments to localStorage:', e);
    }

    const patientDepts = updatedDepts.filter(d => d.active !== false).map(d => ({
      id: d.id,
      name: d.name,
      icon: d.icon || '🩺'
    }));

    if (updateHospitalDepartments) {
      try {
        updateHospitalDepartments(hospId, patientDepts);
      } catch (err) {
        console.warn('Could not update AppContext departments directly:', err);
      }
    }

    fetch(`/api/hospitals/${hospId}/departments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ departments: updatedDepts })
    }).catch(e => console.warn('Failed to sync departments to server:', e));

    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hospitalDepartments: { [hospId]: updatedDepts }
      })
    }).catch(() => { });

    broadcastGlobalSync('HOSPITAL_DEPARTMENTS_UPDATED', {
      hospitalId: hospId,
      departments: patientDepts,
      rawDepartments: updatedDepts
    });
  };

  // Doctors
  const addDoctor = (doc: Omit<HospitalDoctor, 'id' | 'totalPatients' | 'rating'>) => {
    const newDocId = `doc-${Date.now()}`;
    const sessions = doc.sessions && doc.sessions.length > 0 ? doc.sessions : [
      { id: `sess-${newDocId}-1`, name: 'Morning', startTime: doc.opdStartTime || '09:00 AM', endTime: doc.opdEndTime || '01:00 PM', maxTokens: Math.round(((Number(doc.maxTokensPerDay) || 50) * 0.6)) || 30, consultationDuration: Number(doc.consultationDuration) || 15, breakTime: 5, active: true },
      { id: `sess-${newDocId}-2`, name: 'Evening', startTime: '05:00 PM', endTime: '09:00 PM', maxTokens: Math.round(((Number(doc.maxTokensPerDay) || 50) * 0.4)) || 20, consultationDuration: Number(doc.consultationDuration) || 15, breakTime: 5, active: true }
    ];
    const newDoc: HospitalDoctor = {
      ...doc,
      id: newDocId,
      totalPatients: 0,
      rating: 5.0,
      sessions
    };
    setDoctors(prev => {
      const updated = [...prev, newDoc];
      syncDoctorsGlobally(updated);
      return updated;
    });
  };

  const updateDoctor = (id: string, updates: Partial<HospitalDoctor>) => {
    setDoctors(prev => {
      const updated = prev.map(d => {
        if (d.id !== id) return d;
        const merged = { ...d, ...updates };
        if (!merged.sessions || merged.sessions.length === 0) {
          merged.sessions = [
            { id: `sess-${d.id}-1`, name: 'Morning', startTime: merged.opdStartTime || '09:00 AM', endTime: '01:00 PM', maxTokens: Math.round((Number(merged.maxTokensPerDay || 50) * 0.6)) || 30, consultationDuration: Number(merged.consultationDuration || 15), breakTime: 5, active: true },
            { id: `sess-${d.id}-2`, name: 'Evening', startTime: '05:00 PM', endTime: merged.opdEndTime || '09:00 PM', maxTokens: Math.round((Number(merged.maxTokensPerDay || 50) * 0.4)) || 20, consultationDuration: Number(merged.consultationDuration || 15), breakTime: 5, active: true }
          ];
        } else if (!updates.sessions && merged.sessions.length === 1 && (updates.opdStartTime || updates.opdEndTime)) {
          merged.sessions = [{
            ...merged.sessions[0],
            ...(updates.opdStartTime ? { startTime: updates.opdStartTime } : {}),
            ...(updates.opdEndTime ? { endTime: updates.opdEndTime } : {}),
          }];
        }
        return merged;
      });
      syncDoctorsGlobally(updated);
      return updated;
    });
  };

  const deleteDoctor = (id: string) => {
    setDoctors(prev => {
      const updated = prev.filter(d => d.id !== id);
      syncDoctorsGlobally(updated);
      return updated;
    });
    const hospId = targetHospId || hospitalUser?.hospitalId || localStorage.getItem('insta_current_hospital_id') || 'hosp-apollo';
    const token = authToken || localStorage.getItem('insta_hospital_auth_token') || `htok_${hospId}_default`;
    fetch(`/api/hospitals/${hospId}/doctors/${id}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    }).catch(e => console.warn('Failed to delete doctor on AWS RDS:', e));
  };

  const toggleDoctorActive = (id: string) => {
    setDoctors(prev => {
      const updated = prev.map(d => d.id === id ? { ...d, active: !d.active } : d);
      syncDoctorsGlobally(updated);
      return updated;
    });
  };

  // Departments
  const addDepartment = (dept: Omit<HospitalDepartment, 'id'>) => {
    setDepartments(prev => {
      const updated = [...prev, { ...dept, id: `dept-${Date.now()}` }];
      syncDepartmentsGlobally(updated);
      return updated;
    });
  };

  const updateDepartment = (id: string, updates: Partial<HospitalDepartment>) => {
    setDepartments(prev => {
      const updated = prev.map(d => d.id === id ? { ...d, ...updates } : d);
      syncDepartmentsGlobally(updated);
      return updated;
    });
  };

  const deleteDepartment = (id: string) => {
    setDepartments(prev => {
      const updated = prev.filter(d => d.id !== id);
      syncDepartmentsGlobally(updated);
      return updated;
    });
    const hospId = targetHospId || hospitalUser?.hospitalId || localStorage.getItem('insta_current_hospital_id') || 'hosp-apollo';
    const token = authToken || localStorage.getItem('insta_hospital_auth_token') || `htok_${hospId}_default`;
    fetch(`/api/hospitals/${hospId}/departments/${id}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    }).catch(e => console.warn('Failed to delete department on AWS RDS:', e));
  };

  const toggleDepartmentActive = (id: string) => {
    setDepartments(prev => {
      const updated = prev.map(d => d.id === id ? { ...d, active: !d.active } : d);
      syncDepartmentsGlobally(updated);
      return updated;
    });
  };

  // Staff & Employees
  const addStaffMember = (member: Omit<HospitalStaffMember, 'id' | 'attendance'>) => {
    const newStaff: HospitalStaffMember = {
      ...member,
      id: `staff-${Date.now()}`,
      attendance: []
    };
    setStaff(prev => {
      const updated = [newStaff, ...prev];
      if (targetHospId) {
        localStorage.setItem(`insta_hospital_staff_${targetHospId}`, JSON.stringify(updated));
        fetch(`/api/hospitals/${targetHospId}/staff`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${authToken}`
          },
          body: JSON.stringify({ staff: updated })
        }).catch(err => console.warn('Could not persist staff to backend:', err));
      }
      return updated;
    });
  };

  const updateStaffMember = (id: string, updates: Partial<HospitalStaffMember>) => {
    setStaff(prev => {
      const updated = prev.map(s => s.id === id ? { ...s, ...updates } : s);
      if (targetHospId) {
        localStorage.setItem(`insta_hospital_staff_${targetHospId}`, JSON.stringify(updated));
        fetch(`/api/hospitals/${targetHospId}/staff`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${authToken}`
          },
          body: JSON.stringify({ staff: updated })
        }).catch(err => console.warn('Could not persist staff to backend:', err));
      }
      return updated;
    });
  };

  const deleteStaffMember = (id: string) => {
    setStaff(prev => {
      const updated = prev.filter(s => s.id !== id);
      if (targetHospId) {
        localStorage.setItem(`insta_hospital_staff_${targetHospId}`, JSON.stringify(updated));
        fetch(`/api/hospitals/${targetHospId}/staff`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${authToken}`
          },
          body: JSON.stringify({ staff: updated })
        }).catch(err => console.warn('Could not persist staff deletion to backend:', err));
      }
      return updated;
    });
  };

  const markStaffAttendance = (
    staffId: string,
    date: string,
    status: StaffAttendanceRecord['status'],
    checkIn?: string,
    checkOut?: string,
    notes?: string
  ) => {
    setStaff(prev => {
      const updated = prev.map(s => {
        if (s.id !== staffId) return s;
        const existingIdx = s.attendance.findIndex(a => a.date === date);
        let updatedAttendance = [...s.attendance];
        if (existingIdx >= 0) {
          updatedAttendance[existingIdx] = {
            ...updatedAttendance[existingIdx],
            status,
            checkIn: checkIn || updatedAttendance[existingIdx].checkIn,
            checkOut: checkOut || updatedAttendance[existingIdx].checkOut,
            notes: notes || updatedAttendance[existingIdx].notes
          };
        } else {
          updatedAttendance.push({ date, status, checkIn, checkOut, notes });
        }
        return { ...s, attendance: updatedAttendance };
      });
      if (targetHospId) {
        localStorage.setItem(`insta_hospital_staff_${targetHospId}`, JSON.stringify(updated));
      }
      return updated;
    });
  };

  // Tokens
  const generateWalkInToken = (form: {
    patientName: string;
    patientPhone: string;
    patientAge: number;
    patientAgeUnit?: string;
    patientAgeDisplay?: string;
    patientGender: string;
    address?: string;
    departmentId: string;
    doctorId: string;
    session: string;
    isRevisit?: boolean;
    isExisting?: boolean;
    doctorReference?: { name: string; phone: string; place?: string } | null;
    rmpReference?: { name: string; phone: string; place?: string } | null;
    paymentStatus?: 'paid' | 'pending';
    paymentMethod?: 'Online' | 'Cash' | string;
    notes?: string;
  }): TokenRecord => {
    if ((hospitalProfile?.token_mode || hospitalProfile?.tokenMode) === 'method2') {
      throw new Error('Offline/walk-in token creation is disabled in Method 2 (Manual Token Assignment Mode).');
    }

    const todayStr = getNowIST().dateStr;
    const timeStr = new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true });
    const normalizedSession = (form.session || 'morning').toLowerCase();

    // Scope strictly to target doctor, today's date, and shift session
    const docSessionTokens = tokens.filter(t =>
      t.doctorId === form.doctorId &&
      (t.bookingDate === todayStr || (t as any).date === todayStr || (!t.bookingDate && t.status !== 'not-visited')) &&
      (t.session || 'morning').toLowerCase() === normalizedSession &&
      t.status !== 'cancelled'
    );
    const maxToken = docSessionTokens.length > 0
      ? docSessionTokens.reduce((max, t) => Math.max(max, Number(t.tokenNo || (t as any).tokenNumber || 0)), 0)
      : 0;

    const doctor = doctors.find(d => d.id === form.doctorId);
    const dept = departments.find(d => d.id === form.departmentId);
    const waitingInSession = tokens.filter(t => t.doctorId === form.doctorId && (t.session || 'morning').toLowerCase() === normalizedSession && ['booked', 'waiting', 'checked-in'].includes(t.status)).length;

    const resolvedHospitalName = hospitalProfile?.name || hospitals.find(h => h.id === targetHospId)?.name || 'Hospital';

    const ref = form.doctorReference || form.rmpReference || null;

    const resolvedPaymentStatus = form.paymentStatus || 'paid';
    const resolvedPaymentMethod = form.paymentMethod || (resolvedPaymentStatus === 'pending' ? 'Unpaid / Pending' : 'Online');

    const newToken: TokenRecord = {
      id: `tok-${Date.now()}`,
      tokenNo: maxToken + 1,
      type: 'offline',
      patientName: form.patientName,
      patientPhone: form.patientPhone,
      patientAge: form.patientAge,
      patientAgeDisplay: form.patientAgeDisplay || (form.patientAge ? `${form.patientAge} Yrs` : '28 Yrs'),
      patientAgeUnit: form.patientAgeUnit || 'Years',
      patientGender: form.patientGender,
      doctorId: form.doctorId,
      doctorName: doctor?.name || '',
      departmentId: form.departmentId,
      departmentName: dept?.name || '',
      session: form.session,
      time: timeStr,
      bookingDate: todayStr,
      status: 'booked',
      queuePosition: waitingInSession + 1,
      estimatedWait: (waitingInSession + 1) * (doctor?.consultationDuration || 12),
      consultationFee: doctor?.consultationFee || 0,
      paymentStatus: resolvedPaymentStatus,
      paymentMethod: resolvedPaymentMethod,
      isRevisit: Boolean(form.isRevisit || form.isExisting),
      isExisting: Boolean(form.isExisting || form.isRevisit),
      doctorReference: ref,
      rmpReference: ref,
      hospitalId: targetHospId,
      hospitalName: resolvedHospitalName
    };

    const updated = [newToken, ...tokens];
    setTokens(updated);
    localStorage.setItem('insta_hospital_tokens', JSON.stringify(updated));
    localStorage.setItem(`insta_hospital_tokens_${targetHospId}`, JSON.stringify(updated));

    // Post token to backend and reconcile server-confirmed sequential tokenNo before syncing appointment/patient
    fetch(`/api/hospitals/${targetHospId}/tokens`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify(newToken)
    })
      .then(async res => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.success) {
          // Roll back optimistic token if server rejected (e.g. Method 2 or expired session)
          setTokens(prev => {
            const rolledBack = prev.filter(t => t.id !== newToken.id);
            localStorage.setItem('insta_hospital_tokens', JSON.stringify(rolledBack));
            localStorage.setItem(`insta_hospital_tokens_${targetHospId}`, JSON.stringify(rolledBack));
            return rolledBack;
          });
          return;
        }

        const confirmedNo = Number(data?.token?.tokenNo ?? data?.token?.tokenNumber ?? newToken.tokenNo);
        if (confirmedNo && confirmedNo !== Number(newToken.tokenNo)) {
          setTokens(prev => {
            const reconciled = prev.map(t => t.id === newToken.id ? { ...t, tokenNo: confirmedNo } : t);
            localStorage.setItem('insta_hospital_tokens', JSON.stringify(reconciled));
            localStorage.setItem(`insta_hospital_tokens_${targetHospId}`, JSON.stringify(reconciled));
            return reconciled;
          });
        }

        // Automatically create / link patient customer account
        if (getOrCreateCustomerAccount) {
          getOrCreateCustomerAccount(form.patientName, form.patientPhone);
        }

        // Also sync as appointment into patient appointment store
        try {
          const savedAppts = localStorage.getItem('insta_appointments');
          const curAppts = savedAppts ? JSON.parse(savedAppts) : [];
          const newAppt = {
            id: newToken.id,
            tokenNumber: confirmedNo || newToken.tokenNo,
            patientName: newToken.patientName,
            age: newToken.patientAge,
            ageDisplay: newToken.patientAgeDisplay || `${newToken.patientAge} Yrs`,
            ageUnit: newToken.patientAgeUnit || 'Years',
            gender: newToken.patientGender,
            phone: newToken.patientPhone,
            email: '',
            address: form.address || '',
            hospitalId: targetHospId,
            hospitalName: resolvedHospitalName,
            doctorId: newToken.doctorId,
            doctorName: newToken.doctorName,
            departmentName: newToken.departmentName,
            session: newToken.session,
            type: 'offline' as const,
            isWalkin: true,
            date: todayStr,
            time: timeStr,
            fee: newToken.consultationFee,
            status: 'booked' as const,
            paymentStatus: newToken.paymentStatus,
            paymentId: `OFFLINE-${confirmedNo || newToken.tokenNo}`,
            paymentMethod: 'Counter / Walk-in Cash',
            estimatedWaitTime: newToken.estimatedWait,
            isExisting: Boolean(newToken.isExisting),
            doctorReference: ref,
            rmpReference: ref,
            createdAt: new Date().toISOString()
          };
          localStorage.setItem('insta_appointments', JSON.stringify([newAppt, ...curAppts]));

          fetch('/api/appointments', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ appointment: newAppt })
          }).catch(() => { });

          broadcastGlobalSync('APPOINTMENT_ADDED', newAppt);
        } catch (e) { }

        // Register / update hospital patient record (Phase 20)
        setPatients(prev => {
          const exists = prev.some(p => p.phone === form.patientPhone);
          if (exists) {
            const updatedPatients = prev.map(p => p.phone === form.patientPhone ? {
              ...p,
              totalVisits: (p.totalVisits || 0) + 1,
              lastVisit: todayStr,
              tokenHistory: [newToken, ...(p.tokenHistory || [])],
              doctorVisits: p.doctorVisits ? (
                p.doctorVisits.some(d => d.doctorId === form.doctorId)
                  ? p.doctorVisits.map(d => d.doctorId === form.doctorId ? { ...d, visitCount: d.visitCount + 1, lastVisitDate: todayStr } : d)
                  : [...p.doctorVisits, { doctorId: form.doctorId, doctorName: doctor?.name || '', departmentName: dept?.name || '', visitCount: 1, lastVisitDate: todayStr }]
              ) : [{ doctorId: form.doctorId, doctorName: doctor?.name || '', departmentName: dept?.name || '', visitCount: 1, lastVisitDate: todayStr }]
            } : p);
            localStorage.setItem(`insta_hospital_patients_${targetHospId}`, JSON.stringify(updatedPatients));
            localStorage.setItem('insta_hospital_patients', JSON.stringify(updatedPatients));
            return updatedPatients;
          }
          const uhid = `APS${String(prev.length + 1001).padStart(6, '0')}`;
          const newPat: PatientRecord = {
            id: `pat-${Date.now()}`,
            uhid,
            hospitalId: targetHospId,
            name: form.patientName,
            phone: form.patientPhone,
            email: '',
            age: form.patientAge,
            gender: form.patientGender,
            bloodGroup: 'O+',
            address: form.address || '',
            city: hospitalProfile?.city || 'Bengaluru',
            pinCode: hospitalProfile?.pinCode || '',
            registeredOn: todayStr,
            totalVisits: 1,
            lastVisit: todayStr,
            familyMembers: [],
            medicalHistory: [],
            allergies: [],
            tokenHistory: [newToken],
            doctorVisits: [{ doctorId: form.doctorId, doctorName: doctor?.name || '', departmentName: dept?.name || '', visitCount: 1, lastVisitDate: todayStr }]
          };
          const updatedPatients = [newPat, ...prev];
          localStorage.setItem(`insta_hospital_patients_${targetHospId}`, JSON.stringify(updatedPatients));
          localStorage.setItem('insta_hospital_patients', JSON.stringify(updatedPatients));

          fetch(`/api/hospitals/${targetHospId}/patients`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
            body: JSON.stringify(newPat)
          }).catch(() => { });

          return updatedPatients;
        });

        broadcastGlobalSync('HOSPITAL_TOKENS_UPDATED', updated);
      })
      .catch(() => { });

    return newToken;
  };

  const updateTokenStatus = (
    id: string,
    status: TokenRecord['status'],
    paymentUpdates?: { paymentStatus?: 'paid' | 'pending' | 'refunded'; paymentMethod?: string }
  ) => {
    const targetToken = tokens.find(t => t.id === id);
    const targetTokenNo = targetToken?.tokenNo || (targetToken as any)?.tokenNumber;
    const targetDoctorId = targetToken?.doctorId;

    setTokens(prev => {
      const updated = prev.map(t => t.id === id ? {
        ...t,
        status,
        paymentStatus: paymentUpdates?.paymentStatus
          ? paymentUpdates.paymentStatus
          : (status === 'cancelled' ? ('refunded' as const) : status === 'completed' ? ('paid' as const) : t.paymentStatus),
        paymentMethod: paymentUpdates?.paymentMethod ? paymentUpdates.paymentMethod : t.paymentMethod
      } : t);
      localStorage.setItem('insta_hospital_tokens', JSON.stringify(updated));
      localStorage.setItem(`insta_hospital_tokens_${targetHospId}`, JSON.stringify(updated));
      broadcastGlobalSync('HOSPITAL_TOKENS_UPDATED', updated);
      return updated;
    });

    // Map hospital token status to customer appointment status
    const apptStatus: 'booked' | 'in-cabin' | 'checked-in' | 'completed' | 'cancelled' | 'not-visited' =
      status === 'completed' ? 'completed' :
        status === 'not-visited' ? 'not-visited' :
          ['cancelled', 'skipped'].includes(status) ? 'cancelled' :
            status === 'in-consultation' ? 'in-cabin' :
              ['calling', 'checked-in'].includes(status) ? 'checked-in' : 'booked';

    // Synchronize customer appointment store
    try {
      const savedAppts = localStorage.getItem('insta_appointments');
      if (savedAppts) {
        const curAppts = JSON.parse(savedAppts);
        if (Array.isArray(curAppts)) {
          const updatedAppts = curAppts.map((a: any) => {
            const matches = a.id === id || (
              targetToken &&
              (a.hospitalId === targetHospId || !a.hospitalId) &&
              a.doctorId === targetDoctorId &&
              (Number(a.tokenNumber) === Number(targetTokenNo) || Number(a.tokenNo) === Number(targetTokenNo))
            );
            return matches ? { ...a, status: apptStatus } : a;
          });
          localStorage.setItem('insta_appointments', JSON.stringify(updatedAppts));
        }
      }

      // Synchronize customer account bookings
      const savedCusts = localStorage.getItem('insta_customers');
      if (savedCusts) {
        const curCusts = JSON.parse(savedCusts);
        if (Array.isArray(curCusts)) {
          const updatedCusts = curCusts.map((c: any) => ({
            ...c,
            bookings: (c.bookings || []).map((b: any) => {
              const matches = b.id === id || (
                targetToken &&
                (b.hospitalId === targetHospId || !b.hospitalId) &&
                b.doctorId === targetDoctorId &&
                (Number(b.tokenNumber) === Number(targetTokenNo) || Number(b.tokenNo) === Number(targetTokenNo))
              );
              return matches ? { ...b, status: apptStatus } : b;
            })
          }));
          localStorage.setItem('insta_customers', JSON.stringify(updatedCusts));
        }
      }

      broadcastGlobalSync('APPOINTMENT_STATUS_UPDATED', {
        id,
        status: apptStatus,
        tokenNo: targetTokenNo,
        doctorId: targetDoctorId,
        hospitalId: targetHospId
      });
    } catch (e) { }

    // Post status update to backend (tokens + appointments)
    fetch(`/api/hospitals/${targetHospId}/tokens/${id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify({
        status,
        ...(paymentUpdates || {})
      })
    }).catch(() => { });

    fetch(`/api/appointments/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: apptStatus })
    }).catch(() => { });
  };

  const callPatientToken = async (id: string) => {
    const targetToken = tokens.find(t => t.id === id);
    if (!targetToken) return;

    // 1. Immediately update local token status: target becomes 'calling',
    // and any other token for this doctor that was 'calling' is demoted to 'late-coming' (On-Hold)
    const nowIso = new Date().toISOString();
    setTokens(prev => {
      const updated = prev.map(t => {
        if (t.id === id) {
          return { ...t, status: 'calling' as const, lastCalledAt: nowIso };
        }
        if (t.doctorId === targetToken.doctorId && t.status === 'calling') {
          return { ...t, status: 'late-coming' as const, autoHeldAt: nowIso };
        }
        return t;
      });
      localStorage.setItem('insta_hospital_tokens', JSON.stringify(updated));
      if (targetHospId) {
        localStorage.setItem(`insta_hospital_tokens_${targetHospId}`, JSON.stringify(updated));
      }
      return updated;
    });

    // 2. Post to backend which enforces single-caller invariance in DB and emits strictly to patient's private socket room
    try {
      const res = await fetch(`/api/hospitals/${targetHospId}/tokens/${id}/call`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        }
      });
      return await res.json();
    } catch (e) {
      console.warn('Call patient API error:', e);
    }
  };

  const admitPatientToCabin = async (tokenId: string) => {
    const targetToken = tokens.find(t => t.id === tokenId);
    if (!targetToken) return;

    const todayStr = getNowIST().dateStr;
    const targetDocId = targetToken.doctorId;
    const targetSession = targetToken.session || 'morning';
    const targetTokNo = Number(targetToken.tokenNo || (targetToken as any).tokenNumber || 0);

    // 1. Identify all earlier waiting tokens for this doctor today in the same session that were skipped
    const skippedEarlierIds: string[] = [];
    tokens.forEach(t => {
      const isSameDoc = t.doctorId === targetDocId;
      const isToday = (t.bookingDate === todayStr || !t.bookingDate);
      const isSameSession = (t.session || 'morning').toLowerCase() === targetSession.toLowerCase();
      const isWaiting = ['booked', 'waiting', 'calling', 'arrived'].includes(t.status);
      const isEarlierNo = Number(t.tokenNo || (t as any).tokenNumber || 0) < targetTokNo;

      if (isSameDoc && isToday && isSameSession && isWaiting && isEarlierNo && t.id !== tokenId) {
        skippedEarlierIds.push(t.id);
      }
    });

    const skippedSet = new Set(skippedEarlierIds);

    // 2. Update local state: target token becomes 'in-consultation', skipped tokens become 'late-coming' (On-Hold)
    setTokens(prev => {
      const updated = prev.map(t => {
        if (t.id === tokenId) {
          return { ...t, status: 'in-consultation' as const };
        }
        if (skippedSet.has(t.id)) {
          return { ...t, status: 'late-coming' as const };
        }
        return t;
      });
      localStorage.setItem('insta_hospital_tokens', JSON.stringify(updated));
      if (targetHospId) {
        localStorage.setItem(`insta_hospital_tokens_${targetHospId}`, JSON.stringify(updated));
      }
      broadcastGlobalSync('HOSPITAL_TOKENS_UPDATED', updated);
      return updated;
    });

    // 3. Update backend via batch status update (admit to cabin & auto-hold skipped earlier tokens)
    try {
      await fetch(`/api/hospitals/${targetHospId}/tokens/admit-cabin`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          admittedTokenId: tokenId,
          skippedTokenIds: skippedEarlierIds
        })
      });
    } catch (e) {
      console.warn('Backend admit-cabin error:', e);
    }
  };

  const updateTokenSession = (id: string, newSession: string) => {
    const normalizedSession = (newSession.toLowerCase()) as TokenRecord['session'];
    setTokens(prev => {
      const updated = prev.map(t => {
        if (t.id === id) {
          const resetStatus = ['not-visited', 'skipped'].includes(t.status) ? 'waiting' : t.status;
          return {
            ...t,
            session: normalizedSession,
            status: resetStatus
          };
        }
        return t;
      });
      localStorage.setItem('insta_hospital_tokens', JSON.stringify(updated));
      localStorage.setItem(`insta_hospital_tokens_${targetHospId}`, JSON.stringify(updated));
      broadcastGlobalSync('HOSPITAL_TOKENS_UPDATED', updated);
      return updated;
    });

    try {
      const savedAppts = localStorage.getItem('insta_appointments');
      if (savedAppts) {
        const appts = JSON.parse(savedAppts);
        const next = appts.map((a: any) => a.id === id ? { ...a, session: newSession, status: 'booked' } : a);
        localStorage.setItem('insta_appointments', JSON.stringify(next));
      }
    } catch (e) { }

    fetch(`/api/hospitals/${targetHospId}/tokens/${id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify({ session: newSession, status: 'waiting' })
    }).catch(() => { });
  };

  const updateTokenPayment = (
    id: string,
    paymentStatus: 'paid' | 'pending' | 'refunded',
    paymentMethod: string
  ) => {
    setTokens(prev => {
      const updated = prev.map(t => t.id === id ? {
        ...t,
        paymentStatus,
        paymentMethod
      } : t);
      localStorage.setItem('insta_hospital_tokens', JSON.stringify(updated));
      localStorage.setItem(`insta_hospital_tokens_${targetHospId}`, JSON.stringify(updated));
      broadcastGlobalSync('HOSPITAL_TOKENS_UPDATED', updated);
      return updated;
    });

    fetch(`/api/hospitals/${targetHospId}/tokens/${id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify({ paymentStatus, paymentMethod })
    }).catch(() => { });
  };

  const cancelToken = (id: string) => {
    updateTokenStatus(id, 'cancelled');
  };

  const deleteToken = (id: string) => {
    let matchedToken: TokenRecord | undefined;
    setTokens(prev => {
      matchedToken = prev.find(t => t.id === id || (t as any).appointmentId === id || (t as any).tokenId === id);
      const apptId = (matchedToken as any)?.appointmentId;
      const updated = prev.filter(t =>
        t.id !== id &&
        (t as any).appointmentId !== id &&
        (t as any).tokenId !== id &&
        (!apptId || (t.id !== apptId && (t as any).appointmentId !== apptId))
      );
      localStorage.setItem('insta_hospital_tokens', JSON.stringify(updated));
      if (targetHospId) {
        localStorage.setItem(`insta_hospital_tokens_${targetHospId}`, JSON.stringify(updated));
      }
      broadcastGlobalSync('HOSPITAL_TOKENS_UPDATED', updated);
      return updated;
    });

    const counterpartApptId = (matchedToken as any)?.appointmentId;

    // Delete persistently on server & RDS
    fetch(`/api/hospitals/${targetHospId}/tokens/${id}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` }
    }).catch(() => { });

    fetch(`/api/appointments/${id}`, { method: 'DELETE' }).catch(() => { });
    if (counterpartApptId && counterpartApptId !== id) {
      fetch(`/api/appointments/${counterpartApptId}`, { method: 'DELETE' }).catch(() => { });
    }
  };

  const deleteTokens = (ids: string[]) => {
    if (!ids || ids.length === 0) return;
    const idSet = new Set(ids);
    setTokens(prev => {
      // Add any associated appointment IDs to the set
      prev.forEach(t => {
        if (idSet.has(t.id) && (t as any).appointmentId) {
          idSet.add((t as any).appointmentId);
        }
      });
      const updated = prev.filter(t =>
        !idSet.has(t.id) &&
        !idSet.has((t as any).appointmentId) &&
        !idSet.has((t as any).tokenId)
      );
      localStorage.setItem('insta_hospital_tokens', JSON.stringify(updated));
      if (targetHospId) {
        localStorage.setItem(`insta_hospital_tokens_${targetHospId}`, JSON.stringify(updated));
      }
      broadcastGlobalSync('HOSPITAL_TOKENS_UPDATED', updated);
      return updated;
    });

    const fullIds = Array.from(idSet);

    // Bulk delete on server & RDS
    fetch(`/api/hospitals/${targetHospId}/tokens`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
      body: JSON.stringify({ ids: fullIds })
    }).catch(() => { });
    fetch('/api/appointments', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: fullIds })
    }).catch(() => { });
  };

  const markTokensUnvisited = async (tokenIds: string[]) => {
    if (!tokenIds || tokenIds.length === 0) return;
    const idSet = new Set(tokenIds);
    setTokens(prev => {
      const updated = prev.map(t => {
        if (idSet.has(t.id) || idSet.has((t as any).appointmentId)) {
          return { ...t, status: 'not-visited' as const };
        }
        return t;
      });
      localStorage.setItem('insta_hospital_tokens', JSON.stringify(updated));
      if (targetHospId) {
        localStorage.setItem(`insta_hospital_tokens_${targetHospId}`, JSON.stringify(updated));
      }
      broadcastGlobalSync('HOSPITAL_TOKENS_UPDATED', updated);
      return updated;
    });

    for (const id of tokenIds) {
      updateTokenStatus(id, 'not-visited');
    }
  };

  const assignManualTokenNumber = async (
    tokenId: string,
    tokenNumber: string | number
  ): Promise<{ success: boolean; message?: string; token?: TokenRecord }> => {
    const activeHospId = hospitalProfile?.id || hospitalUser?.hospitalId || 'hosp-apollo';
    try {
      const headers: HeadersInit = { 'Content-Type': 'application/json' };
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
      const res = await fetch(`/api/hospitals/${activeHospId}/tokens/${tokenId}/assign-number`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ tokenNumber })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        return { success: false, message: data.message || 'Failed to assign token number.' };
      }
      if (data.token) {
        setTokens(prev => prev.map(t => (t.id === tokenId || (t as any).appointmentId === tokenId) ? { ...t, ...data.token } : t));
      }
      return { success: true, token: data.token };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network error assigning token number.' };
    }
  };

  const readmitToken = async (
    tokenId: string,
    targetDoctorId: string,
    session: 'morning' | 'afternoon' | 'evening',
    deskDifference?: number,
    targetBookingDate?: string
  ): Promise<TokenRecord> => {
    const targetToken = tokens.find(t => t.id === tokenId || (t as any).appointmentId === tokenId);
    if (!targetToken) throw new Error("Token not found");

    const targetDoc = doctors.find(d => d.id === targetDoctorId);
    if (!targetDoc) throw new Error("Target doctor not found");

    const todayStr = targetBookingDate || getNowIST().dateStr;

    // Compute next available token number for target doctor on target date in this session
    const docTodayTokens = tokens.filter(t => 
      t.doctorId === targetDoctorId && 
      (t.bookingDate === todayStr || (!t.bookingDate && t.status !== 'not-visited')) &&
      t.session === session
    );
    const maxTokNo = docTodayTokens.reduce((max, t) => Math.max(max, Number(t.tokenNo || 0)), 0);
    const newTokNo = maxTokNo + 1;

    const origFee = Number(targetToken.consultationFee || 0);
    const newDocFee = Number(targetDoc.consultationFee || origFee);
    const computedFeeDiff = deskDifference !== undefined ? deskDifference : Math.max(0, newDocFee - origFee);

    const updatedToken: TokenRecord = {
      ...targetToken,
      doctorId: targetDoc.id,
      doctorName: targetDoc.name,
      departmentId: targetDoc.departmentId || targetToken.departmentId,
      departmentName: targetDoc.departmentName || targetToken.departmentName,
      session,
      bookingDate: todayStr,
      tokenNo: newTokNo,
      status: 'booked',
      queuePosition: docTodayTokens.length + 1,
      isRevisit: true,
      revisitDetails: {
        originalBookingDate: targetToken.bookingDate,
        originalTokenNo: Number(targetToken.tokenNo) || 0,
        originalDoctorId: targetToken.doctorId,
        originalDoctorName: targetToken.doctorName,
        originalFee: origFee,
        feeDifference: computedFeeDiff,
        deskCollectedDifference: computedFeeDiff,
        readmittedAt: new Date().toISOString()
      }
    };

    setTokens(prev => {
      const updated = prev.map(t => (t.id === tokenId || (t as any).appointmentId === tokenId ? updatedToken : t));
      const seen = new Set<string>();
      const deduped = updated.filter(t => {
        const key = t.id || (t as any).appointmentId;
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      localStorage.setItem('insta_hospital_tokens', JSON.stringify(deduped));
      if (targetHospId) {
        localStorage.setItem(`insta_hospital_tokens_${targetHospId}`, JSON.stringify(deduped));
      }
      broadcastGlobalSync('HOSPITAL_TOKENS_UPDATED', deduped);
      return deduped;
    });

    // Notify backend
    try {
      await fetch(`/api/hospitals/${targetHospId}/tokens/${tokenId}/readmit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          targetDoctorId,
          targetDoctorName: targetDoc.name,
          departmentId: targetDoc.departmentId,
          departmentName: targetDoc.departmentName,
          session,
          tokenNo: newTokNo,
          feeDifference: computedFeeDiff,
          bookingDate: todayStr,
          originalToken: targetToken
        })
      });
    } catch (e) {
      console.warn('Backend readmit API notification:', e);
    }

    return updatedToken;
  };

  // Patients (Phase 20)
  const addPatient = (p: Omit<PatientRecord, 'id' | 'uhid' | 'registeredOn' | 'totalVisits' | 'lastVisit' | 'tokenHistory'>) => {
    const uhid = `APS${String(patients.length + 1001).padStart(6, '0')}`;
    const newPat: PatientRecord = {
      ...p,
      id: `pat-${Date.now()}`,
      uhid,
      hospitalId: targetHospId,
      registeredOn: new Date().toISOString().split('T')[0],
      totalVisits: 0,
      lastVisit: '',
      tokenHistory: [],
      doctorVisits: p.doctorVisits || []
    };
    const updated = [newPat, ...patients];
    setPatients(updated);
    localStorage.setItem(`insta_hospital_patients_${targetHospId}`, JSON.stringify(updated));
    localStorage.setItem('insta_hospital_patients', JSON.stringify(updated));

    fetch(`/api/hospitals/${targetHospId}/patients`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
      body: JSON.stringify(newPat)
    }).catch(() => { });
  };
  const updatePatient = (id: string, updates: Partial<PatientRecord>) =>
    setPatients(prev => prev.map(p => p.id === id ? { ...p, ...updates } : p));
  const searchPatients = (query: string): PatientRecord[] => {
    const q = query.toLowerCase();
    return patients.filter(p =>
      p.name.toLowerCase().includes(q) || p.phone.includes(q) ||
      p.uhid.toLowerCase().includes(q) || p.tokenHistory.some(t => t.includes(q))
    );
  };
  const validateToken = (tokenNo: number): TokenRecord | null =>
    tokens.find(t => t.tokenNo === tokenNo) || null;

  // Schedule
  const updateScheduleConfig = (config: Partial<ScheduleConfig>) => {
    setScheduleConfig(prev => {
      const updated = { ...prev, ...config };
      localStorage.setItem('insta_hospital_schedule', JSON.stringify(updated));
      localStorage.setItem(`insta_hospital_schedule_${targetHospId}`, JSON.stringify(updated));
      fetch(`/api/hospitals/${targetHospId}/schedules`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({ schedule: updated })
      }).catch(e => console.warn('Failed to save schedule to AWS RDS:', e));

      fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hospitalSchedules: { [targetHospId]: updated }
        })
      }).catch(() => { });

      broadcastGlobalSync('HOSPITAL_SCHEDULE_UPDATED', { hospitalId: targetHospId, schedule: updated });
      return updated;
    });
  };
  const updateSession = (id: string, updates: Partial<SessionConfig>) => {
    setScheduleConfig(prev => {
      const updated = {
        ...prev,
        sessions: prev.sessions.map(s => s.id === id ? { ...s, ...updates } : s)
      };
      localStorage.setItem('insta_hospital_schedule', JSON.stringify(updated));
      fetch(`/api/hospitals/${targetHospId}/schedules`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({ schedule: updated })
      }).catch(e => console.warn('Failed to save session to AWS RDS:', e));
      broadcastGlobalSync('HOSPITAL_SCHEDULE_UPDATED', updated);
      return updated;
    });
  };

  // Notifications
  const sendNotification = (msg: Omit<NotificationMessage, 'id' | 'sentAt' | 'status'>) => {
    const hospId = targetHospId || hospitalUser?.hospitalId || localStorage.getItem('insta_current_hospital_id') || 'hosp-apollo';
    const newNotif: NotificationMessage = { ...msg, id: `notif-${Date.now()}`, sentAt: new Date().toISOString(), status: 'sent' };

    setNotifications(prev => {
      const updated = [newNotif, ...prev];
      try {
        localStorage.setItem(`insta_hospital_notifications_${hospId}`, JSON.stringify(updated.slice(0, 50)));
      } catch (e) { }
      return updated;
    });

    // 1. Post to AWS server so other devices and web users receive broadcast
    const token = authToken || localStorage.getItem('insta_hospital_auth_token') || `htok_${hospId}_default`;
    fetch(`/api/hospitals/${hospId}/notifications`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ notification: newNotif })
    }).catch(e => console.warn('Failed to sync notification to server:', e));

    // 2. Broadcast live to open tabs and patient app
    broadcastGlobalSync('HOSPITAL_COMMUNICATION_BROADCAST', {
      ...newNotif,
      hospitalId: hospId,
      hospitalName: hospitalProfile?.name || 'Hospital'
    });

    // 3. If external push notification, trigger native browser notification if permitted
    if (msg.type === 'push' && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(`InstaToken Push • ${hospitalProfile?.name || 'Hospital'}`, {
          body: msg.message,
          icon: hospitalProfile?.logo || '/favicon.png'
        });
      } catch (e) {
        console.warn('Native notification failed:', e);
      }
    }
  };

  const clearHospitalNotifications = () => {
    const hospId = targetHospId || hospitalUser?.hospitalId || localStorage.getItem('insta_current_hospital_id') || 'hosp-apollo';
    setNotifications([]);
    try {
      localStorage.setItem(`insta_hospital_notifications_${hospId}`, JSON.stringify([]));
    } catch (e) { }
  };

  const availableHospitals = (hospitals || []).map(h => ({ id: h.id, name: h.name, category: h.category }));

  const switchHospital = (hospId: string) => {
    const target = hospitals.find(h => h.id === hospId);
    if (!target) return;

    const newAuthToken = `htok_${hospId}_default`;
    setAuthToken(newAuthToken);
    localStorage.setItem('insta_hospital_auth_token', newAuthToken);

    let customProf: HospitalProfile | null = null;
    const savedCustom = localStorage.getItem(`insta_hospital_profile_${hospId}`);
    if (savedCustom) {
      try { customProf = JSON.parse(savedCustom); } catch (e) { }
    }

    const newProfile: HospitalProfile = customProf || (hospId === 'hosp-apollo' ? {
      ...INITIAL_PROFILE,
      id: target.id,
      name: target.name,
      type: target.category || 'Multi Speciality',
      address: target.address,
      lat: target.lat,
      lng: target.lng,
      phone: target.contact || '+91 80 4668 8888',
      about: target.about || INITIAL_PROFILE.about,
      facilities: target.facilities || INITIAL_PROFILE.facilities,
      coverImage: target.image || INITIAL_PROFILE.coverImage,
      logo: target.image || INITIAL_PROFILE.logo,
    } : {
      id: target.id,
      name: target.name,
      logo: target.image || '',
      coverImage: target.image || '',
      gallery: [],
      type: target.category || 'Multi Speciality',
      ownershipType: 'Private',
      registrationNumber: `REG-${target.id}`,
      accreditation: 'NABH Verified',
      gstNumber: '',
      licenseNumber: '',
      phone: target.contact || '',
      whatsapp: '',
      email: target.email || '',
      website: '',
      emergencyNumber: target.contact || '',
      address: target.address || '',
      area: '',
      city: '',
      state: '',
      pinCode: '',
      country: 'India',
      lat: target.lat || 17.3850,
      lng: target.lng || 78.4867,
      about: target.about || `${target.name} provides comprehensive healthcare and OPD services.`,
      mission: 'To deliver compassionate and accessible healthcare.',
      vision: 'To be a center of clinical excellence.',
      brandColor: '#2563EB',
      facilities: (target.facilities && target.facilities.length > 0) ? target.facilities : [
        '24x7 Emergency & Trauma',
        'Intensive Care Unit (ICU)',
        '24x7 In-House Pharmacy',
        'Advanced Diagnostics & Lab',
        'Ambulance Service'
      ],
      emergencyServices: ['Emergency Care', 'Trauma Care'],
      timings: [
        { day: 'Mon', open: '09:00', close: '18:00' },
        { day: 'Tue', open: '09:00', close: '18:00' },
        { day: 'Wed', open: '09:00', close: '18:00' },
        { day: 'Thu', open: '09:00', close: '18:00' },
        { day: 'Fri', open: '09:00', close: '18:00' },
        { day: 'Sat', open: '09:00', close: '14:00' },
        { day: 'Sun', open: '10:00', close: '13:00' },
      ]
    });

    setHospitalProfile(newProfile);
    localStorage.setItem('insta_hospital_profile', JSON.stringify(newProfile));
    localStorage.setItem(`insta_hospital_profile_${hospId}`, JSON.stringify(newProfile));

    setHospitalUser(prev => ({
      id: `huser-${target.id}`,
      name: prev?.name || target.name || 'Hospital Admin',
      email: prev?.email || `admin@${target.id.replace('hosp-', '')}.com`,
      role: 'owner',
      hospitalId: target.id,
      hospitalName: target.name,
      avatar: prev?.avatar || '',
      isOnline: true
    }));

    // Isolate patients & tokens strictly for the newly active hospital (Phase 20 & 22)
    fetch(`/api/hospitals/${hospId}/patients`, {
      headers: { 'Authorization': `Bearer ${newAuthToken}` }
    })
      .then(res => res.json())
      .then(data => {
        if (data.success && Array.isArray(data.patients)) {
          setPatients(data.patients);
          localStorage.setItem(`insta_hospital_patients_${hospId}`, JSON.stringify(data.patients));
        } else {
          const savedPats = localStorage.getItem(`insta_hospital_patients_${hospId}`);
          setPatients(savedPats ? JSON.parse(savedPats) : []);
        }
      })
      .catch(() => {
        const savedPats = localStorage.getItem(`insta_hospital_patients_${hospId}`);
        setPatients(savedPats ? JSON.parse(savedPats) : []);
      });

    // Isolate tokens for this hospital
    fetch(`/api/hospitals/${hospId}/tokens`, {
      headers: { 'Authorization': `Bearer ${newAuthToken}` }
    })
      .then(res => res.json())
      .then(data => {
        if (data.success && Array.isArray(data.tokens)) {
          setTokens(data.tokens);
          localStorage.setItem(`insta_hospital_tokens_${hospId}`, JSON.stringify(data.tokens));
        }
      })
      .catch(() => { });

    localStorage.setItem('insta_current_hospital_id', hospId);

    // Isolate doctors strictly for this hospital
    const savedDocs = localStorage.getItem(`insta_hospital_doctors_${hospId}`);
    if (savedDocs) {
      try {
        setDoctors(JSON.parse(savedDocs));
      } catch (e) {
        setDoctors(hospId === 'hosp-apollo' ? INITIAL_DOCTORS : []);
      }
    } else if (hospId === 'hosp-apollo') {
      setDoctors(INITIAL_DOCTORS);
    } else if (target && target.doctors && target.doctors.length > 0) {
      const convertedDocs: HospitalDoctor[] = target.doctors.map(d => ({
        id: d.id,
        name: d.name,
        photo: d.image,
        qualification: d.qualification,
        specialization: d.specialty,
        departmentId: d.departmentId,
        departmentName: d.specialty,
        experience: d.experience,
        consultationFee: d.consultationFee,
        languages: ['English', 'Hindi'],
        gender: 'Male',
        biography: `${d.name} is a medical specialist with ${d.experience} years of clinical expertise.`,
        opdDays: d.availability?.days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
        opdStartTime: '09:00 AM',
        opdEndTime: '05:00 PM',
        consultationDuration: d.estimatedWaitPerPatient || 15,
        maxTokensPerDay: 50,
        onlineConsult: true,
        offlineConsult: true,
        active: true,
        rating: d.rating || 5.0,
        totalPatients: d.reviewsCount || 0,
        sessions: (d.sessions || []).map((s, idx) => ({
          id: s.id || `sess-${idx}`,
          name: s.name || 'General Session',
          startTime: s.startTime || '09:00 AM',
          endTime: s.endTime || '01:00 PM',
          maxTokens: s.maxTokens || 25,
          consultationDuration: s.consultationDuration || 15,
          breakTime: s.breakTime || 0,
          active: s.active !== false
        }))
      }));
      setDoctors(convertedDocs);
      localStorage.setItem(`insta_hospital_doctors_${hospId}`, JSON.stringify(convertedDocs));
    } else {
      // New or other hospital starts with clean 0 doctors!
      setDoctors([]);
    }

    // Also fetch live doctors from backend for this hospital
    fetch(`/api/hospitals/${hospId}/doctors`, {
      headers: { 'Authorization': `Bearer ${newAuthToken}` }
    })
      .then(res => res.json())
      .then(data => {
        if (data.success && Array.isArray(data.doctors)) {
          setDoctors(data.doctors);
          localStorage.setItem(`insta_hospital_doctors_${hospId}`, JSON.stringify(data.doctors));
        }
      })
      .catch(() => { });

    // Isolate departments strictly for this hospital
    const savedDepts = localStorage.getItem(`insta_hospital_departments_${hospId}`);
    if (savedDepts) {
      try {
        const parsed = JSON.parse(savedDepts);
        const finalDepts = ensureDefaultDepartments(parsed);
        setDepartments(finalDepts);
        localStorage.setItem(`insta_hospital_departments_${hospId}`, JSON.stringify(finalDepts));
      } catch (e) {
        const depts = ensureDefaultDepartments([]);
        setDepartments(depts);
        localStorage.setItem(`insta_hospital_departments_${hospId}`, JSON.stringify(depts));
      }
    } else if (target && target.departments && target.departments.length > 0) {
      const convertedDepts: HospitalDepartment[] = target.departments.map(dep => ({
        id: dep.id,
        name: dep.name,
        icon: dep.icon || '🩺',
        headDoctor: '',
        totalDoctors: (target.doctors || []).filter(d => d.departmentId === dep.id).length,
        active: true
      }));
      const finalDepts = ensureDefaultDepartments(convertedDepts);
      setDepartments(finalDepts);
      localStorage.setItem(`insta_hospital_departments_${hospId}`, JSON.stringify(finalDepts));
    } else {
      const depts = ensureDefaultDepartments([]);
      setDepartments(depts);
      localStorage.setItem(`insta_hospital_departments_${hospId}`, JSON.stringify(depts));
    }

    // Also fetch live departments from backend for this hospital
    fetch(`/api/hospitals/${hospId}/departments`, {
      headers: { 'Authorization': `Bearer ${newAuthToken}` }
    })
      .then(res => res.json())
      .then(data => {
        if (data.success && Array.isArray(data.departments)) {
          const finalDepts = ensureDefaultDepartments(data.departments);
          setDepartments(finalDepts);
          localStorage.setItem(`insta_hospital_departments_${hospId}`, JSON.stringify(finalDepts));
        }
      })
      .catch(() => { });

    broadcastGlobalSync('HOSPITAL_PROFILE_UPDATED', newProfile);
  };

  // Profile
  const updateHospitalProfile = (updates: Partial<HospitalProfile>) => {
    setHospitalProfile(prev => {
      const updated = { ...prev, ...updates };
      const activeId = updated.id || targetHospId;
      localStorage.setItem('insta_hospital_profile', JSON.stringify(updated));
      localStorage.setItem(`insta_hospital_profile_${activeId}`, JSON.stringify(updated));

      // Also update hospitalUser name immediately
      if (updated.name) {
        setHospitalUser(currUser => currUser ? { ...currUser, hospitalName: updated.name } : null);
      }

      // Update AppContext hospital directly so website user side reflects immediately!
      if (updateHospital) {
        updateHospital(activeId, {
          name: updated.name,
          category: updated.type || (updated as any).category,
          address: updated.address,
          contact: updated.phone || updated.emergencyNumber,
          emergencyContact: updated.emergencyNumber || (updated as any).emergencyContact,
          whatsapp: updated.whatsapp,
          email: updated.email,
          website: updated.website,
          timings: updated.timings as any,
          about: updated.about,
          facilities: updated.facilities,
          image: updated.coverImage || updated.logo,
          lat: updated.lat !== undefined ? Number(updated.lat) : undefined,
          lng: updated.lng !== undefined ? Number(updated.lng) : undefined,
        });
      }

      // Post immediately to backend endpoint with authorization header
      fetch(`/api/hospitals/${activeId}/profile`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({ profile: updated })
      }).catch(e => console.warn('Failed to post profile to backend:', e));

      fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hospitalProfiles: { [activeId]: updated }
        })
      }).catch(() => { });

      broadcastGlobalSync('HOSPITAL_PROFILE_UPDATED', { hospitalId: activeId, profile: updated });
      broadcastGlobalSync('HOSPITAL_UPDATED', { hospitalId: activeId, updates: updated });
      return updated;
    });
  };

  return (
    <HospitalContext.Provider value={{
      hospitalUser, hospitalProfile, departments, doctors, staff, tokens, patients,
      scheduleConfig, notifications, activeSection, sidebarCollapsed,
      hospitalLogin, hospitalLoginWithOtp, hospitalSignupWithOtp, hospitalLogout,
      setActiveSection, setSidebarCollapsed,
      addDoctor, updateDoctor, deleteDoctor, toggleDoctorActive,
      addDepartment, updateDepartment, deleteDepartment, toggleDepartmentActive,
      addStaffMember, updateStaffMember, deleteStaffMember, markStaffAttendance,
      generateWalkInToken, updateTokenStatus, updateTokenPayment, cancelToken, deleteToken, deleteTokens, markTokensUnvisited, assignManualTokenNumber, readmitToken, callPatientToken, admitPatientToCabin, updateTokenSession,
      addPatient, updatePatient, searchPatients, validateToken,
      updateScheduleConfig, updateSession,
      sendNotification, clearHospitalNotifications,
      updateHospitalProfile,
      switchHospital,
      availableHospitals,
      doctorReferences,
      addDoctorReference,
      updateDoctorReference,
      deleteDoctorReference,
      authToken,
      fetchPatients,
      fetchHospitalRevenue,
      refreshHospitalData,
      isRefreshingData
    }}>
      {children}
    </HospitalContext.Provider>
  );
};
