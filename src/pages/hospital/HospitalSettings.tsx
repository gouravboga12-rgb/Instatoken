import React, { useState, useRef, useEffect } from 'react';
import { useHospital } from '../../context/HospitalContext';
import { geocodeLocation, reverseGeocodeAddressDetails } from '../../utils/googleMaps';
import { broadcastGlobalSync } from '../../utils/syncBus';
import { HOSPITAL_CATEGORIES, type HospitalCategoryOption } from '../../utils/hospitalCategories';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import {
  Building2, Save, Check, MapPin, Layers, Compass,
  ExternalLink, Sparkles, Loader2, Upload, ImageIcon, Phone,
  AlertCircle, Video, Trash2, Film, Star, Banknote, CheckCircle2, Clock
} from 'lucide-react';

const COMMON_FACILITIES = [
  '24x7 Emergency & Trauma',
  'Intensive Care Unit (ICU)',
  '24x7 In-House Pharmacy',
  'Advanced Diagnostics & Lab',
  'Ambulance Service',
  'Wheelchair Accessible',
  'Cafeteria / Canteen',
  'Blood Bank',
  'Operation Theatres',
  'Cashless TPA Insurance Desk',
  'NICU / Paediatric ICU',
  'Physiotherapy & Rehabilitation',
];

const DAYS_OF_WEEK = [
  { key: 'Mon', label: 'Monday' },
  { key: 'Tue', label: 'Tuesday' },
  { key: 'Wed', label: 'Wednesday' },
  { key: 'Thu', label: 'Thursday' },
  { key: 'Fri', label: 'Friday' },
  { key: 'Sat', label: 'Saturday' },
  { key: 'Sun', label: 'Sunday' },
];

const DEFAULT_TIMINGS = [
  { day: 'Mon', open: '09:00', close: '18:00' },
  { day: 'Tue', open: '09:00', close: '18:00' },
  { day: 'Wed', open: '09:00', close: '18:00' },
  { day: 'Thu', open: '09:00', close: '18:00' },
  { day: 'Fri', open: '09:00', close: '18:00' },
  { day: 'Sat', open: '09:00', close: '14:00' },
  { day: 'Sun', open: '10:00', close: '13:00' },
];

const normalizeTimings = (raw: any): { day: string; open: string; close: string }[] => {
  const dayKeys = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_TIMINGS;
  return dayKeys.map(d => {
    const existing = raw.find((item: any) => item && (item.day === d || item.day?.startsWith(d)));
    if (existing) {
      return {
        day: d,
        open: existing.open || '',
        close: existing.close || ''
      };
    }
    const def = DEFAULT_TIMINGS.find(dt => dt.day === d);
    return def || { day: d, open: '', close: '' };
  });
};

