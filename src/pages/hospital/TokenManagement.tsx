import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useLocation, useSearchParams, useNavigate } from 'react-router-dom';
import { useHospital } from '../../context/HospitalContext';
import { useApp } from '../../context/AppContext';
import type { TokenRecord, PatientRecord, HospitalDoctor } from '../../context/HospitalContext';
import {
  Plus, Search, XCircle, CheckCircle, Wifi, WifiOff,
  Printer, X, Calendar, AlertCircle, UserPlus, User, Phone, Mail,
  MapPin, Droplets, FileText, Check, ArrowRight, Volume2, Eye, Clock,
  RotateCcw, CheckCircle2, Stethoscope, MessageSquare,
  Wallet, CreditCard, Banknote, UserCheck, UserX, ShieldCheck
} from 'lucide-react';
import { TokenPaymentModal } from '../../components/hospital/TokenPaymentModal';
import { getNowIST, getISTDateOffset, normalizeDateToIST, formatISTShortDate, isSessionExpiredInIST } from '../../utils/timeZone';
import { resolveAvatarSrc, getInitialsAvatarUrl } from '../../utils/avatarUpload';
import { useConfirm } from '../../components/ui/ConfirmDialog';

const statusColors: Record<string, string> = {
  booked: 'bg-blue-50 text-blue-700 border border-blue-200',
  'checked-in': 'bg-indigo-50 text-indigo-700 border border-indigo-200',
  arrived: 'bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold',
  'in-consultation': 'bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold',
  waiting: 'bg-purple-50 text-purple-700 border border-purple-200',
  calling: 'bg-amber-100 text-amber-900 border border-amber-400 font-black animate-pulse',
  'late-coming': 'bg-orange-50 text-orange-700 border border-orange-300 font-bold',
  completed: 'bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold',
  cancelled: 'bg-red-50 text-red-700 border border-red-200',
  skipped: 'bg-slate-100 text-slate-600 border border-slate-200',
  'not-visited': 'bg-rose-50 text-rose-700 border border-rose-200',
  unvisited: 'bg-rose-50 text-rose-700 border border-rose-200',
  're-admitted': 'bg-blue-50 text-blue-700 border border-blue-200 font-bold',
};

