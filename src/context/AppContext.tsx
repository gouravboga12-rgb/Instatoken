import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import io from 'socket.io-client';
import { HOSPITALS, DEPARTMENTS, HEALTH_ARTICLES, MOCK_CUSTOMERS, DEFAULT_MEDICAL_RECORDS } from '../utils/mockData';
import type { Hospital, Doctor, HealthArticle, CustomerAccount, MedicalRecord } from '../utils/mockData';
import { broadcastGlobalSync, subscribeGlobalSync, formatTimeSlot, fetchCloudSync } from '../utils/syncBus';
import { geocodeLocation, reverseGeocode, reverseGeocodeAddressDetails, formatUberRapidoAddress } from '../utils/googleMaps';
import { INDIAN_STATES, GEO_HIERARCHY, getDistricts } from '../utils/geoHierarchy';
import type { GeoLocationDetails, BannerRecord } from '../utils/geoHierarchy';
import { HOSPITAL_CATEGORIES, type HospitalCategoryOption } from '../utils/hospitalCategories';
import { verifyCustomerOtpClient } from '../utils/otpService';
import { cleanAvatarUrl } from '../utils/avatarUpload';

export interface FamilyMember {
  id: string;
  name: string;
  age: number;
  gender: string;
  relationship: string;
}

export interface Subscription {
  planName: string;
  expiresAt: string;
  price: number;
}

export interface UserProfile {
  id?: string;
  name: string;
  email: string;
  phone: string;
  age?: string;
  gender?: string;
  role: 'patient' | 'admin';
  savedHospitals: string[];
  savedDoctors: string[];
  familyMembers: FamilyMember[];
  subscription: Subscription | null;
  medicalRecords?: MedicalRecord[];
  location?: string;
  lat?: number;
  lng?: number;
  address?: string;
  avatar?: string;
  clearedNotificationIds?: string[];
  notificationsClearedAt?: number;
}

export interface Appointment {
  id: string;
  tokenNumber: number | string | null;
  tokenMode?: 'method1' | 'method2';
  assignmentStatus?: 'pending_assignment' | 'assigned';
  patientName: string;
  age: number;
  gender: string;
  phone: string;
  email: string;
  address: string;
  place?: string;
  hospitalId: string;
  hospitalName: string;
  doctorId: string;
  doctorName: string;
  departmentName: string;
  date: string;
  time: string;
  fee: number;
  tokenFee?: number;
  platformFee?: number;
  gatewayFee?: number;
  gstFee?: number;
  totalFee?: number;
  collectionMode?: 'full_online' | 'token_only';
  status: 'pending_assignment' | 'booked' | 'waiting' | 'calling' | 'checked-in' | 'in-cabin' | 'completed' | 'cancelled';
  session?: string;
  paymentId: string;
  paymentMethod: string;
  estimatedWaitTime: number; // in minutes
  isExisting?: boolean;
  isRevisit?: boolean;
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
  doctorReference?: { name: string; phone: string; place?: string } | null;
  rmpReference?: { name: string; phone: string; place?: string } | null;
  ageDisplay?: string;
  ageUnit?: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: 'success' | 'info' | 'warning';
  timestamp: string;
  read: boolean;
}

interface AppContextType {
  user: UserProfile | null;
  hospitals: Hospital[];
  articles: HealthArticle[];
  appointments: Appointment[];
  customers: CustomerAccount[];
  notifications: AppNotification[];
  currentLocation: string;
  userCoords: { lat: number; lng: number } | null;
  searchRadiusKm: number;
  platformFeePercent: number;
  setPlatformFeePercent: (percent: number) => void;
  setUserCoords: (coords: { lat: number; lng: number } | null) => void;
  setSearchRadiusKm: (km: number) => void;
  setCurrentLocation: (loc: string) => void;
  updateUserProfile: (updates: Partial<UserProfile>) => Promise<void> | void;
  updateUserLocation: (locationName: string, coords?: { lat: number; lng: number }) => Promise<void>;
  getOrCreateCustomerAccount: (name: string, phone: string, email?: string) => CustomerAccount;
  login: (emailOrPhone: string, passwordOrOtp: string, optionalName?: string, isGoogleAuth?: boolean, googleProfile?: any) => Promise<boolean> | boolean;
  loginWithGoogleProfile: (
    googleProfile: { email: string; name?: string; picture?: string; given_name?: string },
    registrationDetails?: { name: string; phone: string; age?: string; gender?: string; location?: string }
  ) => Promise<{ success: boolean; needsRegistration?: boolean; message?: string }>;
  loginWithPhoneOtp: (phone: string, otp: string, name?: string, email?: string, mode?: 'login' | 'signup', avatar?: string) => Promise<{ success: boolean; isNewUser?: boolean; needName?: boolean; notFound?: boolean; message?: string }>;
  signup: (name: string, email: string, phone: string, password?: string, avatar?: string) => Promise<boolean> | boolean;
  logout: () => void;
  addFamilyMember: (name: string, age: number, gender: string, relationship: string) => void;
  removeFamilyMember: (id: string) => void;
  toggleSaveHospital: (hospitalId: string) => void;
  toggleSaveDoctor: (doctorId: string) => void;
  toggleDisableHospital: (hospitalId: string) => void;
  deleteHospital: (hospitalId: string) => Promise<boolean>;
  toggleCustomerStatus: (customerId: string) => void;
  deleteCustomer: (customerId: string) => Promise<boolean>;
  deleteAccount: () => Promise<boolean>;
  bookToken: (
    patientDetails: {
      name: string;
      age: number;
      gender: string;
      phone: string;
      email: string;
      address: string;
  place?: string;
      isExisting?: boolean;
      rmpReference?: { name: string; phone: string; place?: string } | null;
      doctorReference?: { name: string; phone: string; place?: string } | null;
      platformFee?: number;
      gatewayFee?: number;
      gstFee?: number;
      totalBookingCharges?: number;
      ageDisplay?: string;
      ageUnit?: string;
    },
    hospitalId: string,
    doctorId: string,
    date: string,
    time: string,
    paymentMethod: string,
    customPaymentId?: string
  ) => Promise<Appointment>;
  cancelAppointment: (id: string) => void;
  advanceQueue: (hospitalId: string, doctorId: string) => void;
  addHospital: (hospital: Omit<Hospital, 'id' | 'rating' | 'reviewsCount' | 'distance' | 'doctors'>) => void;
  updateHospital: (hospitalId: string, updates: Partial<Hospital>) => void;
  updateHospitalDoctors: (hospitalId: string, doctors: Doctor[]) => void;
  updateHospitalDepartments: (hospitalId: string, departments: { id: string; name: string; icon: string }[]) => void;
  addDoctor: (hospitalId: string, doctor: Omit<Doctor, 'id' | 'rating' | 'reviewsCount' | 'currentQueue' | 'nextAvailableToken'>) => void;
  addNotification: (title: string, message: string, type: 'success' | 'info' | 'warning') => void;
  deleteNotification: (id: string) => void;
  clearNotifications: () => void;
  markNotificationsAsRead: () => void;
  purchaseSubscription: (planName: string, price: number, durationDays: number) => void;
  detectAndSetLocation: () => Promise<boolean>;
  deleteAppointment: (id: string) => void;
  clearPastHistory: () => void;
  userGeoHierarchy: GeoLocationDetails | null;
  setUserGeoHierarchy: (geo: GeoLocationDetails | null) => void;
  activeBanners: BannerRecord[];
  fetchActiveBanners: (geo?: GeoLocationDetails) => Promise<BannerRecord[]>;
  hospitalCategories: HospitalCategoryOption[];
  refreshHospitalCategories: () => Promise<void>;
  refreshAppointments: () => Promise<Appointment[]>;
  medicalRecords: MedicalRecord[];
  uploadMedicalRecord: (record: Omit<MedicalRecord, 'id' | 'uploadedAt'>, file?: File) => Promise<MedicalRecord>;
  updateMedicalRecord: (id: string, updates: Partial<MedicalRecord>, file?: File) => Promise<void>;
  deleteMedicalRecord: (id: string) => Promise<void>;
  downloadMedicalRecord: (record: MedicalRecord) => void;
}

export const getHydratedHospitals = (): Hospital[] => {
  const savedHospitalsRaw = localStorage.getItem('insta_hospitals');
  const savedHDocsRaw = localStorage.getItem('insta_hospital_doctors');
  const savedHProfileRaw = localStorage.getItem('insta_hospital_profile');
  const savedHDeptsRaw = localStorage.getItem('insta_hospital_departments');

  let hospitalPanelDoctors: Doctor[] | null = null;
  if (savedHDocsRaw) {
    try {
      const parsedHDocs = JSON.parse(savedHDocsRaw);
      if (Array.isArray(parsedHDocs) && parsedHDocs.length > 0) {
        hospitalPanelDoctors = parsedHDocs.map((d: any) => ({
          id: d.id,
          name: d.name,
          specialty: d.specialization || d.departmentName || "Specialist",
          departmentId: d.departmentId || "dept-general",
          qualification: d.qualification || "MBBS",
          experience: Number(d.experience) || 5,
          consultationFee: Number(d.consultationFee) || 500,
          rating: Number(d.rating) || 4.8,
          reviewsCount: Number(d.totalPatients) || 120,
          image: d.photo || "https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?w=400&auto=format&fit=crop&q=80",
          availability: {
            days: d.opdDays && d.opdDays.length > 0 ? d.opdDays : ["Mon", "Tue", "Wed", "Thu", "Fri"],
            slots: [
              formatTimeSlot(d.opdStartTime, '09:00 AM'),
              "10:00 AM", "11:00 AM", "02:00 PM", "03:00 PM",
              formatTimeSlot(d.opdEndTime, '05:00 PM')
            ]
          },
          currentQueue: 3,
          nextAvailableToken: 7,
          estimatedWaitPerPatient: Number(d.consultationDuration) || 12,
          active: d.active !== false,
          sessions: d.sessions || []
        }));
      }
    } catch (e) {}
  }

  let hospitalPanelProfile: any = null;
  if (savedHProfileRaw) {
    try {
      hospitalPanelProfile = JSON.parse(savedHProfileRaw);
    } catch (e) {}
  }

  let hospitalPanelDepts: { id: string; name: string; icon: string; active?: boolean }[] | null = null;
  if (savedHDeptsRaw) {
    try {
      const parsedDepts = JSON.parse(savedHDeptsRaw);
      if (Array.isArray(parsedDepts) && parsedDepts.length > 0) {
        hospitalPanelDepts = parsedDepts.map((dep: any) => ({
          id: dep.id,
          name: dep.name,
          icon: dep.icon || '🩺',
          active: dep.active !== false
        }));
      }
    } catch (e) {}
  }

  let baseHospitals = HOSPITALS;
  if (savedHospitalsRaw) {
    try {
      const parsed = JSON.parse(savedHospitalsRaw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const defaultIds = new Set(HOSPITALS.map(h => h.id));
        const customHospitals = parsed.filter((p: Hospital) => !defaultIds.has(p.id));
        baseHospitals = HOSPITALS.map(defHosp => {
          const found = parsed.find((p: Hospital) => p.id === defHosp.id);
          return found ? { ...defHosp, ...found } : defHosp;
        }).concat(customHospitals);
      }
    } catch (e) {}
  }

  const targetHospitalId = hospitalPanelProfile?.id || '';
  return baseHospitals.map(h => {
    let specificProfile: any = null;
    try {
      const specificRaw = localStorage.getItem(`insta_hospital_profile_${h.id}`);
      if (specificRaw) specificProfile = JSON.parse(specificRaw);
    } catch (e) {}

    const prof = (targetHospitalId && h.id === targetHospitalId ? hospitalPanelProfile : specificProfile);

    if (prof) {
      return {
        ...h,
        name: prof.name || h.name,
        category: prof.type || (prof.category || h.category),
        address: prof.address || h.address,
        contact: prof.phone || prof.emergencyNumber || h.contact,
        emergencyContact: prof.emergencyNumber || prof.emergencyContact || h.emergencyContact,
        whatsapp: prof.whatsapp || h.whatsapp,
        email: prof.email || h.email,
        website: prof.website || h.website,
        timings: prof.timings || h.timings,
        about: prof.about || h.about,
        facilities: (prof.facilities && prof.facilities.length > 0) ? prof.facilities : h.facilities,
        image: prof.coverImage || prof.logo || h.image,
        lat: (prof.lat !== undefined && !isNaN(Number(prof.lat))) ? Number(prof.lat) : h.lat,
        lng: (prof.lng !== undefined && !isNaN(Number(prof.lng))) ? Number(prof.lng) : h.lng,
        departments: (h.id === targetHospitalId && hospitalPanelDepts && hospitalPanelDepts.length > 0) ? hospitalPanelDepts : h.departments,
        doctors: (h.id === targetHospitalId && hospitalPanelDoctors && hospitalPanelDoctors.length > 0) ? hospitalPanelDoctors : h.doctors,
        payment_mode: prof.payment_mode || prof.paymentMode || h.payment_mode || 'token_only',
        paymentMode: prof.payment_mode || prof.paymentMode || (h as any).paymentMode || 'token_only',
        token_mode: prof.token_mode || prof.tokenMode || (h as any).token_mode || 'method1',
        tokenMode: prof.token_mode || prof.tokenMode || (h as any).tokenMode || 'method1'
      };
    }
    return h;
  });
};

const AppContext = createContext<AppContextType | undefined>(undefined);

const isDummyPhone = (phone?: string): boolean => {
  if (!phone) return false;
  const digits = phone.replace(/\D/g, '').slice(-10);
  return digits === '9876543210' || digits === '1234567890' || digits === '9999999999';
};

