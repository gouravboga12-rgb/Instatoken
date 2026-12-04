import React, { useState, useEffect } from 'react';
import { useHospital } from '../../context/HospitalContext';
import type { SessionConfig, HospitalDoctor } from '../../context/HospitalContext';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import {
  Clock, Plus, Trash2, Edit3, Save,
  Sliders, Zap, Stethoscope, Calendar, CheckCircle,
  ToggleLeft, ToggleRight, UserX
} from 'lucide-react';

const DAYS_OF_WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const parseTime = (val: string) => {
  if (!val) return { hour: '09', minute: '00', period: 'AM' as const };
  const clean = val.trim();
  const match = clean.match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
  if (match) {
    let h = parseInt(match[1]);
    const m = match[2];
    let p = match[3] ? match[3].toUpperCase() : 'AM';
    if (!match[3]) {
      if (h >= 12) {
        p = 'PM';
        if (h > 12) h -= 12;
      } else if (h === 0) {
        h = 12;
      }
    }
    if (h > 12) h = 12;
    if (h < 1) h = 12;
    return {
      hour: String(h).padStart(2, '0'),
      minute: m,
      period: p as 'AM' | 'PM'
    };
  }
  return { hour: '09', minute: '00', period: 'AM' as const };
};

const normalizeTimeSlot = (val: string): string => {
  const p = parseTime(val);
  return `${p.hour}:${p.minute} ${p.period}`;
};

const SegmentedTimePicker: React.FC<{
  value: string;
  onChange: (val: string) => void;
  className?: string;
}> = ({ value, onChange, className }) => {
  const parsed = parseTime(value);
  const [hour, setHour] = useState(parsed.hour);
  const [minute, setMinute] = useState(parsed.minute);
  const [period, setPeriod] = useState<'AM' | 'PM'>(parsed.period);

  useEffect(() => {
    const p = parseTime(value);
    setHour(p.hour);
    setMinute(p.minute);
    setPeriod(p.period);
  }, [value]);

  const update = (newH: string, newM: string, newP: 'AM' | 'PM') => {
    setHour(newH);
    setMinute(newM);
    setPeriod(newP);
    onChange(`${newH}:${newM} ${newP}`);
  };

  const handleHourChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 2);
    setHour(raw);
    if (raw.length === 2) {
      let num = parseInt(raw);
      if (num > 12) num = 12;
      if (num < 1) num = 1;
      const formatted = String(num).padStart(2, '0');
      update(formatted, minute, period);
    }
  };

  const handleHourBlur = () => {
    let num = parseInt(hour) || 9;
    if (num > 12) num = 12;
    if (num < 1) num = 1;
    const formatted = String(num).padStart(2, '0');
    update(formatted, minute, period);
  };

  const handleMinuteChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 2);
    setMinute(raw);
    if (raw.length === 2) {
      let num = parseInt(raw);
      if (num > 59) num = 59;
      if (num < 0) num = 0;
      const formatted = String(num).padStart(2, '0');
      update(hour, formatted, period);
    }
  };

  const handleMinuteBlur = () => {
    let num = parseInt(minute);
    if (isNaN(num) || num < 0) num = 0;
    if (num > 59) num = 59;
    const formatted = String(num).padStart(2, '0');
    update(hour, formatted, period);
  };

  const handlePeriodChange = (newP: 'AM' | 'PM') => {
    update(hour, minute, newP);
  };

  return (
    <div className={`flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 rounded-xl shadow-2xs focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100 transition-all ${className || ''}`}>
      <input
        type="text"
        inputMode="numeric"
        maxLength={2}
        value={hour}
        onChange={handleHourChange}
        onBlur={handleHourBlur}
        className="w-8 text-center text-xs font-black text-slate-800 bg-slate-50 border border-slate-200/80 outline-none py-1 rounded-lg focus:bg-blue-50/50 focus:border-blue-400"
        placeholder="HH"
        title="Hour (01-12)"
      />
      <span className="text-slate-400 font-black text-xs select-none">:</span>
      <input
        type="text"
        inputMode="numeric"
        maxLength={2}
        value={minute}
        onChange={handleMinuteChange}
        onBlur={handleMinuteBlur}
        className="w-8 text-center text-xs font-black text-slate-800 bg-slate-50 border border-slate-200/80 outline-none py-1 rounded-lg focus:bg-blue-50/50 focus:border-blue-400"
        placeholder="MM"
        title="Minute (00-59)"
      />
      <div className="flex items-center bg-slate-100 p-0.5 rounded-lg ml-auto">
        <button
          type="button"
          onClick={() => handlePeriodChange('AM')}
          className={`px-2 py-0.5 text-[10px] font-black rounded-md transition-all border-none cursor-pointer ${
            period === 'AM'
              ? 'bg-blue-600 text-white shadow-2xs'
              : 'text-slate-500 hover:text-slate-800 bg-transparent'
          }`}
        >
          AM
        </button>
        <button
          type="button"
          onClick={() => handlePeriodChange('PM')}
          className={`px-2 py-0.5 text-[10px] font-black rounded-md transition-all border-none cursor-pointer ${
            period === 'PM'
              ? 'bg-blue-600 text-white shadow-2xs'
              : 'text-slate-500 hover:text-slate-800 bg-transparent'
          }`}
        >
          PM
        </button>
      </div>
    </div>
  );
};