// ─── Create Customer / Patient Account Modal ─────────────────────────────────
const CreateCustomerModal: React.FC<{
  onClose: () => void;
  onSuccess: (patient: PatientRecord) => void;
}> = ({ onClose, onSuccess }) => {
  const { addPatient, hospitalProfile } = useHospital();
  const { getOrCreateCustomerAccount } = useApp();

  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    age: '',
    gender: 'Male',
    bloodGroup: 'O+',
    address: '',
    city: hospitalProfile?.city || 'Bengaluru',
    pinCode: hospitalProfile?.pinCode || '560095',
    medicalHistory: '',
    allergies: ''
  });

  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim() || !form.age) {
      setError('Please fill in all mandatory fields (Name, Phone, Age).');
      return;
    }

    const cleanPhone = form.phone.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }

    const newPat = {
      name: form.name.trim(),
      phone: cleanPhone,
      email: form.email.trim(),
      age: parseInt(form.age, 10) || 25,
      gender: form.gender,
      bloodGroup: form.bloodGroup,
      address: form.address.trim(),
      city: form.city.trim(),
      pinCode: form.pinCode.trim(),
      familyMembers: [],
      medicalHistory: form.medicalHistory ? [form.medicalHistory.trim()] : [],
      allergies: form.allergies ? [form.allergies.trim()] : []
    };

    addPatient(newPat);

    // Also link customer account in user store
    if (getOrCreateCustomerAccount) {
      getOrCreateCustomerAccount(form.name.trim(), cleanPhone);
    }

    const registeredPat: PatientRecord = {
      ...newPat,
      id: `pat-${Date.now()}`,
      uhid: `APS${Math.floor(100000 + Math.random() * 900000)}`,
      registeredOn: new Date().toISOString().split('T')[0],
      totalVisits: 0,
      lastVisit: '',
      tokenHistory: []
    };

    onSuccess(registeredPat);
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-3 sm:p-4">
      <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl w-full max-w-lg p-4 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <UserPlus size={18} />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-800">Create Customer Account</h3>
              <p className="text-[10px] text-slate-400 font-semibold">Register patient for hospital OPD and mobile app login</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer border-none text-slate-400 font-bold"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-100 text-red-600 text-xs font-semibold px-3.5 py-2 rounded-xl flex items-center gap-2">
            <AlertCircle size={14} />
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs font-medium">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-[11px] font-bold text-slate-700 block mb-1">Patient Full Name *</label>
              <div className="relative">
                <User size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Ramesh Kumar"
                  className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-xl outline-none focus:border-blue-500 font-bold"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-700 block mb-1">10-Digit Mobile Number *</label>
              <div className="relative">
                <Phone size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="tel"
                  required
                  maxLength={10}
                  value={form.phone}
                  onChange={e => setForm({ ...form, phone: e.target.value.replace(/\D/g, '') })}
                  placeholder="9876543210"
                  className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-xl outline-none focus:border-blue-500 font-bold"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-700 block mb-1">Email Address</label>
              <div className="relative">
                <Mail size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  value={form.email}
                  onChange={e => setForm({ ...form, email: e.target.value })}
                  placeholder="ramesh@example.com"
                  className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-xl outline-none focus:border-blue-500 font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">Age *</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={120}
                  value={form.age}
                  onChange={e => setForm({ ...form, age: e.target.value })}
                  placeholder="35"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:border-blue-500 font-bold"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">Gender *</label>
                <select
                  value={form.gender}
                  onChange={e => setForm({ ...form, gender: e.target.value })}
                  className="w-full px-2.5 py-2 border border-slate-200 rounded-xl outline-none focus:border-blue-500 bg-white font-bold"
                >
                  <option>Male</option>
                  <option>Female</option>
                  <option>Other</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-700 block mb-1">Blood Group</label>
              <div className="relative">
                <Droplets size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <select
                  value={form.bloodGroup}
                  onChange={e => setForm({ ...form, bloodGroup: e.target.value })}
                  className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-xl outline-none focus:border-blue-500 bg-white font-bold"
                >
                  <option>A+</option><option>A-</option>
                  <option>B+</option><option>B-</option>
                  <option>O+</option><option>O-</option>
                  <option>AB+</option><option>AB-</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-700 block mb-1">Place / Location</label>
              <div className="relative">
                <MapPin size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={form.address}
                  onChange={e => setForm({ ...form, address: e.target.value })}
                  placeholder="e.g. Koramangala, Bengaluru"
                  className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-xl outline-none focus:border-blue-500 font-bold"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-700 block mb-1">Known Medical Conditions / Allergies</label>
            <div className="relative">
              <FileText size={13} className="absolute left-3 top-3 text-slate-400" />
              <textarea
                rows={2}
                value={form.medicalHistory}
                onChange={e => setForm({ ...form, medicalHistory: e.target.value })}
                placeholder="e.g. Hypertension, Diabetic, Penicillin allergy (optional)"
                className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-xl outline-none focus:border-blue-500 font-medium"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black cursor-pointer border-none shadow-sm shadow-blue-500/20 flex items-center gap-1.5"
            >
              <Check size={14} /> Register & Select Patient
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ─── Direct Walk-in Token Generator Component ─────────────────────────────
const WalkInGenerator: React.FC<{
  initialDoctorId?: string;
  initialDepartmentId?: string;
  initialPatient?: { name: string; phone: string; age?: number; gender?: string; address?: string; uhid?: string };
  onCreated?: (token: TokenRecord) => void;
  onRequestCreateAccount?: () => void;
}> = ({ initialDoctorId, initialDepartmentId, initialPatient, onCreated, onRequestCreateAccount }) => {
  const { generateWalkInToken, doctors, departments, scheduleConfig, patients, hospitalProfile } = useHospital();
  const { user, customers, appointments } = useApp();

  const getInitialDoctorAndDept = useCallback(() => {
    let docId = initialDoctorId || '';
    let deptId = initialDepartmentId || '';

    if (docId) {
      const doc = doctors.find(d => d.id === docId);
      if (doc) {
        if (!deptId || deptId !== doc.departmentId) {
          deptId = doc.departmentId;
        }
      } else {
        docId = '';
      }
    } else if (deptId) {
      const dept = departments.find(d => d.id === deptId);
      if (!dept) {
        deptId = '';
      }
    }
    return { docId, deptId };
  }, [initialDoctorId, initialDepartmentId, doctors, departments]);

  const { docId: resolvedDocId, deptId: resolvedDeptId } = getInitialDoctorAndDept();

  const { dateStr: todayStr } = getNowIST();
  const initialDocSessions = (doctors.find(d => d.id === resolvedDocId)?.sessions || []).filter(s => s.active !== false);
  const initialFirstActiveSession = initialDocSessions.find(s => !isSessionExpiredInIST(s.endTime || s.name, todayStr)) || initialDocSessions[0];
  const initialMorningEnd = initialDocSessions.find(s => s.name.toLowerCase().includes('morn'))?.endTime || '01:00 PM';

  const [form, setForm] = useState({
    patientName: initialPatient?.name || '',
    patientPhone: initialPatient?.phone ? initialPatient.phone.replace(/\D/g, '').slice(-10) : '',
    patientAge: initialPatient?.age ? String(initialPatient.age) : '',
    patientGender: initialPatient?.gender || 'Male',
    address: initialPatient?.address || '',
    departmentId: resolvedDeptId,
    doctorId: resolvedDocId,
    session: (initialFirstActiveSession?.name?.toLowerCase() || (isSessionExpiredInIST(initialMorningEnd, todayStr) ? 'evening' : 'morning')) as string,
    isRevisit: Boolean(initialPatient),
    selectedPatientUhid: initialPatient?.uhid || ''
  });

  const [patientAgeUnit, setPatientAgeUnit] = useState<'Years' | 'Months' | 'Days'>('Years');
  const [isExisting, setIsExisting] = useState(Boolean(initialPatient));
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'pending'>('paid');
  const [paymentMethod, setPaymentMethod] = useState<'Online' | 'Cash'>('Online');
  const [showRmpFields, setShowRmpFields] = useState(false);
  const [rmpName, setRmpName] = useState('');
  const [rmpPhone, setRmpPhone] = useState('');
  const [rmpPlace, setRmpPlace] = useState('');

  useEffect(() => {
    if (initialPatient) {
      setForm(prev => ({
        ...prev,
        patientName: initialPatient.name || prev.patientName,
        patientPhone: initialPatient.phone ? initialPatient.phone.replace(/\D/g, '').slice(-10) : prev.patientPhone,
        patientAge: initialPatient.age ? String(initialPatient.age) : prev.patientAge,
        patientGender: initialPatient.gender || prev.patientGender,
        address: initialPatient.address || prev.address,
        selectedPatientUhid: initialPatient.uhid || prev.selectedPatientUhid,
        isRevisit: true
      }));
      setIsExisting(true);
    }
  }, [initialPatient]);

  useEffect(() => {
    if (initialDoctorId || initialDepartmentId) {
      const { docId, deptId } = getInitialDoctorAndDept();
      if (docId || deptId) {
        setForm(prev => ({
          ...prev,
          departmentId: deptId || prev.departmentId,
          doctorId: docId || prev.doctorId
        }));
      }
    }
  }, [initialDoctorId, initialDepartmentId, getInitialDoctorAndDept]);

  const [generated, setGenerated] = useState<TokenRecord | null>(null);
  const [error, setError] = useState('');
  const [successToast, setSuccessToast] = useState('');

  // Patient Search State
  const [patientSearchQuery, setPatientSearchQuery] = useState('');
  const [showSearchResults, setShowSearchResults] = useState(false);

  // Combined Pool of All Registered Patients, App Accounts, and Past Bookings
  const allSearchablePatients = useMemo(() => {
    const list: Array<{
      id: string;
      name: string;
      phone: string;
      email?: string;
      age?: number;
      gender?: string;
      address?: string;
      uhid?: string;
      source: string;
    }> = [];

    const seenPhones = new Set<string>();

    const addEntry = (item: { id: string; name: string; phone: string; email?: string; age?: number; gender?: string; address?: string; uhid?: string; source: string }) => {
      if (!item.name && !item.phone) return;
      const cleanPhone = (item.phone || '').replace(/\D/g, '').slice(-10);
      const key = cleanPhone || item.id;
      if (key && seenPhones.has(key)) return;
      if (key) seenPhones.add(key);
      list.push({
        ...item,
        phone: item.phone || '',
        name: item.name || 'Patient'
      });
    };

    // 1. Hospital Patients Database
    (patients || []).forEach(p => {
      addEntry({
        id: p.id,
        name: p.name,
        phone: p.phone,
        email: p.email,
        age: p.age,
        gender: p.gender,
        address: p.address || p.city,
        uhid: p.uhid,
        source: 'Hospital Patient'
      });
    });

    // 2. Active Customer Profile (App User)
    if (user && user.phone) {
      addEntry({
        id: 'user-active-profile',
        name: user.name || 'Customer',
        phone: user.phone,
        email: user.email,
        age: 28,
        gender: 'Male',
        address: user.address || user.location || '',
        uhid: 'CUST-' + user.phone.replace(/\D/g, '').slice(-4),
        source: 'Customer App'
      });
    }

    // 3. Registered Customer Accounts
    (customers || []).forEach(c => {
      addEntry({
        id: c.id,
        name: c.name,
        phone: c.phone,
        email: c.email,
        age: 30,
        gender: 'Male',
        address: c.location || '',
        uhid: 'CUST-' + (c.phone ? c.phone.replace(/\D/g, '').slice(-4) : 'USER'),
        source: 'Customer Account'
      });
    });

    // 4. Past Appointments (strictly scoped to this hospital)
    const currentHospId = hospitalProfile?.id;
    (appointments || []).filter(a => !currentHospId || a.hospitalId === currentHospId).forEach(a => {
      if (a.patientName && a.phone) {
        addEntry({
          id: `appt-${a.id}`,
          name: a.patientName,
          phone: a.phone,
          email: a.email,
          age: a.age,
          gender: a.gender,
          address: a.address,
          uhid: 'APT-' + a.phone.replace(/\D/g, '').slice(-4),
          source: 'Booking Record'
        });
      }
    });

    return list;
  }, [patients, user, customers, appointments]);

  const matchedPatients = useMemo(() => {
    if (!patientSearchQuery.trim()) return [];
    const rawQ = patientSearchQuery.toLowerCase().trim();
    const digitQ = rawQ.replace(/\D/g, '');

    return allSearchablePatients.filter(p => {
      const pName = (p.name || '').toLowerCase();
      const pEmail = (p.email || '').toLowerCase();
      const pUhid = (p.uhid || '').toLowerCase();
      const pPhone = (p.phone || '').replace(/\D/g, '');

      const matchName = pName.includes(rawQ);
      const matchEmail = pEmail.includes(rawQ);
      const matchUhid = pUhid.includes(rawQ);
      const matchPhone = (digitQ.length >= 2 && pPhone.includes(digitQ)) || (p.phone && p.phone.includes(rawQ));

      return matchName || matchEmail || matchUhid || matchPhone;
    }).slice(0, 8);
  }, [allSearchablePatients, patientSearchQuery]);

  const handleSelectPatient = (p: { name: string; phone: string; age?: number; gender?: string; address?: string; uhid?: string }) => {
    const rawPhone = (p.phone || '').replace(/\D/g, '').slice(-10);
    setForm(prev => ({
      ...prev,
      patientName: p.name,
      patientPhone: rawPhone,
      patientAge: String(p.age || 30),
      patientGender: p.gender || 'Male',
      address: p.address || '',
      selectedPatientUhid: p.uhid || `APS${Math.floor(100000 + Math.random() * 900000)}`
    }));
    setIsExisting(true);
    setPatientSearchQuery('');
    setShowSearchResults(false);
    setSuccessToast(`Auto-filled details for ${p.name} (${rawPhone})`);
    setTimeout(() => setSuccessToast(''), 3500);
  };

  const handleClearSelectedPatient = () => {
    setForm(prev => ({
      ...prev,
      patientName: '',
      patientPhone: '',
      patientAge: '',
      patientGender: 'Male',
      address: '',
      selectedPatientUhid: ''
    }));
    setIsExisting(false);
  };

  const activeDepts = departments.filter(d => (d.active !== false) || d.id === form.departmentId);
  const availDoctors = form.departmentId
    ? doctors.filter(d => d.departmentId === form.departmentId)
    : doctors;

  const selectedDoctor = doctors.find(d => d.id === form.doctorId);
  const isSelectedDoctorWalkInUnavailable = selectedDoctor ? (selectedDoctor.active === false || selectedDoctor.offlineConsult === false) : false;

  const activeSessions = useMemo(() => {
    if (selectedDoctor?.sessions && selectedDoctor.sessions.length > 0) {
      const acts = selectedDoctor.sessions.filter(s => s.active);
      if (acts.length > 0) return acts;
    }
    return scheduleConfig?.sessions?.filter(s => s.active) || [
      { id: 'sess-1', name: 'Morning', startTime: '09:00 AM', endTime: '01:00 PM', active: true },
      { id: 'sess-2', name: 'Evening', startTime: '05:00 PM', endTime: '09:00 PM', active: true },
    ];
  }, [selectedDoctor, scheduleConfig]);

  // Keep form.session synced with the selected doctor's active, non-expired sessions
  useEffect(() => {
    if (!activeSessions || activeSessions.length === 0) return;
    const currentValid = activeSessions.find(
      s => s.name.toLowerCase() === (form.session || '').toLowerCase() && !isSessionExpiredInIST(s.endTime || s.name, todayStr)
    );
    if (!currentValid) {
      const firstAvailable = activeSessions.find(s => !isSessionExpiredInIST(s.endTime || s.name, todayStr)) || activeSessions[0];
      if (firstAvailable && firstAvailable.name.toLowerCase() !== (form.session || '').toLowerCase()) {
        setForm(prev => ({ ...prev, session: firstAvailable.name.toLowerCase() }));
      }
    }
  }, [form.doctorId, activeSessions, todayStr]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if ((hospitalProfile?.token_mode || hospitalProfile?.tokenMode) === 'method2') {
      setError('Offline / walk-in token creation is disabled in Method 2 (Manual Token Assignment Mode).');
      return;
    }
    if (!form.patientName.trim() || !form.patientPhone.trim() || !form.patientAge || !form.departmentId || !form.doctorId) {
      setError('Please fill in all mandatory fields.');
      return;
    }
    const selDoc = doctors.find(d => d.id === form.doctorId);
    if (selDoc && (selDoc.active === false || selDoc.offlineConsult === false)) {
      setError(`Dr. ${selDoc.name} is currently marked as unavailable for walk-in counter bookings.`);
      return;
    }

    // Real-world IST session cutoff & existence validation
    const chosenSessionObj = activeSessions.find(s => s.name.toLowerCase() === (form.session || '').toLowerCase());
    if (!chosenSessionObj) {
      setError('Please select a valid active OPD session for this doctor.');
      return;
    }
    if (isSessionExpiredInIST(chosenSessionObj.endTime || chosenSessionObj.name, todayStr)) {
      setError(`The ${chosenSessionObj.name} OPD session has already concluded for today (${chosenSessionObj.endTime || ''} IST). Please select an upcoming active session.`);
      return;
    }

    const ageNum = parseInt(form.patientAge, 10) || 0;
    const computedAgeDisplay = form.patientAge ? `${form.patientAge} ${patientAgeUnit}` : '25 Years';
    try {
      const token = generateWalkInToken({
        patientName: form.patientName.trim(),
        patientPhone: form.patientPhone.trim(),
        patientAge: ageNum,
        patientAgeUnit,
        patientAgeDisplay: computedAgeDisplay,
        patientGender: form.patientGender,
        address: form.address.trim(),
        departmentId: form.departmentId,
        doctorId: form.doctorId,
        session: chosenSessionObj.name.toLowerCase(),
        isRevisit: Boolean(isExisting || form.isRevisit),
        isExisting: Boolean(isExisting || form.isRevisit),
        doctorReference: showRmpFields && rmpName.trim() ? { name: rmpName.trim(), phone: rmpPhone.trim(), place: rmpPlace.trim() || form.address.trim() || 'Adoni' } : null,
        rmpReference: showRmpFields && rmpName.trim() ? { name: rmpName.trim(), phone: rmpPhone.trim(), place: rmpPlace.trim() || form.address.trim() || 'Adoni' } : null,
        paymentStatus,
        paymentMethod: paymentStatus === 'paid' ? (paymentMethod === 'Cash' ? 'Cash' : 'Online (UPI / Card / Net Banking)') : 'Unpaid / Pending'
      });
      setGenerated(token);
      setError('');
      if (onCreated) onCreated(token);
    } catch (err: any) {
      setError(err?.message || 'Failed to generate walk-in token.');
    }
  };

  const handleReset = () => {
    setGenerated(null);
    setPaymentStatus('paid');
    setPaymentMethod('Online');
    const { docId, deptId } = getInitialDoctorAndDept();
    const firstAvailSession = activeSessions.find(s => !isSessionExpiredInIST(s.endTime || s.name, todayStr));
    setForm({
      patientName: '',
      patientPhone: '',
      patientAge: '',
      patientGender: 'Male',
      address: '',
      departmentId: deptId,
      doctorId: docId,
      session: (firstAvailSession?.name?.toLowerCase() || 'evening') as any,
      isRevisit: false,
      selectedPatientUhid: ''
    });
  };

  return (
    <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-100 shadow-sm p-4 sm:p-6 max-w-3xl space-y-4 sm:space-y-5">
      {/* Search Existing Patient Section */}
      {!generated && (
        <div className="bg-blue-50/60 border border-blue-100 rounded-2xl p-3.5 sm:p-4 space-y-2 relative">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-xs font-black text-blue-900 flex items-center gap-1.5">
              <Search size={14} className="text-blue-600" />
              <span>Search Existing Patient Database</span>
            </span>
            {onRequestCreateAccount && (
              <button
                type="button"
                onClick={onRequestCreateAccount}
                className="text-[11px] font-extrabold text-blue-600 hover:text-blue-700 bg-white border border-blue-200 px-3 py-1 rounded-xl cursor-pointer shadow-2xs flex items-center gap-1"
              >
                <UserPlus size={12} /> + Create Customer Account
              </button>
            )}
          </div>

          <div className="relative">
            <input
              type="text"
              placeholder="Search by Patient Name, Phone (+91...), Email, or UHID..."
              value={patientSearchQuery}
              onChange={e => {
                setPatientSearchQuery(e.target.value);
                setShowSearchResults(true);
              }}
              onFocus={() => setShowSearchResults(true)}
              className="w-full pl-9 pr-4 py-2 bg-white border border-blue-200 rounded-xl text-xs outline-none focus:border-blue-500 font-bold placeholder:font-medium text-slate-800"
            />
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-blue-400" />

            {/* Auto-suggest Dropdown */}
            {showSearchResults && matchedPatients.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-2xl shadow-xl z-30 overflow-hidden divide-y divide-slate-100">
                {matchedPatients.map(p => (
                  <div
                    key={p.id}
                    onClick={() => handleSelectPatient(p)}
                    className="p-3 hover:bg-blue-50 cursor-pointer flex items-center justify-between transition-colors"
                  >
                    <div>
                      <div className="text-xs font-black text-slate-800 flex items-center gap-2">
                        <span>{p.name}</span>
                        <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-0.2 rounded-full">
                          UHID: {p.uhid}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 font-semibold mt-0.5 flex items-center gap-2">
                        <span>Phone: {p.phone}</span>
                        {p.email && <span>· {p.email}</span>}
                        <span>· {p.age}y, {p.gender}</span>
                      </div>
                    </div>
                    <span className="text-[11px] font-extrabold text-blue-600 bg-blue-50 hover:bg-blue-600 hover:text-white px-2.5 py-1 rounded-xl flex items-center gap-1 transition-all">
                      Select <ArrowRight size={11} />
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Selected Patient Banner */}
          {form.selectedPatientUhid && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-xs font-bold text-emerald-800 flex items-center justify-between animate-fadeIn">
              <div className="flex items-center gap-1.5">
                <CheckCircle size={14} className="text-emerald-600" />
                <span>Existing Patient: <strong>{form.patientName}</strong> (UHID: {form.selectedPatientUhid})</span>
              </div>
              <button
                type="button"
                onClick={handleClearSelectedPatient}
                className="text-[10px] font-extrabold text-emerald-700 hover:text-red-600 cursor-pointer underline"
              >
                Clear / New Patient
              </button>
            </div>
          )}

          {successToast && (
            <div className="text-[11px] font-bold text-emerald-700 flex items-center gap-1 animate-fadeIn">
              <Check size={13} /> {successToast}
            </div>
          )}
        </div>
      )}

      {!generated ? (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-black text-slate-800">Walk-in Patient Token Form</h3>
              <p className="text-xs text-slate-400 mt-0.5">Register walk-in patient and generate instant digital queue slip</p>
            </div>
            <span className="text-[11px] font-extrabold px-3 py-1 bg-blue-50 text-blue-600 rounded-full">
              Counter Offline Token
            </span>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-100 text-red-600 text-xs font-semibold px-4 py-2.5 rounded-xl flex items-center gap-2">
              <AlertCircle size={14} />
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">Patient Full Name *</label>
              <input
                type="text"
                required
                value={form.patientName}
                onChange={e => setForm(p => ({ ...p, patientName: e.target.value }))}
                placeholder="e.g. Ramesh Kumar"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-500 font-medium"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">10-Digit Mobile Number *</label>
              <input
                type="tel"
                required
                maxLength={10}
                value={form.patientPhone}
                onChange={e => setForm(p => ({ ...p, patientPhone: e.target.value.replace(/\D/g, '') }))}
                placeholder="e.g. 9876543210"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-500 font-medium"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-700 block">Age *</label>
                  <span className="text-[10px] font-extrabold text-blue-600">Unit: {patientAgeUnit}</span>
                </div>
                <div className="relative flex items-center">
                  <input
                    type="number"
                    required
                    min={1}
                    max={patientAgeUnit === 'Days' ? 365 : 120}
                    value={form.patientAge}
                    onChange={e => setForm(p => ({ ...p, patientAge: e.target.value }))}
                    placeholder={patientAgeUnit === 'Days' ? "e.g. 15" : patientAgeUnit === 'Months' ? "e.g. 6" : "e.g. 35"}
                    className="w-full pl-3.5 pr-20 py-2.5 border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-500 font-medium"
                  />
                  <div className="absolute right-1 top-1/2 -translate-y-1/2">
                    <select
                      value={patientAgeUnit}
                      onChange={e => setPatientAgeUnit(e.target.value as 'Years' | 'Months' | 'Days')}
                      className="text-[10px] font-extrabold text-blue-700 bg-white border border-slate-200 rounded-lg py-1 px-1.5 focus:outline-none cursor-pointer shadow-2xs"
                    >
                      <option value="Years">Years</option>
                      <option value="Months">Months</option>
                      <option value="Days">Days</option>
                    </select>
                  </div>
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1.5">Gender *</label>
                <select
                  value={form.patientGender}
                  onChange={e => setForm(p => ({ ...p, patientGender: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-500 bg-white font-medium"
                >
                  <option>Male</option>
                  <option>Female</option>
                  <option>Other</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">Place / Location</label>
              <input
                type="text"
                value={form.address}
                onChange={e => setForm(p => ({ ...p, address: e.target.value }))}
                placeholder="e.g. Koramangala, Bengaluru"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-500 font-medium"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">Department *</label>
              <select
                required
                value={form.departmentId}
                onChange={e => {
                  const deptId = e.target.value;
                  const currentDoc = doctors.find(d => d.id === form.doctorId);
                  const keepDoc = currentDoc && currentDoc.departmentId === deptId;
                  setForm(p => ({ ...p, departmentId: deptId, doctorId: keepDoc ? form.doctorId : '' }));
                }}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-500 bg-white font-medium"
              >
                <option value="">Select Department</option>
                {activeDepts.map(d => (
                  <option key={d.id} value={d.id}>{d.icon} {d.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">Consulting Doctor *</label>
              <select
                required
                value={form.doctorId}
                onChange={e => {
                  const docId = e.target.value;
                  const doc = doctors.find(d => d.id === docId);
                  setForm(p => ({
                    ...p,
                    doctorId: docId,
                    departmentId: doc?.departmentId || p.departmentId
                  }));
                }}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-500 bg-white font-medium"
              >
                <option value="">Select Doctor</option>
                {availDoctors.map(d => {
                  const isDocAvail = d.active !== false && d.offlineConsult !== false;
                  return (
                    <option key={d.id} value={d.id} disabled={!isDocAvail}>
                      {d.name} · ₹{d.consultationFee} {!isDocAvail ? '(Unavailable - Walk-in Closed)' : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="text-xs font-bold text-slate-700 block mb-1.5">OPD Session Time *</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {activeSessions.map(s => {
                  const isExpired = isSessionExpiredInIST(s.endTime || s.name, todayStr);
                  const isSel = form.session === (s.name.toLowerCase() as any);
                  return (
                    <div
                      key={s.id}
                      onClick={() => {
                        if (isExpired) return;
                        setForm(p => ({ ...p, session: s.name.toLowerCase() as any }));
                      }}
                      className={`p-3 rounded-2xl border transition-all flex items-center justify-between ${isExpired
                        ? 'border-slate-200 bg-slate-50 opacity-40 cursor-not-allowed'
                        : isSel
                          ? 'border-blue-500 bg-blue-50/60 shadow-xs cursor-pointer'
                          : 'border-slate-200 bg-white hover:border-slate-300 cursor-pointer'
                        }`}
                    >
                      <div>
                        <div className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                          <span>{s.name}</span>
                          <span className="text-xs">{s.name.toLowerCase().includes('morn') ? '🌅' : s.name.toLowerCase().includes('even') ? '🌙' : '☀️'}</span>
                          {isExpired && (
                            <span className="text-[9px] font-black bg-rose-100 text-rose-700 px-1.5 py-0.2 rounded">
                              Ended
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 font-bold mt-0.5">{s.startTime} – {s.endTime}</div>
                      </div>
                      <div className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center ${isExpired ? 'border-slate-200 bg-slate-100' : isSel ? 'border-blue-600 bg-blue-600' : 'border-slate-300'
                        }`}>
                        {isSel && !isExpired && <div className="w-1 h-1 bg-white rounded-full" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ── Payment Details (Matching Reference Image) ──────────────────── */}
            <div className="sm:col-span-2 bg-blue-50/30 rounded-3xl p-5 border border-blue-150/70 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Wallet size={20} />
                </div>
                <div>
                  <h4 className="text-sm font-black text-slate-800">Payment Details</h4>
                  <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                    Select payment status and payment method
                  </p>
                </div>
              </div>

              {/* Payment Status Radios */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  Payment Status *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Paid */}
                  <div
                    onClick={() => setPaymentStatus('paid')}
                    className={`p-3.5 rounded-2xl border-2 cursor-pointer transition-all flex items-center justify-between ${paymentStatus === 'paid'
                      ? 'border-emerald-500 bg-emerald-50/60 shadow-xs'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-xl flex items-center justify-center ${paymentStatus === 'paid' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-400'
                        }`}>
                        <CheckCircle size={16} />
                      </div>
                      <span className={`text-xs font-black ${paymentStatus === 'paid' ? 'text-emerald-950' : 'text-slate-700'}`}>
                        Paid
                      </span>
                    </div>
                    <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${paymentStatus === 'paid' ? 'border-blue-600 bg-blue-600' : 'border-slate-300'
                      }`}>
                      {paymentStatus === 'paid' && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                    </div>
                  </div>

                  {/* Not Paid */}
                  <div
                    onClick={() => setPaymentStatus('pending')}
                    className={`p-3.5 rounded-2xl border-2 cursor-pointer transition-all flex items-center justify-between ${paymentStatus === 'pending'
                      ? 'border-amber-500 bg-amber-50/60 shadow-xs'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-xl border border-slate-300 flex items-center justify-center ${paymentStatus === 'pending' ? 'bg-amber-100 text-amber-700' : 'bg-slate-50 text-slate-400'
                        }`}>
                        <div className="w-2.5 h-2.5 rounded-full border border-slate-400" />
                      </div>
                      <span className={`text-xs font-black ${paymentStatus === 'pending' ? 'text-amber-950' : 'text-slate-700'}`}>
                        Not Paid
                      </span>
                    </div>
                    <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${paymentStatus === 'pending' ? 'border-blue-600 bg-blue-600' : 'border-slate-300'
                      }`}>
                      {paymentStatus === 'pending' && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                    </div>
                  </div>
                </div>
              </div>

              {/* Payment Method Radios (Only active when Paid is selected) */}
              {paymentStatus === 'paid' ? (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 block">
                    Payment Method * <span className="text-[10px] font-semibold text-blue-600">(Recorded in Billing & Payments)</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Online */}
                    <div
                      onClick={() => setPaymentMethod('Online')}
                      className={`p-3.5 rounded-2xl border-2 cursor-pointer transition-all flex items-center justify-between ${paymentMethod === 'Online'
                        ? 'border-blue-500 bg-blue-50/50 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div className={`w-7 h-7 rounded-xl flex items-center justify-center ${paymentMethod === 'Online' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-400'
                          }`}>
                          <CreditCard size={15} />
                        </div>
                        <div>
                          <span className={`text-xs font-black block leading-tight ${paymentMethod === 'Online' ? 'text-blue-950' : 'text-slate-700'}`}>
                            Online (UPI / Card)
                          </span>
                          <span className="text-[10px] text-slate-400 font-medium block">
                            UPI, GPay, PhonePe, Card
                          </span>
                        </div>
                      </div>
                      <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${paymentMethod === 'Online' ? 'border-blue-600 bg-blue-600' : 'border-slate-300'
                        }`}>
                        {paymentMethod === 'Online' && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                      </div>
                    </div>

                    {/* Cash */}
                    <div
                      onClick={() => setPaymentMethod('Cash')}
                      className={`p-3.5 rounded-2xl border-2 cursor-pointer transition-all flex items-center justify-between ${paymentMethod === 'Cash'
                        ? 'border-emerald-500 bg-emerald-50/50 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div className={`w-7 h-7 rounded-xl flex items-center justify-center ${paymentMethod === 'Cash' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-400'
                          }`}>
                          <Banknote size={16} />
                        </div>
                        <div>
                          <span className={`text-xs font-black block leading-tight ${paymentMethod === 'Cash' ? 'text-emerald-950' : 'text-slate-700'}`}>
                            Cash
                          </span>
                          <span className="text-[10px] text-slate-400 font-medium block">
                            Collected at OPD Counter
                          </span>
                        </div>
                      </div>
                      <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${paymentMethod === 'Cash' ? 'border-emerald-600 bg-emerald-600' : 'border-slate-300'
                        }`}>
                        {paymentMethod === 'Cash' && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800">
                  Will be recorded as <strong>Unpaid / Pay at Desk</strong> until collected at the counter/cabin.
                </div>
              )}
            </div>

            {/* Existing Patient & Doctor Reference Checkboxes */}
            <div className="sm:col-span-2 space-y-3 pt-3 border-t border-slate-100">
              <div className="flex items-center gap-6 flex-wrap">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isExisting}
                    onChange={e => setIsExisting(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-slate-700">
                    Existing Patient? <span className="text-[10px] font-medium text-slate-400">(Visited this hospital before)</span>
                  </span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showRmpFields}
                    onChange={e => setShowRmpFields(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-slate-700">
                    + Add Doctor Reference
                  </span>
                </label>
              </div>

              {showRmpFields && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200 animate-fadeIn">
                  <div>
                    <label className="text-[10px] font-bold text-slate-600 block mb-1 uppercase tracking-wider">Referring Doctor Name *</label>
                    <input
                      type="text"
                      required={showRmpFields}
                      value={rmpName}
                      onChange={e => setRmpName(e.target.value)}
                      placeholder="Dr. Srinivas / Doctor Name"
                      className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-500 font-medium"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-600 block mb-1 uppercase tracking-wider">Referring Doctor Mobile</label>
                    <input
                      type="tel"
                      value={rmpPhone}
                      onChange={e => setRmpPhone(e.target.value.replace(/\D/g, ''))}
                      placeholder="10-digit mobile"
                      className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-500 font-medium"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-600 block mb-1 uppercase tracking-wider">Place / Village</label>
                    <input
                      type="text"
                      value={rmpPlace}
                      onChange={e => setRmpPlace(e.target.value)}
                      placeholder="e.g. Adoni, Yemmiganur"
                      className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-500 font-medium"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {selectedDoctor && (
            <div className={`rounded-2xl p-4 flex items-center justify-between border transition-all ${isSelectedDoctorWalkInUnavailable
              ? 'bg-rose-50/80 border-rose-200'
              : 'bg-slate-50 border-slate-100'
              }`}>
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-xs font-bold text-slate-800">{selectedDoctor.name}</p>
                  {isSelectedDoctorWalkInUnavailable && (
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300">
                      ⛔ Walk-in Closed / Doctor Unavailable
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-slate-400 font-semibold">{selectedDoctor.specialization} · Est. Duration: {selectedDoctor.consultationDuration || 15} mins</p>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-slate-400 block font-semibold">Consultation Fee</span>
                <span className="text-sm font-black text-blue-600">₹{selectedDoctor.consultationFee}</span>
              </div>
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={isSelectedDoctorWalkInUnavailable}
              className={`w-full py-3.5 font-extrabold text-xs rounded-2xl border-none shadow-md transition-all flex items-center justify-center gap-2 ${isSelectedDoctorWalkInUnavailable
                ? 'bg-slate-300 text-slate-500 cursor-not-allowed shadow-none'
                : 'bg-blue-600 hover:bg-blue-700 text-white cursor-pointer shadow-blue-500/20'
                }`}
            >
              <Plus size={16} /> {isSelectedDoctorWalkInUnavailable ? 'Doctor Unavailable for Walk-in' : 'Generate & Assign Token'}
            </button>
          </div>
        </form>
      ) : (
        /* Generated Token Receipt Preview */
        <div className="space-y-6">
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl p-4 flex items-center gap-3">
            <CheckCircle size={20} className="text-emerald-600 shrink-0" />
            <div>
              <h4 className="font-extrabold text-sm">Token Generated Successfully!</h4>
              <p className="text-xs text-emerald-700 mt-0.5">Token is now active in doctor's cabin queue.</p>
            </div>
          </div>

          {/* Printable Ticket */}
          <div className="bg-slate-50 border-2 border-dashed border-slate-300 rounded-3xl p-6 text-center space-y-4 max-w-md mx-auto">
            <div className="text-xs font-black text-slate-400 uppercase tracking-widest">{hospitalProfile?.name || 'Hospital'}</div>
            <div className="text-xs text-slate-600 font-medium">Walk-in OPD Queue Slip</div>

            <div className="py-3 border-y border-dashed border-slate-200">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">YOUR TOKEN NUMBER</span>
              <span className="text-6xl font-black text-blue-600 tracking-tight">#{generated.tokenNo}</span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-left text-xs">
              <div>
                <span className="text-slate-400 font-bold block text-[10px]">PATIENT</span>
                <span className="font-extrabold text-slate-800">{generated.patientName}</span>
              </div>
              <div>
                <span className="text-slate-400 font-bold block text-[10px]">PHONE</span>
                <span className="font-extrabold text-slate-800">{generated.patientPhone}</span>
              </div>
              <div>
                <span className="text-slate-400 font-bold block text-[10px]">DOCTOR</span>
                <span className="font-extrabold text-slate-800">{generated.doctorName}</span>
              </div>
              <div>
                <span className="text-slate-400 font-bold block text-[10px]">SESSION</span>
                <span className="font-extrabold text-slate-800 uppercase">{generated.session} OPD</span>
              </div>
              <div>
                <span className="text-slate-400 font-bold block text-[10px]">QUEUE POSITION</span>
                <span className="font-extrabold text-blue-600">#{generated.queuePosition} in line</span>
              </div>
              <div>
                <span className="text-slate-400 font-bold block text-[10px]">CONSULTATION FEE</span>
                <span className="font-extrabold text-emerald-600">₹{generated.consultationFee}</span>
              </div>
            </div>

            <div className="pt-2 border-t border-dashed border-slate-200 text-[10px] text-slate-400">
              Generated on {generated.bookingDate} at {generated.time}
            </div>
          </div>

          <div className="flex gap-3 justify-center">
            <button
              onClick={() => window.print()}
              className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs rounded-xl cursor-pointer border-none flex items-center gap-2"
            >
              <Printer size={14} /> Print Token Slip
            </button>
            <button
              onClick={handleReset}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs rounded-xl cursor-pointer border-none flex items-center gap-2"
            >
              <Plus size={14} /> Generate Another Token
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

// ─── Call Confirmation Modal Component ─────────────────────────────────────
const CallConfirmationModal: React.FC<{
  token: TokenRecord;
  onConfirm: () => void;
  onClose: () => void;
}> = ({ token, onConfirm, onClose }) => {
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-3 sm:p-4 animate-fadeIn">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center animate-bounce">
              <Volume2 size={20} />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-800">Call Patient Token</h3>
              <p className="text-[11px] text-slate-400 font-semibold">Sound chime & broadcast to digital screens</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 font-bold border-none cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="bg-gradient-to-br from-amber-500/10 via-amber-50/50 to-orange-50/20 border border-amber-200 rounded-2xl p-5 text-center space-y-2">
          <span className="text-[10px] font-black uppercase tracking-widest text-amber-700 block">Calling Token Number</span>
          <div className="text-5xl font-black text-amber-900 tracking-tight">#{token.tokenNo}</div>
          <div className="pt-2 border-t border-amber-200/60">
            <p className="font-extrabold text-base text-slate-800">{token.patientName}</p>
            <p className="text-xs text-slate-500 font-semibold">{token.patientPhone} · {token.doctorName}</p>
            <p className="text-[11px] text-amber-700 font-bold mt-1 uppercase tracking-wide">
              {token.session} OPD · {token.departmentName}
            </p>
          </div>
        </div>

        <p className="text-xs text-slate-500 text-center font-medium leading-relaxed">
          Confirming will play an audio chime, notify display boards, and update token status to <strong className="text-amber-800 font-bold">Calling</strong>.
        </p>

        <div className="grid grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs cursor-pointer border-none transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="py-3 bg-amber-500 hover:bg-amber-600 text-white font-black rounded-xl text-xs cursor-pointer border-none shadow-md shadow-amber-500/25 flex items-center justify-center gap-1.5 transition-all"
          >
            <Volume2 size={16} /> Confirm & Call
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── Smart Re-Admission Modal Component ──────────────────────────────────────
const ReadmissionModal: React.FC<{
  token: TokenRecord;
  doctors: HospitalDoctor[];
  tokens: TokenRecord[];
  onClose: () => void;
  onSuccess: (updated: TokenRecord) => void;
}> = ({ token, doctors, tokens, onClose, onSuccess }) => {
  const { readmitToken } = useHospital();
  const activeDoctors = doctors.filter(d => d.active !== false);

  const { dateStr: todayIST } = getNowIST();
  const tomorrowIST = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
  }, []);

  const [readmitDate, setReadmitDate] = useState<string>(todayIST);

  const [selectedDoctorId, setSelectedDoctorId] = useState(() => {
    const isDocActive = activeDoctors.some(d => d.id === token.doctorId);
    return isDocActive ? token.doctorId : (activeDoctors[0]?.id || token.doctorId);
  });

  const selectedDoctor = doctors.find(d => d.id === selectedDoctorId);
  const docSessions = (selectedDoctor?.sessions || []).filter(s => s.active !== false);
  const morningEndTime = docSessions.find(s => s.name.toLowerCase().includes('morn'))?.endTime || '01:00 PM';
  const eveningEndTime = docSessions.find(s => s.name.toLowerCase().includes('even'))?.endTime || '09:00 PM';

  const isMorningExpired = isSessionExpiredInIST(morningEndTime, readmitDate);
  const isEveningExpired = isSessionExpiredInIST(eveningEndTime, readmitDate);
  const allSessionsExpiredToday = isMorningExpired && isEveningExpired && readmitDate === todayIST;

  const [selectedSession, setSelectedSession] = useState<'morning' | 'afternoon' | 'evening'>(() => {
    const morningEnded = isSessionExpiredInIST(morningEndTime, todayIST);
    if (morningEnded) return 'evening';
    return token.session === 'evening' ? 'evening' : 'morning';
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const origFee = Number(token.consultationFee || 0);
  const targetFee = Number(selectedDoctor?.consultationFee || origFee);
  const feeDifference = Math.max(0, targetFee - origFee);

  const targetDocQueueCount = tokens.filter(t =>
    t.doctorId === selectedDoctorId &&
    (t.bookingDate === readmitDate || (!t.bookingDate && t.status !== 'not-visited')) &&
    t.session === selectedSession &&
    ['booked', 'waiting', 'checked-in', 'calling'].includes(t.status)
  ).length;

  const handleConfirmReadmit = async () => {
    if (!selectedDoctorId) {
      setError('Please select a doctor to re-admit.');
      return;
    }
    const currentSessionExpired = selectedSession === 'morning' ? isMorningExpired : isEveningExpired;
    if (currentSessionExpired) {
      setError(`The ${selectedSession} OPD session has already ended for ${readmitDate}. Please select an upcoming active session or switch to tomorrow.`);
      return;
    }
    setIsSubmitting(true);
    setError('');
    try {
      const updated = await readmitToken(token.id, selectedDoctorId, selectedSession, feeDifference, readmitDate);
      onSuccess(updated);
    } catch (err: any) {
      setError(err.message || 'Failed to re-admit patient. Please try again.');
      setIsSubmitting(false);
    }
  };

  const isSameDoctor = selectedDoctorId === token.doctorId;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-7 shadow-2xl space-y-5 my-6 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 pb-3.5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-black">
              <UserCheck size={20} />
            </div>
            <div>
              <h3 className="font-black text-slate-900 text-base leading-tight">Smart Patient Re-Admission</h3>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                Re-assign missed token into today's active OPD queue
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 border-none bg-transparent cursor-pointer transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-bold flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-4 flex-1 overflow-y-auto pr-1">
          {/* Patient Card */}
          <div className="p-3.5 bg-slate-50/80 rounded-2xl border border-slate-100 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={resolveAvatarSrc(token.patientAvatar, token.patientName)}
                  alt={token.patientName}
                  onError={(e) => { (e.target as HTMLImageElement).src = getInitialsAvatarUrl(token.patientName); }}
                  className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                />
                <div className="min-w-0">
                  <span className="font-extrabold text-slate-900 text-sm">{token.patientName}</span>
                  <span className="text-xs text-slate-500 ml-2 font-medium">({token.patientAge} {token.patientAgeUnit || 'Yrs'} · {token.patientGender})</span>
                </div>
              </div>
              <span className="text-[10px] font-black bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
                Original #{token.tokenNo}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 font-medium flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>📞 {token.patientPhone}</span>
              {(token.patientAddress || token.address || token.place) && (
                <span className="truncate max-w-[200px]">📍 {token.patientAddress || token.address || token.place}</span>
              )}
            </div>
            <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between text-[11px]">
              <span className="text-slate-500 font-medium">
                Booked on: <strong className="text-slate-800">{token.bookingDate || 'Past date'}</strong> (Dr. {token.doctorName})
              </span>
              <span className={`font-bold px-2 py-0.5 rounded ${token.paymentStatus === 'paid' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                }`}>
                {token.paymentStatus === 'paid' ? `Paid ₹${origFee}` : `Pay at Desk (₹${origFee})`}
              </span>
            </div>
          </div>

          {/* Doctor Selection */}
          <div className="space-y-1.5">
            <label className="text-xs font-black text-slate-700 uppercase tracking-wide">
              Select Doctor for Consultation Today
            </label>
            <select
              value={selectedDoctorId}
              onChange={e => setSelectedDoctorId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 outline-none focus:border-blue-500"
            >
              {activeDoctors.map(doc => (
                <option key={doc.id} value={doc.id}>
                  Dr. {doc.name} ({doc.departmentName || 'General'}) — Fee: ₹{doc.consultationFee || 500} {doc.id === token.doctorId ? '(Original Doctor)' : ''}
                </option>
              ))}
            </select>
            {!isSameDoctor && (
              <p className="text-[11px] text-amber-700 font-semibold bg-amber-50 p-2 rounded-xl border border-amber-100">
                ⚠️ Switching from Dr. {token.doctorName} to Dr. {selectedDoctor?.name}.
              </p>
            )}
          </div>

          {/* Session Selection */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-black text-slate-700 uppercase tracking-wide">
                Select OPD Session ({readmitDate === todayIST ? 'Today' : 'Tomorrow'})
              </label>
              {allSessionsExpiredToday && (
                <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full">
                  All OPD Sessions Ended Today
                </span>
              )}
            </div>

            {/* Notice if all sessions ended today */}
            {allSessionsExpiredToday && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex flex-col gap-2">
                <div className="flex items-center gap-2 font-bold">
                  <AlertCircle size={15} className="text-amber-600 shrink-0" />
                  <span>All OPD sessions have concluded for today (IST).</span>
                </div>
                <p className="text-[11px] text-amber-800 leading-relaxed">
                  Morning (10:00 AM - 01:00 PM) and Evening (05:00 PM - 09:00 PM) consultations have ended. You can schedule this patient into tomorrow's queue.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setReadmitDate(tomorrowIST);
                    setSelectedSession('morning');
                  }}
                  className="self-start px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-black cursor-pointer shadow-xs transition-colors"
                >
                  Schedule for Tomorrow ({tomorrowIST})
                </button>
              </div>
            )}

            {readmitDate !== todayIST && (
              <div className="flex items-center justify-between p-2.5 bg-blue-50 border border-blue-200 rounded-xl text-xs font-bold text-blue-900">
                <span>Booking Date: <strong>Tomorrow ({readmitDate})</strong></span>
                <button
                  type="button"
                  onClick={() => {
                    setReadmitDate(todayIST);
                    setSelectedSession(isMorningExpired ? 'evening' : 'morning');
                  }}
                  className="text-[11px] text-blue-700 underline font-semibold cursor-pointer"
                >
                  Switch to Today
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isMorningExpired}
                onClick={() => !isMorningExpired && setSelectedSession('morning')}
                className={`p-3 rounded-xl border text-xs font-bold transition-all flex flex-col items-center gap-0.5 relative ${isMorningExpired
                  ? 'border-slate-200 bg-slate-50 text-slate-400 opacity-50 cursor-not-allowed'
                  : selectedSession === 'morning'
                    ? 'border-blue-600 bg-blue-50 text-blue-700 shadow-2xs font-black cursor-pointer'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 cursor-pointer'
                  }`}
              >
                <div className="flex items-center gap-1.5">
                  <span>Morning OPD</span>
                  {isMorningExpired && (
                    <span className="text-[9px] font-black bg-rose-100 text-rose-700 px-1.5 py-0.2 rounded">
                      Ended
                    </span>
                  )}
                </div>
                <span className="text-[10px] text-slate-400 font-semibold">10:00 AM - 01:00 PM</span>
              </button>

              <button
                type="button"
                disabled={isEveningExpired}
                onClick={() => !isEveningExpired && setSelectedSession('evening')}
                className={`p-3 rounded-xl border text-xs font-bold transition-all flex flex-col items-center gap-0.5 relative ${isEveningExpired
                  ? 'border-slate-200 bg-slate-50 text-slate-400 opacity-50 cursor-not-allowed'
                  : selectedSession === 'evening'
                    ? 'border-blue-600 bg-blue-50 text-blue-700 shadow-2xs font-black cursor-pointer'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 cursor-pointer'
                  }`}
              >
                <div className="flex items-center gap-1.5">
                  <span>Evening OPD</span>
                  {isEveningExpired && (
                    <span className="text-[9px] font-black bg-rose-100 text-rose-700 px-1.5 py-0.2 rounded">
                      Ended
                    </span>
                  )}
                </div>
                <span className="text-[10px] text-slate-400 font-semibold">05:00 PM - 09:00 PM</span>
              </button>
            </div>
            <p className="text-[10px] text-slate-400 font-semibold text-center mt-1">
              Active Queue: {targetDocQueueCount} patients currently waiting {readmitDate === todayIST ? 'today' : 'on selected date'}
            </p>
          </div>

          {/* Financial Calculation Card */}
          <div className="p-3.5 bg-gradient-to-br from-blue-50/60 to-slate-50 border border-blue-100 rounded-2xl space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-slate-600">Original Consultation Fee Credited</span>
              <span className="text-emerald-700 font-mono font-black">₹{origFee}</span>
            </div>
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-slate-600">New Doctor Consultation Fee</span>
              <span className="text-slate-900 font-mono font-black">₹{targetFee}</span>
            </div>
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-slate-600 flex items-center gap-1">
                <ShieldCheck size={13} className="text-emerald-600" />
                InstaToken Platform Fee
              </span>
              <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded text-[10px]">
                ₹0.00 (Zero Penalty / Free Revisit)
              </span>
            </div>

            <div className="pt-2 border-t border-blue-200/60 flex items-center justify-between">
              <div>
                <span className="text-xs font-black text-slate-900 block">Difference Payable at Desk</span>
                <span className="text-[10px] text-slate-500 font-medium">
                  {feeDifference > 0 ? 'Collect cash difference from patient' : 'Previous online payment fully covers visit'}
                </span>
              </div>
              <span className={`text-base font-black font-mono px-2.5 py-1 rounded-xl ${feeDifference > 0 ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-800'
                }`}>
                {feeDifference > 0 ? `₹${feeDifference}` : '₹0.00'}
              </span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2.5 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer border-none transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmReadmit}
            disabled={isSubmitting}
            className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs rounded-xl cursor-pointer border-none shadow-md shadow-blue-500/25 flex items-center justify-center gap-2 transition-all disabled:opacity-60"
          >
            {isSubmitting ? (
              <span>Re-Admitting...</span>
            ) : (
              <>
                <UserCheck size={15} />
                <span>Confirm Re-Admission</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── Patient File Modal Component ──────────────────────────────────────────
const PatientFileModal: React.FC<{
  token: TokenRecord;
  allTokens: TokenRecord[];
  onClose: () => void;
}> = ({ token, allTokens, onClose }) => {
  const patientPastTokens = allTokens.filter(t =>
    t.id !== token.id &&
    ((t.patientPhone && t.patientPhone === token.patientPhone) ||
      (t.patientName && t.patientName.toLowerCase() === token.patientName.toLowerCase()))
  );

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 animate-fadeIn">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
          <div className="flex items-center gap-3">
            <img
              src={resolveAvatarSrc(token.patientAvatar, token.patientName)}
              alt={token.patientName}
              onError={(e) => { (e.target as HTMLImageElement).src = getInitialsAvatarUrl(token.patientName); }}
              className="w-11 h-11 rounded-2xl object-cover border border-blue-100 shrink-0"
            />
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-black text-slate-800">{token.patientName}</h3>
                <span className="text-[10px] font-extrabold px-2 py-0.5 bg-blue-100 text-blue-800 rounded-full">
                  Token #{token.tokenNo}
                </span>
                <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${statusColors[token.status] || 'bg-slate-100 text-slate-700'}`}>
                  {token.status.toUpperCase()}
                </span>
              </div>
              <p className="text-xs text-slate-400 font-semibold mt-0.5">
                Hospital OPD Patient File & Consultation Dossier
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-600 cursor-pointer border-none font-bold"
          >
            ✕
          </button>
        </div>

        {/* Patient Profile Card */}
        <div className="bg-slate-50/70 border border-slate-100 rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3.5 text-xs">
          <div>
            <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">Age & Gender</span>
            <span className="font-extrabold text-slate-800">{token.patientAge} Years · {token.patientGender}</span>
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">Phone</span>
            <span className="font-extrabold text-slate-800 flex items-center gap-1">
              <Phone size={11} className="text-blue-500" /> {token.patientPhone}
            </span>
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">Patient Status</span>
            <span className={`font-extrabold text-[11px] px-2 py-0.5 rounded-full inline-flex items-center gap-1 mt-0.5 ${token.isExisting ? 'bg-purple-100 text-purple-800' : 'bg-emerald-100 text-emerald-800'}`}>
              {token.isExisting ? 'Existing Patient' : 'New Patient'}
            </span>
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">Registration Type</span>
            <span className="font-extrabold text-slate-800 capitalize flex items-center gap-1">
              {token.type === 'online' ? <Wifi size={11} className="text-blue-500" /> : <WifiOff size={11} className="text-slate-500" />}
              {token.type} OPD
            </span>
          </div>
        </div>

        {/* Doctor Reference & Quick Patient Contact */}
        <div className="bg-blue-50/60 border border-blue-100 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-blue-900 block">Doctor Reference / Source</span>
            {(token.doctorReference && token.doctorReference.name) || (token.rmpReference && token.rmpReference.name) ? (
              <p className="font-extrabold text-slate-800 mt-0.5 flex items-center gap-1.5">
                <span className="text-blue-700">Dr. {token.doctorReference?.name || token.rmpReference?.name}</span>
                {(token.doctorReference?.phone || token.rmpReference?.phone) && (
                  <span className="text-slate-500 font-medium">({token.doctorReference?.phone || token.rmpReference?.phone})</span>
                )}
              </p>
            ) : (
              <p className="text-slate-500 font-medium italic mt-0.5">Direct Registration (No Doctor Reference)</p>
            )}
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            {token.patientPhone && (
              <>
                <a
                  href={`tel:${token.patientPhone}`}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-[11px] flex items-center gap-1.5 transition-colors no-underline cursor-pointer"
                >
                  <Phone size={12} /> Call Phone
                </a>
                <a
                  href={`https://wa.me/${token.patientPhone.replace(/\D/g, '').length === 10 ? '91' + token.patientPhone.replace(/\D/g, '') : token.patientPhone.replace(/\D/g, '')}?text=${encodeURIComponent(`Hello ${token.patientName}, your token #${token.tokenNo} for Dr. ${token.doctorName} is being called at the hospital. Please proceed to the consultation room.\n\nLive Token & Queue Pass: ${(typeof window !== 'undefined' && window.location.origin ? window.location.origin : 'https://instatoken.in')}/confirmation/${token.id}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-[11px] flex items-center gap-1.5 transition-colors no-underline cursor-pointer"
                >
                  <MessageSquare size={12} /> WhatsApp
                </a>
              </>
            )}
          </div>
        </div>

        {/* Current Consultation Details */}
        <div className="border border-slate-100 rounded-2xl p-4 space-y-3">
          <h4 className="text-xs font-black text-slate-800 flex items-center gap-1.5 uppercase tracking-wider">
            <Stethoscope size={14} className="text-blue-600" /> Current OPD Consultation Details
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div className="bg-blue-50/50 p-2.5 rounded-xl border border-blue-100/50">
              <span className="text-[10px] text-slate-400 font-bold block">Consulting Doctor</span>
              <span className="font-black text-slate-800">{token.doctorName}</span>
              <span className="text-[10px] text-blue-600 font-semibold block mt-0.5">{token.departmentName}</span>
            </div>
            <div className="bg-blue-50/50 p-2.5 rounded-xl border border-blue-100/50">
              <span className="text-[10px] text-slate-400 font-bold block">OPD Session & Slot</span>
              <span className="font-black text-slate-800 capitalize">{token.session} OPD</span>
              <span className="text-[10px] text-slate-500 font-semibold block mt-0.5">{token.time} ({token.bookingDate})</span>
            </div>
            <div className="bg-emerald-50/50 p-2.5 rounded-xl border border-emerald-100/50">
              <span className="text-[10px] text-slate-400 font-bold block">Consultation Fee</span>
              <span className="font-black text-emerald-700 text-base">₹{token.consultationFee}</span>
              <span className={`text-[9px] font-extrabold block mt-0.5 ${token.paymentStatus === 'paid' ? 'text-emerald-600' : 'text-amber-600'}`}>
                {token.paymentStatus.toUpperCase()} via {token.paymentMethod || 'Hospital Desk'}
              </span>
            </div>
          </div>
        </div>

        {/* Doctor Reference & Complaint Notes */}
        <div className="border border-slate-100 rounded-2xl p-4 space-y-2">
          <h4 className="text-xs font-black text-slate-800 flex items-center gap-1.5 uppercase tracking-wider">
            <FileText size={14} className="text-slate-600" /> Chief Complaints & Doctor Reference Notes
          </h4>
          <div className="bg-slate-50 p-3 rounded-xl text-xs text-slate-700 font-medium leading-relaxed">
            {token.notes ? (
              <p>{token.notes}</p>
            ) : (
              <p className="text-slate-400 italic">No specific complaint notes recorded. Standard consultation queue token.</p>
            )}
          </div>
        </div>

        {/* Past Tokens / OPD Visit History */}
        <div className="border border-slate-100 rounded-2xl p-4 space-y-2.5">
          <h4 className="text-xs font-black text-slate-800 flex items-center gap-1.5 uppercase tracking-wider">
            <Clock size={14} className="text-purple-600" /> Past OPD Consultation History ({patientPastTokens.length})
          </h4>
          {patientPastTokens.length === 0 ? (
            <p className="text-xs text-slate-400 italic py-2">First recorded visit at this hospital.</p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto">
              {patientPastTokens.map(pt => (
                <div key={pt.id} className="py-2 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-slate-800">Token #{pt.tokenNo} · {pt.doctorName}</span>
                    <span className="text-[10px] text-slate-400 block font-medium">{pt.departmentName} · {pt.bookingDate}</span>
                  </div>
                  <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${statusColors[pt.status] || 'bg-slate-100 text-slate-600'}`}>
                    {pt.status.toUpperCase()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Revenue Status Note */}
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 flex items-start gap-2.5 text-xs text-amber-900">
          <AlertCircle size={16} className="text-amber-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold block">Hospital Financial Ledger Policy:</span>
            <span className="text-[11px] text-amber-800">
              Revenue from this consultation is strictly posted to the hospital earnings report only when marked as <strong className="font-black text-emerald-800">Completed</strong>. Calling, skipped, or late-coming tokens remain pending and will not count towards realized revenue.
            </span>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl cursor-pointer border-none"
          >
            Close File
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── Token Management Table Component ─────────────────────────────────────
const TokenTable: React.FC<{
  tokens: TokenRecord[];
  title: string;
  subtitle: string;
  onAddClick: () => void;
  defaultDateFilter?: string;
  isRevisitView?: boolean;
  isUnvisitedView?: boolean;
  onIssueFollowUp?: (pat: any) => void;
}> = ({
  tokens: toks,
  title,
  subtitle,
  onAddClick,
  defaultDateFilter,
  isRevisitView,
  isUnvisitedView,
  onIssueFollowUp
}) => {
    const { updateTokenStatus, callPatientToken, updateTokenPayment, cancelToken, markTokensUnvisited, assignManualTokenNumber, departments, doctors, hospitalProfile, patients } = useHospital();
    const isMethod2 = (hospitalProfile?.token_mode || hospitalProfile?.tokenMode) === 'method2';
    const [manualInputs, setManualInputs] = useState<Record<string, string>>({});
    const [assigningId, setAssigningId] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [deptFilter, setDeptFilter] = useState('all');
    const [docFilter, setDocFilter] = useState('all');
    const [dateFilter, setDateFilter] = useState(() => defaultDateFilter !== undefined ? defaultDateFilter : '');

    useEffect(() => {
      setDateFilter(defaultDateFilter !== undefined ? defaultDateFilter : '');
    }, [defaultDateFilter]);

    // Modal states
    const [callConfirmToken, setCallConfirmToken] = useState<TokenRecord | null>(null);
    const [selectedPatientToken, setSelectedPatientToken] = useState<TokenRecord | null>(null);
    const [paymentModalToken, setPaymentModalToken] = useState<TokenRecord | null>(null);
    const [completingPaymentToken, setCompletingPaymentToken] = useState<TokenRecord | null>(null);
    const [readmitTokenTarget, setReadmitTokenTarget] = useState<TokenRecord | null>(null);

    const filteredDocList = deptFilter === 'all'
      ? doctors
      : doctors.filter(d => d.departmentId === deptFilter);

    const todayStr = getISTDateOffset(0);
    const tomorrowStr = getISTDateOffset(1);
    const yesterdayStr = getISTDateOffset(-1);

    const pendingAssignmentList = useMemo(() => {
      return toks.filter(t => t.status === 'pending_assignment' || t.tokenNo === null || t.tokenNo === undefined);
    }, [toks]);

    const getSuggestedTokenNo = (targetTok: TokenRecord): string => {
      const targetDate = normalizeDateToIST(targetTok.bookingDate || (targetTok as any).date || (targetTok as any).token_date, todayStr);
      const targetSess = (targetTok.session || 'morning').toLowerCase();
      const maxAssigned = toks
        .filter(t =>
          t.id !== targetTok.id &&
          t.doctorId === targetTok.doctorId &&
          normalizeDateToIST(t.bookingDate || (t as any).date || (t as any).token_date, todayStr) === targetDate &&
          (t.session || 'morning').toLowerCase() === targetSess &&
          t.status !== 'cancelled' &&
          t.status !== 'pending_assignment' &&
          t.tokenNo !== null &&
          t.tokenNo !== undefined
        )
        .reduce((max, t) => Math.max(max, Number(t.tokenNo || 0) || 0), 0);
      return String(maxAssigned + 1);
    };

    const filtered = toks.filter(t => {
      const matchesSearch =
        (t.patientName || '').toLowerCase().includes(search.toLowerCase()) ||
        (t.patientPhone || '').includes(search) ||
        (t.doctorName || '').toLowerCase().includes(search.toLowerCase()) ||
        String(t.tokenNo ?? '').toLowerCase().includes(search.toLowerCase());

      const matchesStatus = statusFilter === 'all' || (statusFilter === 'pending_assignment'
        ? (t.status === 'pending_assignment' || t.tokenNo === null || t.tokenNo === undefined)
        : t.status === statusFilter);
      const matchesDept = deptFilter === 'all' || t.departmentId === deptFilter;
      const matchesDoc = docFilter === 'all' || t.doctorId === docFilter;
      const tDate = normalizeDateToIST(t.bookingDate || (t as any).date || (t as any).token_date || (t as any).appointment_date, todayStr);
      const matchesDate = !dateFilter || tDate === dateFilter;

      return matchesSearch && matchesStatus && matchesDept && matchesDoc && matchesDate;
    }).sort((a, b) => {
      const aPending = a.status === 'pending_assignment' || a.tokenNo === null || a.tokenNo === undefined ? 0 : 1;
      const bPending = b.status === 'pending_assignment' || b.tokenNo === null || b.tokenNo === undefined ? 0 : 1;
      return aPending - bPending;
    });

    const totalCount = filtered.length;
    const completedCount = filtered.filter(t => t.status === 'completed').length;
    const callingCount = filtered.filter(t => t.status === 'calling').length;
    const inCabinCount = filtered.filter(t => ['checked-in', 'arrived', 'in-consultation'].includes(t.status)).length;
    const lateComingCount = filtered.filter(t => t.status === 'late-coming').length;

    const unvisitedTokensInView = filtered.filter(t => t.status !== 'completed' && t.status !== 'cancelled');
    const navigate = useNavigate();
    const confirm = useConfirm();
    const handleMarkSingleUnvisited = async (tok: TokenRecord) => {
      const ok = await confirm({
        title: 'Mark Token as Unvisited?',
        message: `Mark Token #${tok.tokenNo ?? 'Pending'} (${tok.patientName}) as Unvisited and move to the Unvisited Directory?`,
        confirmText: 'Mark Unvisited',
        cancelText: 'Cancel',
        variant: 'warning'
      });
      if (ok) {
        await markTokensUnvisited([tok.id]);
      }
    };

    const handleRouteToUnvisited = async () => {
      if (unvisitedTokensInView.length === 0) {
        alert('No unvisited or pending tokens found to route in this view.');
        return;
      }
      const ok = await confirm({
        title: 'Route Absent Tokens?',
        message: `Route all ${unvisitedTokensInView.length} absent tokens to the Unvisited Directory? This preserves full payment credit and patient history for future re-admission.`,
        confirmText: 'Route All',
        cancelText: 'Cancel',
        variant: 'warning'
      });
      if (ok) {
        await markTokensUnvisited(unvisitedTokensInView.map(t => t.id));
        navigate('/hospital/tokens/unvisited');
      }
    };

    // STRICT REVENUE INTEGRITY: Revenue is strictly earned ONLY upon completion!
    const totalEarnedRevenue = filtered
      .filter(t => t.status === 'completed')
      .reduce((acc, t) => acc + (t.consultationFee || 0), 0);

    return (
      <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-100 shadow-sm overflow-hidden space-y-0">
        {/* Table Header & Summary KPI Strip */}
        <div className="p-3.5 sm:p-5 border-b border-slate-100 space-y-3 sm:space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-black text-slate-800 text-sm">{title}</h3>
                <span className="text-[11px] font-bold px-2 py-0.5 bg-blue-50 text-blue-600 rounded-full">
                  {filtered.length} Displayed
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {isUnvisitedView ? (
                <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-3 py-1.5 rounded-xl border border-blue-200 flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-blue-600" /> Zero-Delete Protected • Click "Re-Admit" on any row to assign patient to today's queue
                </span>
              ) : (
                unvisitedTokensInView.length > 0 && (
                  <button
                    type="button"
                    onClick={handleRouteToUnvisited}
                    className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold text-xs rounded-xl cursor-pointer border border-amber-200 inline-flex items-center gap-1.5 transition-colors"
                    title="Route absent tokens to Unvisited Directory"
                  >
                    <UserX size={13} /> Route to Unvisited ({unvisitedTokensInView.length})
                  </button>
                )
              )}
              {!isMethod2 && (
                <button
                  onClick={onAddClick}
                  className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs rounded-xl cursor-pointer border-none inline-flex items-center gap-1.5 shadow-sm shadow-blue-500/20"
                >
                  <Plus size={14} /> Add Walk-in Token
                </button>
              )}
            </div>
          </div>

          {/* Analytics Mini Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 pt-2 border-t border-slate-100/80">
            <div className="bg-slate-50 p-2.5 rounded-xl text-center">
              <p className="text-[10px] font-bold text-slate-400">Total Tokens</p>
              <p className="text-sm font-black text-slate-800">{totalCount}</p>
            </div>
            <div className="bg-amber-50 p-2.5 rounded-xl text-center">
              <p className="text-[10px] font-bold text-amber-600">Calling Now</p>
              <p className="text-sm font-black text-amber-700">{callingCount}</p>
            </div>
            <div className="bg-indigo-50 p-2.5 rounded-xl text-center">
              <p className="text-[10px] font-bold text-indigo-600">In-Cabin</p>
              <p className="text-sm font-black text-indigo-700">{inCabinCount}</p>
            </div>
            <div className="bg-orange-50 p-2.5 rounded-xl text-center">
              <p className="text-[10px] font-bold text-orange-600">Late / On Hold</p>
              <p className="text-sm font-black text-orange-700">{lateComingCount}</p>
            </div>
            <div className="bg-emerald-50 p-2.5 rounded-xl text-center">
              <p className="text-[10px] font-bold text-emerald-600">Completed Visits</p>
              <p className="text-sm font-black text-emerald-700">{completedCount}</p>
            </div>
            <div className="bg-purple-50 p-2.5 rounded-xl text-center col-span-2 sm:col-span-1">
              <p className="text-[10px] font-bold text-purple-600">Realized Revenue</p>
              <p className="text-sm font-black text-purple-700">₹{totalEarnedRevenue.toLocaleString('en-IN')}</p>
              <span className="text-[8px] text-purple-500 font-bold block">Completed Only</span>
            </div>
          </div>

          {/* Late-Coming / On-Hold Banner Notice */}
          {lateComingCount > 0 && (
            <div className="bg-orange-50/80 border border-orange-200 rounded-2xl p-3 flex items-center justify-between gap-3 text-xs text-orange-900 animate-fadeIn">
              <div className="flex items-center gap-2">
                <span className="text-base">⏳</span>
                <div>
                  <span className="font-extrabold">{lateComingCount} Patient(s) Marked as Late-Coming / On Hold</span>
                  <p className="text-[11px] text-orange-700 font-medium">
                    These tokens were skipped to keep queue moving. Once the patient arrives, click <strong className="font-bold">Call Now</strong> to admit them.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setStatusFilter('late-coming')}
                className="px-3 py-1 bg-orange-600 hover:bg-orange-700 text-white font-bold text-[11px] rounded-xl border-none cursor-pointer shrink-0"
              >
                View On-Hold Queue
              </button>
            </div>
          )}

          {/* Method 2 Zero-Search Awaiting Token # Assignment Queue */}
          {isMethod2 && pendingAssignmentList.length > 0 && (
            <div className="bg-indigo-50/90 border-2 border-indigo-200 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-600 animate-pulse" />
                  <span className="text-xs font-black text-indigo-950">
                    Awaiting Token # Assignment ({pendingAssignmentList.length})
                  </span>
                  <span className="text-[10px] font-bold text-indigo-700 bg-white px-2 py-0.5 rounded-full border border-indigo-200">
                    Assign directly without searching
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {pendingAssignmentList.map(pt => {
                  const pDate = normalizeDateToIST(pt.bookingDate || (pt as any).date || (pt as any).token_date, todayStr);
                  const suggested = getSuggestedTokenNo(pt);
                  const currentVal = manualInputs[pt.id] ?? suggested;
                  const dateBadge = pDate === todayStr ? `Today · ${formatISTShortDate(pDate)}` : pDate === tomorrowStr ? `Tomorrow · ${formatISTShortDate(pDate)}` : formatISTShortDate(pDate);
                  return (
                    <div key={pt.id} className="bg-white border border-indigo-200/80 rounded-xl p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-2xs">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-black text-slate-900 text-xs">{pt.patientName}</span>
                          <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700">{pt.doctorName}</span>
                          <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800">{dateBadge}</span>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 capitalize">{pt.session || 'morning'}</span>
                        </div>
                        <p className="text-[10.5px] text-slate-500 font-semibold mt-0.5 truncate">
                          {pt.patientPhone} · {pt.paymentStatus === 'paid' ? 'Paid Online' : 'Pay at Hospital'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <input
                          type="text"
                          placeholder="Token #"
                          value={currentVal}
                          onChange={e => setManualInputs(prev => ({ ...prev, [pt.id]: e.target.value }))}
                          onKeyDown={async (e) => {
                            if (e.key === 'Enter' && currentVal.trim() && assigningId !== pt.id) {
                              setAssigningId(pt.id);
                              const res = await assignManualTokenNumber(pt.id, currentVal.trim());
                              setAssigningId(null);
                              if (!res.success) alert(res.message || 'Failed to assign token number');
                            }
                          }}
                          className="w-20 px-2 py-1 border border-indigo-300 rounded-lg text-xs font-black text-slate-800 bg-indigo-50/40 focus:outline-none focus:border-indigo-600"
                        />
                        <button
                          type="button"
                          disabled={assigningId === pt.id || !currentVal.trim()}
                          onClick={async () => {
                            const val = currentVal.trim();
                            if (!val) return;
                            setAssigningId(pt.id);
                            const res = await assignManualTokenNumber(pt.id, val);
                            setAssigningId(null);
                            if (!res.success) {
                              alert(res.message || 'Failed to assign token number');
                            } else {
                              setManualInputs(prev => ({ ...prev, [pt.id]: '' }));
                            }
                          }}
                          className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-[10px] font-black cursor-pointer border-none shadow-xs"
                        >
                          {assigningId === pt.id ? 'Saving...' : 'Assign #'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Filter Controls */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <select
              value={deptFilter}
              onChange={e => {
                setDeptFilter(e.target.value);
                setDocFilter('all');
              }}
              className="text-xs font-bold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 outline-none cursor-pointer"
            >
              <option value="all">All Departments</option>
              {departments.map(d => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>

            <select
              value={docFilter}
              onChange={e => setDocFilter(e.target.value)}
              className="text-xs font-bold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 outline-none cursor-pointer"
            >
              <option value="all">All Doctors</option>
              {filteredDocList.map(d => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>

            <div className="flex items-center gap-1 flex-wrap">
              {[
                { key: '', label: 'All Dates' },
                { key: todayStr, label: `Today (${formatISTShortDate(todayStr)})` },
                { key: tomorrowStr, label: `Tomorrow (${formatISTShortDate(tomorrowStr)})` },
                { key: yesterdayStr, label: 'Yesterday' }
              ].map(opt => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setDateFilter(opt.key)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold cursor-pointer border transition-all ${
                    dateFilter === opt.key
                      ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
              <Calendar size={13} className="text-slate-400" />
              <input
                type="date"
                value={dateFilter}
                onChange={e => setDateFilter(e.target.value)}
                className="text-xs font-bold text-slate-700 bg-transparent outline-none cursor-pointer"
              />
              {dateFilter && (
                <button
                  type="button"
                  onClick={() => setDateFilter('')}
                  className="text-[10px] font-bold text-slate-400 hover:text-slate-600 ml-1"
                  title="Clear date"
                >
                  ✕
                </button>
              )}
            </div>

            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="text-xs font-bold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 outline-none cursor-pointer"
            >
              <option value="all">All Statuses</option>
              {pendingAssignmentList.length > 0 && (
                <option value="pending_assignment">Pending Token # ({pendingAssignmentList.length})</option>
              )}
              <option value="booked">Booked / Waiting</option>
              <option value="calling">Calling Now</option>
              <option value="checked-in">In-Cabin / Arrived</option>
              <option value="late-coming">Late-Coming (On-Hold)</option>
              <option value="completed">Completed (Visited)</option>
              <option value="not-visited">Not Visited / No-Show</option>
              <option value="cancelled">Cancelled</option>
            </select>

            <div className="relative flex-1 w-full sm:min-w-[200px]">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search token #, patient name, phone, doctor..."
                className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium outline-none focus:border-blue-500 focus:bg-white transition-all"
              />
              {search && (
                <button
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
                >
                  ✕
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Tokens Card List (< md) */}
        <div className="md:hidden divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="py-12 px-4 text-center text-slate-400 text-xs font-bold">
              No tokens matching the filters.
            </div>
          ) : (
            filtered.map(t => (
              <div key={t.id} className="p-3.5 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {t.status === 'pending_assignment' || t.tokenNo === null || t.tokenNo === undefined ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-300">
                          Pending #
                        </span>
                      ) : (
                        <span className="font-black text-slate-900 text-sm">#{t.tokenNo}</span>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedPatientToken(t)}
                        className="font-black text-slate-800 hover:text-blue-600 cursor-pointer border-none bg-transparent text-left p-0 flex items-center gap-1 truncate"
                      >
                        <span className="truncate">{t.patientName}</span>
                        <Eye size={12} className="text-blue-500 opacity-70 shrink-0" />
                      </button>
                    </div>
                    <p className="text-[10.5px] text-slate-500 font-medium mt-0.5 truncate">
                      {t.patientPhone} · {t.patientAgeDisplay || (t.patientAge ? `${t.patientAge}y` : '')}, {t.patientGender}
                    </p>
                  </div>
                  <span className={`text-[9.5px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${statusColors[t.status] || 'bg-slate-100 text-slate-600'}`}>
                    {t.status === 'calling' ? '🔊 CALLING' : t.status === 'late-coming' ? '⏳ HOLD' : t.status}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-800 truncate">{t.doctorName}</p>
                    <p className="text-[10px] text-slate-500 capitalize truncate">
                      {t.session} OPD · {t.time} · {t.bookingDate}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`inline-flex items-center gap-1 text-[9.5px] font-black px-2 py-0.5 rounded-md border ${
                      t.type === 'online' ? 'text-blue-700 bg-blue-50 border-blue-200' : 'text-amber-800 bg-amber-50 border-amber-200'
                    }`}>
                      {t.type === 'online' ? 'Online' : 'Offline'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPaymentModalToken(t)}
                      className={`text-[10px] font-black px-2 py-0.5 rounded border cursor-pointer ${
                        t.paymentStatus === 'paid'
                          ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                          : 'text-amber-700 bg-amber-50 border-amber-300'
                      }`}
                    >
                      ₹{t.consultationFee} · {t.paymentStatus === 'paid' ? 'Paid' : 'Pending'}
                    </button>
                  </div>
                </div>

                {(t.status === 'pending_assignment' || t.tokenNo === null || t.tokenNo === undefined) && (
                  <div className="flex items-center gap-1.5 bg-indigo-50/70 p-2 rounded-xl border border-indigo-200">
                    <input
                      type="text"
                      placeholder="Assign Token #"
                      value={manualInputs[t.id] ?? ''}
                      onChange={e => setManualInputs(prev => ({ ...prev, [t.id]: e.target.value }))}
                      className="flex-1 min-w-0 px-2.5 py-1.5 border border-indigo-300 rounded-lg text-xs font-bold text-slate-800 bg-white focus:outline-none focus:border-indigo-600"
                    />
                    <button
                      type="button"
                      disabled={assigningId === t.id || !(manualInputs[t.id] || '').trim()}
                      onClick={async () => {
                        const val = (manualInputs[t.id] || '').trim();
                        if (!val) return;
                        setAssigningId(t.id);
                        const res = await assignManualTokenNumber(t.id, val);
                        setAssigningId(null);
                        if (!res.success) {
                          alert(res.message || 'Failed to assign token number');
                        } else {
                          setManualInputs(prev => ({ ...prev, [t.id]: '' }));
                        }
                      }}
                      className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-[11px] font-black cursor-pointer border-none shrink-0"
                    >
                      {assigningId === t.id ? 'Saving...' : 'Assign #'}
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-end gap-1.5 flex-wrap">
                  {t.patientPhone && (
                    <a
                      href={`tel:${t.patientPhone}`}
                      className="p-1.5 text-blue-600 bg-blue-50 border border-blue-200 rounded-lg inline-flex items-center justify-center"
                    >
                      <Phone size={12} />
                    </a>
                  )}
                  {t.patientPhone && (
                    <a
                      href={`https://wa.me/${t.patientPhone.replace(/\D/g, '').length === 10 ? '91' + t.patientPhone.replace(/\D/g, '') : t.patientPhone.replace(/\D/g, '')}?text=${encodeURIComponent(`Hello ${t.patientName}, your token #${t.tokenNo} for Dr. ${t.doctorName} at ${hospitalProfile?.name || 'the hospital'} is now being called. Please proceed to the consultation room.\n\nLive Token & Queue Pass: ${(typeof window !== 'undefined' && window.location.origin ? window.location.origin : 'https://instatoken.in')}/confirmation/${t.id}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 text-emerald-600 bg-emerald-50 border border-emerald-200 rounded-lg inline-flex items-center justify-center"
                    >
                      <MessageSquare size={12} />
                    </a>
                  )}
                  {['booked', 'waiting'].includes(t.status) && (
                    <>
                      <button
                        type="button"
                        onClick={() => setCallConfirmToken(t)}
                        className="px-2.5 py-1.5 bg-amber-500 text-white rounded-lg text-[10.5px] font-black cursor-pointer border-none flex items-center gap-1"
                      >
                        <Volume2 size={11} /> Call
                      </button>
                      <button
                        type="button"
                        onClick={() => updateTokenStatus(t.id, 'late-coming')}
                        className="px-2 py-1.5 bg-orange-50 text-orange-700 border border-orange-200 rounded-lg text-[10.5px] font-bold cursor-pointer"
                      >
                        Late
                      </button>
                    </>
                  )}
                  {t.status === 'calling' && (
                    <>
                      <button
                        type="button"
                        onClick={() => updateTokenStatus(t.id, 'in-consultation')}
                        className="px-2.5 py-1.5 bg-indigo-600 text-white rounded-lg text-[10.5px] font-black cursor-pointer border-none flex items-center gap-1"
                      >
                        <CheckCircle2 size={11} /> Arrived
                      </button>
                      <button
                        type="button"
                        onClick={() => callPatientToken(t.id)}
                        className="p-1.5 text-amber-600 bg-amber-50 border border-amber-300 rounded-lg cursor-pointer"
                      >
                        <Volume2 size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateTokenStatus(t.id, 'late-coming')}
                        className="px-2 py-1.5 bg-orange-50 text-orange-700 border border-orange-200 rounded-lg text-[10.5px] font-bold cursor-pointer"
                      >
                        Skip / Late
                      </button>
                    </>
                  )}
                  {['checked-in', 'arrived', 'in-consultation'].includes(t.status) && (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          const patName = t.patientName || `Token #${t.tokenNo}`;
                          const feeStr = t.consultationFee ? `₹${t.consultationFee}` : 'Consultation Fee';
                          const ok = await confirm({
                            title: 'Complete Consultation?',
                            message: `Mark ${patName} as Visited & complete consultation?\n• Fee: ${feeStr}\n• Status: ${t.status}`,
                            confirmText: 'OK, Complete',
                            cancelText: 'Cancel',
                            variant: 'primary'
                          });
                          if (!ok) return;
                          if (t.paymentStatus !== 'paid') {
                            setCompletingPaymentToken(t);
                          } else {
                            updateTokenStatus(t.id, 'completed');
                          }
                        }}
                        className="px-2.5 py-1.5 bg-emerald-600 text-white rounded-lg text-[10.5px] font-black cursor-pointer border-none flex items-center gap-1"
                      >
                        <CheckCircle size={11} /> Complete
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMarkSingleUnvisited(t)}
                        className="px-2 py-1.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-[10.5px] font-bold cursor-pointer"
                      >
                        No-Show
                      </button>
                    </>
                  )}
                  {t.status === 'late-coming' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setCallConfirmToken(t)}
                        className="px-2.5 py-1.5 bg-amber-500 text-white rounded-lg text-[10.5px] font-black cursor-pointer border-none flex items-center gap-1"
                      >
                        <Volume2 size={11} /> Call Now
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMarkSingleUnvisited(t)}
                        className="px-2 py-1.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-[10.5px] font-bold cursor-pointer"
                      >
                        Not Visited
                      </button>
                    </>
                  )}
                  {(isUnvisitedView || ['not-visited', 'unvisited', 'skipped'].includes(t.status) || (t.bookingDate && t.bookingDate < todayStr && t.status !== 'completed')) && (
                    <button
                      type="button"
                      onClick={() => setReadmitTokenTarget(t)}
                      className="px-2.5 py-1.5 bg-blue-600 text-white rounded-lg text-[10.5px] font-black cursor-pointer border-none flex items-center gap-1"
                    >
                      <UserCheck size={11} /> Re-Admit
                    </button>
                  )}
                  {['not-visited', 'skipped'].includes(t.status) && (!t.bookingDate || t.bookingDate === todayStr) && (
                    <button
                      type="button"
                      onClick={() => setCallConfirmToken(t)}
                      className="px-2 py-1.5 bg-slate-100 text-slate-700 rounded-lg text-[10.5px] font-bold cursor-pointer border-none flex items-center gap-1"
                    >
                      <RotateCcw size={10} /> Re-Open
                    </button>
                  )}
                  {t.status !== 'completed' && t.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirm({
                          title: 'Cancel Token?',
                          message: `Cancel Token #${t.tokenNo}${t.patientName ? ` for ${t.patientName}` : ''}? This will be recorded in the audit log.`,
                          confirmText: 'OK, Cancel Token',
                          cancelText: 'Keep Token',
                          variant: 'danger'
                        });
                        if (ok) {
                          cancelToken(t.id);
                        }
                      }}
                      className="p-1.5 text-red-500 bg-red-50 rounded-lg cursor-pointer border-none"
                      title="Cancel token"
                    >
                      <XCircle size={13} />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table Body (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[700px]">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/50 text-[10px] font-black text-slate-400 uppercase tracking-wider">
                <th className="py-3 px-4">Token #</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Patient File</th>
                <th className="py-3 px-4">Doctor & Dept</th>
                <th className="py-3 px-4">Session & Time</th>
                <th className="py-3 px-4">Queue</th>
                <th className="py-3 px-4">Fee</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Queue Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400 font-bold">
                    No tokens matching the filters.
                  </td>
                </tr>
              ) : (
                filtered.map(t => (
                  <tr key={t.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4">
                      {t.status === 'pending_assignment' || t.tokenNo === null || t.tokenNo === undefined ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-300">
                          Pending #
                        </span>
                      ) : (
                        <span className="font-black text-slate-800 text-sm">#{t.tokenNo}</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {t.type === 'online' ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-black text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-md">
                          <Wifi size={11} /> Online (App/Web)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-black text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-md">
                          <WifiOff size={11} /> Offline (Reception)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => setSelectedPatientToken(t)}
                              className="font-black text-slate-800 hover:text-blue-600 cursor-pointer border-none bg-transparent text-left p-0 transition-colors flex items-center gap-1"
                              title="Click to view complete patient details & medical history"
                            >
                              <span>{t.patientName}</span>
                              <Eye size={12} className="text-blue-500 opacity-60" />
                            </button>
                            {t.isExisting ? (
                              <span className="text-[9px] font-black text-purple-700 bg-purple-100 px-2 py-0.5 rounded border border-purple-300 inline-flex items-center gap-0.5">
                                ★ Existing Patient
                              </span>
                            ) : (
                              <span className="text-[9px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded border border-slate-200">
                                New Patient
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-400 font-medium mt-0.5">
                            {t.patientPhone} · {t.patientAgeDisplay || (t.patientAge ? `${t.patientAge}y` : '')}, {t.patientGender}
                          </p>
                          {(t.patientAddress || t.address || t.place) && (
                            <p className="text-[10px] text-slate-500 font-semibold mt-0.5 flex items-center gap-1">
                              <MapPin size={10} className="text-blue-500 shrink-0" />
                              <span className="truncate max-w-[200px]">{t.patientAddress || t.address || t.place}</span>
                            </p>
                          )}
                          {((t.doctorReference && t.doctorReference.name) || (t.rmpReference && t.rmpReference.name)) && (
                            <div className="mt-1">
                              <span className="text-[9.5px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200 inline-flex items-center gap-1">
                                <span>Doctor Ref:</span>
                                <strong>Dr. {t.doctorReference?.name || t.rmpReference?.name}</strong>
                                {(t.doctorReference?.phone || t.rmpReference?.phone) && (
                                  <span className="text-[8.5px] text-indigo-500 font-medium">({t.doctorReference?.phone || t.rmpReference?.phone})</span>
                                )}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-bold text-slate-800">{t.doctorName}</p>
                      <p className="text-[10px] text-slate-400 font-medium">{t.departmentName}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-bold text-slate-700 capitalize">{t.session} OPD</p>
                      <p className="text-[10px] text-slate-400 font-medium">{t.time} · {t.bookingDate}</p>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-black text-blue-600">#{t.queuePosition}</span>
                      <span className="text-[10px] text-slate-400 block">{t.estimatedWait}m wait</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-800">₹{t.consultationFee}</span>
                      <button
                        type="button"
                        onClick={() => setPaymentModalToken(t)}
                        className="mt-0.5 inline-flex items-center gap-1 cursor-pointer border-none bg-transparent p-0 text-left group"
                        title="Click to record or update payment status / method"
                      >
                        <span className={`text-[9.5px] font-black px-1.5 py-0.5 rounded flex items-center gap-1 transition-all group-hover:scale-102 ${t.paymentStatus === 'paid'
                          ? 'text-emerald-700 bg-emerald-50 border border-emerald-200'
                          : 'text-amber-700 bg-amber-50 border border-amber-300 font-extrabold shadow-2xs'
                          }`}>
                          {t.paymentStatus === 'paid' ? (
                            <>
                              <CheckCircle size={9} />
                              <span>Paid {t.paymentMethod ? `· ${t.paymentMethod.replace(/\s*\(.*\)/, '')}` : ''}</span>
                            </>
                          ) : (
                            <>
                              <Wallet size={9} />
                              <span>Pending · Collect</span>
                            </>
                          )}
                        </span>
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full ${statusColors[t.status] || 'bg-slate-100 text-slate-600'}`}>
                        {t.status === 'calling' ? '🔊 CALLING' : t.status === 'late-coming' ? '⏳ LATE-COMING' : t.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5 flex-wrap">
                        {/* Direct Phone Call Button */}
                        {t.patientPhone && (
                          <a
                            href={`tel:${t.patientPhone}`}
                            className="p-1.5 text-blue-600 hover:bg-blue-50 border border-blue-200 rounded-lg cursor-pointer transition-colors inline-flex items-center justify-center"
                            title={`Call ${t.patientName} (${t.patientPhone})`}
                          >
                            <Phone size={12} />
                          </a>
                        )}

                        {/* Direct WhatsApp Alert Button */}
                        {t.patientPhone && (
                          <a
                            href={`https://wa.me/${t.patientPhone.replace(/\D/g, '').length === 10 ? '91' + t.patientPhone.replace(/\D/g, '') : t.patientPhone.replace(/\D/g, '')}?text=${encodeURIComponent(`Hello ${t.patientName}, your token #${t.tokenNo} for Dr. ${t.doctorName} at ${hospitalProfile?.name || 'the hospital'} is now being called. Please proceed to the consultation room.\n\nLive Token & Queue Pass: ${(typeof window !== 'undefined' && window.location.origin ? window.location.origin : 'https://instatoken.in')}/confirmation/${t.id}`)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 text-emerald-600 hover:bg-emerald-50 border border-emerald-200 rounded-lg cursor-pointer transition-colors inline-flex items-center justify-center"
                            title={`Send WhatsApp message to ${t.patientName}`}
                          >
                            <MessageSquare size={12} />
                          </a>
                        )}

                        {/* Method 2: Manual Token # Assignment */}
                        {(t.status === 'pending_assignment' || t.tokenNo === null || t.tokenNo === undefined) && (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              placeholder="Token #"
                              value={manualInputs[t.id] ?? ''}
                              onChange={e => setManualInputs(prev => ({ ...prev, [t.id]: e.target.value }))}
                              className="w-20 px-2 py-1 border border-indigo-300 rounded-lg text-xs font-bold text-slate-800 bg-white focus:outline-none focus:border-indigo-600"
                            />
                            <button
                              type="button"
                              disabled={assigningId === t.id || !(manualInputs[t.id] || '').trim()}
                              onClick={async () => {
                                const val = (manualInputs[t.id] || '').trim();
                                if (!val) return;
                                setAssigningId(t.id);
                                const res = await assignManualTokenNumber(t.id, val);
                                setAssigningId(null);
                                if (!res.success) {
                                  alert(res.message || 'Failed to assign token number');
                                } else {
                                  setManualInputs(prev => ({ ...prev, [t.id]: '' }));
                                }
                              }}
                              className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-[10px] font-black cursor-pointer border-none shadow-xs"
                            >
                              {assigningId === t.id ? 'Saving...' : 'Assign #'}
                            </button>
                          </div>
                        )}

                        {/* Stage 1: Booked / Waiting -> Call Token or Mark Late */}
                        {['booked', 'waiting'].includes(t.status) && (
                          <>
                            <button
                              type="button"
                              onClick={() => setCallConfirmToken(t)}
                              className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-[10px] font-black cursor-pointer border-none shadow-xs flex items-center gap-1"
                              title="Call Token & Sound Chime"
                            >
                              <Volume2 size={11} /> Call
                            </button>
                            <button
                              type="button"
                              onClick={() => updateTokenStatus(t.id, 'late-coming')}
                              className="px-2 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 rounded-lg text-[10px] font-bold cursor-pointer transition-colors"
                              title="Patient is late: hold this token so subsequent token can proceed"
                            >
                              Late-Coming
                            </button>
                          </>
                        )}

                        {/* Stage 2: Calling -> Mark Arrived or Skip/Late */}
                        {t.status === 'calling' && (
                          <>
                            <button
                              type="button"
                              onClick={() => updateTokenStatus(t.id, 'in-consultation')}
                              className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-black cursor-pointer border-none shadow-xs flex items-center gap-1"
                              title="Patient has entered cabin / arrived"
                            >
                              <CheckCircle2 size={11} /> Arrived
                            </button>
                            <button
                              type="button"
                              onClick={() => callPatientToken(t.id)}
                              className="p-1.5 text-amber-600 hover:bg-amber-50 border border-amber-300 rounded-lg cursor-pointer"
                              title="Re-call patient (alerts patient device only)"
                            >
                              <Volume2 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => updateTokenStatus(t.id, 'late-coming')}
                              className="px-2 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 rounded-lg text-[10px] font-bold cursor-pointer"
                              title="Did not respond: move to late-coming on-hold queue"
                            >
                              Skip / Late
                            </button>
                          </>
                        )}

                        {/* Stage 3: Arrived / In Consultation -> Complete Consultation (triggers revenue) or No-Show */}
                        {['checked-in', 'arrived', 'in-consultation'].includes(t.status) && (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                const patName = t.patientName || `Token #${t.tokenNo}`;
                                const feeStr = t.consultationFee ? `₹${t.consultationFee}` : 'Consultation Fee';
                                const ok = await confirm({
                                  title: 'Complete Consultation?',
                                  message: `Mark ${patName} as Visited & complete consultation?\n• Fee: ${feeStr}\n• Status: ${t.status}`,
                                  confirmText: 'OK, Complete',
                                  cancelText: 'Cancel',
                                  variant: 'primary'
                                });
                                if (!ok) return;
                                if (t.paymentStatus !== 'paid') {
                                  setCompletingPaymentToken(t);
                                } else {
                                  updateTokenStatus(t.id, 'completed');
                                }
                              }}
                              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-black cursor-pointer border-none shadow-xs flex items-center gap-1"
                              title="Complete Consultation - Updates Revenue Ledger"
                            >
                              <CheckCircle size={11} /> Complete
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMarkSingleUnvisited(t)}
                              className="px-2 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[10px] font-bold cursor-pointer"
                              title="Patient left without consultation: move to Unvisited Directory"
                            >
                              No-Show
                            </button>
                          </>
                        )}

                        {/* Stage 4: Late-Coming -> Re-call now or Mark Not Visited */}
                        {t.status === 'late-coming' && (
                          <>
                            <button
                              type="button"
                              onClick={() => setCallConfirmToken(t)}
                              className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-[10px] font-black cursor-pointer border-none shadow-xs flex items-center gap-1"
                              title="Patient has now reported to desk: call them into cabin"
                            >
                              <Volume2 size={11} /> Call Now
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMarkSingleUnvisited(t)}
                              className="px-2 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[10px] font-bold cursor-pointer"
                              title="Did not visit today: move to Unvisited Directory"
                            >
                              Not Visited
                            </button>
                          </>
                        )}

                        {/* Stage 5: Completed -> Revenue Realized Badge */}
                        {t.status === 'completed' && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-700 bg-emerald-50 px-2 py-1 rounded-md border border-emerald-200">
                            <CheckCircle size={11} /> Visited (Earned)
                          </span>
                        )}

                        {/* Re-Admit Button for Unvisited / Missed Patients */}
                        {(isUnvisitedView || ['not-visited', 'unvisited', 'skipped'].includes(t.status) || (t.bookingDate && t.bookingDate < todayStr && t.status !== 'completed')) && (
                          <button
                            type="button"
                            onClick={() => setReadmitTokenTarget(t)}
                            className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10px] font-black cursor-pointer border-none flex items-center gap-1 shadow-xs transition-colors"
                            title="Re-admit patient to today's active OPD queue"
                          >
                            <UserCheck size={11} /> Re-Admit
                          </button>
                        )}

                        {/* Stage 6: Reopen if patient shows up late today */}
                        {['not-visited', 'skipped'].includes(t.status) && (!t.bookingDate || t.bookingDate === todayStr) && (
                          <button
                            type="button"
                            onClick={() => setCallConfirmToken(t)}
                            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[10px] font-bold cursor-pointer border-none flex items-center gap-1"
                            title="Patient arrived late today: reopen token"
                          >
                            <RotateCcw size={10} /> Re-Open
                          </button>
                        )}

                        {/* Cancel token for active records */}
                        {t.status !== 'completed' && t.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await confirm({
                                title: 'Cancel Token?',
                                message: `Cancel Token #${t.tokenNo}${t.patientName ? ` for ${t.patientName}` : ''}? This will be recorded in the audit log.`,
                                confirmText: 'OK, Cancel Token',
                                cancelText: 'Keep Token',
                                variant: 'danger'
                              });
                              if (ok) {
                                cancelToken(t.id);
                              }
                            }}
                            className="p-1 text-slate-300 hover:text-red-600 rounded-lg cursor-pointer transition-colors"
                            title="Cancel token (recorded in audit log)"
                          >
                            <XCircle size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Calling Confirmation Modal (silent on Hospital Panel; alerts only target patient) */}
        {callConfirmToken && (
          <CallConfirmationModal
            token={callConfirmToken}
            onConfirm={() => {
              callPatientToken(callConfirmToken.id);
              setCallConfirmToken(null);
            }}
            onClose={() => setCallConfirmToken(null)}
          />
        )}

        {/* ── Repeat Visiting Patients Directory (Revisit View) ────────────────── */}
        {isRevisitView && (
          <div className="p-5 border-t border-slate-200 bg-slate-50/50 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-black text-slate-800 flex items-center gap-2">
                  <span>🏥 Repeat Visiting Patients Directory</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 bg-purple-100 text-purple-700 rounded-full border border-purple-200">
                    {((patients || []).filter(p => (p.totalVisits || 1) >= 1).length || toks.length)} Returning Records
                  </span>
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Directory of patients who previously visited this hospital. Issue quick follow-up tokens or contact for reminders.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {((patients && patients.length > 0) ? patients : toks.map((t, idx) => ({
                id: t.id,
                uhid: `APS${String(1001 + idx).padStart(6, '0')}`,
                name: t.patientName,
                phone: t.patientPhone,
                age: t.patientAge,
                gender: t.patientGender,
                address: '',
                totalVisits: 2,
                lastVisit: t.bookingDate,
                doctorVisits: [{ doctorName: t.doctorName }]
              }))).slice(0, 12).map((pat: any) => (
                <div key={pat.id || pat.uhid} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3 hover:border-blue-300 transition-colors">
                  <div className="flex items-start justify-between">
                    <div>
                      <h5 className="font-extrabold text-xs text-slate-800 flex items-center gap-1.5">
                        <span>{pat.name}</span>
                        <span className="text-[9px] font-bold bg-blue-50 text-blue-600 px-1.5 py-0.2 rounded">
                          {pat.uhid || 'UHID'}
                        </span>
                      </h5>
                      <p className="text-[11px] text-slate-500 font-semibold mt-0.5">
                        📞 {pat.phone} · {pat.age ? `${pat.age}y` : ''} {pat.gender}
                      </p>
                      {pat.lastVisit && (
                        <p className="text-[10px] text-slate-400 font-medium mt-0.5">
                          Last Visit: {pat.lastVisit} {pat.doctorVisits?.[0]?.doctorName ? `· Dr. ${pat.doctorVisits[0].doctorName}` : ''}
                        </p>
                      )}
                    </div>
                    <span className="text-[10px] font-black text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-full shrink-0">
                      {pat.totalVisits || 1} {pat.totalVisits === 1 ? 'Visit' : 'Visits'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 pt-2.5 border-t border-slate-100">
                    {pat.phone && (
                      <a
                        href={`tel:${pat.phone}`}
                        className="p-1.5 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg text-xs cursor-pointer inline-flex items-center justify-center transition-colors"
                        title="Call Patient"
                      >
                        <Phone size={13} />
                      </a>
                    )}
                    {pat.phone && (
                      <a
                        href={`https://wa.me/${pat.phone.replace(/\D/g, '').length === 10 ? '91' + pat.phone.replace(/\D/g, '') : pat.phone.replace(/\D/g, '')}?text=${encodeURIComponent(`Hello ${pat.name}, this is from ${hospitalProfile?.name || 'the hospital'}. You are due for your follow-up consultation. Please let us know if you would like to book a token.`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 text-emerald-600 bg-emerald-50 hover:bg-emerald-100 rounded-lg text-xs cursor-pointer inline-flex items-center justify-center transition-colors"
                        title="WhatsApp Follow-up Message"
                      >
                        <MessageSquare size={13} />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (onIssueFollowUp) {
                          onIssueFollowUp(pat);
                        }
                      }}
                      className="flex-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-[11px] font-black cursor-pointer border-none shadow-2xs inline-flex items-center justify-center gap-1 transition-colors"
                    >
                      <Plus size={12} /> Issue Follow-up Token
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Patient Dossier / File Modal */}
        {selectedPatientToken && (
          <PatientFileModal
            token={selectedPatientToken}
            allTokens={toks}
            onClose={() => setSelectedPatientToken(null)}
          />
        )}

        {/* Consultation Fee Payment Confirmation Modal on Complete */}
        {completingPaymentToken && (
          <TokenPaymentModal
            isOpen={Boolean(completingPaymentToken)}
            token={completingPaymentToken}
            title="Collect Consultation Fee"
            subtitle="Patient consultation done. Record payment collected at hospital:"
            confirmButtonText="Confirm & Mark Visited"
            onClose={() => setCompletingPaymentToken(null)}
            onSave={(status, method) => {
              updateTokenStatus(completingPaymentToken.id, 'completed', { paymentStatus: status, paymentMethod: method });
              setCompletingPaymentToken(null);
            }}
          />
        )}

        {/* Manual Payment Update Modal */}
        {paymentModalToken && (
          <TokenPaymentModal
            isOpen={Boolean(paymentModalToken)}
            token={paymentModalToken}
            title="Update Consultation Fee Payment"
            subtitle="Update payment status or payment method:"
            confirmButtonText="Save & Update Payment"
            onClose={() => setPaymentModalToken(null)}
            onSave={(status, method) => {
              updateTokenPayment(paymentModalToken.id, status, method);
              setPaymentModalToken(null);
            }}
          />
        )}

        {/* Smart Re-Admission Modal */}
        {readmitTokenTarget && (
          <ReadmissionModal
            token={readmitTokenTarget}
            doctors={doctors}
            tokens={toks}
            onClose={() => setReadmitTokenTarget(null)}
            onSuccess={(updated) => {
              setReadmitTokenTarget(null);
              alert(`Token re-admitted successfully! Patient ${updated.patientName} has been assigned Token #${updated.tokenNo} in today's active queue for Dr. ${updated.doctorName}.`);
            }}
          />
        )}
      </div>
    );
  };

// ─── Walk-In Modal Wrapper ────────────────────────────────────────────────
const WalkInModal: React.FC<{ initialPatient?: any; onClose: () => void; onRequestCreateAccount: () => void }> = ({ initialPatient, onClose, onRequestCreateAccount }) => {
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl p-6 relative max-h-[90vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 cursor-pointer border-none"
        >
          <X size={18} />
        </button>
        <WalkInGenerator
          initialPatient={initialPatient}
          onRequestCreateAccount={onRequestCreateAccount}
        />
      </div>
    </div>
  );
};

// ─── Main TokenManagement Component ───────────────────────────────────────
export const TokenManagement: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { tokens, hospitalProfile } = useHospital();
  const isMethod2 = (hospitalProfile?.token_mode || hospitalProfile?.tokenMode) === 'method2';
  const [showWalkInModal, setShowWalkInModal] = useState(false);
  const [followUpPatient, setFollowUpPatient] = useState<any>(null);
  const [showCreateCustomerModal, setShowCreateCustomerModal] = useState(false);

  const initialDoctorId = searchParams.get('doctorId') || (location.state as any)?.doctorId || '';
  const initialDepartmentId = searchParams.get('departmentId') || (location.state as any)?.departmentId || '';

  const dedupeTokens = (list: TokenRecord[]) => {
    const seen = new Set<string>();
    return list.filter(t => {
      const key = t.id || (t as any).appointmentId;
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };

  const getTokenSet = () => {
    const path = location.pathname;
    if (path.includes('online')) {
      return {
        title: 'Online Booked Tokens',
        subtitle: 'Tokens scheduled via mobile customer app & web portal',
        toks: dedupeTokens(tokens.filter(t => t.type === 'online')),
        defaultDateFilter: undefined,
        isRevisitView: false
      };
    }
    if (path.includes('offline')) {
      return {
        title: 'Hospital Counter Walk-in Tokens',
        subtitle: 'Tokens registered at hospital desk counter',
        toks: dedupeTokens(tokens.filter(t => t.type === 'offline')),
        defaultDateFilter: undefined,
        isRevisitView: false
      };
    }
    if (path.includes('today')) {
      const today = getISTDateOffset(0);
      return {
        title: "Today's Live Tokens",
        subtitle: `Tokens booked for today (${today} IST)`,
        toks: dedupeTokens(tokens.filter(t => normalizeDateToIST(t.bookingDate || (t as any).date || (t as any).token_date, today) === today)),
        defaultDateFilter: today,
        isRevisitView: false
      };
    }
    if (path.includes('completed')) {
      return {
        title: 'Completed Tokens',
        subtitle: 'Consultations finished and discharged by hospital doctors',
        toks: dedupeTokens(tokens.filter(t => t.status === 'completed')),
        defaultDateFilter: undefined,
        isRevisitView: false
      };
    }
    if (path.includes('cancelled')) {
      return {
        title: 'Cancelled Tokens',
        subtitle: 'Appointments cancelled or refunded',
        toks: dedupeTokens(tokens.filter(t => t.status === 'cancelled')),
        defaultDateFilter: undefined,
        isRevisitView: false
      };
    }
    if (path.includes('revisit')) {
      return {
        title: 'Repeat Visiting Patients & Revisit Tokens',
        subtitle: 'Directory of returning patients, follow-up consultations, and valid revisit records',
        toks: dedupeTokens(tokens.filter(t => Boolean(t.isRevisit || t.isExisting))),
        defaultDateFilter: '',
        isRevisitView: true,
        isUnvisitedView: false
      };
    }
    if (path.includes('unvisited')) {
      const today = getISTDateOffset(0);
      return {
        title: 'Unvisited & Missed Patient Tokens',
        subtitle: 'Directory of absent past tokens eligible for smart re-admission without repayment penalty',
        toks: dedupeTokens(tokens.filter(t => t.status === 'not-visited' || t.status === 'unvisited' || (['booked', 'waiting'].includes(t.status) && t.bookingDate && normalizeDateToIST(t.bookingDate) < today))),
        defaultDateFilter: '',
        isRevisitView: false,
        isUnvisitedView: true
      };
    }
    if (path.includes('add')) {
      return null;
    }
    return {
      title: 'All Tokens',
      subtitle: 'Unified repository of all online and walk-in patient tokens',
      toks: dedupeTokens(tokens),
      defaultDateFilter: undefined,
      isRevisitView: false
    };
  };

  const tokenSet = getTokenSet();

  // "Add Token" page view
  if (!tokenSet) {
    if ((hospitalProfile?.token_mode || hospitalProfile?.tokenMode) === 'method2') {
      return (
        <div className="p-6 max-w-2xl mx-auto">
          <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-6 text-center space-y-3">
            <h2 className="text-lg font-black text-indigo-950">Offline / Walk-in Tokens Disabled in Method 2</h2>
            <p className="text-xs text-indigo-700 font-medium leading-relaxed">
              Your hospital is configured for <strong>Method 2 (Manual Token Assignment)</strong>. Patients book online and you manually assign token numbers from your existing system on the Online Tokens or Doctor Token Screens.
            </p>
            <button
              onClick={() => navigate('/hospital/tokens/online')}
              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black rounded-xl border-none cursor-pointer"
            >
              Go to Online Tokens →
            </button>
          </div>
        </div>
      );
    }
    return (
      <div className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-4xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div>
            <h2 className="text-lg sm:text-xl font-black text-slate-800">Add Walk-in Token</h2>
            <p className="text-xs text-slate-400 mt-0.5 sm:mt-1">
              Register an offline / walk-in patient and immediately assign a queue token number
            </p>
          </div>

          <button
            onClick={() => setShowCreateCustomerModal(true)}
            className="px-3.5 sm:px-4 py-2 sm:py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs rounded-xl cursor-pointer border-none shadow-sm shadow-blue-500/20 flex items-center gap-2 self-start sm:self-auto transition-colors"
          >
            <UserPlus size={15} /> + Create Customer Account
          </button>
        </div>

        <WalkInGenerator
          key={`${initialDoctorId}-${initialDepartmentId}`}
          initialDoctorId={initialDoctorId}
          initialDepartmentId={initialDepartmentId}
          onRequestCreateAccount={() => setShowCreateCustomerModal(true)}
        />

        {showCreateCustomerModal && (
          <CreateCustomerModal
            onClose={() => setShowCreateCustomerModal(false)}
            onSuccess={() => {
              setShowCreateCustomerModal(false);
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-[1600px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-black text-slate-800">{tokenSet.title}</h2>
          <p className="text-xs text-slate-400 mt-0.5 sm:mt-1">{tokenSet.subtitle}</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          <button
            onClick={() => setShowCreateCustomerModal(true)}
            className="flex-1 sm:flex-initial justify-center bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-bold px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-xl cursor-pointer flex items-center gap-1.5 text-xs shadow-2xs"
          >
            <UserPlus size={14} className="text-blue-600" /> Create Customer Account
          </button>
          {!isMethod2 && (
            <button
              onClick={() => {
                setFollowUpPatient(null);
                setShowWalkInModal(true);
              }}
              className="flex-1 sm:flex-initial justify-center bg-blue-600 hover:bg-blue-700 text-white font-bold px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl cursor-pointer border-none flex items-center gap-2 text-xs shadow-md shadow-blue-500/20"
            >
              <Plus size={14} /> Add Walk-in Token
            </button>
          )}
        </div>
      </div>

      <TokenTable
        key={location.pathname}
        tokens={tokenSet.toks}
        title={tokenSet.title}
        subtitle={tokenSet.subtitle}
        defaultDateFilter={tokenSet.defaultDateFilter}
        isRevisitView={tokenSet.isRevisitView}
        isUnvisitedView={tokenSet.isUnvisitedView}
        onIssueFollowUp={(pat) => {
          setFollowUpPatient(pat);
          setShowWalkInModal(true);
        }}
        onAddClick={() => {
          setFollowUpPatient(null);
          setShowWalkInModal(true);
        }}
      />

      {!isMethod2 && showWalkInModal && (
        <WalkInModal
          initialPatient={followUpPatient}
          onClose={() => {
            setShowWalkInModal(false);
            setFollowUpPatient(null);
          }}
          onRequestCreateAccount={() => {
            setShowWalkInModal(false);
            setShowCreateCustomerModal(true);
          }}
        />
      )}

      {showCreateCustomerModal && (
        <CreateCustomerModal
          onClose={() => setShowCreateCustomerModal(false)}
          onSuccess={() => {
            setShowCreateCustomerModal(false);
          }}
        />
      )}
    </div>
  );
};
