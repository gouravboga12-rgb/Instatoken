import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import {
  User,
  UserPlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  AlertCircle,
  RefreshCw,
  Mail,
  Zap,
  Headphones,
  Camera,
  Loader2,
  X,
  Smartphone,
  Users,
  Lock
} from 'lucide-react';
import { sendSmsOtpClient, normalizePhoneInput } from '../../utils/otpService';
import { uploadProfilePhotoToS3 } from '../../utils/avatarUpload';
import { useGoogleLogin } from '@react-oauth/google';

interface LoginProps {
  onSuccess: (method?: 'otp' | 'google') => void;
}

const specializations = [
  { name: "Cardiology", image: "/cardiology.webp", fallback: "/cardiology.png" },
  { name: "Neurology", image: "/neurology.webp", fallback: "/neurology.png" },
  { name: "Ophthalmology", image: "/ophthalmology.webp", fallback: "/ophthalmology.png" },
  { name: "Pediatrics", image: "/pediatrics.webp", fallback: "/pediatrics.png" },
  { name: "Dermatology", image: "/dermatology.webp", fallback: "/dermatology.png" },
  { name: "Orthopedics", image: "/orthopedics.webp", fallback: "/orthopedics.png" },
  { name: "Dentistry", image: "/dentistry.webp", fallback: "/dentistry.png" },
];