export const TokenManage: React.FC = () => {
  const { scheduleConfig, updateScheduleConfig, updateSession, doctors, updateDoctor } = useHospital();
  const confirm = useConfirm();

  // Selected Doctor
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>(doctors[0]?.id || '');
  const selectedDoctor: HospitalDoctor | undefined = doctors.find(d => d.id === selectedDoctorId) || doctors[0];

  // Active sessions for the currently selected doctor
  const currentSessions: SessionConfig[] = selectedDoctor
    ? (selectedDoctor.sessions && selectedDoctor.sessions.length > 0
        ? selectedDoctor.sessions
        : scheduleConfig.sessions)
    : scheduleConfig.sessions;

  // Weekly Schedule State for Selected Doctor
  const [opdDays, setOpdDays] = useState<string[]>(selectedDoctor?.opdDays || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  const [onlineConsult, setOnlineConsult] = useState<boolean>(selectedDoctor?.onlineConsult ?? true);
  const [offlineConsult, setOfflineConsult] = useState<boolean>(selectedDoctor?.offlineConsult ?? true);
  const [isDoctorAvailable, setIsDoctorAvailable] = useState<boolean>(selectedDoctor?.active !== false);

  // Keep state in sync whenever selectedDoctor changes
  useEffect(() => {
    if (selectedDoctor) {
      setOpdDays(selectedDoctor.opdDays && selectedDoctor.opdDays.length > 0 ? selectedDoctor.opdDays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
      setOnlineConsult(selectedDoctor.onlineConsult ?? true);
      setOfflineConsult(selectedDoctor.offlineConsult ?? true);
      setIsDoctorAvailable(selectedDoctor.active !== false);
    }
  }, [selectedDoctor?.id, selectedDoctor?.active, selectedDoctor?.onlineConsult, selectedDoctor?.offlineConsult, JSON.stringify(selectedDoctor?.opdDays || [])]);

  // Sync state when switching doctor
  const handleSelectDoctor = (doc: HospitalDoctor) => {
    setSelectedDoctorId(doc.id);
    setOpdDays(doc.opdDays && doc.opdDays.length > 0 ? doc.opdDays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
    setOnlineConsult(doc.onlineConsult ?? true);
    setOfflineConsult(doc.offlineConsult ?? true);
    setIsDoctorAvailable(doc.active !== false);
    setEditingSessionId(null);
  };

  const handleDoctorAvailabilityToggle = () => {
    if (!selectedDoctor) return;
    const nextActive = !isDoctorAvailable;
    setIsDoctorAvailable(nextActive);
    updateDoctor(selectedDoctor.id, { active: nextActive });
    showSuccessNotice(`Okay, changes updated — Dr. ${selectedDoctor.name} marked as ${nextActive ? 'Available' : 'Unavailable (Off-Duty)'}.`);
  };

  const handleDayToggle = (day: string) => {
    const isCurrentlyActive = opdDays.includes(day);
    if (isCurrentlyActive && opdDays.length <= 1) {
      showSuccessNotice('At least 1 working day must remain active for this doctor.');
      return;
    }
    const updated = isCurrentlyActive
      ? opdDays.filter(d => d !== day)
      : [...opdDays, day];
    setOpdDays(updated);
    if (selectedDoctor) {
      updateDoctor(selectedDoctor.id, { opdDays: updated });
      showSuccessNotice(`Okay, changes updated — Working days saved for ${selectedDoctor.name}.`);
    }
  };

  const handleConsultTypeToggle = (type: 'online' | 'offline') => {
    if (type === 'online') {
      const next = !onlineConsult;
      setOnlineConsult(next);
      if (selectedDoctor) updateDoctor(selectedDoctor.id, { onlineConsult: next });
    } else {
      const next = !offlineConsult;
      setOfflineConsult(next);
      if (selectedDoctor) updateDoctor(selectedDoctor.id, { offlineConsult: next });
    }
    showSuccessNotice('Okay, changes updated — Consultation modes saved.');
  };

  // Session Editing State
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [sessForm, setSessForm] = useState({
    name: '',
    startTime: '',
    endTime: '',
    maxTokens: '50',
    consultationDuration: '15',
    breakTime: '5',
    active: true
  });

  const [showAddSessionModal, setShowAddSessionModal] = useState(false);
  const [newSess, setNewSess] = useState({
    name: 'Evening OPD',
    startTime: '05:00 PM',
    endTime: '09:00 PM',
    maxTokens: '35',
    consultationDuration: '15',
    breakTime: '5',
    active: true
  });

  // Global Config Form State
  const [rulesForm, setRulesForm] = useState({
    advanceBookingLimit: String(scheduleConfig.advanceBookingLimit || scheduleConfig.bookingOpensDaysBefore || 7),
    bufferTime: String(scheduleConfig.bufferTime || 15),
    dailyTokenLimit: String(scheduleConfig.dailyTokenLimit || 150),
    autoContinuity: scheduleConfig.autoContinuity ?? true
  });

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const successTimerRef = React.useRef<any>(null);

  const showSuccessNotice = (msg: string) => {
    setSuccessMessage(msg);
    if (successTimerRef.current) clearTimeout(successTimerRef.current);
    successTimerRef.current = setTimeout(() => setSuccessMessage(null), 3500);
  };

  const startEditSession = (sess: SessionConfig) => {
    setEditingSessionId(sess.id);
    setSessForm({
      name: sess.name,
      startTime: normalizeTimeSlot(sess.startTime),
      endTime: normalizeTimeSlot(sess.endTime),
      maxTokens: String(sess.maxTokens),
      consultationDuration: String(sess.consultationDuration),
      breakTime: String(sess.breakTime),
      active: sess.active
    });
  };

  const handleSessionSave = (id: string) => {
    const updatedSess: SessionConfig = {
      id,
      name: sessForm.name,
      startTime: sessForm.startTime,
      endTime: sessForm.endTime,
      maxTokens: parseInt(sessForm.maxTokens) || 50,
      consultationDuration: parseInt(sessForm.consultationDuration) || 15,
      breakTime: parseInt(sessForm.breakTime) || 5,
      active: sessForm.active
    };

    if (selectedDoctor) {
      const docSessions = currentSessions.map(s => s.id === id ? updatedSess : s);
      updateDoctor(selectedDoctor.id, { sessions: docSessions });
    } else {
      updateSession(id, updatedSess);
    }

    setEditingSessionId(null);
    showSuccessNotice('OPD session updated and synchronized with Customer App!');
  };

  const handleToggleSessionActive = (sess: SessionConfig) => {
    if (selectedDoctor) {
      const docSessions = currentSessions.map(s => s.id === sess.id ? { ...s, active: !s.active } : s);
      updateDoctor(selectedDoctor.id, { sessions: docSessions });
    } else {
      updateSession(sess.id, { active: !sess.active });
    }
    showSuccessNotice(`Session ${sess.active ? 'disabled' : 'enabled'} successfully.`);
  };

  const handleAddSession = (e: React.FormEvent) => {
    e.preventDefault();
    const newId = `sess-${Date.now()}`;
    const newSessionObj: SessionConfig = {
      id: newId,
      name: newSess.name,
      startTime: newSess.startTime,
      endTime: newSess.endTime,
      maxTokens: parseInt(newSess.maxTokens) || 40,
      consultationDuration: parseInt(newSess.consultationDuration) || 15,
      breakTime: parseInt(newSess.breakTime) || 5,
      active: newSess.active
    };

    if (selectedDoctor) {
      const updated = [...currentSessions, newSessionObj];
      updateDoctor(selectedDoctor.id, { sessions: updated });
    } else {
      const updatedSessions = [...scheduleConfig.sessions, newSessionObj];
      updateScheduleConfig({ sessions: updatedSessions });
    }

    setShowAddSessionModal(false);
    showSuccessNotice('New OPD session added for ' + (selectedDoctor?.name || 'Doctor') + '!');
  };

  const handleDeleteSession = async (id: string) => {
    if (currentSessions.length <= 1) {
      alert('Every doctor must have at least one active OPD session.');
      return;
    }
    const ok = await confirm({
      title: 'Remove OPD Session?',
      message: 'Are you sure you want to remove this OPD session?',
      confirmText: 'Remove Session',
      cancelText: 'Cancel',
      variant: 'danger'
    });
    if (ok) {
      if (selectedDoctor) {
        const updated = currentSessions.filter(s => s.id !== id);
        updateDoctor(selectedDoctor.id, { sessions: updated });
      } else {
        const updated = scheduleConfig.sessions.filter(s => s.id !== id);
        updateScheduleConfig({ sessions: updated });
      }
      showSuccessNotice('Session removed.');
    }
  };

  const handleSaveGlobalRules = (e: React.FormEvent) => {
    e.preventDefault();
    const days = parseInt(rulesForm.advanceBookingLimit) || 7;
    updateScheduleConfig({
      advanceBookingLimit: days,
      bookingOpensDaysBefore: days,
      bufferTime: parseInt(rulesForm.bufferTime) || 15,
      dailyTokenLimit: parseInt(rulesForm.dailyTokenLimit) || 150,
      autoContinuity: rulesForm.autoContinuity
    });
    showSuccessNotice('Hospital advance booking rules saved successfully!');
  };

  return (
    <div className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl mx-auto">
      {/* ── Top Header ──────────────────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-100 p-4 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-3 sm:gap-3.5">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-blue-600 flex items-center justify-center text-white shadow-sm shadow-blue-500/20 shrink-0">
            <Sliders size={20} />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-black text-slate-800 leading-tight">
              Doctor Sessions & Schedule Management
            </h1>
            <p className="text-xs text-slate-400 font-semibold mt-0.5">
              Unified Single Source of Truth — configure weekly availability, shift hours, and booking quotas per doctor.
            </p>
          </div>
        </div>

        <button
          onClick={() => setShowAddSessionModal(true)}
          className="bg-blue-600 hover:bg-blue-700 text-white font-black text-xs px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl cursor-pointer border-none shadow-sm shadow-blue-500/20 flex items-center gap-2 self-start md:self-auto transition-colors"
        >
          <Plus size={15} /> Add Session for {selectedDoctor ? selectedDoctor.name : 'Doctor'}
        </button>
      </div>

      {/* Sticky Floating Success Toast (always visible even when scrolled down) + Top Header Alert */}
      {successMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-emerald-600 text-white px-4 py-3 rounded-2xl text-xs font-black flex items-center gap-2 shadow-xl shadow-emerald-600/30 animate-in fade-in slide-in-from-bottom-2 duration-150">
          <CheckCircle size={16} className="text-white shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {successMessage && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-3 rounded-2xl text-xs font-bold flex items-center gap-2 shadow-xs animate-fadeIn">
          <CheckCircle size={16} className="text-emerald-600 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* ── Doctor Selector Horizontal Bar ──────────────────────────────────── */}
      <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-100 p-3.5 sm:p-4 shadow-xs">
        <div className="flex items-center justify-between mb-2.5 sm:mb-3 px-1">
          <span className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
            <Stethoscope size={14} className="text-blue-600" />
            <span>Select Doctor ({doctors.length} Doctors Registered)</span>
          </span>
          {selectedDoctor && (
            <span className={`text-[9.5px] sm:text-[10px] font-bold px-2 sm:px-2.5 py-0.5 rounded-full ${
              selectedDoctor.active === false
                ? 'text-rose-700 bg-rose-50 border border-rose-200 font-extrabold'
                : 'text-blue-600 bg-blue-50'
            }`}>
              {selectedDoctor.active === false ? '⛔ Doctor Unavailable (Off-Duty)' : `${currentSessions.filter(s => s.active).length} Active Sessions · ${selectedDoctor.departmentName}`}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
          {doctors.map(doc => {
            const isSelected = selectedDoctor?.id === doc.id;
            const isDocAvail = doc.active !== false;
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => handleSelectDoctor(doc)}
                className={`px-3.5 py-2 rounded-2xl text-xs font-black flex items-center gap-2.5 shrink-0 cursor-pointer border transition-all ${
                  isSelected
                    ? isDocAvail
                      ? 'bg-blue-600 text-white border-blue-600 shadow-sm shadow-blue-500/20'
                      : 'bg-rose-700 text-white border-rose-700 shadow-sm shadow-rose-500/20'
                    : isDocAvail
                      ? 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      : 'bg-rose-50/70 text-rose-800 border-rose-200 hover:bg-rose-100/70'
                }`}
              >
                <div className="relative shrink-0">
                  <img
                    src={doc.photo || 'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?w=400&auto=format&fit=crop&q=80'}
                    alt={doc.name}
                    className="w-5 h-5 rounded-full object-cover border border-white/40"
                  />
                  {!isDocAvail && (
                    <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-rose-500 border border-white" />
                  )}
                </div>
                <span>{doc.name}</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                  isSelected 
                    ? isDocAvail ? 'bg-blue-800 text-white' : 'bg-rose-900 text-white' 
                    : !isDocAvail ? 'bg-rose-200 text-rose-900 font-extrabold' : 'bg-slate-200 text-slate-600'
                }`}>
                  {!isDocAvail ? 'Unavailable' : doc.specialization}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Section 1: Weekly Working Days & Consultation Modes ─────────────── */}
      {selectedDoctor && (
        <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-3">
            <div className="flex items-center gap-2">
              <Calendar size={16} className="text-blue-600 shrink-0" />
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xs font-black text-slate-800 uppercase tracking-wider">
                    Weekly Working Days for {selectedDoctor.name}
                  </h2>
                  <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                    isDoctorAvailable
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}>
                    {isDoctorAvailable ? '● Available' : '⛔ Unavailable'}
                  </span>
                  {successMessage && (
                    <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-emerald-600 text-white shadow-xs flex items-center gap-1 animate-fadeIn">
                      <CheckCircle size={11} /> Okay, changes updated
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-slate-400 font-semibold">
                  {isDoctorAvailable
                    ? 'Select the days this doctor is available at the clinic'
                    : 'Doctor is currently marked as unavailable for booking'}
                </p>
              </div>
            </div>

            {/* Doctor Availability Master Switch & Consultation Modes */}
            <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
              {/* Doctor Availability Option per Doctor */}
              <button
                type="button"
                onClick={handleDoctorAvailabilityToggle}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer border transition-all shadow-2xs ${
                  isDoctorAvailable
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100'
                    : 'bg-rose-50 border-rose-300 text-rose-700 hover:bg-rose-100'
                }`}
                title={isDoctorAvailable ? 'Click to mark doctor as unavailable' : 'Click to mark doctor as available'}
              >
                {isDoctorAvailable ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Doctor Available</span>
                    <ToggleRight size={16} className="text-emerald-600 ml-0.5" />
                  </>
                ) : (
                  <>
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    <span>Doctor Unavailable</span>
                    <ToggleLeft size={16} className="text-rose-500 ml-0.5" />
                  </>
                )}
              </button>

              <div className="h-4 w-px bg-slate-200 hidden sm:block" />

              {/* Online Consultation Switch */}
              <button
                type="button"
                disabled={!isDoctorAvailable}
                onClick={() => handleConsultTypeToggle('online')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors ${
                  !isDoctorAvailable
                    ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-60'
                    : onlineConsult 
                      ? 'bg-blue-50 border-blue-200 text-blue-700 cursor-pointer' 
                      : 'bg-slate-50 border-slate-200 text-slate-400 cursor-pointer'
                }`}
                title={!isDoctorAvailable ? 'Disabled while doctor is unavailable' : 'Toggle customer app booking availability'}
              >
                {onlineConsult && isDoctorAvailable ? <ToggleRight size={16} className="text-blue-600" /> : <ToggleLeft size={16} />}
                <span>App Bookings</span>
              </button>

              {/* Walk-in Consultation Switch */}
              <button
                type="button"
                disabled={!isDoctorAvailable}
                onClick={() => handleConsultTypeToggle('offline')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors ${
                  !isDoctorAvailable
                    ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-60'
                    : offlineConsult 
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700 cursor-pointer' 
                      : 'bg-slate-50 border-slate-200 text-slate-400 cursor-pointer'
                }`}
                title={!isDoctorAvailable ? 'Disabled while doctor is unavailable' : 'Toggle hospital walk-in counter availability'}
              >
                {offlineConsult && isDoctorAvailable ? <ToggleRight size={16} className="text-emerald-600" /> : <ToggleLeft size={16} />}
                <span>Walk-in Counter</span>
              </button>
            </div>
          </div>

          {/* Prominent Warning Banner when Doctor is Unavailable */}
          {!isDoctorAvailable && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fadeIn">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <UserX size={18} />
                </div>
                <div>
                  <h4 className="text-xs font-black text-rose-900">Dr. {selectedDoctor.name} is Marked as Unavailable</h4>
                  <p className="text-[11px] text-rose-700 font-medium">Customer app bookings and walk-in counter are paused for this doctor only. Other doctors in the hospital are unaffected.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleDoctorAvailabilityToggle}
                className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs rounded-xl cursor-pointer border-none self-start sm:self-auto transition-colors shadow-xs"
              >
                Mark as Available
              </button>
            </div>
          )}

          <div className="flex items-center gap-2 flex-wrap">
            {DAYS_OF_WEEK.map(day => {
              const active = opdDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => handleDayToggle(day)}
                  className={`w-12 h-11 rounded-2xl text-xs font-extrabold cursor-pointer border transition-all flex items-center justify-center ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Section 2 & 3: Sessions List (Left) + Global Booking Rules (Right) ─ */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Doctor Sessions List (8 cols) */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <Clock size={14} className="text-blue-600" />
              <span>
                {selectedDoctor ? `${selectedDoctor.name}'s OPD Shifts (${currentSessions.length})` : 'Configured OPD Shifts'}
              </span>
            </h2>
            <span className="text-[10px] text-slate-400 font-semibold">
              Changes reflect immediately on Customer Doctor Booking
            </span>
          </div>

          <div className="space-y-4">
            {currentSessions.map(sess => {
              const isEditing = editingSessionId === sess.id;
              return (
                <div
                  key={sess.id}
                  className="bg-white rounded-3xl border border-slate-100 shadow-xs p-6 hover:border-blue-200 transition-all space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-black text-sm">
                        {sess.name.charAt(0)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-extrabold text-sm text-slate-800">{sess.name} Session</h3>
                          <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${
                            sess.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                          }`}>
                            {sess.active ? 'Active' : 'Disabled'}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 font-semibold mt-0.5">
                          Timing: {sess.startTime} - {sess.endTime} · Max Capacity: {sess.maxTokens} Tokens
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleToggleSessionActive(sess)}
                        className={`text-[10px] font-bold px-3 py-1.5 rounded-xl cursor-pointer border transition-colors ${
                          sess.active
                            ? 'border-slate-200 text-slate-600 hover:bg-slate-50'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {sess.active ? 'Disable' : 'Enable'}
                      </button>

                      {isEditing ? (
                        <button
                          onClick={() => handleSessionSave(sess.id)}
                          className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3.5 py-1.5 rounded-xl cursor-pointer border-none flex items-center gap-1 shadow-sm"
                        >
                          <Save size={12} /> Save
                        </button>
                      ) : (
                        <button
                          onClick={() => startEditSession(sess)}
                          className="p-2 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl cursor-pointer transition-colors"
                          title="Edit Session"
                        >
                          <Edit3 size={13} />
                        </button>
                      )}

                      <button
                        onClick={() => handleDeleteSession(sess.id)}
                        className="p-2 border border-slate-200 hover:bg-red-50 text-slate-400 hover:text-red-600 rounded-xl cursor-pointer transition-colors"
                        title="Delete Session"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100 text-xs">
                      <div>
                        <label className="text-[10px] font-bold text-slate-600 block mb-1">Session Name</label>
                        <input
                          type="text"
                          value={sessForm.name}
                          onChange={e => setSessForm({ ...sessForm, name: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-600 block mb-1">Start Time (HH : MM AM/PM)</label>
                        <SegmentedTimePicker
                          value={sessForm.startTime}
                          onChange={val => setSessForm({ ...sessForm, startTime: val })}
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-600 block mb-1">End Time (HH : MM AM/PM)</label>
                        <SegmentedTimePicker
                          value={sessForm.endTime}
                          onChange={val => setSessForm({ ...sessForm, endTime: val })}
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-600 block mb-1">Max Token Limit</label>
                        <input
                          type="number"
                          value={sessForm.maxTokens}
                          onChange={e => setSessForm({ ...sessForm, maxTokens: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-600 block mb-1">Avg Consult Time (m)</label>
                        <input
                          type="number"
                          value={sessForm.consultationDuration}
                          onChange={e => setSessForm({ ...sessForm, consultationDuration: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-600 block mb-1">Buffer Gap (m)</label>
                        <input
                          type="number"
                          value={sessForm.breakTime}
                          onChange={e => setSessForm({ ...sessForm, breakTime: e.target.value })}
                          className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100 text-xs">
                      <div className="p-2.5 rounded-2xl bg-slate-50 border border-slate-100">
                        <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">OPD Window</span>
                        <span className="text-xs font-extrabold text-slate-800">{sess.startTime} – {sess.endTime}</span>
                      </div>
                      <div className="p-2.5 rounded-2xl bg-slate-50 border border-slate-100">
                        <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">Max Token Limit</span>
                        <span className="text-xs font-extrabold text-blue-600">{sess.maxTokens} Tokens</span>
                      </div>
                      <div className="p-2.5 rounded-2xl bg-slate-50 border border-slate-100">
                        <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">Est. Duration</span>
                        <span className="text-xs font-extrabold text-slate-800">{sess.consultationDuration} mins/patient</span>
                      </div>
                      <div className="p-2.5 rounded-2xl bg-slate-50 border border-slate-100">
                        <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">Buffer Gap</span>
                        <span className="text-xs font-extrabold text-slate-800">{sess.breakTime} mins</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Global Token Rules (4 cols) */}
        <div className="lg:col-span-4">
          <form onSubmit={handleSaveGlobalRules} className="bg-white rounded-3xl border border-slate-100 shadow-xs p-6 space-y-5">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Zap size={16} className="text-amber-500" />
              <div>
                <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider">Hospital Booking Rules</h3>
                <p className="text-[10px] text-slate-400 font-semibold">Advance booking limits</p>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Advance Booking Window (Days)</label>
              <input
                type="number"
                min={1}
                max={60}
                value={rulesForm.advanceBookingLimit}
                onChange={e => setRulesForm({ ...rulesForm, advanceBookingLimit: e.target.value })}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500"
              />
              <span className="text-[10px] text-slate-400 font-medium mt-1 block">
                How many days in advance patients can view and book appointments based on the doctor's weekly shift schedule.
              </span>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs rounded-xl cursor-pointer border-none shadow-sm transition-colors flex items-center justify-center gap-1.5"
            >
              <Save size={13} /> Save Global Booking Rules
            </button>
          </form>
        </div>
      </div>

      {/* ── Add Session Modal ────────────────────────────────────────────────── */}
      {showAddSessionModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl shadow-xl w-full max-w-md p-4 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-800">
                Add OPD Session for {selectedDoctor ? selectedDoctor.name : 'Doctor'}
              </h3>
              <button
                onClick={() => setShowAddSessionModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer border-none text-slate-400 font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddSession} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Session Name *</label>
                <input
                  type="text"
                  required
                  value={newSess.name}
                  onChange={e => setNewSess({ ...newSess, name: e.target.value })}
                  placeholder="e.g. Morning OPD / Evening OPD"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-500 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Start Time (HH : MM AM/PM) *</label>
                  <SegmentedTimePicker
                    value={newSess.startTime}
                    onChange={val => setNewSess({ ...newSess, startTime: val })}
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">End Time (HH : MM AM/PM) *</label>
                  <SegmentedTimePicker
                    value={newSess.endTime}
                    onChange={val => setNewSess({ ...newSess, endTime: val })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Max Tokens *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={200}
                    value={newSess.maxTokens}
                    onChange={e => setNewSess({ ...newSess, maxTokens: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-500 font-bold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Consult Time (m)</label>
                  <input
                    type="number"
                    min={5}
                    max={60}
                    value={newSess.consultationDuration}
                    onChange={e => setNewSess({ ...newSess, consultationDuration: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-500 font-bold"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddSessionModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer border-none shadow-sm shadow-blue-500/20"
                >
                  Create Session
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