export const HospitalSettings: React.FC = () => {
  const { hospitalProfile, updateHospitalProfile, authToken } = useHospital();
  const confirm = useConfirm();
  const [activeTab, setActiveTab] = useState<'basic' | 'contact' | 'location' | 'about' | 'payouts'>('basic');
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [geocodeNotice, setGeocodeNotice] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const [uploadingGallery, setUploadingGallery] = useState(false);

  const isApollo = hospitalProfile?.id === 'hosp-apollo';

  // ─── Payout / Payment Settings State ────────────────────────────────────────
  const [paymentMode, setPaymentMode] = useState<'token_only' | 'full_online'>('token_only');
  const [tokenMode, setTokenMode] = useState<'method1' | 'method2'>((hospitalProfile?.token_mode || hospitalProfile?.tokenMode) === 'method2' ? 'method2' : 'method1');
  const [bankForm, setBankForm] = useState({ bank_account_holder: '', bank_account_number: '', bank_account_confirm: '', bank_name: '', bank_ifsc: '', upi_id: '', upi_phone: '' });
  const [payoutSaving, setPayoutSaving] = useState(false);
  const [payoutSuccess, setPayoutSuccess] = useState('');
  const [payoutError, setPayoutError] = useState('');

  // Dynamic Hospital Categories loaded from backend
  const [categoryOptions, setCategoryOptions] = useState<HospitalCategoryOption[]>(HOSPITAL_CATEGORIES);
  useEffect(() => {
    fetch('/api/hospital-categories')
      .then(r => r.json())
      .then(data => {
        if (data?.success && Array.isArray(data.categories) && data.categories.length > 0) {
          setCategoryOptions(data.categories);
        }
      })
      .catch(() => {});
  }, []);

  // Load payout settings on mount
  useEffect(() => {
    const loadPayoutSettings = async () => {
      if (!hospitalProfile?.id) return;
      try {
        const headers: HeadersInit = { 'Content-Type': 'application/json' };
        if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
        const res = await fetch(`/api/hospitals/${hospitalProfile.id}/payment-settings`, { headers });
        const data = await res.json();
        if (data.success) {
          setPaymentMode(data.payment_mode || 'token_only');
          if (data.token_mode === 'method2' || data.token_mode === 'method1') {
            setTokenMode(data.token_mode);
          }
          setBankForm({
            bank_account_holder: data.bank_account_holder || '',
            bank_account_number: data.bank_account_number || '',
            bank_account_confirm: data.bank_account_number || '',
            bank_name: data.bank_name || '',
            bank_ifsc: data.bank_ifsc || '',
            upi_id: data.upi_id || '',
            upi_phone: data.upi_phone || ''
          });
        }
      } catch (e) {
        // Profile may not have been persisted yet; silently fail
      }
    };
    loadPayoutSettings();
  }, [hospitalProfile?.id]);

  const handlePayoutSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayoutError(''); setPayoutSuccess('');
    if (paymentMode === 'full_online') {
      if (!bankForm.bank_account_holder || !bankForm.bank_account_number || !bankForm.bank_name || !bankForm.bank_ifsc) {
        setPayoutError('Please fill all required bank details before enabling Full Online Payment.');
        return;
      }
      if (bankForm.bank_account_number !== bankForm.bank_account_confirm) {
        setPayoutError('Account number and confirmation do not match.');
        return;
      }
    }
    setPayoutSaving(true);
    try {
      const headers: HeadersInit = { 'Content-Type': 'application/json' };
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
      const res = await fetch(`/api/hospitals/${hospitalProfile?.id}/payment-settings`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          payment_mode: paymentMode,
          token_mode: tokenMode,
          bank_account_holder: bankForm.bank_account_holder,
          bank_account_number: bankForm.bank_account_number,
          bank_name: bankForm.bank_name,
          bank_ifsc: bankForm.bank_ifsc,
          upi_id: bankForm.upi_id,
          upi_phone: bankForm.upi_phone
        })
      });
      const data = await res.json();
      if (data.success) {
        setPayoutSuccess('Payment & Token Mode settings saved successfully! Changes are live for new bookings.');
        if (hospitalProfile?.id) {
          const updatedProf = { ...hospitalProfile, payment_mode: paymentMode, paymentMode, token_mode: tokenMode, tokenMode };
          updateHospitalProfile({ payment_mode: paymentMode, paymentMode, token_mode: tokenMode, tokenMode });
          try {
            localStorage.setItem('insta_hospital_profile', JSON.stringify(updatedProf));
            localStorage.setItem(`insta_hospital_profile_${hospitalProfile.id}`, JSON.stringify(updatedProf));
          } catch (e) {}
          broadcastGlobalSync('HOSPITAL_UPDATED', { hospitalId: hospitalProfile.id, payment_mode: paymentMode, token_mode: tokenMode });
        }
      } else {
        setPayoutError(data.message || 'Failed to save payment settings.');
      }
    } catch (e) {
      setPayoutError('Network error. Please try again.');
    }
    setPayoutSaving(false);
  };

  const [form, setForm] = useState({
    name: hospitalProfile?.name || (isApollo ? 'City Care Multi-Specialty Hospital' : ''),
    logo: hospitalProfile?.logo || '',
    coverImage: hospitalProfile?.coverImage || '',
    gallery: (hospitalProfile?.gallery as any[]) || [],
    registrationNumber: hospitalProfile?.registrationNumber || (isApollo ? 'HOSP-BLR-2024-889' : ''),
    accreditation: hospitalProfile?.accreditation || (isApollo ? 'NABH & JCI Accredited' : ''),
    gstNumber: hospitalProfile?.gstNumber || (isApollo ? '29AABCA1234F1Z8' : ''),
    licenseNumber: hospitalProfile?.licenseNumber || (isApollo ? 'KPME/2022/9901' : ''),
    type: hospitalProfile?.type || 'Multi Speciality Hospital',
    ownershipType: hospitalProfile?.ownershipType || 'Private Corporate',
    phone: hospitalProfile?.phone || (isApollo ? '+91 80 4668 8888' : ''),
    whatsapp: hospitalProfile?.whatsapp || '',
    email: hospitalProfile?.email || (isApollo ? 'admin@instatoken.in' : ''),
    website: hospitalProfile?.website || '',
    emergencyNumber: hospitalProfile?.emergencyNumber || '',
    country: hospitalProfile?.country || 'India',
    state: hospitalProfile?.state || '',
    city: hospitalProfile?.city || '',
    area: hospitalProfile?.area || '',
    address: hospitalProfile?.address || '',
    pinCode: hospitalProfile?.pinCode || '',
    lat: String(hospitalProfile?.lat ?? 17.37336200634615),
    lng: String(hospitalProfile?.lng ?? 78.53855589118986),
    about: hospitalProfile?.about || '',
    mission: hospitalProfile?.mission || '',
    vision: hospitalProfile?.vision || '',
    brandColor: hospitalProfile?.brandColor || '#2563EB',
    facilities: hospitalProfile?.facilities || [],
    timings: normalizeTimings(hospitalProfile?.timings)
  });

  // Synchronize form with loaded hospital profile
  const loadedKeyRef = React.useRef<string>('');
  React.useEffect(() => {
    if (hospitalProfile) {
      const syncKey = `${hospitalProfile.id}`;
      if (loadedKeyRef.current !== syncKey) {
        loadedKeyRef.current = syncKey;
        setForm({
          name: hospitalProfile.name || '',
          logo: hospitalProfile.logo || '',
          coverImage: hospitalProfile.coverImage || '',
          gallery: hospitalProfile.gallery || [],
          registrationNumber: hospitalProfile.registrationNumber || '',
          accreditation: hospitalProfile.accreditation || '',
          gstNumber: hospitalProfile.gstNumber || '',
          licenseNumber: hospitalProfile.licenseNumber || '',
          type: hospitalProfile.type || 'Multi Speciality Hospital',
          ownershipType: hospitalProfile.ownershipType || 'Private Corporate',
          phone: hospitalProfile.phone || '',
          whatsapp: hospitalProfile.whatsapp || '',
          email: hospitalProfile.email || '',
          website: hospitalProfile.website || '',
          emergencyNumber: hospitalProfile.emergencyNumber || '',
          country: hospitalProfile.country || 'India',
          state: hospitalProfile.state || '',
          city: hospitalProfile.city || '',
          area: hospitalProfile.area || '',
          address: hospitalProfile.address || '',
          pinCode: hospitalProfile.pinCode || '',
          lat: String(hospitalProfile.lat ?? 17.37336200634615),
          lng: String(hospitalProfile.lng ?? 78.53855589118986),
          about: hospitalProfile.about || '',
          mission: hospitalProfile.mission || '',
          vision: hospitalProfile.vision || '',
          brandColor: hospitalProfile.brandColor || '#2563EB',
          facilities: hospitalProfile.facilities || [],
          timings: normalizeTimings(hospitalProfile.timings)
        });
      }
    }
  }, [hospitalProfile]);

  const handleFacilityToggle = (fac: string) => {
    setForm(prev => {
      const exists = prev.facilities.includes(fac);
      const updated = exists ? prev.facilities.filter(f => f !== fac) : [...prev.facilities, fac];
      return { ...prev, facilities: updated };
    });
  };

  const handleTimingChange = (dayKey: string, field: 'open' | 'close', value: string) => {
    setForm(prev => {
      const nextTimings = (prev.timings || []).map(t => {
        if (t.day === dayKey) {
          return { ...t, [field]: value };
        }
        return t;
      });
      return { ...prev, timings: nextTimings };
    });
  };

  const handleTimingToggle = (dayKey: string, shouldOpen: boolean) => {
    setForm(prev => {
      const nextTimings = (prev.timings || []).map(t => {
        if (t.day === dayKey) {
          if (shouldOpen) {
            return { ...t, open: t.open || '09:00', close: t.close || '18:00' };
          } else {
            return { ...t, open: '', close: '' };
          }
        }
        return t;
      });
      return { ...prev, timings: nextTimings };
    });
  };

  const handleApplyMondayToWeekdays = () => {
    setForm(prev => {
      const mon = (prev.timings || []).find(t => t.day === 'Mon');
      const open = mon?.open || '09:00';
      const close = mon?.close || '18:00';
      const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
      const nextTimings = (prev.timings || []).map(t => {
        if (weekdays.includes(t.day)) {
          return { ...t, open, close };
        }
        return t;
      });
      return { ...prev, timings: nextTimings };
    });
  };

  // Upload photo to S3 via backend, fallback to base64
  const handlePhotoUpload = async (file: File, field: 'coverImage' | 'logo') => {
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('folder', 'hospital-photos');
      const res = await fetch('/api/media/upload', { method: 'POST', body: formData });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.url) {
          const sanitizedUrl = data.url.replace(/instatoken-media-prod\.(?!2026)/g, 'instatoken-media-prod-2026.');
          setForm(prev => ({ ...prev, [field]: sanitizedUrl }));
          setUploadingPhoto(false);
          return;
        }
      }
      // Base64 fallback
      const reader = new FileReader();
      reader.onload = (ev) => {
        const b64 = ev.target?.result as string;
        setForm(prev => ({ ...prev, [field]: b64 }));
        setUploadingPhoto(false);
      };
      reader.onerror = () => setUploadingPhoto(false);
      reader.readAsDataURL(file);
    } catch (e) {
      console.warn('S3 upload failed, using base64 fallback:', e);
      const reader = new FileReader();
      reader.onload = (ev) => {
        const b64 = ev.target?.result as string;
        setForm(prev => ({ ...prev, [field]: b64 }));
        setUploadingPhoto(false);
      };
      reader.onerror = () => setUploadingPhoto(false);
      reader.readAsDataURL(file);
    }
  };

  // Upload multiple images & videos for hospital facility gallery
  const handleGalleryFilesUpload = async (files: FileList | File[]) => {
    if (!files || files.length === 0) return;
    setUploadingGallery(true);
    const newItems: any[] = [];
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const isVideo = file.type.startsWith('video') || file.name.endsWith('.mp4') || file.name.endsWith('.webm');
        try {
          const formData = new FormData();
          formData.append('file', file);
          formData.append('folder', 'hospital-gallery');
          const res = await fetch('/api/media/upload', { method: 'POST', body: formData });
          if (res.ok) {
            const data = await res.json();
            if (data.success && data.url) {
              newItems.push({
                id: `med-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                type: isVideo ? 'video' : 'image',
                url: data.url,
                caption: file.name.replace(/\.[^/.]+$/, '')
              });
              continue;
            }
          }
        } catch (e) {
          console.warn('Gallery upload failed for', file.name, e);
        }
      }
      if (newItems.length > 0) {
        setForm(prev => {
          const updatedGallery = [...(prev.gallery || []), ...newItems];
          return {
            ...prev,
            gallery: updatedGallery,
            coverImage: prev.coverImage || updatedGallery.find(m => m.type === 'image')?.url || ''
          };
        });
      }
    } finally {
      setUploadingGallery(false);
    }
  };

  const handleRemoveMedia = (id: string) => {
    setForm(prev => ({
      ...prev,
      gallery: (prev.gallery || []).filter(m => m.id !== id)
    }));
  };

  const handleSetAsCover = (url: string) => {
    setForm(prev => ({ ...prev, coverImage: url }));
  };

  const handleAutoGeocode = async () => {
    if (!form.address.trim()) {
      setGeocodeNotice('Please enter the hospital address first.');
      return;
    }
    setIsGeocoding(true);
    setGeocodeNotice('Looking up precise GPS coordinates & address details...');
    try {
      const geo = await geocodeLocation(`${form.address}, ${form.city}, ${form.state}`);
      if (geo && geo.lat && geo.lng) {
        const updatedForm = {
          ...form,
          lat: String(geo.lat),
          lng: String(geo.lng),
          city: geo.city || form.city,
          state: geo.state || form.state,
          area: geo.area || form.area,
          pinCode: geo.pinCode || form.pinCode,
          country: geo.country || form.country
        };
        setForm(updatedForm);
        updateHospitalProfile({ ...updatedForm, id: hospitalProfile?.id, lat: geo.lat, lng: geo.lng });
        setGeocodeNotice(`✓ Coordinates found: Lat ${geo.lat.toFixed(4)}, Lng ${geo.lng.toFixed(4)}`);
      } else {
        setGeocodeNotice('Could not find exact coordinates. Using default city center.');
      }
    } catch (e) {
      setGeocodeNotice('Geocoding service unavailable. You can enter Lat/Lng manually.');
    } finally {
      setIsGeocoding(false);
      setTimeout(() => setGeocodeNotice(null), 4000);
    }
  };

  const handleUseDeviceLocation = () => {
    setIsLocating(true);
    setGeocodeNotice('Requesting high-accuracy GPS from device...');

    const onLocationResolved = async (latitude: number, longitude: number, accuracy: number) => {
      const isIpCentroid = accuracy > 4000;
      setGeocodeNotice(
        isIpCentroid
          ? `📍 Network location acquired (±${Math.round(accuracy / 1000)}km). Geocoding address...`
          : `✓ Live GPS acquired (±${accuracy}m). Geocoding address...`
      );

      try {
        const details = await reverseGeocodeAddressDetails(latitude, longitude);
        const updated = {
          ...form, lat: String(latitude), lng: String(longitude),
          address: details.address || form.address,
          city: details.city || form.city,
          state: details.state || form.state,
          area: details.area || form.area,
          pinCode: details.pinCode || form.pinCode,
          country: details.country || form.country || 'India'
        };
        setForm(updated);
        updateHospitalProfile({ ...updated, id: hospitalProfile?.id, lat: latitude, lng: longitude });
        const summary = [details.area, details.city, details.state, details.pinCode].filter(Boolean).join(', ');
        setGeocodeNotice(isIpCentroid
          ? `📍 Detected: ${summary || 'Address filled'} (Accuracy: ±${Math.round(accuracy / 1000)}km)`
          : `✓ GPS updated: ${summary || 'Coordinates saved'}`);
      } catch (err) {
        const updated = { ...form, lat: String(latitude), lng: String(longitude) };
        setForm(updated);
        updateHospitalProfile({ ...updated, id: hospitalProfile?.id, lat: latitude, lng: longitude });
        setGeocodeNotice(`GPS: Lat ${latitude.toFixed(4)}, Lng ${longitude.toFixed(4)}`);
      } finally {
        setIsLocating(false);
        setTimeout(() => setGeocodeNotice(null), 6000);
      }
    };

    if (!navigator.geolocation) {
      setGeocodeNotice('⚠️ Browser does not support Geolocation. Enter address and click Auto-Geocode.');
      setIsLocating(false);
      setTimeout(() => setGeocodeNotice(null), 5000);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => onLocationResolved(pos.coords.latitude, pos.coords.longitude, Math.round(pos.coords.accuracy || 0)),
      (err) => {
        if (err.code === 1) {
          setGeocodeNotice('⚠️ Location permission blocked. Click the lock icon in the URL bar to allow location.');
        } else {
          setGeocodeNotice('⚠️ Could not get GPS fix. Enter address above and click Auto-Geocode.');
        }
        setIsLocating(false);
        setTimeout(() => setGeocodeNotice(null), 6000);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      alert('Please provide a Hospital Name.');
      return;
    }
    const lat = parseFloat(form.lat) || 12.9348;
    const lng = parseFloat(form.lng) || 77.6189;
    const resolvedType = (form.type || 'Multi Speciality').trim();
    const updated = { ...form, type: resolvedType, category: resolvedType, id: hospitalProfile?.id, lat, lng };
    // updateHospitalProfile calls updateHospital in AppContext → propagates globally
    updateHospitalProfile(updated);

    // Explicit direct post to backend with auth for instantaneous global persistence
    const targetHId = hospitalProfile?.id;
    if (!targetHId) return;
    fetch(`/api/hospitals/${targetHId}/profile`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify({ profile: updated })
    }).catch(err => console.warn('Failed to post profile:', err));

    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hospitalProfiles: { [targetHId]: updated }
      })
    }).catch(() => {});

    setSaveSuccess(true);
    setGeocodeNotice('✓ Hospital profile saved and published globally to all patients!');
    setTimeout(() => { setSaveSuccess(false); setGeocodeNotice(null); }, 4000);
  };

  const inputCls = 'w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all';
  const labelCls = 'text-xs font-extrabold text-slate-700 block mb-1.5';

  return (
    <div className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 sm:gap-4 bg-white p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-100 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="p-2.5 sm:p-3 bg-blue-600 text-white rounded-xl sm:rounded-2xl shadow-sm shadow-blue-500/20 shrink-0">
            <Building2 size={20} />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-black text-slate-800">Hospital Settings</h2>
            <p className="text-xs text-slate-400 font-semibold mt-0.5">
              Update profile, contacts, GPS & amenities — changes reflect globally on patient side.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 bg-blue-50/80 border border-blue-100 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl sm:rounded-2xl self-start lg:self-auto max-w-full">
          <span className="text-xs font-bold text-slate-500 whitespace-nowrap">Active Hospital:</span>
          <span className="text-xs font-black text-blue-700 truncate">{hospitalProfile?.name || 'City Care Multi-Specialty Hospital'}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-4 sm:gap-6">
        {/* Sidebar Tabs */}
        <div className="flex xl:flex-col overflow-x-auto max-w-full gap-2 pb-1 xl:pb-0">
          {[
            { id: 'basic', label: 'Basic Profile & Photo', desc: 'Name, photo, registration', icon: <Building2 size={16} /> },
            { id: 'contact', label: 'Contacts & Emergency', desc: 'Phone, WhatsApp, helpline', icon: <Phone size={16} /> },
            { id: 'location', label: 'GPS Location & Maps', desc: 'Address, geocoding, coordinates', icon: <MapPin size={16} /> },
            { id: 'about', label: 'About, OPD Timings & Facilities', desc: 'Operating hours, amenities, bio', icon: <Layers size={16} /> },
            { id: 'payouts', label: 'Payout & Online Payments', desc: 'Bank details, payment mode', icon: <Banknote size={16} /> }
          ].map(t => (
            <button
              key={t.id}
              onClick={() => { setActiveTab(t.id as any); setSaveSuccess(false); }}
              className={`flex items-center gap-2.5 sm:gap-3 p-3 xl:p-4 rounded-xl sm:rounded-2xl border text-left cursor-pointer transition-all shrink-0 xl:shrink whitespace-nowrap xl:whitespace-normal ${
                activeTab === t.id
                  ? 'border-blue-600 bg-blue-50/60 shadow-xs text-blue-600'
                  : 'border-slate-100 bg-white text-slate-600 hover:border-slate-200'
              }`}
            >
              <div className="shrink-0">{t.icon}</div>
              <div>
                <span className="text-xs font-black block">{t.label}</span>
                <span className="text-[10px] text-slate-400 font-semibold hidden sm:block xl:block mt-0.5">{t.desc}</span>
              </div>
            </button>
          ))}
        </div>

        {/* Main Content */}
        <div className="xl:col-span-3">
          <form onSubmit={activeTab === 'payouts' ? handlePayoutSave : handleSubmit} className="bg-white border border-slate-100 rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:p-8 shadow-xs space-y-5 sm:space-y-6">

            {/* Quick Top Action Bar */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-100">
                  {activeTab === 'basic' ? 'Basic Identity & Photo' : activeTab === 'contact' ? 'Contacts & Digital' : activeTab === 'location' ? 'GPS & Maps' : activeTab === 'about' ? 'About, OPD Timings & Facilities' : 'Payouts & Banking'}
                </span>
                {saveSuccess && activeTab !== 'payouts' && (
                  <span className="text-xs font-bold text-emerald-600 flex items-center gap-1 bg-emerald-50 px-2.5 py-1 rounded-xl border border-emerald-200 animate-fadeIn">
                    <Check size={14} /> Saved & Published!
                  </span>
                )}
              </div>
              <button
                type="submit"
                disabled={activeTab === 'payouts' ? payoutSaving : false}
                className="bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-extrabold px-4 sm:px-5 py-2 rounded-xl cursor-pointer border-none flex items-center gap-1.5 text-xs shadow-sm shadow-blue-500/20 transition-all"
              >
                <Save size={13} />
                <span>{activeTab === 'payouts' ? (payoutSaving ? 'Saving...' : 'Save Settings') : 'Save Changes'}</span>
              </button>
            </div>

            {/* ─── BASIC PROFILE & PHOTO ─── */}
            {activeTab === 'basic' && (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider">Hospital Branding &amp; Media</h3>
                </div>

                {/* ── 1. HOSPITAL OFFICIAL LOGO (1:1 SQUARE) ── */}
                <div className="bg-slate-50/70 p-4 sm:p-5 rounded-3xl border border-slate-200/80 space-y-3">
                  <div className="flex items-center gap-2">
                    <Building2 size={16} className="text-blue-600" />
                    <div>
                      <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">Hospital Official Logo</h4>
                      <p className="text-[10px] text-slate-400 font-semibold">1:1 Square format. Displayed in patient app headers, appointment passes, and search results.</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 border-dashed border-slate-300 bg-white overflow-hidden flex items-center justify-center shrink-0 shadow-2xs relative">
                      {form.logo ? (
                        <img
                          src={form.logo}
                          alt="Hospital Logo"
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            const img = e.target as HTMLImageElement;
                            if (img.src.includes('instatoken-media-prod.') && !img.src.includes('instatoken-media-prod-2026.')) {
                              img.src = img.src.replace('instatoken-media-prod.', 'instatoken-media-prod-2026.');
                            } else {
                              img.src = 'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?w=400';
                            }
                          }}
                        />
                      ) : (
                        <Building2 size={24} className="text-slate-300" />
                      )}
                      {uploadingPhoto && (
                        <div className="absolute inset-0 bg-white/80 flex items-center justify-center">
                          <Loader2 size={18} className="animate-spin text-blue-600" />
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <input
                        type="file"
                        ref={logoInputRef}
                        accept="image/*"
                        className="hidden"
                        onChange={e => {
                          const file = e.target.files?.[0];
                          if (file) handlePhotoUpload(file, 'logo');
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => logoInputRef.current?.click()}
                        disabled={uploadingPhoto}
                        className="flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-extrabold rounded-xl cursor-pointer shadow-2xs transition-colors disabled:opacity-50"
                      >
                        <Upload size={13} />
                        <span>{uploadingPhoto ? 'Uploading...' : 'Upload Logo'}</span>
                      </button>
                      <p className="text-[10px] text-slate-400 font-medium">PNG, JPG, SVG or WEBP (Max 5MB)</p>
                    </div>
                  </div>
                </div>

                {/* ── 2. HOSPITAL FACILITY GALLERY & COVER PHOTOS ── */}
                <div className="bg-slate-50/70 p-4 sm:p-5 rounded-3xl border border-slate-200/80 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <Film size={16} className="text-blue-600" />
                        <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">
                          Hospital Facility Gallery &amp; Cover Photos
                        </h4>
                        <span className="bg-blue-100 text-blue-800 text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                          {(form.gallery || []).length} media items
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 font-semibold mt-0.5">
                        Upload facility photos and video tours. These appear as an interactive swipeable carousel on your hospital page.
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="file"
                        ref={galleryInputRef}
                        multiple
                        accept="image/*,video/*"
                        className="hidden"
                        onChange={e => {
                          const files = e.target.files;
                          if (files) handleGalleryFilesUpload(files);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => galleryInputRef.current?.click()}
                        disabled={uploadingGallery}
                        className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold rounded-xl cursor-pointer border-none shadow-xs disabled:opacity-50 transition-colors"
                      >
                        {uploadingGallery ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                        <span>{uploadingGallery ? 'Uploading to S3...' : 'Upload Media Files'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Gallery Items Grid */}
                  {(form.gallery || []).length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 pt-1">
                      {(form.gallery || []).map((item: any, idx: number) => {
                        const isCover = form.coverImage === item.url || (idx === 0 && !form.coverImage);
                        return (
                          <div
                            key={item.id || idx}
                            className={`group relative rounded-2xl overflow-hidden border bg-white shadow-2xs transition-all ${
                              isCover ? 'ring-2 ring-blue-600 border-blue-600' : 'border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <div className="h-28 w-full relative bg-slate-900 flex items-center justify-center overflow-hidden">
                              {item.type === 'video' ? (
                                <video
                                  src={item.url}
                                  className="w-full h-full object-cover opacity-90"
                                  muted
                                />
                              ) : (
                                <img
                                  src={item.url}
                                  alt={item.caption || 'Facility'}
                                  className="w-full h-full object-cover"
                                  onError={(e) => {
                                    (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?w=400';
                                  }}
                                />
                              )}

                              {/* Media Type Badge */}
                              <span className="absolute top-2 left-2 px-2 py-0.5 bg-slate-900/80 backdrop-blur-xs text-white text-[9px] font-black rounded-lg flex items-center gap-1">
                                {item.type === 'video' ? <Video size={9} className="text-amber-400" /> : <ImageIcon size={9} className="text-blue-400" />}
                                <span>{item.type === 'video' ? 'Video' : 'Photo'}</span>
                              </span>

                              {isCover && (
                                <span className="absolute bottom-2 left-2 px-2 py-0.5 bg-blue-600 text-white text-[9px] font-black rounded-lg flex items-center gap-1 shadow-sm">
                                  <Star size={9} className="fill-white" /> Cover Photo
                                </span>
                              )}

                              {/* Delete button */}
                              <button
                                type="button"
                                onClick={async () => {
                                  const ok = await confirm({
                                    title: 'Remove Media Item?',
                                    message: `Remove "${item.caption || 'Facility Media'}" from the hospital gallery?`,
                                    confirmText: 'Remove',
                                    cancelText: 'Cancel',
                                    variant: 'danger'
                                  });
                                  if (ok) handleRemoveMedia(item.id);
                                }}
                                className="absolute top-2 right-2 w-6 h-6 rounded-lg bg-red-600/90 text-white flex items-center justify-center hover:bg-red-700 cursor-pointer border-none shadow-xs transition-colors"
                                title="Remove item"
                              >
                                <Trash2 size={11} />
                              </button>
                            </div>

                            <div className="p-2 space-y-1">
                              <p className="text-[11px] font-bold text-slate-800 truncate" title={item.caption}>
                                {item.caption || 'Facility Media'}
                              </p>
                              {!isCover && item.type === 'image' && (
                                <button
                                  type="button"
                                  onClick={() => handleSetAsCover(item.url)}
                                  className="w-full py-1 text-[10px] font-extrabold text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer border-none"
                                >
                                  Make Cover Photo
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="py-8 text-center text-slate-400 space-y-2 border-2 border-dashed border-slate-200 rounded-2xl bg-white">
                      <Film size={32} className="mx-auto text-slate-300" />
                      <p className="text-xs font-bold text-slate-600">No facility photos or videos added yet</p>
                      <p className="text-[10px] text-slate-400 max-w-sm mx-auto">
                        Click "Upload Media Files" above to select hospital photos (ICU, Reception, Operation Theatre, Rooms) or video clips from your device.
                      </p>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                  <div className="md:col-span-2">
                    <label className={labelCls}>Hospital Name *</label>
                    <input type="text" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className={inputCls} required />
                  </div>
                  <div>
                    <label className={labelCls}>Hospital Category / Type</label>
                    <select
                      value={categoryOptions.some(c => c.value === form.type) ? form.type : 'Other'}
                      onChange={e => setForm({ ...form, type: e.target.value === 'Other' ? '' : e.target.value })}
                      className={inputCls}
                    >
                      {categoryOptions.map(opt => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                      <option value="Other">Other (Custom)</option>
                    </select>
                    {!categoryOptions.some(c => c.value === form.type) && (
                      <input
                        type="text"
                        value={form.type}
                        onChange={e => setForm({ ...form, type: e.target.value })}
                        className={`${inputCls} mt-2`}
                        placeholder="Enter custom hospital/clinic type"
                      />
                    )}
                  </div>
                  <div>
                    <label className={labelCls}>Accreditation (NABH / JCI)</label>
                    <input type="text" value={form.accreditation} onChange={e => setForm({ ...form, accreditation: e.target.value })} className={inputCls} />
                  </div>
                  <div className="md:col-span-2">
                    <label className={labelCls}>Hospital Full Address <span className="text-slate-400 font-semibold">(displayed on patient portal)</span></label>
                    <input
                      type="text"
                      value={form.address}
                      onChange={e => setForm({ ...form, address: e.target.value })}
                      className={inputCls}
                      placeholder="Street address, building name, locality"
                    />
                  </div>
                  <div>
                    <label className={labelCls}>City / District</label>
                    <input
                      type="text"
                      value={form.city}
                      onChange={e => setForm({ ...form, city: e.target.value })}
                      className={inputCls}
                      placeholder="e.g. Hyderabad, Karimnagar"
                    />
                  </div>
                  <div>
                    <label className={labelCls}>State</label>
                    <input
                      type="text"
                      value={form.state}
                      onChange={e => setForm({ ...form, state: e.target.value })}
                      className={inputCls}
                      placeholder="e.g. Telangana"
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Registration Number</label>
                    <input type="text" value={form.registrationNumber} onChange={e => setForm({ ...form, registrationNumber: e.target.value })} className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>License Number</label>
                    <input type="text" value={form.licenseNumber} onChange={e => setForm({ ...form, licenseNumber: e.target.value })} className={inputCls} />
                  </div>
                </div>
              </div>
            )}

            {/* ─── CONTACTS & DIGITAL PRESENCE ─── */}
            {activeTab === 'contact' && (
              <div className="space-y-4">
                <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider">Hospital Digital Presence</h3>
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl flex items-start gap-2">
                  <AlertCircle size={14} className="text-blue-600 mt-0.5 shrink-0" />
                  <p className="text-xs text-blue-800 font-semibold">Manage your hospital official digital presence and portal links.</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Official Email Address</label>
                    <input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} className={inputCls} placeholder="hospital@example.com" />
                  </div>
                  <div>
                    <label className={labelCls}>Official Website</label>
                    <input type="text" value={form.website} onChange={e => setForm({ ...form, website: e.target.value })} className={inputCls} placeholder="https://www.hospital.com" />
                  </div>
                </div>
              </div>
            )}

            {/* ─── GPS LOCATION & ADDRESS ─── */}
            {activeTab === 'location' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider">Hospital Address & GPS Coordinates</h3>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={handleAutoGeocode} disabled={isGeocoding} className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-extrabold cursor-pointer border-none shadow-xs flex items-center gap-1.5 transition-colors disabled:opacity-50">
                      <Sparkles size={13} />
                      <span>{isGeocoding ? 'Geocoding...' : 'Auto-Geocode'}</span>
                    </button>
                    <button type="button" onClick={handleUseDeviceLocation} disabled={isLocating} className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer border border-slate-200 flex items-center gap-1.5 transition-colors disabled:opacity-50" title="Fetch live GPS and auto-fill address">
                      {isLocating ? <Loader2 size={13} className="animate-spin text-blue-600" /> : <Compass size={13} />}
                      <span>{isLocating ? 'Detecting...' : 'Use Device GPS'}</span>
                    </button>
                  </div>
                </div>

                {geocodeNotice && (
                  <div className="p-3 bg-blue-50 border border-blue-200 text-blue-800 text-xs font-bold rounded-2xl flex items-center gap-2">
                    <MapPin size={14} className="shrink-0" />
                    <span>{geocodeNotice}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className={labelCls}>Full Physical Address</label>
                    <input type="text" value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} className={inputCls} placeholder="Door No., Street, Area, City, State, PIN" />
                  </div>
                  <div>
                    <label className={labelCls}>City</label>
                    <input type="text" value={form.city} onChange={e => setForm({ ...form, city: e.target.value })} className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>State</label>
                    <input type="text" value={form.state} onChange={e => setForm({ ...form, state: e.target.value })} className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Area / Landmark</label>
                    <input type="text" value={form.area} onChange={e => setForm({ ...form, area: e.target.value })} className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>PIN Code</label>
                    <input type="text" value={form.pinCode} onChange={e => setForm({ ...form, pinCode: e.target.value })} className={inputCls} />
                  </div>
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3 md:col-span-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                        <MapPin size={14} className="text-blue-600" />
                        <span>GPS Coordinates (for directions & map on patient side)</span>
                      </span>
                      {form.lat && form.lng && (
                        <a href={`https://www.google.com/maps?q=${form.lat},${form.lng}`} target="_blank" rel="noopener noreferrer" className="text-xs font-extrabold text-blue-600 hover:underline flex items-center gap-1">
                          <span>Test on Maps</span>
                          <ExternalLink size={12} />
                        </a>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-[11px] font-extrabold text-slate-600 block mb-1">Latitude</label>
                        <input type="text" value={form.lat} onChange={e => setForm({ ...form, lat: e.target.value })} className={inputCls} />
                      </div>
                      <div>
                        <label className="text-[11px] font-extrabold text-slate-600 block mb-1">Longitude</label>
                        <input type="text" value={form.lng} onChange={e => setForm({ ...form, lng: e.target.value })} className={inputCls} />
                      </div>
                      <div className="col-span-2">
                        <label className="text-[11px] font-extrabold text-slate-600 block mb-1">Paste Google Maps Link (auto-extracts exact Lat / Lng)</label>
                        <input
                          type="url"
                          placeholder="https://www.google.com/maps/@15.6279,77.2750,17z or ?q=15.6279,77.2750"
                          onChange={e => {
                            const val = e.target.value.trim();
                            const m = val.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || val.match(/[?&](?:q|ll|destination)=(-?\d+\.\d+),(-?\d+\.\d+)/);
                            if (m) {
                              setForm(prev => ({ ...prev, lat: m[1], lng: m[2] }));
                              setGeocodeNotice(`✓ Extracted exact coordinates: Lat ${m[1]}, Lng ${m[2]}`);
                            }
                          }}
                          className={inputCls}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ─── ABOUT & AMENITIES ─── */}
            {activeTab === 'about' && (
              <div className="space-y-5">
                <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider">Hospital Amenities & Profile Narrative</h3>
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2">
                  <Check size={14} className="text-emerald-600 mt-0.5 shrink-0" />
                  <p className="text-xs text-emerald-800 font-semibold">These details are shown on the hospital's patient-facing page and search results. Save to update globally.</p>
                </div>
                <div>
                  <label className={labelCls}>About Hospital <span className="text-slate-400 font-semibold">(shown in search results & hospital page)</span></label>
                  <textarea
                    value={form.about}
                    onChange={e => setForm({ ...form, about: e.target.value })}
                    rows={4}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs font-medium outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 resize-none transition-all"
                    placeholder="Describe the hospital, specialties, and unique services..."
                  />
                </div>
                <div>
                  <label className={labelCls}>Mission Statement</label>
                  <textarea
                    value={form.mission}
                    onChange={e => setForm({ ...form, mission: e.target.value })}
                    rows={2}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs font-medium outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 resize-none transition-all"
                  />
                </div>

                {/* ─── HOSPITAL OPD OPERATING HOURS ─── */}
                <div className="bg-slate-50/80 p-4 sm:p-5 rounded-3xl border border-slate-200/80 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200/60">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-blue-100/80 text-blue-600 flex items-center justify-center shrink-0">
                        <Clock size={16} />
                      </div>
                      <div>
                        <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">Hospital OPD Working Hours</h4>
                        <p className="text-[11px] text-slate-500 font-medium">Displayed on the patient-facing hospital page under "OPD Timings".</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyMondayToWeekdays}
                      className="text-[11px] font-bold text-blue-600 hover:text-blue-700 bg-white border border-blue-200 hover:border-blue-300 px-3 py-1.5 rounded-xl transition-all shadow-2xs cursor-pointer self-start sm:self-auto flex items-center gap-1.5"
                    >
                      <Sparkles size={12} className="text-amber-500" />
                      <span>Apply Mon Timings to Mon–Fri</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {DAYS_OF_WEEK.map(({ key, label }) => {
                      const timing = (form.timings || []).find(t => t.day === key) || { day: key, open: '', close: '' };
                      const isOpen = Boolean(timing.open && timing.close);

                      return (
                        <div
                          key={key}
                          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-2xl border transition-all ${
                            isOpen ? 'bg-white border-slate-200 shadow-2xs' : 'bg-slate-100/50 border-slate-200/60'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-[140px]">
                            <label className="relative inline-flex items-center cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isOpen}
                                onChange={(e) => handleTimingToggle(key, e.target.checked)}
                                className="sr-only peer"
                              />
                              <div className="w-9 h-5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                            </label>
                            <div>
                              <span className="text-xs font-black text-slate-800 block">{label}</span>
                              <span className={`text-[10px] font-extrabold uppercase ${isOpen ? 'text-emerald-600' : 'text-slate-400'}`}>
                                {isOpen ? 'Open' : 'Closed'}
                              </span>
                            </div>
                          </div>

                          {isOpen ? (
                            <div className="flex items-center gap-2 flex-wrap">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] font-bold text-slate-500">Opens:</span>
                                <input
                                  type="time"
                                  value={timing.open}
                                  onChange={(e) => handleTimingChange(key, 'open', e.target.value)}
                                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-blue-500 focus:bg-white transition-all"
                                />
                              </div>
                              <span className="text-slate-400 font-bold text-xs">—</span>
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] font-bold text-slate-500">Closes:</span>
                                <input
                                  type="time"
                                  value={timing.close}
                                  onChange={(e) => handleTimingChange(key, 'close', e.target.value)}
                                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-blue-500 focus:bg-white transition-all"
                                />
                              </div>
                            </div>
                          ) : (
                            <div className="text-xs font-semibold text-slate-400 italic">
                              Hospital OPD Closed on this day
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Hospital Amenities & Clinical Facilities <span className="text-slate-400 font-semibold">(shown on patient-facing page)</span></label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-2">
                    {COMMON_FACILITIES.map(fac => {
                      const isChecked = form.facilities.includes(fac);
                      return (
                        <label key={fac} className={`flex items-center gap-2.5 p-3 rounded-2xl border cursor-pointer transition-all text-xs font-bold ${isChecked ? 'bg-blue-50/70 border-blue-500 text-blue-900' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'}`}>
                          <input type="checkbox" checked={isChecked} onChange={() => handleFacilityToggle(fac)} className="w-4 h-4 rounded text-blue-600" />
                          <span>{fac}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* ─── PAYOUT & ONLINE PAYMENTS TAB ─── */}
            {activeTab === 'payouts' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider">Token System Mode (Method 1 vs Method 2)</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Choose whether InstaToken auto-generates token numbers or your reception assigns them manually from your existing system</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pb-4 border-b border-slate-100">
                  <div
                    onClick={() => setTokenMode('method1')}
                    className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                      tokenMode === 'method1'
                        ? 'border-blue-600 bg-blue-50/60 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-black text-slate-900">Method 1 · Automated Queue</span>
                      <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${tokenMode === 'method1' ? 'border-blue-600 bg-blue-600' : 'border-slate-300'}`}>
                        {tokenMode === 'method1' && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 font-medium leading-relaxed">
                      InstaToken automatically generates sequential token numbers for both online & walk-in patients. Best for hospitals without existing software.
                    </p>
                  </div>

                  <div
                    onClick={() => setTokenMode('method2')}
                    className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                      tokenMode === 'method2'
                        ? 'border-indigo-600 bg-indigo-50/60 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-black text-indigo-950">Method 2 · Manual Token Assignment</span>
                      <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${tokenMode === 'method2' ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300'}`}>
                        {tokenMode === 'method2' && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 font-medium leading-relaxed">
                      Token Partner mode: receive online bookings (including Full Online Payment) and manually assign token numbers from your existing hospital system. Offline token creation is disabled.
                    </p>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider">Patient Payment Collection Mode</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Select how doctor consultation fees should be collected from booking patients</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div
                    onClick={() => setPaymentMode('token_only')}
                    className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                      paymentMode === 'token_only'
                        ? 'border-blue-600 bg-blue-50/60 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-black text-slate-900">Pay at Hospital (Standard)</span>
                      <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${paymentMode === 'token_only' ? 'border-blue-600 bg-blue-600' : 'border-slate-300'}`}>
                        {paymentMode === 'token_only' && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 font-medium leading-relaxed">
                      Patients pay only the online platform token fee on InstaToken. Doctor consultation fee is collected by your hospital at the reception counter.
                    </p>
                  </div>

                  <div
                    onClick={() => setPaymentMode('full_online')}
                    className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                      paymentMode === 'full_online'
                        ? 'border-emerald-600 bg-emerald-50/60 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-black text-emerald-950 flex items-center gap-1.5">
                        <Banknote size={14} className="text-emerald-600" />
                        Full Online Payment (Advance)
                      </span>
                      <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${paymentMode === 'full_online' ? 'border-emerald-600 bg-emerald-600' : 'border-slate-300'}`}>
                        {paymentMode === 'full_online' && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 font-medium leading-relaxed">
                      Both platform fee and doctor consultation fee are paid online via Razorpay. InstaToken remits doctor consultation fees directly to your hospital bank account.
                    </p>
                  </div>
                </div>

                {/* Bank & UPI Details Form */}
                <div className={`space-y-4 pt-4 border-t border-slate-100 transition-opacity ${paymentMode === 'full_online' ? 'opacity-100' : 'opacity-60'}`}>
                  <div>
                    <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                      <Building2 size={13} className="text-blue-600" />
                      Hospital Settlement Bank Details {paymentMode === 'full_online' && <span className="text-red-500">*</span>}
                    </h4>
                    <p className="text-[11px] text-slate-400 font-medium">InstaToken will disburse collected consultation fees to this account</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className={labelCls}>Bank Name *</label>
                      <input
                        type="text"
                        value={bankForm.bank_name}
                        onChange={e => setBankForm({ ...bankForm, bank_name: e.target.value })}
                        placeholder="e.g. State Bank of India / HDFC Bank"
                        className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-blue-500"
                      />
                    </div>

                    <div>
                      <label className={labelCls}>Account Holder Name *</label>
                      <input
                        type="text"
                        value={bankForm.bank_account_holder}
                        onChange={e => setBankForm({ ...bankForm, bank_account_holder: e.target.value })}
                        placeholder="e.g. Gandi Hospital Private Limited"
                        className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-blue-500"
                      />
                    </div>

                    <div>
                      <label className={labelCls}>Bank Account Number *</label>
                      <input
                        type="text"
                        value={bankForm.bank_account_number}
                        onChange={e => setBankForm({ ...bankForm, bank_account_number: e.target.value })}
                        placeholder="e.g. 50200012345678"
                        className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 font-mono outline-none focus:border-blue-500"
                      />
                    </div>

                    <div>
                      <label className={labelCls}>Confirm Account Number *</label>
                      <input
                        type="text"
                        value={bankForm.bank_account_confirm}
                        onChange={e => setBankForm({ ...bankForm, bank_account_confirm: e.target.value })}
                        placeholder="Re-enter bank account number"
                        className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 font-mono outline-none focus:border-blue-500"
                      />
                    </div>

                    <div>
                      <label className={labelCls}>Bank IFSC Code *</label>
                      <input
                        type="text"
                        value={bankForm.bank_ifsc}
                        onChange={e => setBankForm({ ...bankForm, bank_ifsc: e.target.value.toUpperCase() })}
                        placeholder="e.g. HDFC0001234"
                        className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 font-mono uppercase outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  {/* UPI Details */}
                  <div className="pt-3 border-t border-slate-100">
                    <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-2">
                      Hospital UPI Settlement Details (Optional / Instant Transfer)
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className={labelCls}>UPI ID (VPA)</label>
                        <input
                          type="text"
                          value={bankForm.upi_id}
                          onChange={e => setBankForm({ ...bankForm, upi_id: e.target.value })}
                          placeholder="e.g. hospitalname@okhdfcbank"
                          className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className={labelCls}>UPI Registered Phone Number</label>
                        <input
                          type="tel"
                          value={bankForm.upi_phone}
                          onChange={e => setBankForm({ ...bankForm, upi_phone: e.target.value })}
                          placeholder="e.g. 9876543210"
                          className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Settlement SLA & Clearance Terms Notice */}
                  <div className="bg-gradient-to-r from-blue-50/90 to-indigo-50/80 border border-blue-200/80 rounded-2xl p-4 sm:p-5 flex items-start gap-3.5">
                    <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <Clock size={18} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">
                          Settlement Timeline: 2 to 3 Business Working Days
                        </h4>
                        <span className="text-[9px] font-black uppercase tracking-wider bg-blue-100 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full">
                          RBI Gateway Rails
                        </span>
                      </div>
                      <p className="text-[11.5px] text-slate-600 font-medium leading-relaxed mt-1">
                        Doctor consultation fees collected online via Razorpay undergo RBI-mandated nodal account clearance. Collected funds are remitted to your verified bank account or UPI ID within <strong>2 to 3 business working days</strong> (excluding bank holidays and Sundays). Please ensure your IFSC code and account number match your bank passbook exactly to prevent clearance delays.
                      </p>
                    </div>
                  </div>

                  {payoutError && (
                    <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-600 px-3.5 py-2.5 rounded-xl text-xs font-bold">
                      <AlertCircle size={14} />
                      {payoutError}
                    </div>
                  )}

                  {payoutSuccess && (
                    <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-700 px-3.5 py-2.5 rounded-xl text-xs font-bold">
                      <CheckCircle2 size={14} />
                      {payoutSuccess}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Save Button */}
            <div className="flex items-center gap-3 pt-4 border-t border-slate-100">
              <button
                type="submit"
                disabled={activeTab === 'payouts' ? payoutSaving : false}
                className="bg-blue-600 hover:bg-blue-700 text-white font-extrabold px-6 py-3 rounded-xl cursor-pointer border-none flex items-center gap-2 text-xs shadow-md shadow-blue-500/20 transition-colors"
              >
                <Save size={14} />
                {activeTab === 'payouts'
                  ? (payoutSaving ? 'Saving Payment Settings...' : 'Save Payout & Payment Settings')
                  : 'Save & Publish Globally'}
              </button>
              {saveSuccess && activeTab !== 'payouts' && (
                <span className="text-xs font-bold text-emerald-600 flex items-center gap-1 bg-emerald-50 px-3 py-2 rounded-xl border border-emerald-200">
                  <Check size={16} /> Profile saved & published to all patients!
                </span>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