export const Login: React.FC<LoginProps> = ({ onSuccess }) => {
  const { loginWithGoogleProfile, loginWithPhoneOtp } = useApp();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [step, setStep] = useState<'form' | 'otp' | 'google_details' | 'otp_details'>('form');

  // Form fields
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [pendingGoogleProfile, setPendingGoogleProfile] = useState<{ email: string; name?: string; picture?: string; given_name?: string } | null>(null);
  const [googleAge, setGoogleAge] = useState('');
  const [googleGender, setGoogleGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [googleCity, setGoogleCity] = useState('');

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [timer, setTimer] = useState(60);
  const [canResend, setCanResend] = useState(false);

  // Mobile specialty carousel state (auto-scroll + touch swipe + arrow controls)
  const carouselRef = useRef<HTMLDivElement>(null);
  const virtualScrollRef = useRef<number>(0);
  const pauseAutoScrollUntilRef = useRef<number>(0);
  const [activeSlide, setActiveSlide] = useState(0);

  const pauseCarouselBriefly = (ms: number = 2200) => {
    pauseAutoScrollUntilRef.current = Date.now() + ms;
  };

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(50, now - lastTime);
      lastTime = now;

      const el = carouselRef.current;
      if (el && Date.now() > pauseAutoScrollUntilRef.current) {
        const halfWidth = el.scrollWidth / 2;
        if (halfWidth > el.clientWidth) {
          // Initialize from actual DOM scroll position if out of sync
          if (Math.abs(virtualScrollRef.current - el.scrollLeft) > 4) {
            virtualScrollRef.current = el.scrollLeft;
          }
          virtualScrollRef.current += (dt * 32) / 1000; // smooth ~32px/sec horizontal scroll
          if (virtualScrollRef.current >= halfWidth) {
            virtualScrollRef.current -= halfWidth;
          }
          el.scrollLeft = virtualScrollRef.current;
          const dotIdx = Math.min(3, Math.floor(((virtualScrollRef.current % halfWidth) / halfWidth) * 4));
          setActiveSlide(prev => (prev === dotIdx ? prev : dotIdx));
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleCarouselScroll = () => {
    const el = carouselRef.current;
    if (!el) return;
    const halfWidth = el.scrollWidth / 2;
    if (halfWidth > 0) {
      const normalized = el.scrollLeft % halfWidth;
      const dotIdx = Math.min(3, Math.floor((normalized / halfWidth) * 4));
      setActiveSlide(prev => (prev === dotIdx ? prev : dotIdx));
    }
  };

  const scrollCarousel = (direction: 'left' | 'right') => {
    const el = carouselRef.current;
    if (!el) return;
    pauseCarouselBriefly(2500);
    const stepPx = 150;
    const halfWidth = el.scrollWidth / 2;
    if (direction === 'left' && el.scrollLeft < stepPx && halfWidth > 0) {
      el.scrollLeft += halfWidth;
    }
    const nextLeft = direction === 'left'
      ? Math.max(0, el.scrollLeft - stepPx)
      : el.scrollLeft + stepPx;
    virtualScrollRef.current = nextLeft;
    el.scrollTo({ left: nextLeft, behavior: 'smooth' });
  };

  const jumpToCarouselDot = (dotIdx: number) => {
    const el = carouselRef.current;
    if (!el) return;
    pauseCarouselBriefly(2500);
    const halfWidth = el.scrollWidth / 2;
    if (halfWidth > 0) {
      const targetLeft = (halfWidth * dotIdx) / 4;
      virtualScrollRef.current = targetLeft;
      el.scrollTo({ left: targetLeft, behavior: 'smooth' });
      setActiveSlide(dotIdx);
    }
  };

  // Mark onboarding complete on login success so legacy onboarding slides are skipped in APK
  const completeAuthSuccess = (method: 'otp' | 'google') => {
    try {
      localStorage.setItem('insta_onboarded', 'true');
    } catch { }
    onSuccess(method);
  };

  // Switch cleanly to Hospital Partner Login screen
  const handlePartnerLogin = () => {
    try {
      if ((window as any).ReactNativeWebView) {
        (window as any).ReactNativeWebView.postMessage(
          JSON.stringify({
            type: 'SWITCH_PORTAL',
            role: 'hospital',
            url: `${window.location.origin}/hospital/login`
          })
        );
      }
    } catch { }
    navigate('/hospital/login');
  };

  // Switch tabs cleanly
  const switchMode = (newMode: 'login' | 'signup') => {
    setMode(newMode);
    setStep('form');
    setError('');
    setOtpDigits(['', '', '', '', '', '']);
  };

  // Countdown timer for OTP resend
  useEffect(() => {
    let interval: any = null;
    if (step === 'otp' && timer > 0) {
      interval = setInterval(() => setTimer(prev => prev - 1), 1000);
    } else if (timer === 0) {
      setCanResend(true);
    }
    return () => clearInterval(interval);
  }, [step, timer]);

  // Handle Send OTP
  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError('');

    if (mode === 'signup' && !name.trim()) {
      setError('Please enter your full name to register.');
      return;
    }

    const clean10 = normalizePhoneInput(phone);
    if (!clean10 || clean10.length !== 10) {
      setError('Please enter a valid 10-digit Indian mobile number');
      return;
    }

    setLoading(true);
    try {
      const res = await sendSmsOtpClient(clean10, 'customer_auth', mode);
      if (!res.success) {
        if (res.notFound) {
          setError('No registered account found with this mobile number. Please click "Register Patient" to sign up first.');
        } else if (res.alreadyExists) {
          setError('An account with this mobile number already exists. Please switch to "Sign In" to continue.');
        } else {
          setError(res.message || 'Failed to send OTP SMS. Please try again.');
        }
        return;
      }
      setStep('otp');
      setTimer(60);
      setCanResend(false);
      setOtpDigits(['', '', '', '', '', '']);
      setTimeout(() => {
        document.getElementById('otp-digit-0')?.focus();
      }, 150);
    } catch (err: any) {
      setError(err?.message || 'Unable to reach authentication server.');
    } finally {
      setLoading(false);
    }
  };

  // Handle OTP digit changes
  const handleDigitChange = (index: number, val: string) => {
    const onlyDigits = val.replace(/\D/g, '');
    if (onlyDigits.length > 1) {
      const chars = onlyDigits.slice(0, 6).split('');
      const newDigits = [...otpDigits];
      chars.forEach((d, i) => {
        if (index + i < 6) newDigits[index + i] = d;
      });
      setOtpDigits(newDigits);
      const nextIdx = Math.min(index + chars.length, 5);
      document.getElementById(`otp-digit-${nextIdx}`)?.focus();
      return;
    }

    if (!/^\d*$/.test(val)) return;
    const newDigits = [...otpDigits];
    newDigits[index] = val.slice(-1);
    setOtpDigits(newDigits);

    if (val && index < 5) {
      document.getElementById(`otp-digit-${index + 1}`)?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      document.getElementById(`otp-digit-${index - 1}`)?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData('text');
    const clean = pastedData.replace(/\D/g, '').slice(0, 6).split('');
    if (clean.length === 0) return;

    const newDigits = ['', '', '', '', '', ''];
    clean.forEach((d, i) => {
      newDigits[i] = d;
    });
    setOtpDigits(newDigits);
    const targetIdx = Math.min(clean.length, 5);
    document.getElementById(`otp-digit-${targetIdx}`)?.focus();
  };

  // Verify OTP and complete login / signup
  const handleVerifyOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError('');

    const code = otpDigits.join('').trim();
    if (code.length !== 6) {
      setError('Please enter the complete 6-digit OTP code');
      return;
    }

    setLoading(true);
    try {
      const clean10 = normalizePhoneInput(phone);
      const res = await loginWithPhoneOtp(clean10, code, name.trim(), email.trim(), mode, avatarUrl || undefined);

      if (res.needName) {
        setMode('signup');
        setStep('otp_details');
        setError('');
        return;
      }

      completeAuthSuccess('otp');
    } catch (err: any) {
      const msg = err?.message || '';
      if (msg.toLowerCase().includes('no registered account') || msg.toLowerCase().includes('not registered')) {
        setMode('signup');
        setStep('otp_details');
        setError('');
        return;
      }
      setError(msg || 'Invalid OTP code. Please check and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteOtpRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Please enter your full name to complete registration.');
      return;
    }
    const code = otpDigits.join('').trim();
    const clean10 = normalizePhoneInput(phone);
    setLoading(true);
    try {
      const res = await loginWithPhoneOtp(clean10, code, name.trim(), email.trim(), 'signup', avatarUrl || undefined);
      if (res.needName) {
        setError('Please enter your full name to complete registration.');
        return;
      }
      completeAuthSuccess('otp');
    } catch (err: any) {
      setError(err?.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Google OAuth (always force account chooser after logout; ask basic details for brand-new accounts)
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleGoogleAccountSelected = async (profile: { email: string; name?: string; picture?: string; given_name?: string }) => {
    const res = await loginWithGoogleProfile(profile);
    if (res.needsRegistration) {
      setPendingGoogleProfile(profile);
      setName(profile.name || profile.given_name || '');
      setPhone('');
      setGoogleAge('');
      setGoogleGender('Male');
      setGoogleCity('');
      setError('');
      setStep('google_details');
      return;
    }
    if (res.success) {
      completeAuthSuccess('google');
    }
  };

  const handleCompleteGoogleRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!pendingGoogleProfile) {
      setStep('form');
      return;
    }
    if (!name.trim()) {
      setError('Please enter your full name.');
      return;
    }
    const clean10 = normalizePhoneInput(phone);
    if (!clean10 || clean10.length !== 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }

    setLoading(true);
    try {
      const res = await loginWithGoogleProfile(pendingGoogleProfile, {
        name: name.trim(),
        phone: clean10,
        age: googleAge.trim(),
        gender: googleGender,
        location: googleCity.trim()
      });
      if (res.success) {
        completeAuthSuccess('google');
      }
    } catch (err: any) {
      setError(err?.message || 'Could not complete registration. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const latestGoogleHandlerRef = useRef(handleGoogleAccountSelected);
  latestGoogleHandlerRef.current = handleGoogleAccountSelected;

  const triggerGoogleLogin = useGoogleLogin({
    prompt: 'select_account',
    onSuccess: async (tokenResponse) => {
      setLoading(true);
      setGoogleLoading(true);
      setError('');
      try {
        const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
        });
        const profile = await res.json();
        if (profile?.email) {
          await latestGoogleHandlerRef.current(profile);
        } else {
          setError('Could not retrieve email from Google profile.');
        }
      } catch (err: any) {
        setError(err?.message || 'Google Sign-In failed.');
      } finally {
        setLoading(false);
        setGoogleLoading(false);
      }
    },
    onError: () => {
      setLoading(false);
      setGoogleLoading(false);
      setError('Google Sign-In was cancelled.');
    }
  });

  // Native Android Google Sign-In Listener for Mobile App (bottom sheet bridge)
  useEffect(() => {
    (window as any).__handleNativeGoogleLogin = async (profile: any) => {
      if (profile?.email) {
        setLoading(true);
        setGoogleLoading(true);
        setError('');
        try {
          await latestGoogleHandlerRef.current(profile);
        } catch (err: any) {
          setError(err?.message || 'Native Google Sign-In failed.');
        } finally {
          setLoading(false);
          setGoogleLoading(false);
        }
      }
    };
    return () => {
      delete (window as any).__handleNativeGoogleLogin;
    };
  }, []);

  const handleGoogleClick = () => {
    if ((window as any).ReactNativeWebView) {
      (window as any).ReactNativeWebView.postMessage(JSON.stringify({ type: 'GOOGLE_SIGN_IN' }));
    } else {
      triggerGoogleLogin();
    }
  };

  // Shared Google 4-color SVG icon
  const GoogleIcon = () => (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
      <path fill="#EA4335" d="M12 5.04c1.66 0 3.2.57 4.38 1.69l3.27-3.27C17.67 1.64 15.04 1 12 1 7.35 1 3.37 3.65 1.39 7.56l3.85 2.99c.9-2.7 3.42-4.51 6.76-4.51z" />
      <path fill="#4285F4" d="M23.49 12.27c0-.81-.07-1.59-.2-2.36H12v4.51h6.46c-.28 1.48-1.12 2.73-2.38 3.58l3.7 2.87c2.16-1.99 3.41-4.92 3.41-8.6z" />
      <path fill="#FBBC05" d="M5.24 10.55c-.24-.72-.38-1.49-.38-2.28s.14-1.56.38-2.28L1.39 7.01C.5 8.81 0 10.84 0 12.99s.5 4.18 1.39 5.98l3.85-2.99c-.24-.72-.38-1.49-.38-2.28z" />
      <path fill="#34A853" d="M12 23c3.24 0 5.97-1.07 7.96-2.91l-3.7-2.87c-1.18.79-2.69 1.26-4.26 1.26-3.34 0-5.86-1.81-6.76-4.51L1.39 16.96C3.37 20.35 7.35 23 12 23z" />
    </svg>
  );

  // Shared Hospital Building + Red Cross Emblem SVG
  const PartnerHospitalIcon = () => (
    <svg className="w-10 h-10 shrink-0" viewBox="0 0 48 48" fill="none">
      <rect x="6" y="16" width="10" height="24" rx="2" fill="#3B82F6" />
      <rect x="32" y="16" width="10" height="24" rx="2" fill="#3B82F6" />
      <rect x="14" y="10" width="20" height="30" rx="2.5" fill="#1D4ED8" />
      <rect x="8.5" y="20" width="5" height="3" rx="0.8" fill="#DBEAFE" />
      <rect x="8.5" y="26" width="5" height="3" rx="0.8" fill="#DBEAFE" />
      <rect x="8.5" y="32" width="5" height="3" rx="0.8" fill="#DBEAFE" />
      <rect x="34.5" y="20" width="5" height="3" rx="0.8" fill="#DBEAFE" />
      <rect x="34.5" y="26" width="5" height="3" rx="0.8" fill="#DBEAFE" />
      <rect x="34.5" y="32" width="5" height="3" rx="0.8" fill="#DBEAFE" />
      <rect x="18" y="23" width="4.5" height="4" rx="0.8" fill="#EFF6FF" />
      <rect x="25.5" y="23" width="4.5" height="4" rx="0.8" fill="#EFF6FF" />
      <rect x="18" y="29" width="4.5" height="4" rx="0.8" fill="#EFF6FF" />
      <rect x="25.5" y="29" width="4.5" height="4" rx="0.8" fill="#EFF6FF" />
      <rect x="21" y="34.5" width="6" height="5.5" rx="1" fill="#93C5FD" />
      <circle cx="24" cy="11" r="7" fill="#FFFFFF" stroke="#DBEAFE" strokeWidth="1.5" />
      <path d="M24 7.5V14.5M20.5 11H27.5" stroke="#EF4444" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );

  // Shared Indian Tricolor Flag SVG
  const IndiaFlagIcon = () => (
    <svg className="w-6 h-4 rounded-[3px] shadow-2xs shrink-0 border border-slate-200" viewBox="0 0 24 16">
      <rect width="24" height="5.33" fill="#FF9933" />
      <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
      <rect y="10.67" width="24" height="5.33" fill="#138808" />
      <circle cx="12" cy="8" r="1.9" fill="none" stroke="#000080" strokeWidth="0.7" />
      <circle cx="12" cy="8" r="0.45" fill="#000080" />
    </svg>
  );

  // Shared Error Alert block
  const renderErrorAlert = () => error && (
    <div className="mb-3.5 p-3 bg-red-50/90 border border-red-200 rounded-2xl text-red-700 text-xs flex flex-col gap-2 text-left">
      <div className="flex items-start gap-2">
        <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-600" />
        <span className="leading-relaxed font-semibold">{error}</span>
      </div>
      {step === 'form' && mode === 'login' && error.includes('Register Patient') && (
        <button
          type="button"
          onClick={() => switchMode('signup')}
          className="self-start text-[11px] font-bold text-blue-700 hover:text-blue-800 bg-white border border-blue-200 px-3 py-1.5 rounded-xl shadow-xs hover:shadow transition-all cursor-pointer flex items-center gap-1.5"
        >
          <span>Register as New Patient</span>
          <ArrowRight size={13} />
        </button>
      )}
      {step === 'form' && mode === 'signup' && error.includes('Sign In') && (
        <button
          type="button"
          onClick={() => switchMode('login')}
          className="self-start text-[11px] font-bold text-blue-700 hover:text-blue-800 bg-white border border-blue-200 px-3 py-1.5 rounded-xl shadow-xs hover:shadow transition-all cursor-pointer flex items-center gap-1.5"
        >
          <span>Sign In with Existing Number</span>
          <ArrowRight size={13} />
        </button>
      )}
      {step === 'otp' && error.toLowerCase().includes('mail id') && (
        <button
          type="button"
          onClick={() => {
            setStep('form');
            setError('');
          }}
          className="self-start text-[11px] font-bold text-blue-700 hover:text-blue-800 bg-white border border-blue-200 px-3 py-1.5 rounded-xl shadow-xs hover:shadow transition-all cursor-pointer flex items-center gap-1.5"
        >
          <ArrowLeft size={13} />
          <span>Change Mail ID</span>
        </button>
      )}
    </div>
  );

  // Shared Partner Login CTA card button
  const renderPartnerLoginCard = () => (
    <button
      type="button"
      onClick={handlePartnerLogin}
      className="w-full py-2.5 px-3.5 rounded-2xl bg-gradient-to-r from-[#eaf2ff] to-[#dceaff] hover:from-[#dfecff] hover:to-[#d0e2ff] border border-[#bed6ff] flex items-center justify-between gap-3 shadow-xs transition-all cursor-pointer active:scale-[0.99] text-left"
    >
      <div className="flex items-center gap-3 min-w-0">
        <PartnerHospitalIcon />
        <div className="min-w-0">
          <div className="text-[15px] font-black text-[#0a4fd6] leading-tight font-heading truncate">
            InstaToken Partner
          </div>
          <div className="text-xs font-semibold text-slate-600 leading-tight mt-0.5 truncate">
            Hospital &amp; Clinic Login
          </div>
        </div>
      </div>
      <ArrowRight className="w-5 h-5 text-[#0a58e6] shrink-0 stroke-[2.2]" />
    </button>
  );

  // Shared Signup Optional Photo + Name + Email fields
  const renderSignupExtraFields = () => (
    <>
      <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-[#f8faff] border border-blue-200/80 text-left">
        <div className="relative w-12 h-12 rounded-full bg-blue-100 border-2 border-white shadow-sm overflow-hidden flex items-center justify-center shrink-0">
          {avatarUrl ? (
            <img src={avatarUrl} alt="Profile preview" className="w-full h-full object-cover" />
          ) : (
            <User className="w-5 h-5 text-blue-500" />
          )}
          {uploadingAvatar && (
            <div className="absolute inset-0 bg-slate-900/50 flex items-center justify-center">
              <Loader2 className="w-4 h-4 text-white animate-spin" />
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-black text-[#0f172a]">Profile Photo (Optional)</p>
          <div className="flex items-center gap-2 mt-1">
            <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold cursor-pointer transition-colors">
              <Camera size={11} />
              <span>{uploadingAvatar ? 'Uploading...' : (avatarUrl ? 'Change' : 'Upload Photo')}</span>
              <input
                type="file"
                accept="image/*"
                disabled={uploadingAvatar}
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setError('');
                  setUploadingAvatar(true);
                  try {
                    const url = await uploadProfilePhotoToS3(file);
                    setAvatarUrl(url);
                  } catch (err: any) {
                    setError(err?.message || 'Failed to upload profile photo.');
                  } finally {
                    setUploadingAvatar(false);
                    e.target.value = '';
                  }
                }}
              />
            </label>
            {avatarUrl && !uploadingAvatar && (
              <button
                type="button"
                onClick={() => setAvatarUrl('')}
                className="inline-flex items-center gap-0.5 text-[10px] font-bold text-red-600 hover:text-red-700 cursor-pointer bg-transparent border-none p-1"
              >
                <X size={11} /> Remove
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-1 text-left">
        <label className="block text-xs font-bold text-slate-700">Full Name *</label>
        <div className="relative flex items-center bg-[#f8faff] border border-slate-200/90 rounded-2xl px-3.5 py-2.5 focus-within:border-blue-600 focus-within:ring-4 focus-within:ring-blue-100 focus-within:bg-white transition-all shadow-2xs">
          <User className="w-4 h-4 text-blue-600 shrink-0" />
          <div className="h-5 w-[1.5px] bg-slate-200 mx-3 shrink-0" />
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter your full name"
            required
            className="w-full bg-transparent text-sm font-bold text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none"
          />
        </div>
      </div>
    </>
  );

  // Desktop Form Content (lg+)
  const renderDesktopFormContent = () => (
    <div>
      {step === 'form' && (
        <div className="bg-[#eef3fc] p-1.5 rounded-full flex gap-1 mb-5 shadow-inner">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`flex-1 py-2.5 px-3 rounded-full text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition-all cursor-pointer ${mode === 'login'
              ? 'bg-gradient-to-r from-[#1762ea] via-[#1457d5] to-[#104ecf] text-white shadow-md shadow-blue-600/30'
              : 'text-[#1e3a8a] hover:text-[#0f172a] bg-transparent'
              }`}
          >
            <User className={`w-4 h-4 ${mode === 'login' ? 'fill-white text-white' : 'text-[#1e3a8a]'}`} />
            <span>Sign In</span>
          </button>
          <button
            type="button"
            onClick={() => switchMode('signup')}
            className={`flex-1 py-2.5 px-3 rounded-full text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition-all cursor-pointer ${mode === 'signup'
              ? 'bg-gradient-to-r from-[#1762ea] via-[#1457d5] to-[#104ecf] text-white shadow-md shadow-blue-600/30'
              : 'text-[#1e3a8a] hover:text-[#0f172a] bg-transparent'
              }`}
          >
            <UserPlus className={`w-4 h-4 ${mode === 'signup' ? 'text-white' : 'text-[#1e3a8a]'}`} />
            <span>Register Patient</span>
          </button>
        </div>
      )}

      <div className="text-center mb-4">
        <h2 className="text-2xl sm:text-[27px] font-black text-[#0f172a] tracking-tight leading-tight font-heading">
          {step === 'otp'
            ? 'Verify 6-Digit OTP'
            : step === 'google_details'
              ? <>Complete <span className="text-[#0c56db]">Patient Profile</span></>
              : <>Login to <span className="text-[#0c56db]">InstaToken</span></>}
        </h2>
        <p className="text-slate-500 text-xs sm:text-[13px] font-medium leading-relaxed max-w-xs mx-auto mt-1">
          {step === 'otp'
            ? `Enter the 6-digit OTP code sent to +91 ${normalizePhoneInput(phone)}.`
            : step === 'google_details'
              ? 'New Google account detected. Enter your basic details to continue.'
              : 'Book Your Hospital Token in Seconds'}
        </p>
      </div>

      {renderErrorAlert()}

      {step === 'form' && (
        <form onSubmit={handleSendOtp} className="space-y-3.5">
          {mode === 'signup' && renderSignupExtraFields()}

          <div className="space-y-1 text-left">
            <label className="block text-xs sm:text-[13px] font-black text-[#0f172a] font-heading tracking-tight">
              Mobile Number *
            </label>
            <div className="relative flex items-center bg-[#f8faff] border border-blue-200/90 rounded-2xl px-3.5 py-3 hover:border-blue-400 focus-within:border-blue-600 focus-within:ring-4 focus-within:ring-blue-100 focus-within:bg-white transition-all shadow-xs">
              <IndiaFlagIcon />
              <ChevronDown className="w-3.5 h-3.5 text-slate-600 ml-1 shrink-0" />
              <div className="h-5 w-[1.5px] bg-slate-200 mx-2.5 shrink-0" />
              <span className="text-sm font-black text-slate-800 mr-2 select-none">+91</span>
              <input
                type="tel"
                inputMode="numeric"
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="Enter your mobile number"
                maxLength={10}
                required
                className="w-full bg-transparent text-sm font-bold text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none tracking-wide"
              />
              <Smartphone className="w-4 h-4 text-slate-400 shrink-0 ml-2" />
            </div>
          </div>

          {mode === 'signup' && (
            <div className="space-y-1 text-left">
              <label className="block text-xs font-bold text-slate-700">Email Address (Optional)</label>
              <div className="relative flex items-center bg-[#f8faff] border border-blue-200/90 rounded-2xl px-3.5 py-2.5 focus-within:border-blue-600 focus-within:ring-4 focus-within:ring-blue-100 focus-within:bg-white transition-all shadow-xs">
                <Mail className="w-4 h-4 text-blue-600 shrink-0" />
                <div className="h-5 w-[1.5px] bg-slate-200 mx-3 shrink-0" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full bg-transparent text-sm font-bold text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-[#0c66f4] via-[#0953db] to-[#0643b8] text-white font-black text-sm sm:text-base relative flex items-center justify-center shadow-lg shadow-blue-600/30 hover:from-[#1556d0] hover:to-[#0d44be] active:scale-[0.99] transition-all cursor-pointer disabled:opacity-70 font-heading tracking-wide"
          >
            {loading ? (
              <RefreshCw className="w-4 h-4 animate-spin text-white" />
            ) : (
              <>
                <span>{mode === 'login' ? 'Send OTP' : 'Send OTP & Register'}</span>
                <ArrowRight className="w-4 h-4 stroke-[2.5] absolute right-5" />
              </>
            )}
          </button>
        </form>
      )}

      {step === 'otp' && renderOtpVerificationForm()}
      {step === 'google_details' && renderGoogleDetailsForm()}

      {step === 'otp_details' && (
        <form onSubmit={handleCompleteOtpRegistration} className="space-y-4">
          <div className="bg-blue-50/70 border border-blue-100 rounded-xl px-3.5 py-2.5 text-xs text-[#0c56db] font-medium">
            OTP verified for +91 {normalizePhoneInput(phone)}. Enter your name to complete registration.
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
              Full Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your full name"
              required
              autoFocus
              className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-[#0c56db] focus:ring-2 focus:ring-blue-100 outline-none text-sm font-medium text-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
              Email (Optional)
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-[#0c56db] focus:ring-2 focus:ring-blue-100 outline-none text-sm font-medium text-slate-800"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-[#0c56db] hover:bg-[#0946b3] text-white font-bold text-sm shadow-md shadow-blue-500/20 transition-all disabled:opacity-60"
          >
            {loading ? 'Creating Account...' : 'Complete Registration'}
          </button>
        </form>
      )}

      {step !== 'google_details' && step !== 'otp_details' && (
        <>
          <div className="relative flex py-3 items-center">
            <div className="flex-grow border-t border-slate-200" />
            <span className="flex-shrink mx-3 text-slate-400 text-xs font-black uppercase tracking-widest font-heading">OR</span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={handleGoogleClick}
              disabled={loading || googleLoading}
              className="w-full py-3 px-4 rounded-2xl border border-slate-200/90 bg-white hover:bg-slate-50/90 hover:border-slate-300 text-slate-800 font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 shadow-xs transition-all cursor-pointer active:scale-[0.99] disabled:opacity-60"
            >
              <GoogleIcon />
              <span>Continue with Google</span>
            </button>

            {renderPartnerLoginCard()}
          </div>
        </>
      )}

      <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-slate-400 font-medium">
        <a href="/terms" target="_blank" rel="noopener noreferrer" className="hover:text-blue-600 transition-colors">Terms &amp; Conditions</a>
        <span>•</span>
        <a href="/privacy" target="_blank" rel="noopener noreferrer" className="hover:text-blue-600 transition-colors">Privacy Policy</a>
        <span>•</span>
        <a href="/refund-policy" target="_blank" rel="noopener noreferrer" className="hover:text-blue-600 transition-colors">Refund Policy</a>
        <span>•</span>
        <a href="/contact" target="_blank" rel="noopener noreferrer" className="hover:text-blue-600 transition-colors">Contact Us</a>
      </div>
    </div>
  );

  // Shared 6-digit OTP verification step form
  const renderOtpVerificationForm = () => (
    <form onSubmit={handleVerifyOtp} className="space-y-4">
      <div>
        <div className="flex justify-between items-center mb-2">
          <label className="text-xs font-black text-[#0f172a] font-heading tracking-tight">
            Enter 6-Digit OTP Code
          </label>
          <button
            type="button"
            onClick={() => setStep('form')}
            className="text-xs text-blue-600 font-bold hover:underline cursor-pointer flex items-center gap-1 border-none bg-transparent"
          >
            <ArrowLeft size={12} />
            <span>Change Number</span>
          </button>
        </div>

        <div className="flex gap-2 justify-between">
          {otpDigits.map((digit, idx) => (
            <input
              key={idx}
              id={`otp-digit-${idx}`}
              type="text"
              inputMode="numeric"
              maxLength={1}
              value={digit}
              onChange={(e) => handleDigitChange(idx, e.target.value)}
              onKeyDown={(e) => handleKeyDown(idx, e)}
              onPaste={idx === 0 ? handlePaste : undefined}
              className="w-11 h-12 sm:w-12 sm:h-13 text-center text-lg sm:text-xl font-black text-slate-800 bg-[#f8faff] border border-blue-200/90 rounded-2xl focus:border-blue-600 focus:bg-white focus:ring-4 focus:ring-blue-100 outline-none transition-all shadow-xs"
            />
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-500">
        {canResend ? (
          <button
            type="button"
            onClick={() => handleSendOtp()}
            disabled={loading}
            className="text-blue-600 font-bold hover:underline cursor-pointer border-none bg-transparent flex items-center gap-1"
          >
            <RefreshCw size={13} />
            <span>Resend OTP Code</span>
          </button>
        ) : (
          <span className="text-slate-400 font-medium">
            Resend OTP in <strong className="text-slate-700 font-mono font-bold">{timer}s</strong>
          </span>
        )}
        <span className="text-[11px] text-slate-400 font-bold">Valid for 10 mins</span>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-[#0c66f4] via-[#0953db] to-[#0643b8] text-white font-black text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg shadow-blue-600/30 hover:from-[#1556d0] hover:to-[#0d44be] active:scale-[0.99] transition-all cursor-pointer disabled:opacity-70 font-heading tracking-wide"
      >
        {loading ? (
          <RefreshCw className="w-4 h-4 animate-spin text-white" />
        ) : (
          <span>{mode === 'login' ? 'Verify OTP & Sign In' : 'Verify OTP & Register'}</span>
        )}
      </button>
    </form>
  );

  // Shared Basic Details Registration Step for New Google Accounts
  const renderGoogleDetailsForm = () => (
    <form onSubmit={handleCompleteGoogleRegistration} className="space-y-3 text-left">
      {pendingGoogleProfile && (
        <div className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-[#f0f6ff] border border-blue-200">
          <div className="flex items-center gap-2.5 min-w-0">
            {pendingGoogleProfile.picture ? (
              <img
                src={pendingGoogleProfile.picture}
                alt={pendingGoogleProfile.name || 'Google'}
                className="w-9 h-9 rounded-full object-cover border border-white shadow-xs shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-white flex items-center justify-center shrink-0 border border-blue-100">
                <GoogleIcon />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-wider text-blue-700">Google Verified Account</p>
              <p className="text-xs font-bold text-slate-800 truncate">{pendingGoogleProfile.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setStep('form');
              setError('');
              handleGoogleClick();
            }}
            className="text-[10.5px] font-bold text-blue-600 hover:underline shrink-0 cursor-pointer border-none bg-transparent"
          >
            Switch
          </button>
        </div>
      )}

      <div className="space-y-1">
        <label className="block text-xs font-bold text-slate-700">Full Patient Name *</label>
        <div className="relative flex items-center bg-[#f8faff] border border-slate-200/90 rounded-2xl px-3.5 py-2.5 focus-within:border-[#0c56db] focus-within:bg-white transition-all shadow-2xs">
          <User className="w-4 h-4 text-blue-600 shrink-0" />
          <div className="h-5 w-[1px] bg-slate-200 mx-2.5 shrink-0" />
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter full patient name"
            required
            className="w-full bg-transparent text-sm font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none"
          />
        </div>
      </div>

      <div className="space-y-1">
        <label className="block text-xs font-bold text-slate-700">Mobile Number *</label>
        <div className="relative flex items-center bg-[#f8faff] border border-slate-200/90 rounded-2xl px-3.5 py-2.5 focus-within:border-[#0c56db] focus-within:bg-white transition-all shadow-2xs">
          <IndiaFlagIcon />
          <span className="text-xs font-black text-slate-800 mx-2 select-none">+91</span>
          <input
            type="tel"
            inputMode="numeric"
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
            placeholder="10-digit mobile number"
            maxLength={10}
            required
            className="w-full bg-transparent text-sm font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none"
          />
          <Smartphone className="w-4 h-4 text-slate-400 shrink-0 ml-1" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <label className="block text-xs font-bold text-slate-700">Age (Optional)</label>
          <input
            type="number"
            min={0}
            max={120}
            value={googleAge}
            onChange={(e) => setGoogleAge(e.target.value)}
            placeholder="e.g. 28"
            className="w-full px-3.5 py-2.5 bg-[#f8faff] border border-slate-200/90 rounded-2xl text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#0c56db] focus:bg-white"
          />
        </div>
        <div className="space-y-1">
          <label className="block text-xs font-bold text-slate-700">Gender</label>
          <select
            value={googleGender}
            onChange={(e) => setGoogleGender(e.target.value as 'Male' | 'Female' | 'Other')}
            className="w-full px-3 py-2.5 bg-[#f8faff] border border-slate-200/90 rounded-2xl text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#0c56db] focus:bg-white cursor-pointer"
          >
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="Other">Other</option>
          </select>
        </div>
      </div>

      <div className="space-y-1">
        <label className="block text-xs font-bold text-slate-700">City / Area (Optional)</label>
        <input
          type="text"
          value={googleCity}
          onChange={(e) => setGoogleCity(e.target.value)}
          placeholder="e.g. Karimnagar, Telangana"
          className="w-full px-3.5 py-2.5 bg-[#f8faff] border border-slate-200/90 rounded-2xl text-sm font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-[#0c56db] focus:bg-white"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-[#0d67f5] via-[#0952d8] to-[#0540b0] text-white font-black text-sm relative flex items-center justify-center shadow-lg shadow-blue-600/25 hover:from-[#0b5ce0] hover:to-[#04369a] active:scale-[0.99] transition-all cursor-pointer disabled:opacity-70 font-heading"
      >
        {loading ? (
          <RefreshCw className="w-4 h-4 animate-spin text-white" />
        ) : (
          <>
            <span>Complete Registration &amp; Continue</span>
            <ArrowRight className="w-4 h-4 stroke-[2.5] absolute right-5" />
          </>
        )}
      </button>

      <div className="flex items-center justify-between pt-1 text-[11.5px]">
        <button
          type="button"
          onClick={() => {
            setStep('form');
            setPendingGoogleProfile(null);
            setError('');
          }}
          className="text-slate-500 font-bold hover:text-blue-600 flex items-center gap-1 border-none bg-transparent cursor-pointer"
        >
          <ArrowLeft size={12} /> Back to Login
        </button>
        <button
          type="button"
          onClick={() => {
            setStep('form');
            setError('');
            handleGoogleClick();
          }}
          className="text-[#0c56db] font-bold hover:underline border-none bg-transparent cursor-pointer"
        >
          Choose different Gmail
        </button>
      </div>
    </form>
  );

  return (
    <div className="min-h-screen bg-white flex flex-col justify-between relative overflow-x-hidden selection:bg-blue-100">

      {/* =========================================================================
          MOBILE & TABLET VIEW (< lg) - Exact Design Matching Reference Image
          ========================================================================= */}
      <div className="w-full min-h-[100dvh] flex flex-col justify-between bg-white lg:hidden">

        {/* TOP ROYAL BLUE HERO + FLOATING SPECIALTY CAROUSEL */}
        <div className="relative bg-gradient-to-b from-[#0b66f5] via-[#074cd1] to-[#003aa6] pt-5 pb-12 px-4 overflow-hidden shrink-0">
          {/* Subtle decorative + grid top-left */}
          <div className="absolute top-4 left-4 grid grid-cols-4 gap-1.5 opacity-25 pointer-events-none select-none text-white text-[11px] font-bold leading-none">
            {Array.from({ length: 12 }).map((_, i) => (
              <span key={i}>+</span>
            ))}
          </div>

          {/* Subtle outlined medical cross top-right */}
          <svg className="absolute top-3 right-3 w-20 h-20 opacity-15 pointer-events-none" viewBox="0 0 80 80" fill="none">
            <path d="M28 8H52V28H72V52H52V72H28V52H8V28H28V8Z" stroke="#FFFFFF" strokeWidth="2.5" rx="6" />
          </svg>

          {/* Centered Logo Emblem + Wordmark */}
          <div className="relative z-10 flex flex-col items-center text-center mb-4">
            <img
              src="/instatoken-logo.png"
              alt="InstaToken"
              className="w-16 h-16 object-contain drop-shadow-sm mb-1"
            />
            <h1 className="text-[30px] font-black text-white tracking-tight leading-none font-heading">
              InstaToken
            </h1>
          </div>

          {/* Floating White Specialty Card with Left/Right Arrows */}
          <div className="relative z-10 max-w-md mx-auto">
            <button
              type="button"
              aria-label="Previous specialties"
              onClick={() => scrollCarousel('left')}
              className="absolute -left-2.5 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-white shadow-md border border-slate-100 flex items-center justify-center text-[#0b1846] hover:bg-blue-50 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
            </button>

            <div className="bg-white rounded-[20px] shadow-xl px-3.5 py-3">
              <div
                ref={carouselRef}
                onScroll={handleCarouselScroll}
                onTouchStart={() => pauseCarouselBriefly(4000)}
                onTouchEnd={() => pauseCarouselBriefly(1800)}
                onMouseEnter={() => pauseCarouselBriefly(4000)}
                onMouseLeave={() => pauseCarouselBriefly(400)}
                className="flex items-start gap-2.5 overflow-x-auto no-scrollbar touch-pan-x"
                style={{ scrollbarWidth: 'none' }}
              >
                {[...specializations, ...specializations].map((spec, idx) => (
                  <div
                    key={`${spec.name}-${idx}`}
                    className="flex-shrink-0 flex flex-col items-center w-[62px] text-center"
                  >
                    <div className="w-[58px] h-[58px] rounded-2xl overflow-hidden bg-slate-100 border border-slate-100 shadow-2xs">
                      <img
                        src={spec.image}
                        alt={spec.name}
                        loading="eager"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          const target = e.target as HTMLImageElement;
                          if (!target.src.endsWith(spec.fallback)) {
                            target.src = spec.fallback;
                          }
                        }}
                      />
                    </div>
                    <span className="text-[10.5px] font-semibold text-slate-800 tracking-tight mt-1.5 leading-tight truncate w-full">
                      {spec.name}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              aria-label="Next specialties"
              onClick={() => scrollCarousel('right')}
              className="absolute -right-2.5 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-white shadow-md border border-slate-100 flex items-center justify-center text-[#0b1846] hover:bg-blue-50 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4 stroke-[2.5]" />
            </button>
          </div>

          {/* White Pagination Dots */}
          <div className="relative z-10 flex items-center justify-center gap-1.5 mt-3">
            {[0, 1, 2, 3].map((dotIdx) => (
              <button
                key={dotIdx}
                type="button"
                aria-label={`Slide ${dotIdx + 1}`}
                onClick={() => jumpToCarouselDot(dotIdx)}
                className={`h-1.5 rounded-full transition-all duration-200 border-none cursor-pointer p-0 ${activeSlide === dotIdx ? 'w-5 bg-white' : 'w-1.5 bg-white/55'
                  }`}
              />
            ))}
          </div>

          {/* Smooth White Concave Curve Transition */}
          <svg
            className="absolute bottom-0 left-0 w-full h-7 text-white pointer-events-none"
            viewBox="0 0 1440 70"
            preserveAspectRatio="none"
          >
            <path
              d="M0,45 C360,0 1080,0 1440,45 L1440,70 L0,70 Z"
              fill="currentColor"
            />
          </svg>
        </div>

        {/* MAIN WHITE LOGIN BODY */}
        <div className="flex-1 bg-white px-5 pt-2 pb-4 max-w-md w-full mx-auto flex flex-col justify-between">
          <div>
            {/* Main Title & Subtitle */}
            <div className="text-center mb-4">
              <h2 className="text-[26px] font-black tracking-tight leading-tight font-heading text-[#0b1846]">
                {step === 'otp' ? (
                  <>Verify <span className="text-[#0c56db]">6-Digit OTP</span></>
                ) : step === 'google_details' ? (
                  <>Complete <span className="text-[#0c56db]">Profile</span></>
                ) : mode === 'signup' ? (
                  <>Register on <span className="text-[#0c56db]">InstaToken</span></>
                ) : (
                  <>Login to <span className="text-[#0c56db]">InstaToken</span></>
                )}
              </h2>
              <p className="text-[13px] font-medium text-slate-500 mt-1">
                {step === 'otp'
                  ? `Enter the 6-digit OTP code sent to +91 ${normalizePhoneInput(phone)}`
                  : step === 'google_details'
                    ? 'New Google account — enter basic patient details'
                    : 'Book Your Hospital Token in Seconds'}
              </p>
            </div>

            {renderErrorAlert()}

            {/* Step 1: Mobile Input & Primary CTA / Step 2: OTP / Step 3: Google Basic Details */}
            {step === 'form' ? (
              <form onSubmit={handleSendOtp} className="space-y-3">
                {mode === 'signup' && renderSignupExtraFields()}

                {/* Mobile Number Input Box matching mockup */}
                <div className="relative flex items-center bg-[#f8faff] border border-slate-200/90 rounded-2xl px-3.5 py-3 shadow-2xs focus-within:border-[#0c56db] focus-within:ring-4 focus-within:ring-blue-100 focus-within:bg-white transition-all">
                  <IndiaFlagIcon />
                  <ChevronDown className="w-3.5 h-3.5 text-slate-600 ml-1 shrink-0" />
                  <div className="h-5 w-[1px] bg-slate-200 mx-2.5 shrink-0" />
                  <span className="text-[15px] font-bold text-slate-800 mr-2.5 select-none">+91</span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="Enter your mobile number"
                    maxLength={10}
                    required
                    className="w-full bg-transparent text-[14.5px] font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none"
                  />
                  <Smartphone className="w-4 h-4 text-slate-400 shrink-0 ml-2" />
                </div>

                {mode === 'signup' && (
                  <div className="space-y-1 text-left">
                    <label className="block text-xs font-bold text-slate-700">Email Address (Optional)</label>
                    <div className="relative flex items-center bg-[#f8faff] border border-slate-200/90 rounded-2xl px-3.5 py-2.5 focus-within:border-[#0c56db] focus-within:bg-white transition-all shadow-2xs">
                      <Mail className="w-4 h-4 text-blue-600 shrink-0" />
                      <div className="h-5 w-[1px] bg-slate-200 mx-2.5 shrink-0" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="w-full bg-transparent text-sm font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {/* Send OTP Gradient Button */}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-[#0d67f5] via-[#0952d8] to-[#0540b0] text-white font-black text-[15px] relative flex items-center justify-center shadow-lg shadow-blue-600/25 hover:from-[#0b5ce0] hover:to-[#04369a] active:scale-[0.99] transition-all cursor-pointer disabled:opacity-70 font-heading"
                >
                  {loading ? (
                    <RefreshCw className="w-4 h-4 animate-spin text-white" />
                  ) : (
                    <>
                      <span>{mode === 'login' ? 'Send OTP' : 'Send OTP & Register'}</span>
                      <ArrowRight className="w-4 h-4 stroke-[2.5] absolute right-5" />
                    </>
                  )}
                </button>

                {/* Subtle Login/Register Switch */}
                <div className="text-center pt-0.5">
                  {mode === 'login' ? (
                    <p className="text-[11.5px] text-slate-500 font-medium">
                      New to InstaToken?{' '}
                      <button
                        type="button"
                        onClick={() => switchMode('signup')}
                        className="text-[#0c56db] font-bold hover:underline cursor-pointer border-none bg-transparent"
                      >
                        Register Patient
                      </button>
                    </p>
                  ) : (
                    <p className="text-[11.5px] text-slate-500 font-medium">
                      Already have an account?{' '}
                      <button
                        type="button"
                        onClick={() => switchMode('login')}
                        className="text-[#0c56db] font-bold hover:underline cursor-pointer border-none bg-transparent"
                      >
                        Sign In
                      </button>
                    </p>
                  )}
                </div>
              </form>
            ) : step === 'otp' ? (
              renderOtpVerificationForm()
            ) : (
              renderGoogleDetailsForm()
            )}

            {step !== 'google_details' && (
              <>
                {/* OR Divider */}
                <div className="relative flex py-3 items-center">
                  <div className="flex-grow border-t border-slate-200" />
                  <span className="flex-shrink mx-3 text-slate-500 text-xs font-bold uppercase tracking-wider">OR</span>
                  <div className="flex-grow border-t border-slate-200" />
                </div>

                {/* Continue with Google + InstaToken Partner Login */}
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={handleGoogleClick}
                    disabled={loading || googleLoading}
                    className="w-full py-3 px-4 rounded-2xl border border-slate-200/90 bg-white hover:bg-slate-50 text-[#0b1846] font-bold text-[14px] flex items-center justify-center gap-2.5 shadow-xs transition-all cursor-pointer active:scale-[0.99] disabled:opacity-60"
                  >
                    <GoogleIcon />
                    <span>Continue with Google</span>
                  </button>

                  {renderPartnerLoginCard()}
                </div>
              </>
            )}

            {/* 4-Column Trust Strip Card */}
            <div className="mt-4 bg-white border border-slate-100 rounded-2xl shadow-sm grid grid-cols-4 divide-x divide-slate-100 py-3 px-1">
              <div className="flex flex-col items-center text-center px-1">
                <div className="w-7 h-7 rounded-full bg-blue-50 flex items-center justify-center text-[#0c56db] mb-1.5">
                  <ShieldCheck className="w-4 h-4 fill-[#0c56db] text-white" />
                </div>
                <span className="text-[10px] font-bold text-[#0b1846] leading-tight">Secure<br />Login</span>
              </div>
              <div className="flex flex-col items-center text-center px-1">
                <div className="w-7 h-7 rounded-full bg-blue-50 flex items-center justify-center text-[#0c56db] mb-1.5">
                  <Zap className="w-4 h-4 fill-[#0c56db] text-[#0c56db]" />
                </div>
                <span className="text-[10px] font-bold text-[#0b1846] leading-tight">Fast<br />Access</span>
              </div>
              <div className="flex flex-col items-center text-center px-1">
                <div className="w-7 h-7 rounded-full bg-blue-50 flex items-center justify-center text-[#0c56db] mb-1.5">
                  <Users className="w-4 h-4 fill-[#0c56db] text-[#0c56db]" />
                </div>
                <span className="text-[10px] font-bold text-[#0b1846] leading-tight">Trusted by<br />Thousands</span>
              </div>
              <div className="flex flex-col items-center text-center px-1">
                <div className="w-7 h-7 rounded-full bg-blue-50 flex items-center justify-center text-[#0c56db] mb-1.5">
                  <Lock className="w-4 h-4 fill-[#0c56db] text-white" />
                </div>
                <span className="text-[10px] font-bold text-[#0b1846] leading-tight">HIPAA-Grade<br />Data Security</span>
              </div>
            </div>
          </div>

          {/* Subtle Legal Links Strip */}
          <div className="mt-3 pt-1 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-[10px] text-slate-400 font-medium">
            <a href="/terms" target="_blank" rel="noopener noreferrer" className="hover:text-blue-600 transition-colors">Terms</a>
            <span>•</span>
            <a href="/privacy" target="_blank" rel="noopener noreferrer" className="hover:text-blue-600 transition-colors">Privacy</a>
            <span>•</span>
            <a href="/refund-policy" target="_blank" rel="noopener noreferrer" className="hover:text-blue-600 transition-colors">Refund Policy</a>
            <span>•</span>
            <a href="/contact" target="_blank" rel="noopener noreferrer" className="hover:text-blue-600 transition-colors">Contact</a>
          </div>
        </div>

        {/* BOTTOM ROYAL BLUE WAVY FOOTER ACCENT */}
        <div className="w-full overflow-hidden leading-none shrink-0 pointer-events-none">
          <svg viewBox="0 0 1440 80" preserveAspectRatio="none" className="w-full h-9 sm:h-11">
            <defs>
              <linearGradient id="loginBottomWaveGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#0a5ef0" />
                <stop offset="50%" stopColor="#0647c6" />
                <stop offset="100%" stopColor="#0a5ef0" />
              </linearGradient>
            </defs>
            <path d="M0,38 C320,82 720,-8 1120,38 C1280,56 1380,45 1440,32 L1440,80 L0,80 Z" fill="#93c5fd" opacity="0.45" />
            <path d="M0,52 C360,10 860,78 1440,22 L1440,80 L0,80 Z" fill="url(#loginBottomWaveGrad)" />
          </svg>
        </div>
      </div>


      {/* =========================================================================
          DESKTOP VIEW (lg+) - Split Card Layout with Partner Login Button
          ========================================================================= */}
      <div className="hidden lg:flex w-full flex-1 items-center justify-center p-8 bg-gradient-to-b from-[#eaf2fc] via-[#f4f8fd] to-[#f8fbff]">
        <div className="w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-slate-100/90 overflow-hidden grid grid-cols-12 min-h-[660px]">

          {/* Left Graphic Panel */}
          <div className="col-span-5 bg-gradient-to-b from-[#eaf2fc] to-slate-50 flex flex-col justify-between overflow-hidden border-r border-slate-100 pb-8">
            <div className="relative overflow-hidden bg-gradient-to-r from-[#0047b3] via-[#005cdb] to-[#0047b3]">
              <img
                src="/mobile_login_hero.png"
                alt="InstaToken - Smart Queue. Better Care"
                className="w-full h-auto block select-none"
              />
            </div>

            {/* Overlapping Carousel of Specialties */}
            <div className="-mt-6 relative z-10 px-4 pointer-events-none">
              <div className="w-full overflow-hidden bg-white/95 backdrop-blur-md rounded-2xl p-3 border border-blue-100 shadow-lg">
                <div className="relative w-full overflow-hidden py-1">
                  <style>{`
                    @keyframes marquee-desktop {
                      0% { transform: translateX(0); }
                      100% { transform: translateX(-616px); }
                    }
                    .animate-marquee-desktop {
                      display: flex;
                      gap: 16px;
                      animation: marquee-desktop 25s linear infinite;
                    }
                    .animate-marquee-desktop:hover {
                      animation-play-state: paused;
                    }
                  `}</style>
                  <div className="animate-marquee-desktop">
                    {[...specializations, ...specializations].map((spec, index) => (
                      <div
                        key={index}
                        className="flex-shrink-0 flex flex-col items-center w-[72px] text-center"
                      >
                        <div className="w-[72px] h-[72px] rounded-2xl overflow-hidden shadow-xs border border-slate-100 hover:scale-105 transition-all duration-300 bg-slate-100 flex items-center justify-center">
                          <img
                            src={spec.image}
                            alt={spec.name}
                            loading="eager"
                            fetchPriority="high"
                            decoding="async"
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              const target = e.target as HTMLImageElement;
                              if (!target.src.endsWith(spec.fallback)) {
                                target.src = spec.fallback;
                              }
                            }}
                          />
                        </div>
                        <span className="text-[10px] font-black text-slate-700 tracking-tight mt-1.5 block truncate w-full">{spec.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Feature Badges */}
            <div className="px-6 space-y-3 mt-4">
              <h3 className="text-[11px] font-black text-[#0f172a] uppercase tracking-wider font-heading">Features included:</h3>
              <div className="space-y-2.5 text-xs font-bold text-slate-700">
                <div className="flex items-center gap-2.5">
                  <div className="w-5 h-5 rounded-full bg-[#dcfce7] flex items-center justify-center text-[#16a34a] shrink-0">
                    <Zap className="w-3 h-3 fill-[#16a34a]" />
                  </div>
                  <span>Instant Mobile Number OTP Access</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="w-5 h-5 rounded-full bg-[#dcfce7] flex items-center justify-center text-[#16a34a] shrink-0">
                    <ShieldCheck className="w-3 h-3 fill-[#16a34a] text-white" />
                  </div>
                  <span>100% Secure &amp; SMS-Verified Patient Records</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="w-5 h-5 rounded-full bg-[#dcfce7] flex items-center justify-center text-[#16a34a] shrink-0">
                    <Headphones className="w-3 h-3 text-[#16a34a]" />
                  </div>
                  <span>Real-Time Live OPD Queue Tracking &amp; 24×7 Support</span>
                </div>
              </div>
            </div>

            <div className="px-6 flex justify-between items-center text-[9px] text-slate-400 font-mono tracking-wider">
              <span>SECURE OTP AUTH</span>
              <span>SMART QUEUE SYSTEM</span>
            </div>
          </div>

          {/* Right Side Form (Col-span-7) */}
          <div className="col-span-7 p-8 md:p-10 flex flex-col justify-center bg-white overflow-y-auto">
            {renderDesktopFormContent()}
          </div>
        </div>
      </div>
    </div>
  );
};