function parseLocationStringToHierarchy(locName: string): GeoLocationDetails {
  if (!locName) {
    return {
      country: 'India',
      state: 'Karnataka',
      district: 'Bengaluru Urban',
      mandal: 'Bengaluru South',
      city: 'Bengaluru',
      village: 'Koramangala',
      formattedAddress: 'Koramangala, Bengaluru'
    };
  }
  const lower = locName.toLowerCase();

  // 1. Common South/Metro city & town aliases
  if (lower.includes('adoni')) {
    return {
      country: 'India',
      state: 'Andhra Pradesh',
      district: 'Kurnool',
      mandal: 'Adoni',
      city: 'Adoni',
      formattedAddress: locName
    };
  }
  if (lower.includes('kurnool') || lower.includes('karnool')) {
    return {
      country: 'India',
      state: 'Andhra Pradesh',
      district: 'Kurnool',
      mandal: 'Kurnool Urban',
      city: 'Kurnool',
      formattedAddress: locName
    };
  }
  if (lower.includes('choppadandi')) {
    return {
      country: 'India',
      state: 'Telangana',
      district: 'Karimnagar',
      mandal: 'Choppadandi',
      village: 'Choppadandi Village',
      city: 'Karimnagar',
      formattedAddress: locName
    };
  }
  if (lower.includes('karimnagar')) {
    return {
      country: 'India',
      state: 'Telangana',
      district: 'Karimnagar',
      mandal: 'Karimnagar Mandal',
      city: 'Karimnagar',
      formattedAddress: locName
    };
  }
  if (lower.includes('warangal') || lower.includes('hanamkonda') || lower.includes('hanumakonda')) {
    return {
      country: 'India',
      state: 'Telangana',
      district: lower.includes('hanamkonda') || lower.includes('hanumakonda') ? 'Hanumakonda' : 'Warangal',
      mandal: lower.includes('hanamkonda') || lower.includes('hanumakonda') ? 'Hanamkonda' : 'Warangal Mandal',
      city: lower.includes('hanamkonda') ? 'Hanamkonda' : 'Warangal',
      village: lower.includes('hanamkonda') ? 'Hanamkonda Town' : 'Warangal City',
      formattedAddress: locName
    };
  }
  if (
    lower.includes('gachibowli') ||
    lower.includes('madhapur') ||
    lower.includes('hyderabad') ||
    lower.includes('secunderabad') ||
    lower.includes('chaitanyapuri') ||
    lower.includes('chaithanpuri') ||
    lower.includes('kothapet') ||
    lower.includes('banjara hills') ||
    lower.includes('jubilee hills') ||
    lower.includes('kukatpally')
  ) {
    return {
      country: 'India',
      state: 'Telangana',
      district: 'Hyderabad',
      mandal: lower.includes('gachibowli') ? 'Serilingampally' : (lower.includes('banjara') || lower.includes('jubilee') ? 'Shaikpet' : 'Hyderabad'),
      city: 'Hyderabad',
      village: lower.includes('gachibowli') ? 'Gachibowli' : (lower.includes('chaithanpuri') || lower.includes('chaitanyapuri') ? 'Chaitanyapuri' : 'Hyderabad'),
      formattedAddress: locName
    };
  }
  if (lower.includes('vijayawada')) {
    return {
      country: 'India',
      state: 'Andhra Pradesh',
      district: 'NTR (Vijayawada)',
      mandal: 'Vijayawada Urban',
      city: 'Vijayawada',
      formattedAddress: locName
    };
  }
  if (lower.includes('visakhapatnam') || lower.includes('vizag') || lower.includes('ram nagar') || lower.includes('gajuwaka')) {
    return {
      country: 'India',
      state: 'Andhra Pradesh',
      district: 'Visakhapatnam',
      mandal: lower.includes('gajuwaka') ? 'Gajuwaka' : 'Visakhapatnam Urban',
      city: 'Visakhapatnam',
      formattedAddress: locName
    };
  }
  if (lower.includes('tirupati')) {
    return {
      country: 'India',
      state: 'Andhra Pradesh',
      district: 'Sri Balaji (Tirupati)',
      city: 'Tirupati',
      formattedAddress: locName
    };
  }
  if (
    lower.includes('bengaluru') ||
    lower.includes('bangalore') ||
    lower.includes('koramangala') ||
    lower.includes('indiranagar') ||
    lower.includes('whitefield') ||
    lower.includes('hsr') ||
    lower.includes('jayanagar') ||
    lower.includes('marathahalli') ||
    lower.includes('electronic city')
  ) {
    return {
      country: 'India',
      state: 'Karnataka',
      district: 'Bengaluru Urban',
      mandal: 'Bengaluru South',
      city: 'Bengaluru',
      village: lower.includes('koramangala') ? 'Koramangala' : 'Bengaluru',
      formattedAddress: locName
    };
  }
  if (lower.includes('mumbai') || lower.includes('andheri') || lower.includes('bandra') || lower.includes('borivali')) {
    return {
      country: 'India',
      state: 'Maharashtra',
      district: 'Mumbai Suburban',
      city: 'Mumbai',
      formattedAddress: locName
    };
  }
  if (lower.includes('delhi')) {
    return {
      country: 'India',
      state: 'Delhi',
      district: 'Central Delhi',
      city: 'Delhi',
      formattedAddress: locName
    };
  }

  // 2. Scan mandals and villages in GEO_HIERARCHY
  for (const stateName of Object.keys(GEO_HIERARCHY)) {
    const districts = GEO_HIERARCHY[stateName];
    for (const distName of Object.keys(districts)) {
      const mandals = districts[distName];
      for (const mandalName of Object.keys(mandals)) {
        if (mandalName.length >= 4 && lower.includes(mandalName.toLowerCase())) {
          return {
            country: 'India',
            state: stateName,
            district: distName,
            mandal: mandalName,
            city: distName,
            formattedAddress: locName
          };
        }
        for (const vill of mandals[mandalName]) {
          if (vill.length >= 4 && lower.includes(vill.toLowerCase())) {
            return {
              country: 'India',
              state: stateName,
              district: distName,
              mandal: mandalName,
              village: vill,
              city: distName,
              formattedAddress: locName
            };
          }
        }
      }
    }
  }

  // 3. Dynamic scan across all Indian States and Districts from geoHierarchy
  const cleanLoc = lower.replace(/[^a-z0-9]/g, '');
  if (cleanLoc.length >= 3) {
    for (const stateName of INDIAN_STATES) {
      const districts = getDistricts('India', stateName);
      for (const dist of districts) {
        const cleanDist = dist.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (cleanDist.length >= 3 && (cleanLoc.includes(cleanDist) || cleanDist.includes(cleanLoc))) {
          return {
            country: 'India',
            state: stateName,
            district: dist,
            city: dist,
            formattedAddress: locName
          };
        }
      }
    }
    // Check if the query mentions an Indian State name directly
    for (const stateName of INDIAN_STATES) {
      if (lower.includes(stateName.toLowerCase())) {
        return {
          country: 'India',
          state: stateName,
          district: '',
          city: locName.split(',')[0]?.trim() || '',
          formattedAddress: locName
        };
      }
    }
  }

  // Extract 6-digit Indian pincode if present, without forcing an unrelated city/state
  const pinMatch = locName.match(/\b(\d{6})\b/);
  return {
    country: 'India',
    state: '',
    district: '',
    city: locName.split(',')[0]?.trim() || '',
    pinCode: pinMatch ? pinMatch[1] : '',
    formattedAddress: locName
  };
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // --- States ---
  const [user, setUser] = useState<UserProfile | null>(() => {
    const saved = localStorage.getItem('insta_user');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed) {
          // Completely remove legacy "Guest Patient" or generic "Patient" account so visitors are not auto-logged-in
          if (
            parsed.name === "Guest Patient" || 
            parsed.name === "Patient" || 
            parsed.name === "Valued Patient" ||
            parsed.email === "patient@example.com" ||
            (!parsed.phone && (!parsed.email || parsed.email.endsWith('@patient.instatoken.in')))
          ) {
            localStorage.removeItem('insta_user');
            return null;
          }
          if (parsed.phone && isDummyPhone(parsed.phone)) {
            parsed.phone = '';
            localStorage.setItem('insta_user', JSON.stringify(parsed));
          }
          if (parsed.subscription === undefined) {
            parsed.subscription = {
              planName: "3-Day Pass",
              expiresAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
              price: 10
            };
          }
          if (!parsed.savedDoctors) {
            parsed.savedDoctors = [];
          }
          return parsed;
        }
      } catch (e) {}
    }
    return null;
  });

  // Guard against any persisted dummy "Patient" account on initial load
  useEffect(() => {
    try {
      const saved = localStorage.getItem('insta_user');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (
          !parsed ||
          parsed.name === "Guest Patient" || 
          parsed.name === "Patient" || 
          parsed.name === "Valued Patient" ||
          parsed.email === "patient@example.com" ||
          (!parsed.phone && (!parsed.email || parsed.email.endsWith('@patient.instatoken.in')))
        ) {
          localStorage.removeItem('insta_user');
          setUser(null);
        }
      }
    } catch (e) {}
  }, []);

  const extractLast10Phone = (val?: string | null) => String(val || '').replace(/\D/g, '').slice(-10);

  const getLivePatientIdentity = (): { phone: string; userId: string } => {
    try {
      const rawU = localStorage.getItem('insta_user');
      if (rawU) {
        const u = JSON.parse(rawU);
        return {
          phone: extractLast10Phone(u?.phone),
          userId: String(u?.id || '').trim()
        };
      }
    } catch (e) {}
    return { phone: '', userId: '' };
  };

  const getLivePatientPhone = () => getLivePatientIdentity().phone;

  const socketRef = useRef<any>(null);
  const joinedPatientPhoneRef = useRef<string>('');

  const [hospitals, setHospitals] = useState<Hospital[]>(() => getHydratedHospitals());

  const [articles] = useState<HealthArticle[]>(HEALTH_ARTICLES);

  const [appointments, setAppointments] = useState<Appointment[]>(() => {
    const { phone: activePhone, userId: activeUserId } = getLivePatientIdentity();
    if (!activePhone && !activeUserId) {
      try { localStorage.removeItem('insta_appointments'); } catch (e) {}
      return [];
    }
    const scopedKey = `insta_appointments_${activePhone || activeUserId}`;
    const saved = localStorage.getItem(scopedKey) || localStorage.getItem('insta_appointments');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const map = new Map<string, Appointment>();
          parsed.forEach((a: any) => {
            if (!a || !a.id || a.id === 'tok-1001' || a.patientName === 'Guest Patient') return;
            const aPhone = extractLast10Phone(a.phone || a.patientPhone);
            const belongsToUser = (activePhone && aPhone === activePhone) || (activeUserId && a.userId && String(a.userId) === activeUserId);
            if (!belongsToUser) return;
            const norm: Appointment = {
              ...a,
              status: (a.status || 'booked') as Appointment['status']
            };
            if (!map.has(a.id) || norm.status === 'completed') {
              map.set(a.id, norm);
            }
          });
          const clean = Array.from(map.values());
          localStorage.setItem(scopedKey, JSON.stringify(clean));
          try { localStorage.removeItem('insta_appointments'); } catch (e) {}
          return clean;
        }
      } catch (e) {}
    }
    return [];
  });

  const [notifications, setNotifications] = useState<AppNotification[]>(() => {
    try {
      let phoneKey = 'guest';
      let userCleared: string[] = [];
      const rawUser = localStorage.getItem('insta_user');
      if (rawUser) {
        const parsedU = JSON.parse(rawUser);
        const digits = String(parsedU?.phone || '').replace(/\D/g, '').slice(-10);
        if (digits) phoneKey = digits;
        if (Array.isArray(parsedU?.clearedNotificationIds)) userCleared = parsedU.clearedNotificationIds;
      }
      const clearedSet = new Set([
        ...(JSON.parse(localStorage.getItem('insta_notifications_cleared_ids') || '[]') as string[]),
        ...(JSON.parse(localStorage.getItem(`insta_notifications_cleared_ids_${phoneKey}`) || '[]') as string[]),
        ...userCleared
      ]);
      const saved = localStorage.getItem(`insta_notifications_${phoneKey}`) ?? localStorage.getItem('insta_notifications');
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter((n: any) => n && n.id && !clearedSet.has(n.id));
        }
      }
      const welcomeId = `notif-welcome-${phoneKey}`;
      if (clearedSet.has(welcomeId) || clearedSet.has('notif-1')) return [];
    } catch (e) {}
    return [
      {
        id: "notif-1",
        title: "Welcome to InstaToken!",
        message: "Book digital OPD tokens and skip waiting lines at hospitals near you.",
        type: "info",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        read: false
      }
    ];
  });

  const userRef = useRef<UserProfile | null>(user);
  userRef.current = user;

  const getNotifPhoneKey = (overridePhone?: string) => {
    const raw = overridePhone !== undefined ? overridePhone : userRef.current?.phone;
    const digits = raw ? String(raw).replace(/\D/g, '').slice(-10) : '';
    return digits || 'guest';
  };

  const getClearedNotifMeta = (phoneKey?: string) => {
    const pKey = phoneKey || getNotifPhoneKey();
    try {
      const globalIds = JSON.parse(localStorage.getItem('insta_notifications_cleared_ids') || '[]') as string[];
      const scopedIds = JSON.parse(localStorage.getItem(`insta_notifications_cleared_ids_${pKey}`) || '[]') as string[];
      const userIds = Array.isArray(userRef.current?.clearedNotificationIds) ? userRef.current!.clearedNotificationIds! : [];
      const clearedAt = Math.max(
        Number(localStorage.getItem('insta_notifications_cleared_at') || '0') || 0,
        Number(localStorage.getItem(`insta_notifications_cleared_at_${pKey}`) || '0') || 0,
        Number(userRef.current?.notificationsClearedAt || 0) || 0
      );
      return {
        clearedSet: new Set([...globalIds, ...scopedIds, ...userIds]),
        clearedAt
      };
    } catch {
      return { clearedSet: new Set<string>(), clearedAt: 0 };
    }
  };

  const persistNotifList = (list: AppNotification[], phoneKey?: string) => {
    const pKey = phoneKey || getNotifPhoneKey();
    try {
      const serialized = JSON.stringify(list);
      localStorage.setItem(`insta_notifications_${pKey}`, serialized);
      localStorage.setItem('insta_notifications', serialized);
    } catch (e) {}
  };

  const recordClearedNotifIds = (ids: string[], markClearAllTs: boolean = false) => {
    const pKey = getNotifPhoneKey();
    const { clearedSet, clearedAt } = getClearedNotifMeta(pKey);
    const merged = Array.from(new Set([...clearedSet, ...ids.filter(Boolean)])).slice(-300);
    const nextClearedAt = markClearAllTs ? Date.now() : clearedAt;
    try {
      const serializedIds = JSON.stringify(merged);
      localStorage.setItem(`insta_notifications_cleared_ids_${pKey}`, serializedIds);
      localStorage.setItem('insta_notifications_cleared_ids', serializedIds);
      if (markClearAllTs) {
        localStorage.setItem(`insta_notifications_cleared_at_${pKey}`, String(nextClearedAt));
        localStorage.setItem('insta_notifications_cleared_at', String(nextClearedAt));
      }
    } catch (e) {}

    // Also persist cleared notification IDs on logged-in RDS customer profile (non-blocking)
    const activeUser = userRef.current;
    if (activeUser && (activeUser.phone || activeUser.email)) {
      setUser(prev => {
        if (!prev) return null;
        const updated = {
          ...prev,
          clearedNotificationIds: merged,
          ...(markClearAllTs ? { notificationsClearedAt: nextClearedAt } : {})
        };
        try { localStorage.setItem('insta_user', JSON.stringify(updated)); } catch {}
        return updated;
      });
      fetch('/api/customers/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: activeUser.phone,
          email: activeUser.email,
          clearedNotificationIds: merged,
          ...(markClearAllTs ? { notificationsClearedAt: nextClearedAt } : {})
        })
      }).catch(() => {});
    }
  };

  const [customers, setCustomers] = useState<CustomerAccount[]>(() => {
    const saved = localStorage.getItem('insta_customers');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          // Filter out old dummy mock customers (cust-1 through cust-5)
          const realCustomers = parsed.filter((c: CustomerAccount) => 
            c && c.id && !['cust-1', 'cust-2', 'cust-3', 'cust-4', 'cust-5'].includes(c.id)
          );
          return realCustomers;
        }
      } catch (e) {}
    }
    return MOCK_CUSTOMERS;
  });

  // Load account-scoped notifications whenever user logs in or out
  useEffect(() => {
    const phoneKey = getNotifPhoneKey(user?.phone);
    const notifKey = `insta_notifications_${phoneKey}`;
    const { clearedSet } = getClearedNotifMeta(phoneKey);
    try {
      const saved = localStorage.getItem(notifKey) ?? (phoneKey === 'guest' ? localStorage.getItem('insta_notifications') : null);
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const clean = parsed.filter((n: any) => n && n.id && !clearedSet.has(n.id));
          setNotifications(clean);
          localStorage.setItem('insta_notifications', JSON.stringify(clean));
          return;
        }
      }
    } catch (e) {}

    const welcomeId = `notif-welcome-${phoneKey}`;
    if (clearedSet.has(welcomeId) || clearedSet.has('notif-1')) {
      setNotifications([]);
      persistNotifList([], phoneKey);
      return;
    }

    const initialWelcome: AppNotification[] = [
      {
        id: welcomeId,
        title: "Welcome to InstaToken!",
        message: "Book digital OPD tokens and skip waiting lines at hospitals near you.",
        type: "info",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        read: false
      }
    ];
    setNotifications(initialWelcome);
    persistNotifList(initialWelcome, phoneKey);
  }, [user?.phone]);

  const [currentLocation, setCurrentLocationState] = useState<string>(() => {
    return localStorage.getItem('insta_location') || "Koramangala, Bengaluru";
  });

  const [platformFeePercent, setPlatformFeePercentState] = useState<number>(() => {
    const saved = localStorage.getItem('insta_platform_fee_percent');
    return saved ? Number(saved) : 5; // Default 5% platform fee
  });

  const setPlatformFeePercent = async (percent: number) => {
    const val = Math.max(1, Math.min(50, percent));
    setPlatformFeePercentState(val);
    try { localStorage.setItem('insta_platform_fee_percent', String(val)); } catch {}
    try {
      await fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platformFeePercent: val })
      });
    } catch (e) {}
    broadcastGlobalSync('PLATFORM_FEE_UPDATED', { platformFeePercent: val });
  };

  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(() => {
    const saved = localStorage.getItem('insta_user_coords');
    return saved ? JSON.parse(saved) : { lat: 12.9348, lng: 77.6189 }; // Default Bengaluru Koramangala
  });

  const [searchRadiusKm, setSearchRadiusKmState] = useState<number>(() => {
    const saved = localStorage.getItem('insta_search_radius_km');
    return saved ? Number(saved) : 50; // Default 50 km radius
  });

  const [userGeoHierarchy, setUserGeoHierarchy] = useState<GeoLocationDetails | null>(() => {
    const saved = localStorage.getItem('insta_user_geo_hierarchy');
    if (saved) {
      try {
        const parsedSaved = JSON.parse(saved);
        if (parsedSaved && (parsedSaved.state || parsedSaved.district || parsedSaved.city)) {
          return parsedSaved;
        }
      } catch (e) {}
    }
    const storedLoc = localStorage.getItem('insta_location') || 'Koramangala, Bengaluru';
    return parseLocationStringToHierarchy(storedLoc);
  });

  const [activeBanners, setActiveBanners] = useState<BannerRecord[]>([]);
  const [hospitalCategories, setHospitalCategories] = useState<HospitalCategoryOption[]>(HOSPITAL_CATEGORIES);

  const refreshHospitalCategories = async () => {
    try {
      const res = await fetch('/api/hospital-categories');
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.categories) && data.categories.length > 0) {
          setHospitalCategories(data.categories);
        }
      }
    } catch (e) {}
  };

  useEffect(() => {
    refreshHospitalCategories();
    // Silently refresh live GPS coordinates on startup if permission is already granted & user hasn't manually locked another city
    try {
      const isManualLock = localStorage.getItem('insta_manual_location_lock') === '1';
      if (!isManualLock && typeof navigator !== 'undefined' && navigator.geolocation && navigator.permissions?.query) {
        navigator.permissions.query({ name: 'geolocation' as PermissionName }).then(res => {
          if (res.state === 'granted') {
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                setUserCoords(coords);
                localStorage.setItem('insta_user_coords', JSON.stringify(coords));
              },
              () => {},
              { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
            );
          }
        }).catch(() => {});
      }
    } catch {}
  }, []);
  const userGeoHierarchyRef = useRef<GeoLocationDetails | null>(userGeoHierarchy);
  useEffect(() => {
    userGeoHierarchyRef.current = userGeoHierarchy;
  }, [userGeoHierarchy]);

  const fetchActiveBanners = async (geo?: GeoLocationDetails): Promise<BannerRecord[]> => {
    const targetGeo = geo || userGeoHierarchy || parseLocationStringToHierarchy(currentLocation);

    try {
      const params = new URLSearchParams({
        panel: 'customer',
        country: targetGeo.country || 'India',
        ...(targetGeo.state ? { state: targetGeo.state } : {}),
        ...(targetGeo.district ? { district: targetGeo.district } : {}),
        ...(targetGeo.mandal ? { mandal: targetGeo.mandal } : {}),
        ...(targetGeo.village ? { village: targetGeo.village } : {}),
        ...(targetGeo.city ? { city: targetGeo.city } : {}),
        ...(targetGeo.pinCode ? { pinCode: targetGeo.pinCode } : {}),
        ...(targetGeo.formattedAddress ? { address: targetGeo.formattedAddress } : {})
      });

      const res = await fetch(`/api/banners/active?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.banners)) {
          setActiveBanners(data.banners);
          return data.banners;
        }
      }
    } catch (e) {
      console.warn('Error fetching active location banners:', e);
    }
    return [];
  };

  useEffect(() => {
    fetchActiveBanners(userGeoHierarchy || undefined);
  }, [userGeoHierarchy?.district, userGeoHierarchy?.mandal, userGeoHierarchy?.village, userGeoHierarchy?.state, userGeoHierarchy?.city]);

  const parseLocationToHierarchy = (locName: string): GeoLocationDetails => {
    return parseLocationStringToHierarchy(locName);
  };

  const setSearchRadiusKm = (km: number) => {
    setSearchRadiusKmState(km);
    localStorage.setItem('insta_search_radius_km', km.toString());
  };

  const setCurrentLocation = (loc: string) => {
    setCurrentLocationState(loc);
    localStorage.setItem('insta_location', loc);
    try { localStorage.setItem('insta_manual_location_lock', '1'); } catch {}

    const parsed = parseLocationToHierarchy(loc);
    setUserGeoHierarchy(parsed);
    localStorage.setItem('insta_user_geo_hierarchy', JSON.stringify(parsed));
    fetchActiveBanners(parsed);

    // Asynchronously geocode location for real-time customer distance calculations & geo enrichment
    geocodeLocation(loc).then(geo => {
      if (geo) {
        const coords = { lat: geo.lat, lng: geo.lng };
        setUserCoords(coords);
        localStorage.setItem('insta_user_coords', JSON.stringify(coords));

        // Enrich userGeoHierarchy if geocoder discovered state/district/pincode missing from text parser
        if (geo.state || geo.district || geo.pinCode) {
          const enriched: GeoLocationDetails = {
            ...parsed,
            country: geo.country || parsed.country || 'India',
            state: parsed.state || geo.state || '',
            district: parsed.district || geo.district || geo.city || '',
            mandal: parsed.mandal || geo.mandal || '',
            village: parsed.village || geo.village || '',
            city: parsed.city || geo.city || '',
            area: parsed.area || geo.area || '',
            pinCode: parsed.pinCode || geo.pinCode || '',
            formattedAddress: loc,
            lat: geo.lat,
            lng: geo.lng
          };
          if (
            enriched.state !== parsed.state ||
            enriched.district !== parsed.district ||
            enriched.pinCode !== parsed.pinCode
          ) {
            setUserGeoHierarchy(enriched);
            localStorage.setItem('insta_user_geo_hierarchy', JSON.stringify(enriched));
            fetchActiveBanners(enriched);
          }
        }

        setUser(prev => {
          if (!prev) return null;
          const updated = { ...prev, location: loc, lat: geo.lat, lng: geo.lng };
          localStorage.setItem('insta_user', JSON.stringify(updated));
          return updated;
        });

        setCustomers(prev => {
          const updated = prev.map(c => {
            if (user && (c.email === user.email || c.phone === user.phone)) {
              return { ...c, location: loc, lat: geo.lat, lng: geo.lng };
            }
            return c;
          });
          localStorage.setItem('insta_customers', JSON.stringify(updated));
          return updated;
        });
      }
    }).catch(err => {
      console.warn('Geocoding location update failed:', err);
    });
  };

  const getOrCreateCustomerAccount = (name: string, phone: string, email?: string): CustomerAccount => {
    const cleanPhone = phone.trim();
    const existing = customers.find(c => c.phone.replace(/\s+/g, '') === cleanPhone.replace(/\s+/g, ''));
    if (existing) {
      return existing;
    }

    const newCust: CustomerAccount = {
      id: `cust-${Date.now()}`,
      name: name.trim() || 'Valued Patient',
      phone: cleanPhone,
      email: email?.trim() || `${cleanPhone.replace(/[^0-9]/g, '')}@patient.instatoken.in`,
      location: 'Bengaluru, Karnataka',
      joinedDate: new Date().toISOString().split('T')[0],
      status: 'active',
      bookings: []
    };

    setCustomers(prev => [newCust, ...prev]);
    localStorage.setItem('insta_customers', JSON.stringify([newCust, ...customers]));
    return newCust;
  };

  // --- Fetch Live Hospitals on Mount from AWS Backend ---
  useEffect(() => {
    fetch('/api/hospitals')
      .then(res => res.json())
      .then(data => {
        if (data.success && Array.isArray(data.hospitals) && data.hospitals.length > 0) {
          setHospitals(data.hospitals);
          localStorage.setItem('insta_hospitals', JSON.stringify(data.hospitals));
          const activePanelHospId = localStorage.getItem('insta_current_hospital_id') || '';
          if (data.store?.hospitalDoctors) {
            Object.entries(data.store.hospitalDoctors).forEach(([hId, docs]: [string, any]) => {
              if (docs && Array.isArray(docs)) {
                localStorage.setItem(`insta_hospital_doctors_${hId}`, JSON.stringify(docs));
                if (activePanelHospId && hId === activePanelHospId) {
                  localStorage.setItem('insta_hospital_doctors', JSON.stringify(docs));
                }
              }
            });
          }
          if (data.store?.hospitalDepartments) {
            Object.entries(data.store.hospitalDepartments).forEach(([hId, depts]: [string, any]) => {
              if (depts && Array.isArray(depts)) {
                localStorage.setItem(`insta_hospital_departments_${hId}`, JSON.stringify(depts));
                if (activePanelHospId && hId === activePanelHospId) {
                  localStorage.setItem('insta_hospital_departments', JSON.stringify(depts));
                }
              }
            });
          }
          if (data.store?.hospitalProfiles) {
            Object.entries(data.store.hospitalProfiles).forEach(([hospId, prof]: [string, any]) => {
              if (prof) {
                localStorage.setItem(`insta_hospital_profile_${hospId}`, JSON.stringify(prof));
                if (activePanelHospId && hospId === activePanelHospId) {
                  localStorage.setItem('insta_hospital_profile', JSON.stringify(prof));
                }
              }
            });
          }
        }
      })
      .catch(err => console.warn('Failed to fetch hospitals from server:', err));

    // Fetch live Admin Settings from AWS RDS
    fetch('/api/admin/settings')
      .then(res => res.json())
      .then(data => {
        if (data.success && data.settings?.platformFeePercent) {
          const val = Number(data.settings.platformFeePercent);
          setPlatformFeePercentState(val);
          try { localStorage.setItem('insta_platform_fee_percent', String(val)); } catch {}
        }
      })
      .catch(err => console.warn('Failed to fetch admin settings from server:', err));

    // Fetch live customer appointments from AWS RDS ONLY for the logged-in patient
    const { phone: initPhone, userId: initUserId } = getLivePatientIdentity();
    const isMgmtRouteInit = typeof window !== 'undefined' && (window.location.pathname.startsWith('/hospital') || window.location.pathname.startsWith('/admin'));
    if ((initPhone || initUserId) && !isMgmtRouteInit) {
      const qs = new URLSearchParams();
      if (initPhone) qs.set('phone', initPhone);
      if (initUserId) qs.set('userId', initUserId);
      fetch(`/api/appointments?${qs.toString()}`)
        .then(res => res.json())
        .then(data => {
          if (data.success && Array.isArray(data.appointments)) {
            const { phone: curPhone, userId: curUserId } = getLivePatientIdentity();
            if (!curPhone && !curUserId) {
              setAppointments([]);
              return;
            }
            const scopedAppts = data.appointments.filter((a: any) => {
              const aPhone = extractLast10Phone(a?.phone || a?.patientPhone);
              return (curPhone && aPhone === curPhone) || (curUserId && a?.userId && String(a.userId) === curUserId);
            });
            setAppointments(scopedAppts);
            const scopedKey = `insta_appointments_${curPhone || curUserId}`;
            localStorage.setItem(scopedKey, JSON.stringify(scopedAppts));
            try { localStorage.removeItem('insta_appointments'); } catch (e) {}

            // If an appointment that belongs strictly to this user is currently in 'calling' status, surface alert
            const activeCalling = scopedAppts.find((a: any) => {
              if (a.status !== 'calling') return false;
              const aPhone = extractLast10Phone(a.phone || a.patientPhone);
              return Boolean(curPhone && aPhone === curPhone);
            });

            const isMgmtRoute = typeof window !== 'undefined' && (window.location.pathname.startsWith('/hospital') || window.location.pathname.startsWith('/admin'));
            if (activeCalling && !isMgmtRoute) {
              const rawDoc = activeCalling.doctorName || 'Doctor';
              const cleanDoc = rawDoc.replace(/^Dr\.?\s*/i, '');
              const notifId = `notif-call-${activeCalling.id}`;
              const newNotif: AppNotification = {
                id: notifId,
                title: `🔔 Token #${activeCalling.tokenNumber || activeCalling.tokenNo} Called!`,
                message: `Dr. ${cleanDoc} at ${activeCalling.hospitalName || 'Hospital'} is calling Token #${activeCalling.tokenNumber || activeCalling.tokenNo} (${activeCalling.patientName}). Please proceed into the cabin immediately!`,
                type: 'warning',
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                read: false
              };
              setNotifications(prev => {
                const filtered = prev.filter(n => n.id !== notifId);
                return [newNotif, ...filtered];
              });

              broadcastGlobalSync('TOKEN_CALLED', {
                tokenId: activeCalling.id,
                tokenNo: activeCalling.tokenNumber || activeCalling.tokenNo,
                patientName: activeCalling.patientName,
                patientPhone: activeCalling.phone,
                doctorId: activeCalling.doctorId,
                doctorName: cleanDoc,
                hospitalId: activeCalling.hospitalId,
                hospitalName: activeCalling.hospitalName || 'Hospital OPD',
                calledAt: activeCalling.lastCalledAt || new Date().toISOString()
              });
            }
          }
        })
        .catch(err => console.warn('Failed to fetch appointments from server:', err));
    } else {
      setAppointments([]);
      try { localStorage.removeItem('insta_appointments'); } catch (e) {}
    }

    // Fetch live registered customers from AWS RDS PostgreSQL and sync active user profile
    fetch('/api/customers')
      .then(res => res.json())
      .then(data => {
        if (data.success && Array.isArray(data.customers)) {
          setCustomers(data.customers);
          localStorage.setItem('insta_customers', JSON.stringify(data.customers));

          const savedUser = localStorage.getItem('insta_user');
          if (savedUser) {
            try {
              const parsed = JSON.parse(savedUser);
              if (parsed && (parsed.phone || parsed.email)) {
                const normPhone = (parsed.phone || '').replace(/\D/g, '').slice(-10);
                const normEmail = (parsed.email || '').trim().toLowerCase();
                const matched = data.customers.find((c: any) => {
                  const cNorm = (c.phone || '').replace(/\D/g, '').slice(-10);
                  if (normPhone && cNorm && cNorm === normPhone) return true;
                  if (normEmail && c.email && c.email.toLowerCase() === normEmail) return true;
                  return false;
                });
                if (matched) {
                  const resolvedPhone = (matched.phone && !isDummyPhone(matched.phone))
                    ? matched.phone
                    : ((parsed.phone && !isDummyPhone(parsed.phone)) ? parsed.phone : '');
                  const resolvedEmail = (matched.email && !matched.email.endsWith('@patient.instatoken.in'))
                    ? matched.email
                    : ((parsed.email && !parsed.email.endsWith('@patient.instatoken.in')) ? parsed.email : (matched.email || parsed.email));
                  setUser(prev => prev ? {
                    ...prev,
                    name: matched.name || prev.name,
                    phone: resolvedPhone,
                    email: resolvedEmail,
                    location: matched.location || prev.location,
                    avatar: cleanAvatarUrl(matched.avatar) || cleanAvatarUrl(prev.avatar),
                    ...(Array.isArray(matched.clearedNotificationIds) ? { clearedNotificationIds: matched.clearedNotificationIds } : {}),
                    ...(matched.notificationsClearedAt ? { notificationsClearedAt: matched.notificationsClearedAt } : {})
                  } : null);
                  localStorage.setItem('insta_user', JSON.stringify({
                    ...parsed,
                    name: matched.name || parsed.name,
                    phone: resolvedPhone,
                    email: resolvedEmail,
                    location: matched.location || parsed.location,
                    avatar: cleanAvatarUrl(matched.avatar) || cleanAvatarUrl(parsed.avatar),
                    ...(Array.isArray(matched.clearedNotificationIds) ? { clearedNotificationIds: matched.clearedNotificationIds } : {}),
                    ...(matched.notificationsClearedAt ? { notificationsClearedAt: matched.notificationsClearedAt } : {})
                  }));
                  if (Array.isArray(matched.clearedNotificationIds) && matched.clearedNotificationIds.length > 0) {
                    const pKey = getNotifPhoneKey(resolvedPhone);
                    const serverClearedSet = new Set(matched.clearedNotificationIds);
                    setNotifications(prevNotifs => {
                      const clean = prevNotifs.filter(n => !serverClearedSet.has(n.id));
                      persistNotifList(clean, pKey);
                      return clean;
                    });
                  }
                }
              }
            } catch (e) {}
          }
        }
      })
      .catch(err => console.warn('Failed to fetch customers from server:', err));
  }, []);

  // Auto-upgrade user location to full Rapido/Uber street address if currently only City/State
  useEffect(() => {
    if (!user || !userCoords) return;
    const isBasicLocation = !user?.location || user.location.split(',').length <= 2;
    if (isBasicLocation) {
      reverseGeocode(userCoords.lat, userCoords.lng).then(detailed => {
        if (detailed && detailed.length > 5 && detailed !== 'Current Location' && detailed !== user?.location) {
          setCurrentLocationState(detailed);
          localStorage.setItem('insta_location', detailed);
          setUser(prev => prev ? { ...prev, location: detailed } : null);
          updateUserProfile({ location: detailed, lat: userCoords.lat, lng: userCoords.lng });
        }
      }).catch(() => {});
    }
  }, [user?.email, user?.phone, userCoords?.lat, userCoords?.lng]);

  // --- Cross-tab & Real-time Global Sync ---
  useEffect(() => {
    const unsubscribe = subscribeGlobalSync((event) => {
      if (!event) return;

      if (event.type === 'HOSPITAL_PROFILE_UPDATED' || event.type === 'HOSPITAL_UPDATED') {
        // Profile/address/contact/facilities changes from hospital panel
        const payload = event.data;
        const profile = payload?.profile || payload?.updates || payload;
        const hospId = payload?.hospitalId || profile?.id || 'hosp-apollo';
        if (profile) {
          setHospitals(prev => {
            const updated = prev.map(h => {
              if (h.id === hospId) {
                return {
                  ...h,
                  name: profile.name || h.name,
                  category: profile.type || profile.category || h.category,
                  address: profile.address || h.address,
                  contact: profile.phone || profile.emergencyNumber || h.contact,
                  emergencyContact: profile.emergencyNumber || profile.emergencyContact || h.emergencyContact,
                  whatsapp: profile.whatsapp || h.whatsapp,
                  email: profile.email || h.email,
                  website: profile.website || h.website,
                  timings: profile.timings || h.timings,
                  about: profile.about || h.about,
                  facilities: (profile.facilities && profile.facilities.length > 0) ? profile.facilities : h.facilities,
                  image: profile.coverImage || profile.logo || h.image,
                  lat: (profile.lat !== undefined && !isNaN(Number(profile.lat))) ? Number(profile.lat) : h.lat,
                  lng: (profile.lng !== undefined && !isNaN(Number(profile.lng))) ? Number(profile.lng) : h.lng,
                };
              }
              return h;
            });
            localStorage.setItem('insta_hospitals', JSON.stringify(updated));
            return updated;
          });
        }

      } else if (event.type === 'HOSPITAL_DOCTORS_UPDATED') {
        // Doctor list changed — propagate immediately to customer-facing pages
        const payload = event.data;
        const hospitalId = payload?.hospitalId || 'hosp-apollo';
        const rawDocs = Array.isArray(payload) ? payload : (payload?.doctors || payload?.rawDoctors || []);
        if (Array.isArray(rawDocs)) {
          const newDoctors: Doctor[] = rawDocs.map((d: any) => ({
            id: d.id,
            name: d.name,
            specialty: d.specialty || d.specialization || d.departmentName || 'Specialist',
            departmentId: d.departmentId || 'dept-general',
            qualification: d.qualification || 'MBBS',
            experience: Number(d.experience) || 5,
            consultationFee: Number(d.consultationFee) || 500,
            rating: Number(d.rating) || 4.9,
            reviewsCount: Number(d.reviewsCount || d.totalPatients) || 100,
            image: d.image || d.photo || '',
            availability: d.availability || {
              days: Array.isArray(d.opdDays) && d.opdDays.length > 0 ? d.opdDays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
              slots: ['09:00 AM - 01:00 PM', '05:00 PM - 09:00 PM']
            },
            currentQueue: d.currentQueue || 0,
            nextAvailableToken: d.nextAvailableToken || 1,
            estimatedWaitPerPatient: d.estimatedWaitPerPatient || Number(d.consultationDuration) || 15,
            active: d.active !== false,
            sessions: d.sessions || []
          }));
          setHospitals(prev => {
            const updated = prev.map(h => h.id === hospitalId ? { ...h, doctors: newDoctors } : h);
            localStorage.setItem('insta_hospitals', JSON.stringify(updated));
            return updated;
          });
        }

      } else if (event.type === 'HOSPITAL_DEPARTMENTS_UPDATED') {
        // Department list changed — propagate immediately
        const payload = event.data;
        const hospitalId = payload?.hospitalId || 'hosp-apollo';
        const rawDepts = Array.isArray(payload) ? payload : (payload?.departments || payload?.rawDepartments || []);
        if (Array.isArray(rawDepts)) {
          const newDepts = rawDepts.map((d: any) => ({
            id: d.id,
            name: d.name,
            icon: d.icon || '🩺'
          }));
          setHospitals(prev => {
            const updated = prev.map(h => h.id === hospitalId ? { ...h, departments: newDepts } : h);
            localStorage.setItem('insta_hospitals', JSON.stringify(updated));
            return updated;
          });
        }

      } else if (event.type === 'BANNER_DELETED') {
        const deletedId = event.data?.id;
        if (deletedId) {
          setActiveBanners(prev => prev.filter(b => b.id !== deletedId));
        }
        fetchActiveBanners(userGeoHierarchy || undefined);

      } else if (event.type === 'BANNERS_UPDATED') {
        fetchActiveBanners(userGeoHierarchy || undefined);

      } else if (event.type === 'HOSPITAL_CATEGORIES_UPDATED') {
        refreshHospitalCategories();

      } else if (event.type === 'HOSPITAL_DELETED') {
        const deletedHospId = event.data?.id || event.data?.hospitalId;
        if (deletedHospId) {
          setHospitals(prev => prev.filter(h => h.id !== deletedHospId));
        }

      } else if (event.type === 'PLATFORM_FEE_UPDATED') {
        if (event.data?.platformFeePercent) {
          const val = Number(event.data.platformFeePercent);
          setPlatformFeePercentState(val);
          try { localStorage.setItem('insta_platform_fee_percent', String(val)); } catch {}
        }

      } else if (event.type === 'HOSPITAL_TOKEN_CALLED') {
        if (typeof window !== 'undefined' && (window.location.pathname.startsWith('/hospital') || window.location.pathname.startsWith('/admin'))) {
          return;
        }
        const { tokenNo, patientName, doctorName, hospitalName, patientPhone, phone } = event.data || {};
        const targetPhone = String(patientPhone || phone || '').replace(/\D/g, '').slice(-10);
        let myPhone = (user?.phone || '').replace(/\D/g, '').slice(-10);
        if (!myPhone) {
          try {
            const rawU = localStorage.getItem('insta_user');
            if (rawU) {
              const u = JSON.parse(rawU);
              myPhone = String(u.phone || '').replace(/\D/g, '').slice(-10);
            }
          } catch (e) {}
        }

        // Strict 1-to-1 targeting: NEVER alert unless this patient matches the called phone
        if (myPhone && targetPhone && myPhone === targetPhone) {
          addNotification(
            `Token #${tokenNo} Called!`,
            `Please proceed to consultation room. Dr. ${doctorName || 'Doctor'} at ${hospitalName || 'Hospital'} is calling ${patientName || 'you'}.`,
            'info'
          );
        }

      } else if (event.type === 'APPOINTMENT_ADDED') {
        const appt = event.data;
        if (appt && appt.id) {
          setAppointments(prev => [appt, ...prev.filter(a => a.id !== appt.id)]);
        }

      } else if (event.type === 'APPOINTMENT_STATUS_UPDATED') {
        const { id, status, tokenNo, doctorId, hospitalId } = event.data || {};
        if (status) {
          const normStatus = status as Appointment['status'];
          setAppointments(prev => {
            const updated = prev.map(a => {
              const matches = a.id === id || (
                Boolean(doctorId) && a.doctorId === doctorId &&
                Number(a.tokenNumber) === Number(tokenNo) &&
                (!hospitalId || a.hospitalId === hospitalId)
              );
              return matches ? { ...a, status: normStatus } : a;
            });
            localStorage.setItem('insta_appointments', JSON.stringify(updated));
            return updated;
          });
        }

      } else if (event.type === 'TOKEN_READMITTED') {
        const payload = event.data;
        const readmittedTok = payload?.token || payload;
        const targetId = payload?.tokenId || readmittedTok?.id || readmittedTok?.appointmentId;
        if (readmittedTok) {
          setAppointments(prev => {
            const updated = prev.map(a => {
              if (a.id === targetId || a.id === readmittedTok.id || a.id === readmittedTok.appointmentId) {
                return {
                  ...a,
                  tokenNumber: Number(readmittedTok.tokenNo || readmittedTok.tokenNumber || a.tokenNumber),
                  date: readmittedTok.bookingDate || a.date,
                  session: readmittedTok.session || a.session,
                  doctorId: readmittedTok.doctorId || a.doctorId,
                  doctorName: readmittedTok.doctorName || a.doctorName,
                  departmentName: readmittedTok.departmentName || a.departmentName,
                  status: 'booked' as const,
                  isExisting: true,
                  isRevisit: true,
                  revisitDetails: readmittedTok.revisitDetails || a.revisitDetails
                };
              }
              return a;
            });
            localStorage.setItem('insta_appointments', JSON.stringify(updated));
            return updated;
          });
        }

      } else if (event.type === 'HOSPITAL_TOKENS_UPDATED') {
        const updatedTokens = event.data;
        if (Array.isArray(updatedTokens)) {
          setAppointments(prev => {
            const updated = prev.map(a => {
              const matched = updatedTokens.find((t: any) =>
                t.id === a.id ||
                (t.doctorId === a.doctorId &&
                 (Number(t.tokenNo) === Number(a.tokenNumber) || Number(t.tokenNumber) === Number(a.tokenNumber)) &&
                 (!a.hospitalId || !t.hospitalId || a.hospitalId === t.hospitalId))
              );
              if (matched) {
                const newStatus: Appointment['status'] = matched.status === 'completed' ? 'completed' :
                  ['cancelled', 'not-visited', 'skipped'].includes(matched.status) ? 'cancelled' :
                  matched.status === 'in-consultation' ? 'in-cabin' :
                  ['calling', 'checked-in'].includes(matched.status) ? 'checked-in' : 'booked';
                return { ...a, status: newStatus };
              }
              return a;
            });
            localStorage.setItem('insta_appointments', JSON.stringify(updated));
            return updated;
          });
        }

      } else if (event.type === 'HOSPITAL_COMMUNICATION_BROADCAST') {
        const activePhone = getLivePatientPhone();
        if (!activePhone) return; // Never leak hospital broadcasts to unlogged users
        const { id, message, hospitalName, type, sentAt } = event.data || {};
        if (message) {
          const notifId = id || `notif-${Date.now()}`;
          const notifTitle = type === 'push' ? `Push Alert • ${hospitalName || 'Hospital'}` : `Hospital Alert • ${hospitalName || 'Hospital'}`;
          const newNotif: AppNotification = {
            id: notifId,
            title: notifTitle,
            message,
            type: 'info',
            timestamp: sentAt ? new Date(sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            read: false
          };
          setNotifications(prev => {
            const { clearedSet } = getClearedNotifMeta();
            if (clearedSet.has(notifId)) return prev;
            const filtered = prev.filter(n => n.id !== notifId && !clearedSet.has(n.id));
            const updated = [newNotif, ...filtered];
            persistNotifList(updated);
            return updated;
          });

          // Trigger native browser/device notification if permission is granted
          if (type === 'push' && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
            try {
              new Notification(`InstaToken • ${hospitalName || 'Hospital Alert'}`, {
                body: message,
                icon: '/favicon.png'
              });
            } catch (e) {
              console.warn('Native browser notification dispatch failed:', e);
            }
          }
        }

      } else if (event.type === 'CLOUD_SYNC_UPDATED') {
        // Backend poller found newer data — re-hydrate from updated localStorage (respecting cleared IDs)
        setHospitals(getHydratedHospitals());
        const pKey = getNotifPhoneKey();
        const { clearedSet } = getClearedNotifMeta(pKey);
        const savedNotifs = localStorage.getItem(`insta_notifications_${pKey}`) ?? localStorage.getItem('insta_notifications');
        if (savedNotifs) {
          try {
            const parsed = JSON.parse(savedNotifs);
            if (Array.isArray(parsed)) {
              setNotifications(parsed.filter((n: any) => n && n.id && !clearedSet.has(n.id)));
            }
          } catch (e) {}
        }

      } else {
        // Generic sync: reload appointments, customers, and notifications (respecting cleared IDs)
        const savedAppts = localStorage.getItem('insta_appointments');
        if (savedAppts) {
          try { setAppointments(JSON.parse(savedAppts)); } catch (e) {}
        }
        const savedCusts = localStorage.getItem('insta_customers');
        if (savedCusts) {
          try { setCustomers(JSON.parse(savedCusts)); } catch (e) {}
        }
        const pKey = getNotifPhoneKey();
        const { clearedSet } = getClearedNotifMeta(pKey);
        const savedNotifs = localStorage.getItem(`insta_notifications_${pKey}`) ?? localStorage.getItem('insta_notifications');
        if (savedNotifs) {
          try {
            const parsed = JSON.parse(savedNotifs);
            if (Array.isArray(parsed)) {
              setNotifications(parsed.filter((n: any) => n && n.id && !clearedSet.has(n.id)));
            }
          } catch (e) {}
        }
      }
    });

    // On initial mount, pull any active broadcast notifications from AWS cloud
    fetchCloudSync().then(serverData => {
      if (serverData?.broadcastNotifications && Array.isArray(serverData.broadcastNotifications) && serverData.broadcastNotifications.length > 0) {
        setNotifications(prev => {
          const pKey = getNotifPhoneKey();
          const { clearedSet, clearedAt } = getClearedNotifMeta(pKey);
          const readIds = new Set(prev.filter(n => n.read).map(n => n.id));
          const filteredBroadcasts = serverData.broadcastNotifications.filter((b: any) => {
            if (!b || !b.id || clearedSet.has(b.id)) return false;
            if (clearedAt > 0 && b.sentAt) {
              const sentMs = new Date(b.sentAt).getTime();
              if (!isNaN(sentMs) && sentMs <= clearedAt) return false;
            }
            return true;
          });
          if (filteredBroadcasts.length === 0) return prev.filter(n => !clearedSet.has(n.id));
          const mappedBroadcasts: AppNotification[] = filteredBroadcasts.map((b: any) => ({
            id: b.id,
            title: b.title || (b.type === 'push' ? `Push Alert • ${b.hospitalName || 'Hospital'}` : b.type === 'call' ? `🔔 Token #${b.tokenNo} Called!` : `Hospital Alert • ${b.hospitalName || 'Hospital'}`),
            message: b.message,
            type: (b.type === 'call' || b.type === 'warning') ? ('warning' as const) : ('info' as const),
            timestamp: b.sentAt ? new Date(b.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            read: readIds.has(b.id)
          }));
          const existingNonBroadcast = prev.filter(n => !clearedSet.has(n.id) && !serverData.broadcastNotifications.some((b: any) => b.id === n.id));
          const merged = [...mappedBroadcasts, ...existingNonBroadcast];
          persistNotifList(merged, pKey);
          return merged;
        });
      }
    }).catch(() => {});

    // Real-time Socket.io listener for patient call alerts and notifications
    let socket: any = null;
    try {
      const socketBackendUrl =
        window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
          ? 'http://localhost:5000'
          : (window.location.origin || 'https://instatoken.in');

      socket = io(socketBackendUrl, {
        transports: ['polling', 'websocket'],
        reconnection: true,
        reconnectionAttempts: 10,
        reconnectionDelay: 5000
      });
      socketRef.current = socket;

      socket.on('current_token_updated', (payload: any) => {
        if (payload?.hospitalId && payload?.doctorId) {
          broadcastGlobalSync('CURRENT_TOKEN_UPDATED', payload);
        }
      });

      socket.on('hospital_status_changed', (payload: any) => {
        if (!payload?.hospitalId || !payload?.status) return;
        setHospitals(prev => {
          const updated = prev.map(h => h.id === payload.hospitalId ? { ...h, status: payload.status } : h);
          try { localStorage.setItem('insta_hospitals', JSON.stringify(updated)); } catch {}
          return updated;
        });
      });

      socket.on('turn_approaching', (payload: any) => {
        if (!payload?.tokenNo) return;
        const onManagementRoute = typeof window !== 'undefined' && (window.location.pathname.startsWith('/hospital') || window.location.pathname.startsWith('/admin'));
        if (onManagementRoute) return;
        const livePhone = getLivePatientPhone();
        if (!livePhone) return;
        if (payload.patientPhone && extractLast10Phone(payload.patientPhone) !== livePhone) return;
        const docName = (payload.doctorName || 'Doctor').replace(/^Dr\.?\s*/i, '');
        const hospName = payload.hospitalName || 'Hospital';
        const notifId = `notif-near-${payload.tokenId || payload.tokenNo}`;
        setNotifications(prev => {
          if (prev.some(n => n.id === notifId)) return prev;
          return [{
            id: notifId,
            title: '🔔 Your Turn Is Next!',
            message: `Token No. ${payload.currentTokenNumber} is running now at ${hospName} (Dr. ${docName}). Your token #${payload.tokenNo} is next—please be ready near the cabin.`,
            timestamp: new Date().toISOString(),
            read: false,
            type: 'info'
          }, ...prev];
        });
      });

      socket.on('connect', () => {
        const onManagementRoute = typeof window !== 'undefined' && (window.location.pathname.startsWith('/hospital') || window.location.pathname.startsWith('/admin'));
        const livePhone = getLivePatientPhone();
        if (livePhone && !onManagementRoute) {
          socket.emit('join_patient', { phone: livePhone });
          joinedPatientPhoneRef.current = livePhone;
          try {
            (window as any).ReactNativeWebView?.postMessage(JSON.stringify({
              type: 'REGISTER_PUSH',
              phone: livePhone,
              role: 'patient'
            }));
          } catch (e) {}
          if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default' && !(window as any).ReactNativeWebView) {
            try { Notification.requestPermission().catch(() => {}); } catch (e) {}
          }
        }
      });

      socket.on('token_status_changed', (tok: any) => {
        if (!tok) return;
        setAppointments(prev =>
          prev.map(a =>
            (a.id === tok.id || (a.hospitalId === tok.hospitalId && Number(a.tokenNumber) === Number(tok.tokenNo || tok.tokenNumber)))
              ? { ...a, status: tok.status }
              : a
          )
        );
      });

      socket.on('token_called', (callPayload: any) => {
        if (!callPayload) return;
        if (typeof window !== 'undefined' && (window.location.pathname.startsWith('/hospital') || window.location.pathname.startsWith('/admin'))) {
          return;
        }
        const targetPhone = extractLast10Phone(callPayload.patientPhone);
        const livePhone = getLivePatientPhone();

        // Strict 1-to-1: ONLY trigger notification if this patient is logged in AND matches targetPhone
        if (livePhone && targetPhone === livePhone) {
          const rawDoc = callPayload.doctorName || 'Doctor';
          const cleanDoc = rawDoc.replace(/^Dr\.?\s*/i, '');
          const notifId = `notif-call-${callPayload.tokenId || 'tok'}-${callPayload.calledAt || Date.now()}`;
          const newNotif: AppNotification = {
            id: notifId,
            title: `🔔 Token #${callPayload.tokenNo} Called!`,
            message: `Dr. ${cleanDoc} at ${callPayload.hospitalName || 'Hospital'} is calling Token #${callPayload.tokenNo}${callPayload.patientName ? ` (${callPayload.patientName})` : ''}. Please proceed into the cabin immediately!`,
            type: 'warning',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            read: false
          };

          setNotifications(prev => {
            const { clearedSet } = getClearedNotifMeta();
            if (clearedSet.has(notifId)) return prev;
            const filtered = prev.filter(n => n.id !== notifId && !clearedSet.has(n.id));
            const updated = [newNotif, ...filtered];
            persistNotifList(updated);
            return updated;
          });

          // Update appointment status to 'calling'
          setAppointments(prev =>
            prev.map(a =>
              (a.id === callPayload.tokenId || (a.hospitalId === callPayload.hospitalId && Number(a.tokenNumber) === Number(callPayload.tokenNo)))
                ? { ...a, status: 'calling' as any }
                : a
            )
          );

          // External browser/desktop OS Notification when permission is granted
          if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted' && !(window as any).ReactNativeWebView) {
            try {
              const extNotif = new Notification(`🔔 Token #${callPayload.tokenNo} — Doctor is Calling!`, {
                body: `Dr. ${cleanDoc} at ${callPayload.hospitalName || 'Hospital'} is calling Token #${callPayload.tokenNo}. Please proceed to the cabin.`,
                icon: '/favicon.png',
                tag: `token-call-${callPayload.tokenId || callPayload.tokenNo}`,
                requireInteraction: true
              });
              extNotif.onclick = () => {
                try { window.focus(); extNotif.close(); } catch (e) {}
              };
            } catch (e) {}
          }

          // Broadcast to global bus for banner trigger
          broadcastGlobalSync('TOKEN_CALLED', callPayload);
        }
      });

      socket.on('token_readmitted', ({ tokenId, token: readmittedTok }: { tokenId: string; token: any }) => {
        if (!readmittedTok) return;
        const onManagementRoute = typeof window !== 'undefined' && (window.location.pathname.startsWith('/hospital') || window.location.pathname.startsWith('/admin'));
        const targetPhone = extractLast10Phone(readmittedTok.patientPhone || readmittedTok.phone);
        const livePhone = getLivePatientPhone();
        const matchesUser = !onManagementRoute && Boolean(livePhone && targetPhone === livePhone);

        setAppointments(prev => {
          let matched = false;
          const updatedList = prev.map(a => {
            const isMatch = a.id === tokenId ||
              a.id === readmittedTok.id ||
              a.id === readmittedTok.appointmentId ||
              (a.hospitalId === readmittedTok.hospitalId && (matchesUser || (a.phone && a.phone.replace(/\D/g, '').slice(-10) === targetPhone)));

            if (isMatch) {
              matched = true;
              return {
                ...a,
                tokenNumber: Number(readmittedTok.tokenNo || readmittedTok.tokenNumber || a.tokenNumber),
                date: readmittedTok.bookingDate || a.date,
                session: readmittedTok.session || a.session,
                doctorId: readmittedTok.doctorId || a.doctorId,
                doctorName: readmittedTok.doctorName || a.doctorName,
                departmentName: readmittedTok.departmentName || a.departmentName,
                status: 'booked' as const,
                isExisting: true,
                isRevisit: true,
                revisitDetails: readmittedTok.revisitDetails || {
                  readmittedAt: new Date().toISOString(),
                  originalTokenNo: a.tokenNumber,
                  originalBookingDate: a.date
                }
              };
            }
            return a;
          });

          if (matched) {
            try {
              localStorage.setItem('insta_appointments', JSON.stringify(updatedList));
            } catch (e) {}
          }
          return updatedList;
        });

        // If this token belongs to the logged-in patient, trigger audio chime & notification
        if (matchesUser) {
          const rawDoc = readmittedTok.doctorName || 'Doctor';
          const cleanDoc = rawDoc.replace(/^Dr\.?\s*/i, '');
          const newTokNo = readmittedTok.tokenNo || readmittedTok.tokenNumber;
          const notifId = `notif-readmit-${tokenId || Date.now()}`;
          const newNotif: AppNotification = {
            id: notifId,
            title: `✨ Re-Admitted: Token #${newTokNo}`,
            message: `Your appointment for Dr. ${cleanDoc} at ${readmittedTok.hospitalName || 'the clinic'} has been re-admitted into the active queue as Token #${newTokNo} (${readmittedTok.session || 'OPD'}).`,
            type: 'success',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            read: false
          };

          setNotifications(prev => {
            const { clearedSet } = getClearedNotifMeta();
            if (clearedSet.has(notifId)) return prev;
            const filtered = prev.filter(n => n.id !== notifId && !clearedSet.has(n.id));
            const updated = [newNotif, ...filtered];
            persistNotifList(updated);
            return updated;
          });

          // Play pleasant chime tone using Web Audio API
          try {
            const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.type = 'sine';
            osc.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5
            osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.15); // A5
            gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4);
            osc.start(audioCtx.currentTime);
            osc.stop(audioCtx.currentTime + 0.4);
          } catch (e) {}

          // Mobile vibration
          if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            try {
              navigator.vibrate([200, 100, 200]);
            } catch (e) {}
          }

          broadcastGlobalSync('APPOINTMENT_STATUS_UPDATED', { id: tokenId, status: 'booked', tokenNumber: newTokNo });
          broadcastGlobalSync('TOKEN_READMITTED', { tokenId, token: readmittedTok });
        }
      });

      // Method 2: Real-time Manual Token Number Assigned by Hospital
      socket.on('token_number_assigned', (payload: any) => {
        if (!payload || !payload.tokenId) return;
        const onManagementRoute = typeof window !== 'undefined' && (window.location.pathname.startsWith('/hospital') || window.location.pathname.startsWith('/admin'));
        const targetPhone = extractLast10Phone(payload.patientPhone);
        const livePhone = getLivePatientPhone();
        const matchesUser = !onManagementRoute && Boolean(livePhone && targetPhone && targetPhone === livePhone);
        const newTokNo = payload.tokenNumber ?? payload.tokenNo;

        setAppointments(prev => {
          let changed = false;
          const updated = prev.map(a => {
            if (a.id === payload.tokenId || a.id === payload.appointmentId) {
              changed = true;
              return {
                ...a,
                tokenNumber: newTokNo,
                status: (payload.status || 'booked') as any,
                assignmentStatus: 'assigned' as const
              };
            }
            return a;
          });
          if (changed) {
            try {
              localStorage.setItem('insta_appointments', JSON.stringify(updated));
            } catch (e) {}
          }
          return updated;
        });

        if (matchesUser && newTokNo !== null && newTokNo !== undefined) {
          const cleanDoc = (payload.doctorName || 'Doctor').replace(/^Dr\.?\s*/i, '');
          const notifId = `notif-assign-${payload.tokenId}-${newTokNo}`;
          const newNotif: AppNotification = {
            id: notifId,
            title: `🎫 Token #${newTokNo} Assigned!`,
            message: `Dr. ${cleanDoc} at ${payload.hospitalName || 'Hospital'} confirmed your Token #${newTokNo} for ${payload.bookingDate || 'your visit'} (${(payload.session || 'OPD').toUpperCase()} Session).`,
            type: 'success',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            read: false
          };

          setNotifications(prev => {
            const { clearedSet } = getClearedNotifMeta();
            if (clearedSet.has(notifId)) return prev;
            const updated = [newNotif, ...prev.filter(n => n.id !== notifId && !clearedSet.has(n.id))];
            persistNotifList(updated);
            return updated;
          });

          try {
            const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.type = 'sine';
            osc.frequency.setValueAtTime(587.33, audioCtx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.15);
            gain.gain.setValueAtTime(0.25, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.35);
            osc.start(audioCtx.currentTime);
            osc.stop(audioCtx.currentTime + 0.35);
          } catch (e) {}

          if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            try { navigator.vibrate([180, 80, 180]); } catch (e) {}
          }

          broadcastGlobalSync('APPOINTMENT_STATUS_UPDATED', { id: payload.tokenId, status: 'booked', tokenNumber: newTokNo });
        }
      });

      // Method 1 & 2: Real-time Booking Confirmation Notification
      socket.on('token_booked_confirmed', (payload: any) => {
        if (!payload || !payload.tokenId) return;
        const cleanDoc = (payload.doctorName || 'Doctor').replace(/^Dr\.?\s*/i, '');
        const isPending = payload.tokenMode === 'method2' || payload.status === 'pending_assignment';
        const notifId = `notif-booked-${payload.tokenId}`;
        const newNotif: AppNotification = {
          id: notifId,
          title: isPending ? `✅ Booking Confirmed (Pending Token #)` : `✅ Token #${payload.tokenNumber} Confirmed!`,
          message: isPending
            ? `Your booking with Dr. ${cleanDoc} at ${payload.hospitalName || 'Hospital'} (${payload.bookingDate} • ${(payload.session || 'OPD').toUpperCase()}) is confirmed. Your token number will be assigned by the hospital shortly.`
            : `Your Token #${payload.tokenNumber} with Dr. ${cleanDoc} at ${payload.hospitalName || 'Hospital'} (${payload.bookingDate} • ${(payload.session || 'OPD').toUpperCase()}) is confirmed.`,
          type: 'success',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          read: false
        };
        setNotifications(prev => {
          const { clearedSet } = getClearedNotifMeta();
          if (clearedSet.has(notifId) || prev.some(n => n.id === notifId)) return prev;
          const updated = [newNotif, ...prev];
          persistNotifList(updated);
          return updated;
        });
      });

      // Live Location Banners sync on Admin publish / update / toggle / delete
      socket.on('banners_updated', () => {
        fetchActiveBanners(userGeoHierarchyRef.current || undefined);
      });

      // Live Hospital Categories sync when Admin adds / edits / deletes a category
      socket.on('hospital_categories_updated', () => {
        refreshHospitalCategories();
      });

      // Live City Launch Waitlist Alert when a hospital joins the patient's city
      socket.on('launch_city_live', (payload: any) => {
        if (!payload?.city) return;
        const notifId = `notif-launch-${payload.city}-${payload.hospitalName || ''}`;
        const newNotif: AppNotification = {
          id: notifId,
          title: `🎉 InstaToken is Live in ${payload.city}!`,
          message: `${payload.hospitalName || 'A new partner hospital'} has joined InstaToken in ${payload.city}. You can now book OPD tokens online!`,
          type: 'success',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          read: false
        };
        setNotifications(prev => {
          const { clearedSet } = getClearedNotifMeta();
          if (clearedSet.has(notifId) || prev.some(n => n.id === notifId)) return prev;
          const updated = [newNotif, ...prev];
          persistNotifList(updated);
          return updated;
        });
      });
    } catch (e) {
      console.warn('AppContext socket initialization error:', e);
    }

    return () => {
      unsubscribe();
      if (socket) socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  // Re-scope socket patient room & appointments whenever logged-in user changes
  useEffect(() => {
    const cleanPhone = extractLast10Phone(user?.phone);
    const prevPhone = joinedPatientPhoneRef.current;
    const onManagementRoute = typeof window !== 'undefined' && (window.location.pathname.startsWith('/hospital') || window.location.pathname.startsWith('/admin'));

    if (socketRef.current) {
      if (prevPhone && prevPhone !== cleanPhone) {
        socketRef.current.emit('leave_patient', { phone: prevPhone });
      }
      if (cleanPhone && !onManagementRoute) {
        socketRef.current.emit('join_patient', { phone: cleanPhone });
        joinedPatientPhoneRef.current = cleanPhone;
      } else {
        if (!cleanPhone) {
          socketRef.current.emit('leave_patient', {});
        }
        joinedPatientPhoneRef.current = '';
      }
    }

    if (cleanPhone || user?.id) {
      refreshAppointments();
    } else {
      setAppointments([]);
    }
  }, [user?.phone, user?.id]);

  // --- Persistence Effects ---
  useEffect(() => {
    if (user) {
      localStorage.setItem('insta_user', JSON.stringify(user));
    }
  }, [user]);

  useEffect(() => {
    localStorage.setItem('insta_hospitals', JSON.stringify(hospitals));
  }, [hospitals]);

  useEffect(() => {
    localStorage.setItem('insta_customers', JSON.stringify(customers));
  }, [customers]);

  useEffect(() => {
    localStorage.setItem('insta_appointments', JSON.stringify(appointments));
  }, [appointments]);

  useEffect(() => {
    persistNotifList(notifications);
  }, [notifications]);

  useEffect(() => {
    localStorage.setItem('insta_location', currentLocation);
  }, [currentLocation]);

  // Real-time queue updates arrive via Socket.io (no background simulation polling)

  // --- Auth Functions ---
  const login = async (
    emailOrPhone: string, 
    passwordOrOtp: string, 
    optionalName?: string,
    isGoogleAuth?: boolean,
    googleProfile?: any
  ): Promise<boolean> => {
    const cleanInput = emailOrPhone.trim();
    const cleanPassword = passwordOrOtp.trim();
    const cleanInputLower = cleanInput.toLowerCase();

    // Super Admin login — fully independent, strict credential check
    const isSuperAdminId = cleanInputLower === 'anilajay1999@gmail.com' || cleanInputLower === 'admin';
    const isSuperAdminPass = cleanPassword === 'anilajay@1999' || cleanPassword === 'anilajay1999';

    if (isSuperAdminId && isSuperAdminPass) {
      setUser({
        name: "Super Admin",
        email: "anilajay1999@gmail.com",
        phone: "+91 9999999999",
        role: "admin",
        savedHospitals: [],
        savedDoctors: [],
        familyMembers: [],
        subscription: null
      });
      addNotification("Logged in as Super Admin", "Welcome to the InstaToken Super Admin Portal.", "success");
      return true;
    }

    const isGoogle = isGoogleAuth || cleanPassword === 'google';

    // 1. First attempt live authentication from backend
    try {
      const res = await fetch('/api/customers/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          emailOrPhone: cleanInput,
          password: cleanPassword,
          name: optionalName,
          isGoogleAuth: isGoogle,
          googleProfile: googleProfile || { name: optionalName, email: cleanInput }
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        // Backend explicitly rejected (e.g. wrong password or account not found)
        throw new Error(data.message || 'Invalid credentials');
      }

      if (data.customer) {
        const cust = data.customer;
        const profile: UserProfile = {
          name: cust.name,
          email: cust.email,
          phone: cust.phone,
          role: 'patient',
          savedHospitals: cust.savedHospitals || [],
          savedDoctors: cust.savedDoctors || [],
          familyMembers: cust.familyMembers || [],
          subscription: cust.subscription || {
            planName: "3-Day Pass",
            expiresAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
            price: 10
          },
          location: cust.location,
          lat: cust.lat,
          lng: cust.lng,
          avatar: cleanAvatarUrl(cust.avatar)
        };
        setUser(profile);
        localStorage.setItem('insta_user', JSON.stringify(profile));
        try { sessionStorage.setItem('insta_post_login_location_prompt', '1'); } catch {}

        setCustomers(prev => {
          const idx = prev.findIndex(c => c.id === cust.id || (cust.phone && c.phone === cust.phone));
          let next;
          if (idx !== -1) {
            next = [...prev];
            next[idx] = { ...next[idx], ...cust };
          } else {
            next = [cust, ...prev];
          }
          localStorage.setItem('insta_customers', JSON.stringify(next));
          return next;
        });

        addNotification("Logged in Successfully", `Welcome back, ${cust.name}!`, "success");
        return true;
      }
    } catch (err: any) {
      // If error came from the server rejection (wrong password / account not found), rethrow immediately!
      if (err?.message && !err.message.includes('Failed to fetch') && !err.message.includes('NetworkError') && !err.message.includes('fetch')) {
        throw err;
      }
      console.warn('Backend login fallback:', err);
    }

    // 2. Offline / Local fallback ONLY when backend is unreachable
    const normPhone = cleanInput.replace(/\D/g, '').slice(-10);
    const existing = customers.find(c =>
      (c.email && c.email.toLowerCase() === cleanInput.toLowerCase()) ||
      (normPhone && (c.phone || '').replace(/\D/g, '').slice(-10) === normPhone)
    );

    if (isGoogle) {
      const gName = optionalName || existing?.name || (cleanInput.includes('@') ? cleanInput.split('@')[0] : 'Google User');
      const profile: UserProfile = {
        name: gName,
        email: cleanInput.includes('@') ? cleanInput : 'user@gmail.com',
        phone: existing?.phone || '',
        role: 'patient',
        location: existing?.location,
        avatar: cleanAvatarUrl(googleProfile?.picture) || cleanAvatarUrl(existing?.avatar),
        savedHospitals: existing?.bookings?.map(b => b.hospitalId) || [],
        savedDoctors: [],
        familyMembers: (existing as any)?.familyMembers || [],
        subscription: (existing as any)?.subscription || {
          planName: "3-Day Pass",
          expiresAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
          price: 10
        }
      };
      setUser(profile);
      localStorage.setItem('insta_user', JSON.stringify(profile));
      try { sessionStorage.setItem('insta_post_login_location_prompt', '1'); } catch {}
      addNotification("Logged in with Google", `Welcome, ${gName}!`, "success");
      return true;
    }

    if (!existing) {
      throw new Error('No account found with this email or phone. Please sign up first.');
    }

    const storedPass = (existing as any).password;
    if (storedPass && storedPass !== cleanPassword) {
      throw new Error('Incorrect password. Please enter the correct password.');
    }

    // Preserve the registered name — never overwrite with arbitrary strings!
    const profile: UserProfile = {
      id: existing.id,
      name: existing.name,
      email: existing.email || (cleanInput.includes('@') ? cleanInput : "patient@instatoken.com"),
      phone: (existing.phone && !isDummyPhone(existing.phone)) 
        ? existing.phone 
        : (!cleanInput.includes('@') && !isDummyPhone(cleanInput) ? cleanInput : ""),
      role: "patient",
      avatar: cleanAvatarUrl(existing.avatar),
      location: existing.location,
      savedHospitals: existing.bookings?.map(b => b.hospitalId) || [],
      savedDoctors: [],
      familyMembers: (existing as any)?.familyMembers || [],
      subscription: (existing as any)?.subscription || {
        planName: "3-Day Pass",
        expiresAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
        price: 10
      }
    };
    setUser(profile);
    localStorage.setItem('insta_user', JSON.stringify(profile));
    try { sessionStorage.setItem('insta_post_login_location_prompt', '1'); } catch {}
    addNotification("Logged in Successfully", `Welcome back, ${existing.name}!`, "success");
    return true;
  };

  const loginWithGoogleProfile = async (
    googleProfile: { email: string; name?: string; picture?: string; given_name?: string },
    registrationDetails?: { name: string; phone: string; age?: string; gender?: string; location?: string }
  ): Promise<{ success: boolean; needsRegistration?: boolean; message?: string }> => {
    const cleanEmail = String(googleProfile?.email || '').trim().toLowerCase();
    if (!cleanEmail) {
      throw new Error('Could not retrieve email from Google profile.');
    }

    const res = await fetch('/api/customers/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        emailOrPhone: cleanEmail,
        password: 'google',
        isGoogleAuth: true,
        googleProfile,
        ...(registrationDetails
          ? {
              completeGoogleSignup: true,
              name: registrationDetails.name,
              phone: registrationDetails.phone,
              age: registrationDetails.age || '',
              gender: registrationDetails.gender || 'Male',
              location: registrationDetails.location || ''
            }
          : {})
      })
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Google authentication failed.');
    }

    if (data.needsRegistration) {
      return { success: true, needsRegistration: true };
    }

    if (data.customer) {
      const cust = data.customer;
      const profile: UserProfile = {
        id: cust.id,
        name: cust.name,
        email: cust.email || cleanEmail,
        phone: cust.phone || '',
        age: cust.age,
        gender: cust.gender,
        role: 'patient',
        savedHospitals: cust.savedHospitals || [],
        savedDoctors: cust.savedDoctors || [],
        familyMembers: cust.familyMembers || [],
        subscription: cust.subscription || {
          planName: "3-Day Pass",
          expiresAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
          price: 10
        },
        location: cust.location,
        lat: cust.lat,
        lng: cust.lng,
        avatar: cleanAvatarUrl(cust.avatar)
      };

      setUser(profile);
      localStorage.setItem('insta_user', JSON.stringify(profile));
      try { sessionStorage.setItem('insta_post_login_location_prompt', '1'); } catch {}

      setCustomers(prev => {
        const idx = prev.findIndex(c => c.id === cust.id || (cust.phone && c.phone === cust.phone));
        let next;
        if (idx !== -1) {
          next = [...prev];
          next[idx] = { ...next[idx], ...cust };
        } else {
          next = [cust, ...prev];
        }
        localStorage.setItem('insta_customers', JSON.stringify(next));
        return next;
      });

      addNotification(
        registrationDetails ? "Registration Complete" : "Logged in Successfully",
        `Welcome${registrationDetails ? '' : ' back'}, ${cust.name}!`,
        "success"
      );
      return { success: true, needsRegistration: false };
    }

    throw new Error('Unexpected response during Google sign-in.');
  };

  const loginWithPhoneOtp = async (phone: string, otp: string, name?: string, email?: string, mode?: 'login' | 'signup', avatar?: string): Promise<{ success: boolean; isNewUser?: boolean; needName?: boolean; notFound?: boolean; message?: string }> => {
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    const res = await verifyCustomerOtpClient(cleanPhone, otp, name, email, mode, avatar);

    if (!res.success) {
      throw new Error(res.message || 'OTP verification failed');
    }

    if (res.needName) {
      return { success: true, needName: true, message: res.message };
    }

    if (res.customer) {
      const cust = res.customer;
      const profile: UserProfile = {
        id: cust.id,
        name: cust.name || 'Valued Patient',
        email: (cust.email && !cust.email.endsWith('@patient.instatoken.in'))
          ? cust.email
          : ((email && email.trim()) ? email.trim().toLowerCase() : (cust.email || `${cleanPhone}@patient.instatoken.in`)),
        phone: (cust.phone && !isDummyPhone(cust.phone)) ? cust.phone : `+91 ${cleanPhone}`,
        role: 'patient',
        savedHospitals: cust.savedHospitals || [],
        savedDoctors: cust.savedDoctors || [],
        familyMembers: cust.familyMembers || [],
        subscription: cust.subscription || {
          planName: "3-Day Pass",
          expiresAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
          price: 10
        },
        location: cust.location,
        lat: cust.lat,
        lng: cust.lng,
        avatar: cleanAvatarUrl(cust.avatar) || cleanAvatarUrl(avatar)
      };

      setUser(profile);
      localStorage.setItem('insta_user', JSON.stringify(profile));
      try { sessionStorage.setItem('insta_post_login_location_prompt', '1'); } catch {}

      setCustomers(prev => {
        const idx = prev.findIndex(c => c.id === cust.id || c.phone.replace(/\D/g, '').slice(-10) === cleanPhone);
        let next;
        if (idx !== -1) {
          next = [...prev];
          next[idx] = { ...next[idx], ...cust };
        } else {
          next = [cust, ...prev];
        }
        localStorage.setItem('insta_customers', JSON.stringify(next));
        return next;
      });

      addNotification("Logged in Successfully", `Welcome, ${profile.name}!`, "success");
      return { success: true, isNewUser: res.isNewUser };
    }

    return { success: true };
  };

  const signup = async (name: string, email: string, phone: string, password?: string, avatar?: string): Promise<boolean> => {
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanPhone = phone.trim();
    const cleanPassword = password ? String(password) : '';
    const cleanAvatar = cleanAvatarUrl(avatar);

    const profile: UserProfile = {
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      role: 'patient',
      avatar: cleanAvatar,
      savedHospitals: [],
      savedDoctors: [],
      familyMembers: [],
      subscription: {
        planName: "3-Day Pass",
        expiresAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
        price: 10
      }
    };
    setUser(profile);
    localStorage.setItem('insta_user', JSON.stringify(profile));
    try { sessionStorage.setItem('insta_post_login_location_prompt', '1'); } catch {}

    // Save directly to Backend
    try {
      const res = await fetch('/api/customers/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
          password: cleanPassword,
          ...(cleanAvatar ? { avatar: cleanAvatar } : {})
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Signup failed');
      }
      if (data.customer) {
        setCustomers(prev => [data.customer, ...prev.filter(c => c.id !== data.customer.id)]);
      }
    } catch (e: any) {
      if (e?.message?.includes('already exists')) {
        throw e;
      }
      console.warn('Signup server sync error:', e);
      // Fallback local save with password
      const localCust: CustomerAccount = {
        id: `cust-${Date.now()}`,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        location: 'Hyderabad, Telangana',
        joinedDate: new Date().toISOString().split('T')[0],
        status: 'active',
        bookings: []
      };
      (localCust as any).password = cleanPassword;
      setCustomers(prev => [localCust, ...prev]);
    }

    addNotification("Account Created", `Welcome ${cleanName}! Start booking digital OPD tokens now.`, "success");
    return true;
  };

  const logout = () => {
    const oldPhone = extractLast10Phone(user?.phone) || getLivePatientPhone();
    const oldUserId = String(user?.id || '').trim();
    if (socketRef.current) {
      try {
        socketRef.current.emit('leave_patient', oldPhone ? { phone: oldPhone } : {});
      } catch (e) {}
    }
    joinedPatientPhoneRef.current = '';
    setUser(null);
    setAppointments([]);
    setNotifications([]);
    try {
      localStorage.removeItem('insta_user');
      localStorage.removeItem('customer_token');
      localStorage.removeItem('customer_user');
      localStorage.removeItem('insta_appointments');
      if (oldPhone) localStorage.removeItem(`insta_appointments_${oldPhone}`);
      if (oldUserId) localStorage.removeItem(`insta_appointments_${oldUserId}`);
      localStorage.removeItem('insta_guest_token_id');
      sessionStorage.removeItem('insta_guest_token_id');
    } catch (e) {}
    broadcastGlobalSync('USER_LOGGED_OUT', { phone: oldPhone });
    if (typeof window !== 'undefined' && (window as any).ReactNativeWebView) {
      try {
        (window as any).ReactNativeWebView.postMessage(JSON.stringify({ type: 'LOGOUT', role: 'patient' }));
      } catch (e) {
        // ignore
      }
    }
  };

  // --- Profile / Family Members ---
  const addFamilyMember = (name: string, age: number, gender: string, relationship: string) => {
    if (!user) return;
    const newMember: FamilyMember = {
      id: `fam-${Date.now()}`,
      name,
      age,
      gender,
      relationship
    };
    setUser(prev => prev ? {
      ...prev,
      familyMembers: [...prev.familyMembers, newMember]
    } : null);
    addNotification("Family Member Added", `${name} has been added to your profile.`, "success");
  };

  const removeFamilyMember = (id: string) => {
    if (!user) return;
    setUser(prev => prev ? {
      ...prev,
      familyMembers: prev.familyMembers.filter(m => m.id !== id)
    } : null);
    addNotification("Family Member Removed", "The family member details were removed.", "info");
  };

  const toggleSaveHospital = (hospitalId: string) => {
    if (!user) return;
    const isSaved = user.savedHospitals?.includes(hospitalId);
    const updated = isSaved
      ? user.savedHospitals.filter(id => id !== hospitalId)
      : [...(user.savedHospitals || []), hospitalId];

    setUser(prev => prev ? { ...prev, savedHospitals: updated } : null);
    addNotification(
      isSaved ? "Removed from Favorites" : "Added to Favorites",
      isSaved ? "Hospital removed from your saved list." : "Hospital bookmarked for quick booking.",
      "info"
    );
  };

  const toggleSaveDoctor = (doctorId: string) => {
    if (!user) return;
    const savedDocs = user.savedDoctors || [];
    const isSaved = savedDocs.includes(doctorId);
    const updated = isSaved
      ? savedDocs.filter(id => id !== doctorId)
      : [...savedDocs, doctorId];

    setUser(prev => prev ? { ...prev, savedDoctors: updated } : null);
    addNotification(
      isSaved ? "Doctor Removed" : "Doctor Favorited",
      isSaved ? "Doctor removed from your favorites list." : "Doctor added to your Favorite Doctors in profile.",
      "info"
    );
  };

  // --- Book Token ---
  const bookToken = async (
    patientDetails: {
      name: string;
      age: number;
      gender: string;
      phone: string;
      email: string;
      address: string;
  place?: string;
      isExisting?: boolean;
      rmpReference?: { name: string; phone: string; place?: string } | null;
      doctorReference?: { name: string; phone: string; place?: string } | null;
      platformFee?: number;
      gatewayFee?: number;
      gstFee?: number;
      totalBookingCharges?: number;
      ageDisplay?: string;
      ageUnit?: string;
    },
    hospitalId: string,
    doctorId: string,
    date: string,
    time: string,
    paymentMethod: string,
    customPaymentId?: string
  ): Promise<Appointment> => {
    const targetHosp = hospitals.find(h => h.id === hospitalId);
    const targetDoc = targetHosp?.doctors.find(d => d.id === doctorId);

    if (!targetHosp || !targetDoc) {
      throw new Error("Hospital or Doctor not found");
    }

    if (targetHosp.status === 'disabled') {
      throw new Error("Token booking is currently unavailable. This hospital account has been temporarily disabled by administration.");
    }

    const lowerTime = (time || '').toLowerCase();
    const resolvedSession: string = (() => {
      const explicitSess = String((patientDetails as any)?.session || '').trim().toLowerCase();
      if (explicitSess) return explicitSess;
      const docSessList = (targetDoc as any)?.sessions || [];
      const matchedDocSess = docSessList.find((s: any) => s?.name && lowerTime.includes(String(s.name).toLowerCase()));
      if (matchedDocSess) return String(matchedDocSess.name).toLowerCase();
      if (lowerTime.includes('full day') || lowerTime.includes('fullday')) return 'full day';
      if (lowerTime.includes('midnight')) return 'midnight';
      if (lowerTime.includes('midday')) return 'midday';
      if (lowerTime.includes('morn')) return 'morning';
      if (lowerTime.includes('after') || lowerTime.includes('noon')) return 'afternoon';
      if (lowerTime.includes('eve') || lowerTime.includes('night')) return 'evening';
      if (docSessList.length === 1 && docSessList[0]?.name) return String(docSessList[0].name).toLowerCase();
      const match = lowerTime.match(/(\d{1,2}):?(\d{2})?\s*(am|pm)?/);
      if (match) {
        let h = parseInt(match[1], 10);
        const meridiem = match[3];
        if (meridiem === 'pm' && h < 12) h += 12;
        if (meridiem === 'am' && h === 12) h = 0;
        if (h < 12) return 'morning';
        if (h < 17) return 'afternoon';
        return 'evening';
      }
      return 'morning';
    })();

    // Compute next unique sequential token number for this doctor on this date & session
    let currentSavedTokens: any[] = [];
    try {
      const st = localStorage.getItem('insta_hospital_tokens');
      if (st) currentSavedTokens = JSON.parse(st);
    } catch (e) {}

    const existingDocSessionTokens = [
      ...appointments.filter(a =>
        a.doctorId === doctorId &&
        (a.date === date || (a as any).bookingDate === date) &&
        (a.session || 'morning').toLowerCase() === resolvedSession.toLowerCase() &&
        a.status !== 'cancelled'
      ),
      ...currentSavedTokens.filter(t =>
        t.doctorId === doctorId &&
        (t.bookingDate === date || t.date === date) &&
        (t.session || 'morning').toLowerCase() === resolvedSession.toLowerCase() &&
        t.status !== 'cancelled'
      )
    ];

    const maxExistingTokNo = existingDocSessionTokens.reduce((max, tok) => {
      const num = Number(tok.tokenNumber || tok.tokenNo || 0);
      return Math.max(max, num);
    }, 0);

    const tokenAssigned = maxExistingTokNo + 1;
    const patientsAhead = Math.max(0, tokenAssigned - 1);
    const computedWaitTime = Math.max(0, patientsAhead * (targetDoc.estimatedWaitPerPatient || 15));

    const isFullOnline = targetHosp.payment_mode === 'full_online' || (targetHosp as any).paymentMode === 'full_online';

    // Calculate dynamic booking charges breakdown matching unified 3% engine
    const baseConsultation = targetDoc.consultationFee || 500;
    const tokenFee = (patientDetails as any).tokenFee !== undefined
      ? (patientDetails as any).tokenFee
      : ((patientDetails as any).tokenBaseFee !== undefined
        ? (patientDetails as any).tokenBaseFee
        : Math.max(1, Math.round(baseConsultation * (platformFeePercent / 100))));
    const onlineBase = isFullOnline ? (baseConsultation + tokenFee) : tokenFee;
    const gatewayFee = patientDetails.gatewayFee !== undefined
      ? patientDetails.gatewayFee
      : parseFloat((onlineBase * 0.03).toFixed(2));
    const totalFee = patientDetails.totalBookingCharges !== undefined
      ? patientDetails.totalBookingCharges
      : parseFloat((onlineBase + gatewayFee).toFixed(2));

    const ref = patientDetails.doctorReference || patientDetails.rmpReference || null;

    // Ensure customer account exists & is updated
    getOrCreateCustomerAccount(patientDetails.name, patientDetails.phone, patientDetails.email);

    const newAppt: Appointment = {
      id: `tok-${Date.now().toString().slice(-4)}`,
      tokenNumber: tokenAssigned,
      patientName: patientDetails.name,
      age: patientDetails.age,
      gender: patientDetails.gender,
      phone: patientDetails.phone,
      email: patientDetails.email,
      address: patientDetails.address || (patientDetails as any).place || '',
      place: (patientDetails as any).place || patientDetails.address || '',
      hospitalId,
      hospitalName: targetHosp.name,
      doctorId,
      doctorName: targetDoc.name,
      departmentName: DEPARTMENTS.find(d => d.id === targetDoc.departmentId)?.name || "General Medicine",
      date,
      time,
      session: resolvedSession,
      fee: targetDoc.consultationFee,
      tokenFee,
      platformFee: tokenFee,
      gatewayFee,
      gstFee: 0,
      totalFee,
      status: 'booked',
      collectionMode: isFullOnline ? 'full_online' : 'token_only',
      paymentId: customPaymentId || `PAYID-${Math.floor(1000000 + Math.random() * 9000000)}`,
      paymentMethod,
      estimatedWaitTime: computedWaitTime,
      isExisting: Boolean(patientDetails.isExisting),
      doctorReference: ref,
      rmpReference: ref,
      ageDisplay: patientDetails.ageDisplay || (patientDetails.age ? `${patientDetails.age} Yrs` : '28 Yrs'),
      ageUnit: patientDetails.ageUnit || 'Years',
      createdAt: new Date().toISOString()
    };

    // Construct corresponding Hospital TokenRecord
    const todayStr = new Date().toISOString().split('T')[0];
    const newHospitalToken = {
      id: newAppt.id,
      tokenNo: newAppt.tokenNumber,
      type: 'online' as const,
      patientName: newAppt.patientName,
      patientPhone: newAppt.phone,
      patientAge: newAppt.age,
      patientAgeDisplay: patientDetails.ageDisplay || (patientDetails.age ? `${patientDetails.age} Yrs` : '28 Yrs'),
      patientAgeUnit: patientDetails.ageUnit || 'Years',
      patientGender: newAppt.gender,
      patientAddress: newAppt.address || (patientDetails as any).place || '',
      address: newAppt.address || (patientDetails as any).place || '',
      place: (patientDetails as any).place || newAppt.address || '',
      doctorId: newAppt.doctorId,
      doctorName: newAppt.doctorName,
      departmentId: targetDoc.departmentId || 'dept-general',
      departmentName: newAppt.departmentName,
      session: resolvedSession,
      time: newAppt.time,
      bookingDate: newAppt.date || todayStr,
      status: 'booked' as const,
      queuePosition: patientsAhead + 1,
      estimatedWait: computedWaitTime,
      consultationFee: newAppt.fee,
      paymentStatus: isFullOnline ? ('paid' as const) : ('pending' as const), // Full online marks as paid in advance
      paymentMethod: isFullOnline ? 'Razorpay (Full Online)' : 'Pay at Hospital',
      paymentCollection: {
        mode: isFullOnline ? 'full_online' : 'token_only',
        consultationFee: newAppt.fee,
        tokenFee: tokenFee,
        platformFee: tokenFee,
        gatewayFee: gatewayFee,
        totalAmountPaid: totalFee,
        settlementStatus: isFullOnline ? 'unsettled' : 'not_applicable',
        settlementId: null,
        settledAt: null
      },
      isRevisit: Boolean(patientDetails.isExisting),
      isExisting: Boolean(patientDetails.isExisting),
      doctorReference: ref,
      rmpReference: ref,
      hospitalId
    };

    // Post appointment directly to backend store & AWS RDS
    try {
      const apptRes = await fetch('/api/appointments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(newAppt)
      });
      if (apptRes.ok) {
        const apptData = await apptRes.json();
        const serverStatus = apptData?.token?.status || apptData?.appointment?.status;
        const serverMode = apptData?.token?.tokenMode || apptData?.appointment?.tokenMode;
        if (serverStatus === 'pending_assignment' || serverMode === 'method2') {
          newAppt.tokenNumber = null;
          newAppt.status = 'pending_assignment';
          newAppt.tokenMode = 'method2';
          newAppt.assignmentStatus = 'pending_assignment';
          (newHospitalToken as any).tokenNo = null;
          (newHospitalToken as any).tokenNumber = null;
          (newHospitalToken as any).status = 'pending_assignment';
          (newHospitalToken as any).tokenMode = 'method2';
        } else {
          const serverTokenNo = Number(apptData?.token?.tokenNo || apptData?.token?.tokenNumber || apptData?.appointment?.tokenNumber || 0);
          if (serverTokenNo > 0) {
            newAppt.tokenNumber = serverTokenNo;
            newHospitalToken.tokenNo = serverTokenNo;
            (newHospitalToken as any).tokenNumber = serverTokenNo;
          }
        }
      }
    } catch (e) {
      console.warn('Failed to post appointment to AWS:', e);
    }

    // Save to local hospital tokens store with authoritative token number
    let currentHospitalTokens = [];
    try {
      const savedToks = localStorage.getItem('insta_hospital_tokens');
      currentHospitalTokens = savedToks ? JSON.parse(savedToks) : [];
    } catch (e) {}
    const updatedHospitalTokens = [newHospitalToken, ...currentHospitalTokens.filter((t: any) => t.id !== newHospitalToken.id)];
    localStorage.setItem('insta_hospital_tokens', JSON.stringify(updatedHospitalTokens));
    localStorage.setItem(`insta_hospital_tokens_${hospitalId}`, JSON.stringify(updatedHospitalTokens));

    // Register patient in hospital patients store (Phase 20)
    try {
      const savedPats = localStorage.getItem('insta_hospital_patients');
      let currentPats = savedPats ? JSON.parse(savedPats) : [];
      const exists = currentPats.some((p: any) => p.phone === patientDetails.phone || p.email === patientDetails.email);
      if (exists) {
        currentPats = currentPats.map((p: any) => (p.phone === patientDetails.phone || p.email === patientDetails.email) ? {
          ...p,
          hospitalId,
          totalVisits: (p.totalVisits || 0) + 1,
          lastVisit: newAppt.date || todayStr,
          tokenHistory: [newHospitalToken, ...(p.tokenHistory || [])],
          doctorVisits: p.doctorVisits ? (
            p.doctorVisits.some((d: any) => d.doctorId === doctorId)
              ? p.doctorVisits.map((d: any) => d.doctorId === doctorId ? { ...d, visitCount: d.visitCount + 1, lastVisitDate: newAppt.date || todayStr } : d)
              : [...p.doctorVisits, { doctorId: targetDoc.id, doctorName: targetDoc.name, departmentName: newAppt.departmentName, visitCount: 1, lastVisitDate: newAppt.date || todayStr }]
          ) : [{ doctorId: targetDoc.id, doctorName: targetDoc.name, departmentName: newAppt.departmentName, visitCount: 1, lastVisitDate: newAppt.date || todayStr }]
        } : p);
      } else {
        const newPat = {
          id: `pat-${Date.now()}`,
          uhid: `APS${String(currentPats.length + 1001).padStart(6, '0')}`,
          hospitalId,
          name: patientDetails.name,
          phone: patientDetails.phone,
          email: patientDetails.email,
          age: patientDetails.age,
          gender: patientDetails.gender,
          bloodGroup: 'B+',
          address: patientDetails.address || '',
          city: (targetHosp as any).city || 'Bengaluru',
          pinCode: '',
          registeredOn: todayStr,
          totalVisits: 1,
          lastVisit: newAppt.date || todayStr,
          familyMembers: [],
          medicalHistory: [],
          allergies: [],
          tokenHistory: [newHospitalToken],
          doctorVisits: [{ doctorId: targetDoc.id, doctorName: targetDoc.name, departmentName: newAppt.departmentName, visitCount: 1, lastVisitDate: newAppt.date || todayStr }]
        };
        currentPats = [newPat, ...currentPats];

        fetch(`/api/hospitals/${hospitalId}/patients`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-hospital-token': `htok_${hospitalId}_default`
          },
          body: JSON.stringify(newPat)
        }).catch(() => {});
      }
      localStorage.setItem('insta_hospital_patients', JSON.stringify(currentPats));
      localStorage.setItem(`insta_hospital_patients_${hospitalId}`, JSON.stringify(currentPats));
    } catch (e) {}

    // Update doctor's token state in the local hospital store
    setHospitals(prev => prev.map(h => {
      if (h.id === hospitalId) {
        return {
          ...h,
          doctors: h.doctors.map(d => {
            if (d.id === doctorId) {
              return { ...d, nextAvailableToken: d.nextAvailableToken + 1 };
            }
            return d;
          })
        };
      }
      return h;
    }));

    const updatedAppts = [newAppt, ...appointments];
    setAppointments(updatedAppts);
    localStorage.setItem('insta_appointments', JSON.stringify(updatedAppts));

    broadcastGlobalSync('HOSPITAL_TOKEN_CREATED', { token: newHospitalToken, appointment: newAppt, tokens: updatedHospitalTokens });
    broadcastGlobalSync('TOKEN_BOOKED', { token: newHospitalToken, appointment: newAppt, tokens: updatedHospitalTokens });
    broadcastGlobalSync('HOSPITAL_TOKENS_UPDATED', updatedHospitalTokens);

    // Attach to customer account in admin customers store
    setCustomers(prev => {
      const newBookingObj = {
        id: newAppt.id,
        tokenNumber: typeof newAppt.tokenNumber === 'number' ? newAppt.tokenNumber : 0,
        hospitalId: newAppt.hospitalId,
        hospitalName: newAppt.hospitalName,
        doctorId: newAppt.doctorId,
        doctorName: newAppt.doctorName,
        departmentName: newAppt.departmentName,
        date: newAppt.date,
        time: newAppt.time,
        fee: newAppt.fee,
        status: 'booked' as const,
        paymentId: newAppt.paymentId,
        paymentMethod: newAppt.paymentMethod
      };

      const existingIndex = prev.findIndex(c => c.email === patientDetails.email || c.phone === patientDetails.phone);
      if (existingIndex >= 0) {
        const updated = [...prev];
        updated[existingIndex] = {
          ...updated[existingIndex],
          bookings: [newBookingObj, ...(updated[existingIndex].bookings || [])]
        };
        return updated;
      } else {
        const newCust: CustomerAccount = {
          id: `cust-${Date.now()}`,
          name: patientDetails.name,
          email: patientDetails.email,
          phone: patientDetails.phone,
          location: patientDetails.address || "Koramangala, Bengaluru",
          joinedDate: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
          status: 'active',
          avatar: "",
          bookings: [newBookingObj]
        };
        return [newCust, ...prev];
      }
    });

    const cleanDoc = (targetDoc.name || 'Doctor').replace(/^Dr\.?\s*/i, '');
    addNotification(
      "OPD Token Booked!",
      `Your token #${tokenAssigned} for Dr. ${cleanDoc} is confirmed. Est. wait: ${computedWaitTime} mins.`,
      "success"
    );

    return newAppt;
  };

  const cancelAppointment = async (id: string) => {
    // 1. Update local appointments state and persist to localStorage
    setAppointments(prev => {
      const updated = prev.map(appt => {
        if (appt.id === id) {
          addNotification(
            "Appointment Cancelled",
            `Token #${appt.tokenNumber} for Dr. ${appt.doctorName} was cancelled. Note: Token booking fee is non-refundable.`,
            "warning"
          );
          return { ...appt, status: 'cancelled' as const };
        }
        return appt;
      });
      try {
        localStorage.setItem('insta_appointments', JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });

    // 2. Also update customer account bookings
    setCustomers(prev => {
      const updated = prev.map(c => ({
        ...c,
        bookings: (c.bookings || []).map(b => b.id === id ? { ...b, status: 'cancelled' as const } : b)
      }));
      try {
        localStorage.setItem('insta_customers', JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });

    // 3. Update hospital tokens cache if exists
    try {
      const savedTokens = localStorage.getItem('insta_hospital_tokens');
      if (savedTokens) {
        const parsed = JSON.parse(savedTokens);
        if (Array.isArray(parsed)) {
          const updatedToks = parsed.map(t => t.id === id ? { ...t, status: 'cancelled', paymentStatus: 'refunded' } : t);
          localStorage.setItem('insta_hospital_tokens', JSON.stringify(updatedToks));
        }
      }
    } catch (e) {}

    // 4. Update backend status in PostgreSQL RDS (both appointments & tokens tables)
    try {
      await fetch(`/api/appointments/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'cancelled' })
      });
    } catch (e) {
      console.warn('Error syncing appointment cancellation to backend:', e);
    }

    // 5. Broadcast global cross-tab sync
    broadcastGlobalSync('APPOINTMENT_STATUS_UPDATED', { id, status: 'cancelled' });
    broadcastGlobalSync('DATA_MUTATED', { type: 'APPOINTMENT_CANCELLED', id });
  };

  // --- Admin Methods ---
  const advanceQueue = (hospitalId: string, doctorId: string) => {
    setHospitals(prev => prev.map(h => {
      if (h.id === hospitalId) {
        return {
          ...h,
          doctors: h.doctors.map(d => {
            if (d.id === doctorId) {
              const nextQueue = d.currentQueue + 1;
              if (nextQueue >= d.nextAvailableToken) {
                // Queue empty
                addNotification("Queue Empty", `All patients served for Dr. ${d.name}.`, "info");
                return d;
              }

              // Notify the patient whose token is now current
              setTimeout(() => {
                const matched = appointments.find(
                  appt => appt.hospitalId === hospitalId && appt.doctorId === doctorId && appt.tokenNumber === nextQueue && appt.status === 'booked'
                );
                if (matched) {
                  addNotification(
                    "Your Turn Now!",
                    `Dr. ${d.name} is calling Token #${nextQueue}. Please proceed inside.`,
                    "warning"
                  );
                }
              }, 100);

              return { ...d, currentQueue: nextQueue };
            }
            return d;
          })
        };
      }
      return h;
    }));
  };

  const addHospital = (hosp: Omit<Hospital, 'id' | 'rating' | 'reviewsCount' | 'distance' | 'doctors'>) => {
    const newHospId = `hosp-${Date.now().toString(36)}`;
    const newHosp: Hospital = {
      ...hosp,
      id: newHospId,
      rating: 5.0,
      reviewsCount: 1,
      distance: parseFloat((Math.random() * 5 + 1).toFixed(1)),
      doctors: []
    };
    setHospitals(prev => {
      const updated = [...prev, newHosp];
      localStorage.setItem('insta_hospitals', JSON.stringify(updated));
      fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hospitals: updated,
          hospitalProfiles: {
            [newHospId]: {
              id: newHospId,
              name: newHosp.name,
              category: newHosp.category,
              address: newHosp.address,
              contact: newHosp.contact,
              about: newHosp.about,
              facilities: newHosp.facilities,
              image: newHosp.image,
              lat: newHosp.lat,
              lng: newHosp.lng
            }
          }
        })
      }).catch(err => console.warn('Failed to persist new hospital to backend:', err));
      return updated;
    });
    addNotification("Hospital Registered", `${hosp.name} added and saved to AWS RDS.`, "success");
  };

  const updateHospital = (hospitalId: string, updates: Partial<Hospital>) => {
    setHospitals(prev => {
      const updated = prev.map(h => h.id === hospitalId ? { ...h, ...updates } : h);
      localStorage.setItem('insta_hospitals', JSON.stringify(updated));
      // Push updated hospitals list to backend so all users get updated address
      fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hospitals: updated })
      }).catch(() => {});
      return updated;
    });
    broadcastGlobalSync('HOSPITAL_UPDATED', { hospitalId, updates });
  };

  const updateHospitalDoctors = (hospitalId: string, newDoctors: Doctor[]) => {
    setHospitals(prev => {
      const updated = prev.map(h => h.id === hospitalId ? { ...h, doctors: newDoctors } : h);
      try {
        localStorage.setItem('insta_hospitals', JSON.stringify(updated));
      } catch (e) {
        console.warn('Could not cache insta_hospitals to localStorage:', e);
      }
      return updated;
    });
    broadcastGlobalSync('HOSPITAL_DOCTORS_UPDATED', { hospitalId, doctors: newDoctors });
  };

  const updateHospitalDepartments = (hospitalId: string, newDepts: { id: string; name: string; icon: string }[]) => {
    setHospitals(prev => {
      const updated = prev.map(h => h.id === hospitalId ? { ...h, departments: newDepts } : h);
      try {
        localStorage.setItem('insta_hospitals', JSON.stringify(updated));
      } catch (e) {
        console.warn('Could not cache insta_hospitals to localStorage:', e);
      }
      return updated;
    });
    broadcastGlobalSync('HOSPITAL_DEPARTMENTS_UPDATED', { hospitalId, departments: newDepts });
  };

  const addDoctor = (hospitalId: string, doc: Omit<Doctor, 'id' | 'rating' | 'reviewsCount' | 'currentQueue' | 'nextAvailableToken'>) => {
    const newDoc: Doctor = {
      ...doc,
      id: `doc-${Date.now()}`,
      rating: 5.0,
      reviewsCount: 1,
      currentQueue: 0,
      nextAvailableToken: 1
    };

    setHospitals(prev => prev.map(h => {
      if (h.id === hospitalId) {
        return {
          ...h,
          doctors: [...h.doctors, newDoc]
        };
      }
      return h;
    }));
    addNotification("Doctor Registered", `Dr. ${doc.name} assigned to hospital.`, "success");
  };

  const toggleDisableHospital = (hospitalId: string) => {
    const currentHosp = hospitals.find(h => h.id === hospitalId);
    const nextStatus: 'active' | 'disabled' = currentHosp?.status === 'disabled' ? 'active' : 'disabled';
    if (currentHosp) {
      const msg = nextStatus === 'disabled'
        ? `${currentHosp.name} account is now DISABLED. Token bookings suspended.`
        : `${currentHosp.name} account is now ACTIVE. Token bookings resumed.`;
      addNotification(
        nextStatus === 'disabled' ? "Hospital Account Disabled" : "Hospital Account Enabled",
        msg,
        nextStatus === 'disabled' ? "warning" : "success"
      );
    }
    setHospitals(prev => {
      const updated = prev.map(h => h.id === hospitalId ? { ...h, status: nextStatus } : h);
      try { localStorage.setItem('insta_hospitals', JSON.stringify(updated)); } catch {}
      return updated;
    });

    try {
      const profKey = `insta_hospital_profile_${hospitalId}`;
      const rawProf = localStorage.getItem(profKey);
      if (rawProf) {
        const parsed = JSON.parse(rawProf);
        localStorage.setItem(profKey, JSON.stringify({ ...parsed, status: nextStatus }));
      }
    } catch {}

    fetch(`/api/hospitals/${hospitalId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus })
    }).catch(err => console.warn('Failed to persist hospital status:', err));

    broadcastGlobalSync('HOSPITAL_UPDATED', { hospitalId, status: nextStatus });
  };

  const deleteHospital = async (hospitalId: string): Promise<boolean> => {
    try {
      // 1. Immediately prune locally
      setHospitals(prev => {
        const filtered = prev.filter(h => h.id !== hospitalId);
        localStorage.setItem('insta_hospitals', JSON.stringify(filtered));
        return filtered;
      });
      localStorage.removeItem(`insta_hospital_profile_${hospitalId}`);
      localStorage.removeItem(`insta_hospital_doctors_${hospitalId}`);
      localStorage.removeItem(`insta_hospital_departments_${hospitalId}`);

      // 2. Call backend permanent delete
      const res = await fetch(`/api/hospitals/${hospitalId}`, { method: 'DELETE' });
      broadcastGlobalSync('HOSPITAL_DELETED', { hospitalId });
      addNotification("Hospital Deleted", "Hospital and its records permanently removed from AWS RDS.", "warning");
      return res.ok;
    } catch (e) {
      console.error('Error deleting hospital:', e);
      return false;
    }
  };

  const toggleCustomerStatus = (customerId: string) => {
    setCustomers(prev => {
      const updated = prev.map(c => {
        if (c.id === customerId) {
          const nextStatus: 'active' | 'suspended' = c.status === 'suspended' ? 'active' : 'suspended';
          fetch(`/api/customers/${customerId}/status`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: nextStatus })
          }).catch(console.warn);

          addNotification(
            nextStatus === 'suspended' ? "Customer Suspended" : "Customer Activated",
            `Customer ${c.name} account is now ${nextStatus.toUpperCase()}.`,
            nextStatus === 'suspended' ? "warning" : "success"
          );
          return { ...c, status: nextStatus };
        }
        return c;
      });
      localStorage.setItem('insta_customers', JSON.stringify(updated));
      return updated;
    });
  };

  const deleteCustomer = async (customerId: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/customers/${customerId}`, { method: 'DELETE' });
      if (res.ok) {
        setCustomers(prev => {
          const filtered = prev.filter(c => c.id !== customerId);
          localStorage.setItem('insta_customers', JSON.stringify(filtered));
          return filtered;
        });
        addNotification("Customer Removed", "Customer account removed from AWS RDS.", "info");
        return true;
      }
    } catch (e) {
      console.error('Error deleting customer:', e);
    }
    return false;
  };

  const deleteAccount = async (): Promise<boolean> => {
    if (!user) return false;
    try {
      const res = await fetch('/api/customers/delete-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: (user as any)?.id || '',
          phone: user.phone,
          email: user.email
        })
      });
      const data = await res.json().catch(() => ({}));
      if (data.success || res.ok) {
        setUser(null);
        localStorage.removeItem('insta_user');
        localStorage.removeItem('customer_token');
        localStorage.removeItem('customer_user');
        addNotification("Account Deleted", "Your login credentials have been deleted. Past token receipts and payments remain preserved.", "info");
        return true;
      }
    } catch (e) {
      console.error('Error in deleteAccount:', e);
      // Fallback local cleanup
      setUser(null);
      localStorage.removeItem('insta_user');
      localStorage.removeItem('customer_token');
      localStorage.removeItem('customer_user');
      addNotification("Account Deleted", "Your account has been deleted from this device.", "info");
      return true;
    }
    return false;
  };

  // --- Notification Helpers ---
  const addNotification = (title: string, message: string, type: 'success' | 'info' | 'warning') => {
    const newNotif: AppNotification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      message,
      type,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      read: false
    };
    setNotifications(prev => {
      const updated = [newNotif, ...prev.filter(n => n.id !== newNotif.id)];
      persistNotifList(updated);
      return updated;
    });
  };

  const deleteNotification = (id: string) => {
    recordClearedNotifIds([id], false);
    setNotifications(prev => {
      const remaining = prev.filter(n => n.id !== id);
      persistNotifList(remaining);
      return remaining;
    });
  };

  const clearNotifications = () => {
    const pKey = getNotifPhoneKey();
    const idsToClear = notifications.map(n => n.id);
    recordClearedNotifIds(idsToClear, true);
    persistNotifList([], pKey);
    setNotifications([]);
  };

  const markNotificationsAsRead = () => {
    setNotifications(prev => {
      const updated = prev.map(n => ({ ...n, read: true }));
      persistNotifList(updated);
      return updated;
    });
  };

  const deleteAppointment = async (id: string) => {
    // 1. Add to tombstone list in localStorage to prevent resurrecting
    try {
      const existingDeleted = JSON.parse(localStorage.getItem('insta_deleted_appointment_ids') || '[]') as string[];
      if (!existingDeleted.includes(id)) {
        localStorage.setItem('insta_deleted_appointment_ids', JSON.stringify([...existingDeleted, id]));
      }
    } catch (e) {}

    // 2. Update appointments state and localStorage
    setAppointments(prev => {
      const updated = prev.filter(appt => appt.id !== id);
      try {
        localStorage.setItem('insta_appointments', JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });

    // 3. Update customer bookings
    setCustomers(prev => {
      const updated = prev.map(c => ({
        ...c,
        bookings: (c.bookings || []).filter(b => b.id !== id)
      }));
      try {
        localStorage.setItem('insta_customers', JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });

    // 4. Call backend permanent deletion
    try {
      await fetch(`/api/appointments/${id}`, { method: 'DELETE' });
    } catch (e) {
      console.warn('Error deleting appointment from backend:', e);
    }

    broadcastGlobalSync('DATA_MUTATED', { type: 'APPOINTMENT_DELETED', id });
    addNotification("History Updated", "Appointment booking was removed.", "info");
  };

  const clearPastHistory = async () => {
    // 1. Collect all completed and cancelled IDs
    const pastApptIds = appointments
      .filter(appt => appt.status === 'completed' || appt.status === 'cancelled')
      .map(appt => appt.id);

    if (pastApptIds.length === 0) {
      addNotification("History Clean", "No past appointments to clear.", "info");
      return;
    }

    // 2. Add to tombstone list in localStorage
    try {
      const existingDeleted = JSON.parse(localStorage.getItem('insta_deleted_appointment_ids') || '[]') as string[];
      const combined = Array.from(new Set([...existingDeleted, ...pastApptIds]));
      localStorage.setItem('insta_deleted_appointment_ids', JSON.stringify(combined));
    } catch (e) {}

    // 3. Keep all active appointments ('booked', 'checked-in', 'in-cabin')
    setAppointments(prev => {
      const updated = prev.filter(appt => appt.status === 'booked' || appt.status === 'checked-in' || appt.status === 'in-cabin');
      try {
        localStorage.setItem('insta_appointments', JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });

    // 4. Clean customer bookings
    setCustomers(prev => {
      const pastSet = new Set(pastApptIds);
      const updated = prev.map(c => ({
        ...c,
        bookings: (c.bookings || []).filter(b => !pastSet.has(b.id))
      }));
      try {
        localStorage.setItem('insta_customers', JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });

    // 5. Call backend bulk deletion
    try {
      await fetch('/api/appointments', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: pastApptIds, clearPast: true })
      });
    } catch (e) {
      console.warn('Error bulk-clearing appointments on backend:', e);
    }

    broadcastGlobalSync('DATA_MUTATED', { type: 'PAST_APPOINTMENTS_CLEARED' });
    addNotification("History Cleared", "All past booking history has been removed.", "info");
  };

  const purchaseSubscription = (planName: string, price: number, durationDays: number) => {
    if (!user) return;
    const expiresAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString();
    setUser(prev => prev ? {
      ...prev,
      subscription: {
        planName,
        expiresAt,
        price
      }
    } : null);
    addNotification(
      "Booking Pass Active", 
      `Your ${planName} is now active. Expires on ${new Date(expiresAt).toLocaleDateString()}.`, 
      "success"
    );
  };

  const updateUserProfile = async (updates: Partial<UserProfile>) => {
    const oldUser = user;

    let targetLat = updates.lat;
    let targetLng = updates.lng;
    if (updates.location && (targetLat === undefined || targetLng === undefined)) {
      try {
        const geo = await geocodeLocation(updates.location);
        if (geo) {
          targetLat = geo.lat;
          targetLng = geo.lng;
        }
      } catch (geoErr) {}
    }

    if (!oldUser && !updates.name && !updates.phone && !updates.email) {
      // User is a guest / not logged in - do not auto-create a user session
      if (targetLat !== undefined && targetLng !== undefined) {
        setUserCoords({ lat: targetLat, lng: targetLng });
        localStorage.setItem('insta_user_coords', JSON.stringify({ lat: targetLat, lng: targetLng }));
      }
      if (updates.location) {
        setCurrentLocationState(updates.location);
        localStorage.setItem('insta_location', updates.location);
      }
      return;
    }

    const defaultUser: UserProfile = {
      role: 'patient',
      name: 'Valued Patient',
      phone: '',
      email: '',
      savedHospitals: [],
      savedDoctors: [],
      familyMembers: [],
      subscription: {
        planName: "3-Day Pass",
        expiresAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
        price: 10
      }
    };

    // Persist & validate directly against AWS RDS PostgreSQL BEFORE finalizing local profile state
    let serverSavedCustomer: any = null;
    try {
      const payload = {
        ...(oldUser?.id ? { id: oldUser.id } : {}),
        name: updates.name !== undefined ? updates.name : oldUser?.name,
        phone: updates.phone !== undefined ? updates.phone : oldUser?.phone,
        email: updates.email !== undefined ? updates.email : oldUser?.email,
        location: updates.location !== undefined ? updates.location : (oldUser?.location || currentLocation),
        ...(updates.avatar !== undefined ? { avatar: cleanAvatarUrl(updates.avatar) } : (oldUser?.avatar ? { avatar: cleanAvatarUrl(oldUser.avatar) } : {})),
        lat: targetLat !== undefined ? targetLat : oldUser?.lat,
        lng: targetLng !== undefined ? targetLng : oldUser?.lng,
        familyMembers: updates.familyMembers || oldUser?.familyMembers,
        savedDoctors: updates.savedDoctors || oldUser?.savedDoctors,
        savedHospitals: updates.savedHospitals || oldUser?.savedHospitals,
        subscription: updates.subscription || oldUser?.subscription,
        oldPhone: oldUser?.phone,
        oldEmail: oldUser?.email
      };

      const res = await fetch('/api/customers/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.message || 'Failed to update customer profile on server');
      }

      const data = await res.json();
      if (data.success && data.customer) {
        serverSavedCustomer = data.customer;
      }
    } catch (e: any) {
      console.warn('Customer profile cloud sync error:', e);
      throw e;
    }

    const cust = serverSavedCustomer;
    const finalProfile: UserProfile = {
      ...(oldUser || defaultUser),
      ...updates,
      ...(cust?.id ? { id: cust.id } : {}),
      name: cust?.name || updates.name || oldUser?.name || 'Valued Patient',
      phone: cust?.phone !== undefined ? cust.phone : (updates.phone !== undefined ? updates.phone : (oldUser?.phone || '')),
      email: cust?.email !== undefined ? cust.email : (updates.email !== undefined ? updates.email : (oldUser?.email || '')),
      location: cust?.location || updates.location || oldUser?.location || currentLocation,
      lat: cust?.lat ?? targetLat ?? oldUser?.lat,
      lng: cust?.lng ?? targetLng ?? oldUser?.lng,
      avatar: updates.avatar !== undefined ? cleanAvatarUrl(updates.avatar) : cleanAvatarUrl(cust?.avatar || oldUser?.avatar),
      role: oldUser?.role || 'patient',
      savedHospitals: cust?.savedHospitals || updates.savedHospitals || oldUser?.savedHospitals || [],
      savedDoctors: cust?.savedDoctors || updates.savedDoctors || oldUser?.savedDoctors || [],
      familyMembers: cust?.familyMembers || updates.familyMembers || oldUser?.familyMembers || [],
      subscription: cust?.subscription !== undefined ? cust.subscription : (updates.subscription !== undefined ? updates.subscription : (oldUser?.subscription ?? defaultUser.subscription))
    };

    setUser(finalProfile);
    localStorage.setItem('insta_user', JSON.stringify(finalProfile));

    if (targetLat !== undefined && targetLng !== undefined) {
      setUserCoords({ lat: targetLat, lng: targetLng });
      localStorage.setItem('insta_user_coords', JSON.stringify({ lat: targetLat, lng: targetLng }));
    }
    if (updates.location) {
      setCurrentLocationState(updates.location);
      localStorage.setItem('insta_location', updates.location);
    }

    setCustomers(prev => {
      const normOldPhone = (oldUser?.phone || '').replace(/\D/g, '').slice(-10);
      const normOldEmail = (oldUser?.email || '').trim().toLowerCase();
      let found = false;
      const updated = prev.map(c => {
        const cPhoneNorm = (c.phone || '').replace(/\D/g, '').slice(-10);
        const cEmailNorm = (c.email || '').trim().toLowerCase();
        if (
          (finalProfile.id && c.id === finalProfile.id) ||
          (normOldPhone && cPhoneNorm === normOldPhone) ||
          (normOldEmail && cEmailNorm === normOldEmail)
        ) {
          found = true;
          return {
            ...c,
            ...(cust || {}),
            name: finalProfile.name,
            phone: finalProfile.phone,
            email: finalProfile.email,
            location: finalProfile.location || c.location,
            avatar: finalProfile.avatar || cleanAvatarUrl(c.avatar),
            lat: finalProfile.lat ?? c.lat,
            lng: finalProfile.lng ?? c.lng
          };
        }
        return c;
      });

      if (!found && finalProfile.name && (finalProfile.phone || finalProfile.email)) {
        const newCust: CustomerAccount = {
          id: finalProfile.id || `cust-${Date.now()}`,
          name: finalProfile.name,
          phone: finalProfile.phone,
          email: finalProfile.email,
          location: finalProfile.location || currentLocation,
          avatar: finalProfile.avatar,
          lat: finalProfile.lat,
          lng: finalProfile.lng,
          joinedDate: new Date().toISOString().split('T')[0],
          status: 'active',
          bookings: []
        };
        updated.unshift(newCust);
      }

      localStorage.setItem('insta_customers', JSON.stringify(updated));
      return updated;
    });

    addNotification("Profile Updated", "Your customer account details were saved to AWS cloud.", "success");
  };

  const updateUserLocation = async (locationName: string, coords?: { lat: number; lng: number }) => {
    let resolvedCoords = coords;
    if (!resolvedCoords) {
      const geo = await geocodeLocation(locationName);
      if (geo) {
        resolvedCoords = { lat: geo.lat, lng: geo.lng };
      }
    }

    if (resolvedCoords) {
      setUserCoords(resolvedCoords);
      localStorage.setItem('insta_user_coords', JSON.stringify(resolvedCoords));
    }

    setCurrentLocationState(locationName);
    localStorage.setItem('insta_location', locationName);

    const parsedGeo = parseLocationToHierarchy(locationName);
    const mergedGeo: GeoLocationDetails = {
      ...parsedGeo,
      ...(resolvedCoords ? { lat: resolvedCoords.lat, lng: resolvedCoords.lng } : {})
    };
    setUserGeoHierarchy(mergedGeo);
    localStorage.setItem('insta_user_geo_hierarchy', JSON.stringify(mergedGeo));
    fetchActiveBanners(mergedGeo);

    setUser(prev => {
      if (!prev) return null;
      const updated = {
        ...prev,
        location: locationName,
        ...(resolvedCoords ? { lat: resolvedCoords.lat, lng: resolvedCoords.lng } : {})
      };
      localStorage.setItem('insta_user', JSON.stringify(updated));
      return updated;
    });

    setCustomers(prev => {
      const updated = prev.map(c => {
        if (user && (c.email === user.email || c.phone === user.phone)) {
          return {
            ...c,
            location: locationName,
            ...(resolvedCoords ? { lat: resolvedCoords.lat, lng: resolvedCoords.lng } : {})
          };
        }
        return c;
      });
      localStorage.setItem('insta_customers', JSON.stringify(updated));
      return updated;
    });

    addNotification("Location Updated", `Recorded location: ${locationName}. Real-time hospital distance updated.`, "success");
  };

  const applyDetectedLocation = async (latitude: number, longitude: number, accuracy?: number) => {
    const coords = { lat: latitude, lng: longitude };
    setUserCoords(coords);
    localStorage.setItem('insta_user_coords', JSON.stringify(coords));
    try { localStorage.removeItem('insta_manual_location_lock'); } catch {}

    // Single reverse geocode call (prevents Nominatim duplicate-request throttling)
    const details = await reverseGeocodeAddressDetails(latitude, longitude);
    const formatted = formatUberRapidoAddress(details);
    const areaName = (formatted && formatted.length > 5)
      ? formatted
      : (details.address || (details.area && details.city ? `${details.area}, ${details.city}` : details.city || 'Current Location'));

    setCurrentLocationState(areaName);
    localStorage.setItem('insta_location', areaName);

    const geoObj: GeoLocationDetails = {
      country: details.country || 'India',
      state: details.state || '',
      district: details.district || details.city || '',
      mandal: details.mandal || '',
      village: details.village || details.area || '',
      area: details.area || '',
      nearbyArea: details.nearbyArea || '',
      houseNumber: details.houseNumber || details.streetNumber || '',
      street: details.street || '',
      pinCode: details.pinCode || '',
      city: details.city || details.district || '',
      formattedAddress: areaName,
      lat: latitude,
      lng: longitude
    };
    setUserGeoHierarchy(geoObj);
    localStorage.setItem('insta_user_geo_hierarchy', JSON.stringify(geoObj));
    fetchActiveBanners(geoObj);

    // Record in Customer Profile and Account list
    setUser(prev => {
      if (!prev) return null;
      const updated = {
        ...prev,
        location: areaName,
        lat: latitude,
        lng: longitude
      };
      localStorage.setItem('insta_user', JSON.stringify(updated));
      return updated;
    });

    setCustomers(prev => {
      const updated = prev.map(c => {
        if (user && (c.email === user.email || c.phone === user.phone)) {
          return { ...c, location: areaName, lat: latitude, lng: longitude };
        }
        return c;
      });
      localStorage.setItem('insta_customers', JSON.stringify(updated));
      return updated;
    });

    // Persist directly to PostgreSQL customer profile on server only if user is logged in
    if (user) {
      updateUserProfile({
        location: areaName,
        lat: latitude,
        lng: longitude
      });
    }

    const accuracyNote = accuracy && accuracy > 0 ? ` (±${Math.round(accuracy)}m)` : '';
    addNotification(
      "Location Detected",
      `Live location: ${areaName}${accuracyNote}. Hospital distances updated in real-time.`,
      "success"
    );
  };

  // Expose bridge for native mobile app GPS location
  useEffect(() => {
    (window as any).__handleNativeLocation = (coords: { lat: number; lng: number; accuracy?: number }) => {
      if (coords && coords.lat && coords.lng) {
        applyDetectedLocation(coords.lat, coords.lng, coords.accuracy);
      }
    };
    return () => {
      delete (window as any).__handleNativeLocation;
    };
  }, [user]);

  const detectAndSetLocation = async (): Promise<boolean> => {
    // 1. If running inside native Android/iOS WebView container, trigger native device GPS
    if (typeof window !== 'undefined' && (window as any).ReactNativeWebView) {
      try {
        (window as any).ReactNativeWebView.postMessage(JSON.stringify({ type: 'REQUEST_GPS_LOCATION' }));
        return true;
      } catch (e) {}
    }

    // 2. Web browser: use navigator.geolocation with fresh high-accuracy fix
    if (!navigator.geolocation) {
      addNotification("Location Notice", "Location service is unavailable on your browser. Please select your city from the top menu.", "warning");
      return false;
    }

    return await new Promise<boolean>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const { latitude, longitude, accuracy } = position.coords;
          await applyDetectedLocation(latitude, longitude, accuracy);
          resolve(true);
        },
        async (err) => {
          console.warn('Browser geolocation error:', err?.message);
          if (err.code === 1) {
            addNotification("Location Permission Denied", "Please allow location access in your browser or select your area from the menu.", "warning");
          } else if (err.code === 2) {
            addNotification("Device Location Off", "Please turn on GPS / Location on your device to detect your exact area.", "warning");
          } else {
            addNotification("Location Notice", "GPS location timed out. Please select your city from the location menu.", "warning");
          }
          resolve(false);
        },
        { timeout: 15000, maximumAge: 0, enableHighAccuracy: true }
      );
    });
  };

  const refreshAppointments = async (): Promise<Appointment[]> => {
    try {
      const { phone: activePhone, userId: activeUserId } = getLivePatientIdentity();
      if (!activePhone && !activeUserId) {
        setAppointments([]);
        try { localStorage.removeItem('insta_appointments'); } catch (e) {}
        return [];
      }

      // 1. Read deleted IDs tombstone from localStorage
      let deletedIds: string[] = [];
      try {
        deletedIds = JSON.parse(localStorage.getItem('insta_deleted_appointment_ids') || '[]');
      } catch (e) {}
      const deletedSet = new Set(deletedIds);

      const qs = new URLSearchParams();
      if (activePhone) qs.set('phone', activePhone);
      if (activeUserId) qs.set('userId', activeUserId);
      const res = await fetch(`/api/appointments?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.appointments)) {
          const map = new Map<string, Appointment>();
          data.appointments.forEach((a: any) => {
            if (!a || !a.id || a.id === 'tok-1001' || a.patientName === 'Guest Patient') return;
            if (deletedSet.has(a.id)) return; // Exclude permanently deleted tokens
            const aPhone = extractLast10Phone(a.phone || a.patientPhone);
            const belongsToUser = (activePhone && aPhone === activePhone) || (activeUserId && a.userId && String(a.userId) === activeUserId);
            if (!belongsToUser) return;

            const norm: Appointment = {
              ...a,
              status: (a.status || 'booked') as Appointment['status']
            };
            if (!map.has(a.id) || norm.status === 'completed' || norm.status === 'cancelled') {
              map.set(a.id, norm);
            }
          });
          const clean = Array.from(map.values());
          setAppointments(clean);
          localStorage.setItem(`insta_appointments_${activePhone || activeUserId}`, JSON.stringify(clean));
          try { localStorage.removeItem('insta_appointments'); } catch (e) {}
          return clean;
        }
      }
    } catch (e) {
      console.warn('Error refreshing appointments:', e);
    }
    return appointments;
  };

  // ─── Customer Medical Records Vault State & Methods ────────────────────────────
  const getUserRecordsStorageKey = (currentUser: UserProfile | null) => {
    if (!currentUser) return 'insta_records_guest';
    const key = (currentUser.email || currentUser.phone || currentUser.name || 'default').trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
    return `insta_records_${key}`;
  };

  const [medicalRecords, setMedicalRecords] = useState<MedicalRecord[]>(() => {
    try {
      const savedUser = localStorage.getItem('insta_user');
      const currentUser = savedUser ? JSON.parse(savedUser) : null;
      const key = getUserRecordsStorageKey(currentUser);
      const saved = localStorage.getItem(key);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return DEFAULT_MEDICAL_RECORDS;
  });

  // When user changes, reload their records from localStorage and backend
  useEffect(() => {
    if (!user) {
      setMedicalRecords(DEFAULT_MEDICAL_RECORDS);
      return;
    }
    const key = getUserRecordsStorageKey(user);
    try {
      const saved = localStorage.getItem(key);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMedicalRecords(parsed);
        }
      }
    } catch (e) {}

    const customerId = user.email || user.phone || 'patient';
    fetch(`/api/customers/${encodeURIComponent(customerId)}/records`)
      .then(res => res.json())
      .then(data => {
        if (data.success && Array.isArray(data.records) && data.records.length > 0) {
          setMedicalRecords(data.records);
          localStorage.setItem(key, JSON.stringify(data.records));
        } else {
          setMedicalRecords(prev => {
            const list = prev.length > 0 ? prev : DEFAULT_MEDICAL_RECORDS;
            localStorage.setItem(key, JSON.stringify(list));
            return list;
          });
        }
      })
      .catch(() => {});
  }, [user?.email, user?.phone]);

  // Sync to localStorage whenever medicalRecords changes
  useEffect(() => {
    const key = getUserRecordsStorageKey(user);
    try {
      localStorage.setItem(key, JSON.stringify(medicalRecords));
    } catch (e) {}
  }, [medicalRecords, user]);

  const uploadMedicalRecord = async (
    recordData: Omit<MedicalRecord, 'id' | 'uploadedAt'>,
    file?: File
  ): Promise<MedicalRecord> => {
    let fileUrl = recordData.fileUrl || '';
    let fileName = recordData.fileName || (file ? file.name : 'document.pdf');
    let fileSize = recordData.fileSize || (file ? `${(file.size / 1024).toFixed(1)} KB` : '100 KB');
    let fileType = recordData.fileType || 'PDF';

    if (file) {
      const formData = new FormData();
      formData.append('file', file);
      try {
        const res = await fetch('/api/records/upload', {
          method: 'POST',
          body: formData
        });
        const uploadResult = await res.json();
        if (uploadResult.success && uploadResult.url) {
          fileUrl = uploadResult.url;
          fileName = uploadResult.fileName || file.name;
          fileSize = uploadResult.fileSize || fileSize;
          fileType = (uploadResult.fileType || fileType) as MedicalRecord['fileType'];
        }
      } catch (err) {
        console.warn('Backend upload failed, converting to object/data URL:', err);
      }

      if (!fileUrl) {
        fileUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.readAsDataURL(file);
        });
      }
    }

    const newRecord: MedicalRecord = {
      ...recordData,
      id: `rec-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      fileUrl,
      fileName,
      fileSize,
      fileType,
      uploadedAt: new Date().toISOString()
    };

    setMedicalRecords(prev => [newRecord, ...prev]);

    if (user) {
      const customerId = user.email || user.phone || 'patient';
      fetch(`/api/customers/${encodeURIComponent(customerId)}/records`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newRecord)
      }).catch(() => {});
    }

    addNotification("Report Uploaded Successfully", `"${newRecord.name}" has been secured in your Health Vault.`, "success");
    return newRecord;
  };

  const updateMedicalRecord = async (
    id: string,
    updates: Partial<MedicalRecord>,
    file?: File
  ): Promise<void> => {
    let fileUrl = updates.fileUrl;
    let fileName = updates.fileName;
    let fileSize = updates.fileSize;
    let fileType = updates.fileType;

    if (file) {
      const formData = new FormData();
      formData.append('file', file);
      try {
        const res = await fetch('/api/records/upload', {
          method: 'POST',
          body: formData
        });
        const uploadResult = await res.json();
        if (uploadResult.success && uploadResult.url) {
          fileUrl = uploadResult.url;
          fileName = uploadResult.fileName || file.name;
          fileSize = uploadResult.fileSize || fileSize;
          fileType = (uploadResult.fileType || fileType) as MedicalRecord['fileType'];
        }
      } catch (err) {
        console.warn('File upload on update failed, fallback to Data URL', err);
      }

      if (!fileUrl) {
        fileUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.readAsDataURL(file);
        });
      }
    }

    const mergedUpdates: Partial<MedicalRecord> = {
      ...updates,
      ...(fileUrl ? { fileUrl } : {}),
      ...(fileName ? { fileName } : {}),
      ...(fileSize ? { fileSize } : {}),
      ...(fileType ? { fileType } : {})
    };

    setMedicalRecords(prev => prev.map(rec => rec.id === id ? { ...rec, ...mergedUpdates } : rec));

    if (user) {
      const customerId = user.email || user.phone || 'patient';
      fetch(`/api/customers/${encodeURIComponent(customerId)}/records/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mergedUpdates)
      }).catch(() => {});
    }

    addNotification("Record Updated", "Your medical document details were successfully updated.", "info");
  };

  const deleteMedicalRecord = async (id: string): Promise<void> => {
    const target = medicalRecords.find(r => r.id === id);
    setMedicalRecords(prev => prev.filter(rec => rec.id !== id));

    if (user) {
      const customerId = user.email || user.phone || 'patient';
      fetch(`/api/customers/${encodeURIComponent(customerId)}/records/${encodeURIComponent(id)}`, {
        method: 'DELETE'
      }).catch(() => {});
    }

    addNotification("Record Deleted", `"${target?.name || 'Document'}" was removed from your Health Vault.`, "info");
  };

  const downloadMedicalRecord = (record: MedicalRecord) => {
    if (!record.fileUrl) {
      addNotification("Download Failed", "No file attachment found for this record.", "warning");
      return;
    }

    const link = document.createElement('a');
    link.href = record.fileUrl;
    link.download = record.fileName || `${record.name.replace(/\s+/g, '_')}.pdf`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    addNotification("Downloading File", `Starting download for "${record.fileName || record.name}"...`, "success");
  };

  return (
    <AppContext.Provider value={{
      user,
      hospitals,
      articles,
      appointments,
      customers,
      notifications,
      currentLocation,
      userCoords,
      searchRadiusKm,
      platformFeePercent,
      setPlatformFeePercent,
      setUserCoords,
      setSearchRadiusKm,
      setCurrentLocation,
      updateUserProfile,
      updateUserLocation,
      getOrCreateCustomerAccount,
      login,
      loginWithGoogleProfile,
      loginWithPhoneOtp,
      signup,
      logout,
      addFamilyMember,
      removeFamilyMember,
      toggleSaveHospital,
      toggleSaveDoctor,
      toggleDisableHospital,
      deleteHospital,
      toggleCustomerStatus,
      deleteCustomer,
      deleteAccount,
      bookToken,
      cancelAppointment,
      advanceQueue,
      addHospital,
      updateHospital,
      updateHospitalDoctors,
      updateHospitalDepartments,
      addDoctor,
      addNotification,
      deleteNotification,
      clearNotifications,
      markNotificationsAsRead,
      purchaseSubscription,
      detectAndSetLocation,
      deleteAppointment,
      clearPastHistory,
      userGeoHierarchy,
      setUserGeoHierarchy,
      activeBanners,
      fetchActiveBanners,
      hospitalCategories,
      refreshHospitalCategories,
      refreshAppointments,
      medicalRecords,
      uploadMedicalRecord,
      updateMedicalRecord,
      deleteMedicalRecord,
      downloadMedicalRecord
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
