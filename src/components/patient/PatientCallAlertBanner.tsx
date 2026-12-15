import React, { useState, useEffect, useRef } from 'react';
import { Bell, X, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { subscribeGlobalSync } from '../../utils/syncBus';
import io, { Socket } from 'socket.io-client';

interface CallAlertPayload {
  tokenId: string;
  tokenNo: number | string;
  patientName: string;
  patientPhone: string;
  doctorId: string;
  doctorName: string;
  hospitalId: string;
  hospitalName: string;
  departmentName?: string;
  session?: string;
  calledAt: string;
  message?: string;
}

export const PatientCallAlertBanner: React.FC = () => {
  const { user, appointments } = useApp();
  const [activeCall, setActiveCall] = useState<CallAlertPayload | null>(null);
  const [bannerOffsetX, setBannerOffsetX] = useState(0);
  const [bannerDragging, setBannerDragging] = useState(false);
  const swipeStartRef = useRef<{ x: number; y: number; locked: 'h' | 'v' | null } | null>(null);
  const lastTriggeredRef = useRef<string>('');
  const repeatTimerRef = useRef<any>(null);

  const getDismissKey = (payload: CallAlertPayload) => `dismissed_call_${payload.tokenId}_${payload.calledAt || 'active'}`;

  const playPatientCallSoundAndVoice = (payload: CallAlertPayload) => {
    // 1. Crisp chime via Web Audio API
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const notes = [659.25, 830.61, 987.77, 1318.51];
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const start = ctx.currentTime + idx * 0.16;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(0.28, start);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.5);
        });
      }
    } catch (e) {}

    // 2. Voice announcement on browser/WebView for the called patient (delayed after cancel() so Chromium does not drop it)
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const tokNo = payload?.tokenNo || '';
        const docClean = (payload?.doctorName || 'Doctor').replace(/^Dr\.?\s*/i, '');
        setTimeout(() => {
          try {
            const msg = new SpeechSynthesisUtterance(`Token ${tokNo}, Doctor ${docClean} is calling.`);
            msg.rate = 0.95;
            msg.lang = 'en-IN';
            window.speechSynthesis.speak(msg);
          } catch (e) {}
        }, 80);
      }
    } catch (e) {}
  };

  const triggerAlertSequence = (payload: CallAlertPayload) => {
    if (typeof window !== 'undefined' && (window.location.pathname.startsWith('/hospital') || window.location.pathname.startsWith('/admin'))) {
      return;
    }

    const callKey = getDismissKey(payload);
    if (lastTriggeredRef.current === callKey) {
      return;
    }

    // Check if user already dismissed this exact call timestamp (do NOT block future re-calls)
    try {
      if (localStorage.getItem(callKey) === 'true') {
        return;
      }
    } catch (e) {}

    lastTriggeredRef.current = callKey;
    setActiveCall(payload);

    // Play chime + voice announcement strictly for this target patient
    playPatientCallSoundAndVoice(payload);

    // Bridge to native Android/iOS app via WebView (triggers haptic + native Speech)
    try {
      (window as any).ReactNativeWebView?.postMessage(JSON.stringify({
        type: 'TOKEN_CALLED',
        payload
      }));
    } catch (e) {}

    // Repeat once after 4s so the patient does not miss the voice call if screen just woke up
    if (repeatTimerRef.current) clearTimeout(repeatTimerRef.current);
    repeatTimerRef.current = setTimeout(() => {
      try {
        if (localStorage.getItem(callKey) === 'true') return;
      } catch (e) {}
      playPatientCallSoundAndVoice(payload);
      try {
        (window as any).ReactNativeWebView?.postMessage(JSON.stringify({
          type: 'TOKEN_CALLED',
          payload
        }));
      } catch (e) {}
    }, 4000);

    // Haptic vibration on mobile browsers
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate([350, 150, 350, 150, 450]);
      }
    } catch (e) { }
  };

  const handleDismiss = () => {
    if (repeatTimerRef.current) clearTimeout(repeatTimerRef.current);
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch (e) {}
    if (activeCall) {
      try {
        localStorage.setItem(getDismissKey(activeCall), 'true');
      } catch (e) {}
    }
    setBannerOffsetX(0);
    setBannerDragging(false);
    setActiveCall(null);
  };

  // Unlock mobile browser Web Audio on first user interaction
  useEffect(() => {
    const unlockAudio = () => {
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const dummy = new AudioCtx();
          if (dummy.state === 'suspended') {
            dummy.resume().then(() => dummy.close()).catch(() => {});
          }
        }
      } catch (e) {}
      window.removeEventListener('click', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
    };

    window.addEventListener('click', unlockAudio, { passive: true });
    window.addEventListener('touchstart', unlockAudio, { passive: true });

    return () => {
      window.removeEventListener('click', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
    };
  }, []);

  useEffect(() => {
    // 1. Determine active logged-in patient's phone number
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

    // Register push notification token with native mobile app
    if (myPhone && (window as any).ReactNativeWebView) {
      try {
        (window as any).ReactNativeWebView.postMessage(JSON.stringify({
          type: 'REGISTER_PUSH',
          phone: myPhone
        }));
      } catch (e) {}
    }

    const isTargetPatient = (payload: CallAlertPayload) => {
      if (!payload) return false;
      const targetPhone = String(payload.patientPhone || '').replace(/\D/g, '').slice(-10);
      if (!targetPhone) return false;
      
      // Strict 1-to-1 matching: If patient is logged in, alert ONLY if targetPhone === myPhone
      if (myPhone) {
        return targetPhone === myPhone;
      }

      // Guest fallback: only alert if on a confirmation/tracking pass page in this exact tab's sessionStorage
      try {
        const path = typeof window !== 'undefined' ? window.location.pathname : '';
        const isGuestPassRoute = path.startsWith('/confirmation/') || path.startsWith('/track/');
        const activePass = isGuestPassRoute ? sessionStorage.getItem('insta_guest_token_id') : null;
        if (activePass && activePass === payload.tokenId) {
          return true;
        }
      } catch (e) {}

      return false;
    };

    // 1. Cross-tab & local sync listener (strictly filtered by isTargetPatient)
    const unsubscribeSync = subscribeGlobalSync((event) => {
      if (event.type === 'USER_LOGGED_OUT') {
        setActiveCall(null);
        if (repeatTimerRef.current) clearTimeout(repeatTimerRef.current);
        try { window.speechSynthesis?.cancel(); } catch (e) {}
        return;
      }
      if (event.type === 'TOKEN_CALLED' && event.data) {
        const payload = event.data as CallAlertPayload;
        if (isTargetPatient(payload)) {
          triggerAlertSequence(payload);
        }
      }
    });

    // 2. Real-time Socket.io listener (joins ONLY this patient's personal room)
    let socket: Socket | null = null;
    try {
      const socketBackendUrl =
        window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
          ? 'http://localhost:5000'
          : (window.location.origin || 'https://instatoken.in');

      socket = io(socketBackendUrl, {
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: 15
      });

      socket.on('connect', () => {
        if (myPhone) {
          socket?.emit('join_patient', { phone: myPhone });
        }
      });

      socket.on('token_called', (payload: CallAlertPayload) => {
        if (isTargetPatient(payload)) {
          triggerAlertSequence(payload);
        }
      });

      socket.on('token_status_changed', (updatedTok: any) => {
        if (!updatedTok) return;
        const st = String(updatedTok.status || '').toLowerCase();
        if (['completed', 'visited', 'cancelled', 'not-visited', 'unvisited', 'late-coming'].includes(st)) {
          setActiveCall(prev => (prev && (prev.tokenId === updatedTok.id || prev.tokenId === updatedTok.appointmentId) ? null : prev));
        }
      });
    } catch (err) {
      console.warn('Socket connection error in PatientCallAlertBanner:', err);
    }

    return () => {
      unsubscribeSync();
      if (repeatTimerRef.current) clearTimeout(repeatTimerRef.current);
      if (socket) socket.disconnect();
    };
  }, [user?.phone]);

  // Auto-dismiss banner if the called token is already completed/visited/cancelled
  useEffect(() => {
    if (!activeCall || !appointments?.length) return;
    const matched = appointments.find(a => a.id === activeCall.tokenId || (a as any).tokenId === activeCall.tokenId);
    if (matched) {
      const st = String(matched.status || '').toLowerCase();
      if (['completed', 'visited', 'cancelled', 'not-visited', 'unvisited'].includes(st)) {
        setActiveCall(null);
      }
    }
  }, [activeCall, appointments]);

  if (!activeCall) return null;

  const onSwipeStart = (clientX: number, clientY: number) => {
    swipeStartRef.current = { x: clientX, y: clientY, locked: null };
  };
  const onSwipeMove = (clientX: number, clientY: number) => {
    const start = swipeStartRef.current;
    if (!start) return;
    const dx = clientX - start.x;
    const dy = clientY - start.y;
    if (!start.locked) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      start.locked = Math.abs(dx) >= Math.abs(dy) ? 'h' : 'v';
    }
    if (start.locked === 'h') {
      setBannerDragging(true);
      setBannerOffsetX(Math.max(-280, Math.min(280, dx)));
    }
  };
  const onSwipeEnd = () => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    setBannerDragging(false);
    if (!start || start.locked !== 'h') return;
    if (Math.abs(bannerOffsetX) >= 95) {
      setBannerOffsetX(bannerOffsetX > 0 ? 400 : -400);
      setTimeout(() => handleDismiss(), 160);
    } else {
      setBannerOffsetX(0);
    }
  };

  return (
    <div className="fixed top-2 sm:top-5 left-2 right-2 sm:left-auto sm:right-6 sm:max-w-md z-[9999] animate-in fade-in slide-in-from-top-4 duration-300">
      <div className="relative rounded-2xl overflow-hidden" style={{ touchAction: 'pan-y' }}>
        {/* Red swipe-to-dismiss reveal layer on both sides */}
        <div
          className={`absolute inset-0 bg-gradient-to-r from-red-600 via-red-500 to-red-600 text-white flex items-center justify-between px-5 rounded-2xl transition-opacity duration-150 ${
            Math.abs(bannerOffsetX) > 4 ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <span className="flex items-center gap-1.5 text-xs font-black">
            <Trash2 size={16} /> Delete
          </span>
          <span className="flex items-center gap-1.5 text-xs font-black">
            Delete <Trash2 size={16} />
          </span>
        </div>

        <div
          onTouchStart={(e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            const t = e.touches[0];
            if (t) onSwipeStart(t.clientX, t.clientY);
          }}
          onTouchMove={(e) => {
            const t = e.touches[0];
            if (t) onSwipeMove(t.clientX, t.clientY);
          }}
          onTouchEnd={onSwipeEnd}
          onMouseDown={(e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            onSwipeStart(e.clientX, e.clientY);
          }}
          onMouseMove={(e) => {
            if (e.buttons !== 1) return;
            onSwipeMove(e.clientX, e.clientY);
          }}
          onMouseUp={onSwipeEnd}
          style={{
            transform: `translateX(${bannerOffsetX}px)`,
            transition: bannerDragging ? 'none' : 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)'
          }}
          className="relative z-10 bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-800 text-white rounded-2xl shadow-2xl p-3.5 sm:p-4 border-2 border-amber-400 ring-4 ring-blue-500/20 backdrop-blur-md overflow-hidden select-none"
        >
        {/* Glow pulse background indicator */}
        <div className="absolute -top-12 -right-12 w-28 h-28 bg-amber-400/20 rounded-full blur-xl pointer-events-none animate-pulse" />

        <div className="flex items-start justify-between gap-2.5 relative z-10">
          <div className="flex items-center gap-2.5">
            <div className="relative shrink-0">
              <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-900 flex items-center justify-center font-black shadow-lg animate-bounce">
                <Bell size={20} className="animate-spin" style={{ animationDuration: '3s' }} />
              </div>
              <span className="absolute -top-1 -right-1 flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-300 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500"></span>
              </span>
            </div>

            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[9px] font-black uppercase tracking-wider bg-amber-400/20 text-amber-300 px-2 py-0.5 rounded-full border border-amber-400/30">
                  🔔 It's Your Turn!
                </span>
                <span className="text-[10px] font-extrabold text-blue-200">
                  Token #{activeCall.tokenNo}
                </span>
              </div>
              <h4 className="text-sm sm:text-base font-black text-white mt-0.5 leading-tight">
                Dr. {(activeCall.doctorName || 'Doctor').replace(/^Dr\.?\s*/i, '')}
              </h4>
              <p className="text-[11px] text-blue-100 font-medium line-clamp-1">
                {activeCall.hospitalName} {activeCall.departmentName ? `• ${activeCall.departmentName}` : ''}
              </p>
            </div>
          </div>

          <button
            onClick={handleDismiss}
            className="text-blue-200 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
            title="Dismiss alert"
          >
            <X size={18} />
          </button>
        </div>

        {/* Message Card */}
        <div className="mt-2.5 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2 text-xs">
          <p className="text-blue-100 font-medium text-[11px] leading-tight">
            Doctor is ready in cabin. Please proceed inside immediately!
          </p>
        </div>
        </div>
      </div>
    </div>
  );
};
