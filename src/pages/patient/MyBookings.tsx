import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import type { Appointment } from '../../context/AppContext';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ArrowLeft, Clock, Calendar, CheckCircle2, XCircle, AlertCircle, Trash2, RotateCw } from 'lucide-react';
import { subscribeGlobalSync } from '../../utils/syncBus';
import { useConfirm } from '../../components/ui/ConfirmDialog';
const API_BASE_URL = (import.meta as any).env?.VITE_API_URL || (typeof window !== 'undefined' ? window.location.origin : '');

export const MyBookings: React.FC = () => {
  const { user, appointments, cancelAppointment, deleteAppointment, clearPastHistory, refreshAppointments } = useApp();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [activeTab, setActiveTab] = React.useState<'active' | 'history'>('active');

  // Live "Current Token" map keyed by `${hospitalId}_${doctorId}_${date}_${session}`
  const [currentServingMap, setCurrentServingMap] = React.useState<Record<string, number | null>>({});

  // Manual Refresh & Pull-to-Refresh State
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [pullY, setPullY] = React.useState(0);
  const [isPulling, setIsPulling] = React.useState(false);
  const touchStartY = React.useRef(0);

  const handleManualRefresh = React.useCallback(async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      await refreshAppointments();
    } finally {
      setTimeout(() => {
        setIsRefreshing(false);
        setPullY(0);
      }, 500);
    }
  }, [isRefreshing, refreshAppointments]);

  // Initial load on mount and listen to local cross-tab broadcast events (0 duplicate sockets)
  const refreshApptsRef = React.useRef(refreshAppointments);
  refreshApptsRef.current = refreshAppointments;

  React.useEffect(() => {
    refreshApptsRef.current();

    const unsubscribe = subscribeGlobalSync((event: any) => {
      if (event?.type === 'CURRENT_TOKEN_UPDATED' && event?.payload?.hospitalId && event?.payload?.doctorId) {
        const p = event.payload;
        const dStr = String(p.date || new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })).slice(0, 10);
        const key = `${p.hospitalId}_${p.doctorId}_${dStr}`;
        setCurrentServingMap(prev => ({
          ...prev,
          [key]: p.currentTokenNumber ? Number(p.currentTokenNumber) : null,
        }));
        return;
      }
      if (
        event?.type === 'APPOINTMENT_STATUS_UPDATED' ||
        event?.type === 'HOSPITAL_TOKENS_UPDATED' ||
        event?.type === 'TOKEN_CREATED' ||
        event?.type === 'TOKEN_READMITTED' ||
        event?.type === 'DATA_MUTATED'
      ) {
        refreshApptsRef.current();
      }
    });

    return () => {
      unsubscribe();
    };
  }, []);

  // Fetch live current-serving token for each active today/upcoming booking (and refresh every 6s)
  React.useEffect(() => {
    const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const active = appointments.filter(a => {
      const st = String(a.status || '').toLowerCase();
      if (['completed', 'visited', 'cancelled', 'no-show', 'not-visited', 'unvisited'].includes(st)) return false;
      const d = String(a.date || '').slice(0, 10);
      return !d || d >= todayStr;
    });
    if (active.length === 0) return;

    const seenKeys = new Set<string>();
    const targets = active.filter(appt => {
      if (!appt.hospitalId || !appt.doctorId) return false;
      const dateStr = String(appt.date || todayStr).slice(0, 10);
      const key = `${appt.hospitalId}_${appt.doctorId}_${dateStr}`;
      if (seenKeys.has(key)) return false;
      seenKeys.add(key);
      return true;
    });

    const fetchAllServing = () => {
      targets.forEach(appt => {
        const dateStr = String(appt.date || todayStr).slice(0, 10);
        const sessStr = String(appt.session || '').toLowerCase();
        const key = `${appt.hospitalId}_${appt.doctorId}_${dateStr}`;
        const qs = new URLSearchParams({
          hospitalId: String(appt.hospitalId),
          doctorId: String(appt.doctorId),
          date: dateStr,
          ...(sessStr ? { session: sessStr } : {}),
        });
        fetch(`${API_BASE_URL}/api/tokens/current-serving?${qs.toString()}`)
          .then(r => r.json())
          .then(data => {
            if (data?.success) {
              setCurrentServingMap(prev => ({ ...prev, [key]: data.currentTokenNumber ?? null }));
            }
          })
          .catch(() => {});
      });
    };

    fetchAllServing();
    const timer = setInterval(fetchAllServing, 6000);
    return () => clearInterval(timer);
  }, [appointments]);

  // Mobile Pull-to-Refresh Gesture Handlers
  const handleTouchStart = (e: React.TouchEvent) => {
    if (window.scrollY <= 5) {
      touchStartY.current = e.touches[0].clientY;
      setIsPulling(true);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isPulling || window.scrollY > 10) return;
    const currentY = e.touches[0].clientY;
    const diff = currentY - touchStartY.current;
    if (diff > 0) {
      // Gentle resistance curve
      setPullY(Math.min(diff * 0.45, 80));
    }
  };

  const handleTouchEnd = () => {
    if (pullY >= 50) {
      handleManualRefresh();
    } else {
      setPullY(0);
    }
    setIsPulling(false);
  };

  // De-duplicate appointments by id and resolve effective status cleanly from RDS/server
  const dedupedAppts = React.useMemo(() => {
    let deletedSet = new Set<string>();
    try {
      deletedSet = new Set(JSON.parse(localStorage.getItem('insta_deleted_appointment_ids') || '[]'));
    } catch (e) {}

    const map = new Map<string, Appointment>();
    (appointments || []).forEach(a => {
      if (!a || !a.id || deletedSet.has(a.id)) return;
      if (a.id === 'tok-1001' || a.patientName === 'Guest Patient') return;

      // When patient is logged in, filter strictly to show only this user's appointments
      if (user) {
        const uPhone = (user.phone || '').replace(/\D/g, '').slice(-10);
        const aPhone = (a.phone || '').replace(/\D/g, '').slice(-10);
        const uEmail = (user.email || '').trim().toLowerCase();
        const aEmail = (a.email || '').trim().toLowerCase();
        const hasPhoneMatch = Boolean(uPhone && aPhone && uPhone === aPhone);
        const hasEmailMatch = Boolean(uEmail && aEmail && uEmail === aEmail);
        if (!hasPhoneMatch && (!uEmail || !hasEmailMatch)) {
          return;
        }
      } else {
        // Unauthenticated visitor / Guest: ONLY show appointments booked in this guest session
        let guestTokenIds: string[] = [];
        try {
          const single = sessionStorage.getItem('insta_guest_token_id') || localStorage.getItem('insta_guest_token_id');
          if (single) guestTokenIds.push(single);
          const multi = JSON.parse(sessionStorage.getItem('insta_guest_token_ids') || localStorage.getItem('insta_guest_token_ids') || '[]');
          if (Array.isArray(multi)) guestTokenIds.push(...multi);
        } catch (e) {}

        if (!guestTokenIds.includes(a.id)) {
          return;
        }
      }

      if (!map.has(a.id) || a.status === 'completed' || a.status === 'cancelled') {
        map.set(a.id, a);
      }
    });
    return Array.from(map.values());
  }, [appointments, user]);

  const activeAppts = dedupedAppts
    .filter(a => ['pending_assignment', 'booked', 'waiting', 'checked-in', 'in-cabin', 'calling'].includes(a.status))
    .sort((a, b) => {
      if (a.status === 'calling' && b.status !== 'calling') return -1;
      if (b.status === 'calling' && a.status !== 'calling') return 1;
      return 0;
    });
  const pastAppts = dedupedAppts.filter(a => a.status === 'completed' || a.status === 'cancelled');

  const handleCancelClick = async (id: string) => {
    const ok = await confirm({
      title: 'Cancel OPD Token?',
      message: 'Are you sure you want to cancel this OPD token? Please note: Token booking fee is non-refundable upon cancellation.',
      confirmText: 'Yes, Cancel Token',
      cancelText: 'Keep Token',
      variant: 'danger'
    });
    if (ok) {
      await cancelAppointment(id);
    }
  };

  const renderCard = (appt: Appointment) => {
    const currentStatus = (appt.status || 'booked') as string;
    const isPendingAssign = currentStatus === 'pending_assignment' || appt.tokenNumber === null || appt.tokenNumber === undefined;
    const isActive = currentStatus === 'pending_assignment' || currentStatus === 'booked' || currentStatus === 'checked-in' || currentStatus === 'in-cabin' || currentStatus === 'calling';
    const bookingIdDisplay = appt.id.startsWith('apt-') ? `ITK${appt.id.replace('apt-', '').slice(0, 6).toUpperCase()}` : appt.id.toUpperCase();

    return (
      <Card
        key={appt.id}
        padding="none"
        className={`flex flex-col justify-between mb-4 border border-slate-150 rounded-2xl overflow-hidden shadow-2xs ${isActive ? 'cursor-pointer hover:border-blue-200 hover:shadow-md transition-all' : ''}`}
        onClick={isActive ? () => navigate(`/confirmation/${appt.id}`) : undefined}
      >
        {/* Active token: blue top accent bar */}
        {isActive && <div className="h-1 w-full bg-gradient-to-r from-blue-500 to-indigo-500" />}

        <div className="p-4">
          {/* Card Top: Status & Booking ID */}
          <div className="flex justify-between items-center mb-2.5 pb-2 border-b border-slate-100 flex-wrap gap-1.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Badge 
                variant={currentStatus === 'completed' ? 'green' : currentStatus === 'cancelled' ? 'red' : currentStatus === 'calling' || currentStatus === 'pending_assignment' || currentStatus === 'in-cabin' || currentStatus === 'checked-in' ? 'orange' : 'green'} 
                className={`text-[9.5px] px-2.5 py-0.5 rounded-full uppercase font-black ${currentStatus === 'calling' ? 'animate-pulse !bg-amber-500 !text-white' : ''}`}
              >
                {currentStatus === 'calling' ? '🔔 CALLED • PROCEED TO CABIN' : currentStatus === 'pending_assignment' ? '⏳ Pending Token #' : currentStatus === 'in-cabin' ? 'In Consultation' : currentStatus === 'checked-in' ? 'Checked In' : currentStatus === 'booked' ? 'Confirmed' : currentStatus.toUpperCase()}
              </Badge>

              {(appt.isRevisit || (appt as any).revisitDetails) && (
                <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1 shadow-2xs animate-fadeIn">
                  <span>✨ Re-Admitted to Active Queue</span>
                </span>
              )}
            </div>

            <span className="text-[10px] font-bold text-slate-400 tracking-wide">
              Booking ID: <strong className="text-slate-600 font-extrabold">{bookingIdDisplay}</strong>
            </span>
          </div>

          {/* Hospital & Doctor Details */}
          <div>
            <h4 className="font-extrabold text-slate-900 text-sm tracking-tight">{appt.hospitalName}</h4>
            <p className="text-[11px] text-blue-600 font-extrabold mt-0.5">{appt.doctorName} • <span className="text-slate-500 font-medium">{appt.departmentName || 'General OPD'}</span></p>
            <div className="flex items-center gap-1.5 mt-1.5 text-[10px] font-bold text-slate-600 flex-wrap">
              <span>{appt.patientName}</span>
              <span>•</span>
              <span>{appt.ageDisplay || (appt.age ? `${appt.age} Yrs` : '')}</span>
              <span>•</span>
              <span>{appt.gender}</span>
              {appt.isExisting && (
                <span className="text-[9px] font-black text-purple-700 bg-purple-50 border border-purple-200 px-1.5 py-0.2 rounded">
                  ★ Existing
                </span>
              )}
              {((appt.doctorReference && appt.doctorReference.name) || (appt.rmpReference && appt.rmpReference.name)) && (
                <span className="text-[9px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.2 rounded">
                  Doctor Ref: Dr. {appt.doctorReference?.name || appt.rmpReference?.name}
                </span>
              )}
            </div>
          </div>

          {/* Date & Time Slot */}
          <div className="grid grid-cols-2 gap-2 border-t border-slate-50 pt-2.5 mt-2.5 text-[10.5px] text-slate-600 font-semibold">
            <div className="flex items-center gap-1.5">
              <Calendar size={13} className="text-blue-600" />
              <span>{appt.date}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Clock size={13} className="text-blue-600" />
              <span>Slot: {appt.time}</span>
            </div>
          </div>

          {/* High Visibility Token Box */}
          <div className="bg-gradient-to-r from-blue-50/70 via-indigo-50/50 to-slate-50 border border-blue-100 rounded-2xl p-3.5 my-3 flex items-center justify-between gap-3 shadow-2xs">
            <div className="min-w-0">
              <span className="text-[9px] text-blue-600 font-extrabold uppercase tracking-wider block">
                Token & Consulting Doctor
              </span>
              <div className="text-2xl sm:text-3xl font-black text-blue-700 font-heading leading-tight mt-0.5 truncate flex items-baseline gap-2 flex-wrap">
                {isPendingAssign ? (
                  <span className="text-sm sm:text-base font-black text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-xl">
                    ⏳ Pending Hospital Token #
                  </span>
                ) : (
                  <span>#{appt.tokenNumber}</span>
                )}
                <span className="text-slate-300 font-light">·</span>
                <span className="text-slate-900 text-lg sm:text-xl font-extrabold">{appt.doctorName}</span>
                {Boolean(appt.revisitDetails?.originalTokenNo) && (
                  <span className="text-[10px] font-bold text-slate-500 bg-white border border-slate-200 px-2 py-0.5 rounded-lg shadow-2xs">
                    (Originally #{appt.revisitDetails?.originalTokenNo})
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap mt-1.5 text-[9.5px]">
                <span className="text-slate-600 font-bold">
                  Consultation: ₹{appt.fee} ({appt.collectionMode === 'full_online' || appt.paymentMethod?.toLowerCase().includes('full online') ? 'Paid Online' : 'Pay at Hospital'})
                </span>
                <span className="text-emerald-700 font-extrabold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                  {appt.collectionMode === 'full_online' || appt.paymentMethod?.toLowerCase().includes('full online') ? '✓ Fee Paid Online' : 'Pay at Desk'}
                </span>
              </div>
              {activeTab === 'active' && !isPendingAssign && (
                (() => {
                  const dStr = String(appt.date || new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })).slice(0, 10);
                  const key = `${appt.hospitalId}_${appt.doctorId}_${dStr}`;
                  const liveCurrent = currentServingMap[key];
                  const myNum = Number(appt.tokenNumber);
                  const ahead = liveCurrent && myNum ? myNum - liveCurrent : null;
                  const isNear = ahead !== null && ahead > 0 && ahead <= 1;
                  return (
                    <div className="mt-3 space-y-2 w-full">
                      {isNear && (
                        <div className="bg-amber-50 border-2 border-amber-400 rounded-2xl px-3.5 py-2.5 shadow-sm">
                          <div className="text-xs font-black text-amber-900 uppercase tracking-wide flex items-center gap-1.5">
                            <span>🔔</span>
                            <span>Your Turn Is Coming!</span>
                          </div>
                          <div className="text-xs font-bold text-amber-800 mt-0.5">
                            Token No. {liveCurrent} is running now. Please be ready for your turn.
                          </div>
                        </div>
                      )}
                      <div className="bg-white border-2 border-blue-200 rounded-2xl overflow-hidden shadow-xs">
                        <div className="grid grid-cols-2 divide-x divide-slate-200">
                          <div className="p-2.5 sm:p-3 bg-emerald-50/70">
                            <div className="flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800">Current Token</span>
                            </div>
                            <div className="text-xl sm:text-2xl font-black text-emerald-700 mt-0.5 leading-none">
                              {liveCurrent ? `#${liveCurrent}` : <span className="text-xs sm:text-sm font-extrabold text-slate-500">Not Started</span>}
                            </div>
                          </div>
                          <div className="p-2.5 sm:p-3 bg-blue-50/70">
                            <span className="text-[10px] font-black uppercase tracking-wider text-blue-800 block">My Token</span>
                            <div className="text-xl sm:text-2xl font-black text-blue-700 mt-0.5 leading-none">
                              #{appt.tokenNumber}
                            </div>
                          </div>
                        </div>
                        {ahead !== null && ahead > 0 && (
                          <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-200 text-[11px] font-extrabold text-slate-700 flex items-center justify-between">
                            <span>⏳ {ahead} {ahead === 1 ? 'token' : 'tokens'} ahead of you</span>
                            <span className="text-[10px] text-emerald-700 font-black uppercase">Live Queue</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()
              )}
            </div>

            <div className="shrink-0 text-right bg-white/90 border border-slate-200/80 px-2.5 py-2 rounded-xl shadow-2xs">
              <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-400 block">Session</span>
              <span className="text-xs font-black text-slate-800 capitalize block">{appt.session || 'Morning'}</span>
              <span className="text-[9px] font-bold text-blue-600 block mt-0.5">OPD Cabin</span>
            </div>
          </div>

          {isActive ? (
            <div className="flex items-center gap-2 mt-2 pt-2 border-t border-slate-100" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => navigate(`/confirmation/${appt.id}`)}
                className="flex-1 py-2 px-3 text-xs font-extrabold rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 transition-colors flex items-center justify-center gap-1 cursor-pointer"
              >
                <span>View Token →</span>
              </button>
              
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => handleCancelClick(appt.id)}
                className="py-1.5 px-3 text-xs font-bold rounded-xl border-slate-200 text-slate-600 hover:bg-red-50 hover:border-red-100 hover:text-red-600 cursor-pointer"
              >
                Cancel Token
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-100 text-[10px] text-slate-500">
              <span className="flex items-center gap-1 font-bold">
                {appt.status === 'completed' ? (
                  <>
                    <CheckCircle2 size={13} className="text-emerald-500" />
                    <span className="text-emerald-700">Completed / Served</span>
                  </>
                ) : (
                  <>
                    <XCircle size={13} className="text-rose-500" />
                    <span className="text-rose-700">Cancelled by you</span>
                  </>
                )}
              </span>
              <button
                type="button"
                onClick={async (e) => {
                  e.stopPropagation();
                  const ok = await confirm({
                    title: 'Delete From History?',
                    message: 'Remove this booking from your booking history?',
                    confirmText: 'Delete',
                    cancelText: 'Cancel',
                    variant: 'danger'
                  });
                  if (ok) {
                    await deleteAppointment(appt.id);
                  }
                }}
                className="p-1.5 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-500 transition-colors cursor-pointer"
                title="Delete from history"
              >
                <Trash2 size={13} />
              </button>
            </div>
          )}
        </div>
      </Card>
    );
  };

  return (
    <div 
      className="pb-24 bg-slate-50 min-h-screen md:min-h-0 md:bg-transparent md:pb-6 w-full touch-pan-y"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Mobile Pull to Refresh Indicator */}
      {(pullY > 0 || isRefreshing) && (
        <div 
          className="flex items-center justify-center transition-all duration-150 overflow-hidden text-slate-600 font-bold text-xs sticky top-0 z-40 bg-slate-100/90 backdrop-blur-xs"
          style={{ height: `${Math.max(pullY, isRefreshing ? 44 : 0)}px` }}
        >
          <div className="flex items-center gap-2 bg-white px-4 py-1.5 rounded-full shadow-xs border border-slate-200">
            <RotateCw 
              size={14} 
              className={`text-blue-600 ${isRefreshing ? 'animate-spin' : ''}`} 
              style={{ transform: isRefreshing ? undefined : `rotate(${pullY * 5}deg)` }} 
            />
            <span>{isRefreshing ? 'Refreshing bookings...' : pullY >= 50 ? 'Release to refresh' : 'Pull down to refresh'}</span>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="sticky top-0 bg-white/95 backdrop-blur-md px-4 pt-3.5 pb-3 border-b border-slate-100 z-30 flex items-center justify-between md:px-5 md:pt-4 md:rounded-2xl md:mb-6">
        <div className="flex items-center gap-3">
          <button 
            onClick={() => navigate('/')}
            className="p-2.5 rounded-xl hover:bg-slate-200 text-slate-600 transition-colors bg-white shadow-xs cursor-pointer"
          >
            <ArrowLeft size={16} />
          </button>
          <div>
            <h2 className="text-base font-black text-slate-800 tracking-tight font-heading">My Booking Tokens</h2>
            <p className="text-[10px] text-slate-400 font-bold hidden md:block">Manage your active OPD appointments and history</p>
          </div>
        </div>

        {/* Manual Refresh Button */}
        <button
          onClick={handleManualRefresh}
          disabled={isRefreshing}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-600 rounded-xl text-xs font-bold transition-all shadow-xs border border-slate-200/80 cursor-pointer disabled:opacity-50"
          title="Refresh bookings"
        >
          <RotateCw size={13} className={`text-blue-600 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span className="text-[11px] font-bold">{isRefreshing ? 'Syncing...' : 'Refresh'}</span>
        </button>
      </div>

      <div className="px-5 mt-4 space-y-6">
        
        {/* Top Tab Toggle Switch */}
        <div className="bg-slate-200/70 p-1 rounded-2xl flex items-center shadow-inner">
          <button
            onClick={() => setActiveTab('active')}
            className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-2 ${
              activeTab === 'active'
                ? 'bg-white text-blue-600 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Active Tokens</span>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
              activeTab === 'active' ? 'bg-blue-100 text-blue-700' : 'bg-slate-300/70 text-slate-700'
            }`}>
              {activeAppts.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('history')}
            className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-2 ${
              activeTab === 'history'
                ? 'bg-white text-blue-600 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Past History</span>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
              activeTab === 'history' ? 'bg-blue-100 text-blue-700' : 'bg-slate-300/70 text-slate-700'
            }`}>
              {pastAppts.length}
            </span>
          </button>
        </div>

        {/* Tab Content 1: Active Tokens */}
        {activeTab === 'active' && (
          <div>
            {activeAppts.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeAppts.map(renderCard)}
              </div>
            ) : (
              <div className="text-center py-10 bg-white rounded-3xl border border-slate-100 shadow-inner flex flex-col items-center p-6">
                <AlertCircle size={28} className="text-slate-300 mb-2" />
                <p className="text-xs font-bold text-slate-400">No active bookings found</p>
                <Button 
                  variant="primary" 
                  size="sm" 
                  onClick={() => navigate('/search')}
                  className="mt-3 py-1.5 px-4 text-xs font-bold rounded-lg cursor-pointer"
                >
                  Find Hospitals
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Tab Content 2: Past History */}
        {activeTab === 'history' && (
          <div>
            {pastAppts.length > 0 && (
              <div className="flex justify-end mb-3">
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await confirm({
                      title: 'Clear Past History?',
                      message: 'Are you sure you want to clear all past booking history? This action cannot be undone.',
                      confirmText: 'Clear History',
                      cancelText: 'Cancel',
                      variant: 'danger'
                    });
                    if (ok) {
                      await clearPastHistory();
                    }
                  }}
                  className="text-[10px] font-extrabold text-red-500 hover:text-red-650 flex items-center gap-1 cursor-pointer hover:underline bg-red-50/50 px-2.5 py-1 rounded-lg border border-red-100/50 transition-colors"
                >
                  <Trash2 size={11} />
                  <span>Clear All History</span>
                </button>
              </div>
            )}
            
            {pastAppts.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {pastAppts.map(renderCard)}
              </div>
            ) : (
              <div className="text-center py-10 bg-white rounded-3xl border border-dashed border-slate-200 p-6 flex flex-col items-center">
                <AlertCircle size={28} className="text-slate-300 mb-2" />
                <p className="text-xs font-bold text-slate-400">No past appointment history available</p>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
};
