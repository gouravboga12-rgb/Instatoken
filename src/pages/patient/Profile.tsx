import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { HealthRecordsVault } from '../../components/patient/HealthRecordsVault';
import { resolveAvatarSrc, getInitialsAvatarUrl, uploadProfilePhotoToS3 } from '../../utils/avatarUpload';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { 
  Bell, Settings, Camera, Edit2, Calendar,
  FileText, Heart, User,
  Shield, Trash2, LogOut, ChevronRight, AlertTriangle,
  ArrowLeft, MapPin, Navigation, Loader2, CheckCircle2, X
} from 'lucide-react';

export const Profile: React.FC = () => {
  const { 
    user, 
    hospitals, 
    notifications,
    logout, 
    addFamilyMember, 
    removeFamilyMember, 
    toggleSaveDoctor,
    currentLocation,
    userCoords,
    detectAndSetLocation,
    updateUserProfile,
    deleteAccount
  } = useApp();
  const unreadNotifs = (notifications || []).filter(n => !n.read).length;
  const navigate = useNavigate();
  const confirm = useConfirm();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  
  const [isMedicalRecordsOpen, setIsMedicalRecordsOpen] = useState(
    location.state?.openRecords || searchParams.get('tab') === 'records' || false
  );

  const openRecordsTrigger = location.state?.openRecords;
  const tabRecordsTrigger = searchParams.get('tab') === 'records';

  const hasHandledRecordsRef = useRef(false);

  useEffect(() => {
    if ((openRecordsTrigger || tabRecordsTrigger) && !hasHandledRecordsRef.current) {
      hasHandledRecordsRef.current = true;
      setIsMedicalRecordsOpen(true);
      const newState = location.state ? { ...location.state } : {};
      delete (newState as any).openRecords;
      
      let newSearch = location.search;
      if (tabRecordsTrigger) {
        const tempParams = new URLSearchParams(location.search);
        tempParams.delete('tab');
        const searchStr = tempParams.toString();
        newSearch = searchStr ? `?${searchStr}` : '';
      }
      
      navigate(location.pathname + newSearch, { replace: true, state: newState });
    }
  }, [openRecordsTrigger, tabRecordsTrigger, location.pathname, location.search, navigate]);

  const [isAddFamilyOpen, setIsAddFamilyOpen] = useState(false);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [isFavDoctorsOpen, setIsFavDoctorsOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [famName, setFamName] = useState('');
  const [famAge, setFamAge] = useState('');
  const [famGender, setFamGender] = useState('Male');
  const [famRel, setFamRel] = useState('Spouse');
  const [detectingGps, setDetectingGps] = useState(false);

  // Edit profile form state
  const [editName, setEditName] = useState(user?.name || '');
  const [editPhone, setEditPhone] = useState(user?.phone || '');
  const [editEmail, setEditEmail] = useState(user?.email || '');
  const [editLocation, setEditLocation] = useState(user?.location || currentLocation || '');
  const [editAvatar, setEditAvatar] = useState(user?.avatar || '');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState('');
  const [profileFormError, setProfileFormError] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const quickAvatarInputRef = useRef<HTMLInputElement | null>(null);

  const handleAvatarUpload = async (file: File, saveImmediately: boolean) => {
    setAvatarError('');
    setUploadingAvatar(true);
    try {
      const s3Url = await uploadProfilePhotoToS3(file);
      setEditAvatar(s3Url);
      if (saveImmediately) {
        await updateUserProfile({ avatar: s3Url });
      }
    } catch (err: any) {
      const msg = err?.message || 'Failed to upload profile photo.';
      setAvatarError(msg);
      if (saveImmediately) {
        alert(msg);
      }
    } finally {
      setUploadingAvatar(false);
    }
  };

  const isDummyPhone = (phone?: string) => {
    if (!phone) return false;
    const digits = phone.replace(/\D/g, '').slice(-10);
    return digits === '9876543210' || digits === '9999999999' || digits === '1234567890';
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim().toLowerCase() !== 'confirm me') return;
    setIsDeletingAccount(true);
    try {
      const ok = await deleteAccount();
      if (ok) {
        setIsDeleteModalOpen(false);
        navigate('/', { replace: true });
      }
    } finally {
      setIsDeletingAccount(false);
    }
  };

  useEffect(() => {
    if (user && isEditProfileOpen) {
      setEditName(user.name || '');
      setEditPhone(user.phone && !isDummyPhone(user.phone) ? user.phone : '');
      setEditEmail(user.email || '');
      setEditLocation(user.location || currentLocation || '');
      setEditAvatar(user.avatar || '');
      setAvatarError('');
      setProfileFormError('');
    }
  }, [isEditProfileOpen, user]);

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
        <div className="bg-white p-8 rounded-3xl border border-slate-200/80 shadow-md text-center max-w-sm w-full space-y-4">
          <div className="w-14 h-14 bg-blue-50 text-blue-600 rounded-2xl mx-auto flex items-center justify-center">
            <User size={28} />
          </div>
          <div>
            <h3 className="text-lg font-black text-slate-900">Patient Account</h3>
            <p className="text-xs text-slate-500 mt-1">Please sign in or register to access your profile, family members, and medical history.</p>
          </div>
          <Button onClick={() => navigate('/signin')} className="w-full">
            Sign In / Register
          </Button>
        </div>
      </div>
    );
  }

  const handleAddFamily = (e: React.FormEvent) => {
    e.preventDefault();
    if (!famName || !famAge) {
      alert("Please fill in all family fields");
      return;
    }
    addFamilyMember(famName, parseInt(famAge), famGender, famRel);
    setIsAddFamilyOpen(false);
    setFamName('');
    setFamAge('');
    setFamGender('Male');
    setFamRel('Spouse');
  };

  const handleLogout = () => {
    logout();
    navigate('/signin');
  };

  const savedDoctorObjects = useMemo(() => {
    return hospitals.flatMap(hosp => 
      (hosp.doctors || [])
        .filter(doc => (user?.savedDoctors || []).includes(doc.id))
        .map(doc => ({ ...doc, hospital: hosp }))
    );
  }, [hospitals, user?.savedDoctors]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    if (typeof document !== 'undefined') {
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }
  }, []);

  return (
    <div className="pb-36 bg-slate-50 min-h-screen md:min-h-0 md:pb-8 w-full px-3 sm:px-0 max-w-full">
      
      {/* 1. TOP PROFILE HEADER BANNER */}
      <div className="bg-gradient-to-r from-[#0055FE] via-[#004CF6] to-[#0038CE] text-white p-4 pt-4 pb-4 sm:p-6 rounded-2xl sm:rounded-3xl shadow-lg relative overflow-hidden">
        
        {/* Top Header Icons */}
        <div className="flex justify-between items-center mb-3.5">
          <div className="flex items-center gap-2">
            <button 
              onClick={() => navigate('/')}
              className="md:hidden p-1.5 rounded-full bg-white/10 text-white hover:bg-white/20 transition-all cursor-pointer"
            >
              <ArrowLeft size={16} />
            </button>
            <h2 className="text-base sm:text-xl font-black tracking-tight font-heading">My Profile</h2>
          </div>

          <div className="flex items-center gap-2">
            <button 
              onClick={() => navigate('/notifications')}
              className="p-1.5 sm:p-2 rounded-full bg-white/15 hover:bg-white/25 transition-all text-white cursor-pointer relative"
            >
              <Bell size={17} />
              {unreadNotifs > 0 && (
                <span className="absolute top-1 right-1 h-3.5 w-3.5 bg-red-400 rounded-full text-[8px] font-bold text-white flex items-center justify-center animate-pulse">
                  {unreadNotifs}
                </span>
              )}
            </button>
            <button 
              onClick={() => setIsEditProfileOpen(true)}
              className="p-1.5 sm:p-2 rounded-full bg-white/15 hover:bg-white/25 transition-all text-white cursor-pointer"
            >
              <Settings size={17} />
            </button>
          </div>
        </div>

        {/* User Info Row */}
        <div className="flex items-center gap-3.5 sm:gap-4 relative z-10">
          
          {/* Avatar with Edit Camera Badge (Uploads directly to S3) */}
          <div className="relative shrink-0">
            <input
              ref={quickAvatarInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              disabled={uploadingAvatar}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                await handleAvatarUpload(file, true);
              }}
            />
            <div
              onClick={() => !uploadingAvatar && quickAvatarInputRef.current?.click()}
              title="Tap to update profile photo"
              className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-full border-2 border-white overflow-hidden bg-white/20 shadow-md cursor-pointer"
            >
              <img 
                src={resolveAvatarSrc(user.avatar, user.name)}
                alt={user.name}
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = getInitialsAvatarUrl(user.name);
                }}
              />
              {uploadingAvatar && (
                <div className="absolute inset-0 bg-slate-900/60 flex items-center justify-center">
                  <Loader2 size={18} className="text-white animate-spin" />
                </div>
              )}
            </div>
            <button 
              type="button"
              onClick={() => quickAvatarInputRef.current?.click()}
              disabled={uploadingAvatar}
              title="Upload / Change Profile Photo"
              className="absolute bottom-0 right-0 w-6 h-6 bg-blue-600 border-2 border-white rounded-full flex items-center justify-center text-white cursor-pointer shadow-sm disabled:opacity-60"
            >
              {uploadingAvatar ? <Loader2 size={11} className="animate-spin" /> : <Camera size={11} />}
            </button>
          </div>

          {/* User Name & Details */}
          <div className="space-y-0.5 sm:space-y-1 min-w-0">
            <h3 className="text-base sm:text-2xl font-black tracking-tight flex items-center gap-1.5 leading-tight truncate">
              <span className="truncate">{user.name}</span>
              <span className="w-4 h-4 bg-white text-blue-600 rounded-full text-[10px] font-black inline-flex items-center justify-center shadow-xs shrink-0">✓</span>
            </h3>
            <div className="flex items-center gap-1.5 flex-wrap">
              <p className="text-xs sm:text-sm text-blue-100 font-bold flex items-center gap-1">
                <span>📞</span>
                {user.phone && !isDummyPhone(user.phone) ? (
                  <span>{user.phone}</span>
                ) : (
                  <span className="opacity-80 italic font-medium text-xs">No registered mobile number</span>
                )}
              </p>
              {(!user.phone || isDummyPhone(user.phone)) && (
                <button 
                  type="button"
                  onClick={() => setIsEditProfileOpen(true)}
                  className="px-2 py-0.5 bg-white/20 hover:bg-white/30 text-white rounded-md text-[10px] font-bold border-none cursor-pointer transition-colors"
                >
                  + Add Mobile
                </button>
              )}
            </div>
            {user.email && (
              <p className="text-[11px] text-blue-100/90 font-semibold flex items-center gap-1">
                <span>✉️</span>
                <span>{user.email}</span>
              </p>
            )}

            <button 
              onClick={() => setIsEditProfileOpen(true)}
              className="mt-1 px-3 py-1 bg-white/20 hover:bg-white/30 border border-white/40 rounded-full text-[11px] font-extrabold flex items-center gap-1 transition-all cursor-pointer"
            >
              <Edit2 size={11} />
              <span>Edit Profile</span>
            </button>
          </div>

        </div>

      </div>

      <div className="space-y-4">

        {/* 2. CUSTOMER LOCATION & REAL-TIME DISTANCE CARD */}
        <div className="bg-white border border-slate-150 rounded-3xl p-4 shadow-2xs">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center shrink-0 border border-blue-100">
                <MapPin size={20} className="text-blue-600" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-xs sm:text-sm font-extrabold text-slate-900">Recorded Customer Location</h4>
                  <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-black px-2 py-0.5 rounded-full flex items-center gap-1">
                    <CheckCircle2 size={10} className="text-emerald-600" /> Live Geocoded
                  </span>
                </div>
                <p className="text-xs font-bold text-blue-600 mt-0.5">{user.location || currentLocation || 'Koramangala, Bengaluru'}</p>
                <p className="text-[10px] text-slate-400 font-semibold mt-0.5">
                  GPS: {userCoords ? `${userCoords.lat.toFixed(4)}° N, ${userCoords.lng.toFixed(4)}° E` : '12.9348° N, 77.6189° E'} • Used for real-time hospital distance
                </p>
              </div>
            </div>

            <button
              onClick={() => {
                setDetectingGps(true);
                detectAndSetLocation();
                setTimeout(() => setDetectingGps(false), 3000);
              }}
              disabled={detectingGps}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-[11px] font-black flex items-center gap-1.5 shadow-sm shadow-blue-500/20 transition-all cursor-pointer disabled:opacity-60 shrink-0"
            >
              {detectingGps ? <Loader2 size={12} className="animate-spin" /> : <Navigation size={12} />}
              <span>{detectingGps ? 'Detecting...' : 'Update GPS'}</span>
            </button>
          </div>
        </div>

        {/* 3. QUICK ACCESS CARDS GRID */}
        <div className="grid grid-cols-2 gap-3">
          
          {/* Card 1: My Bookings */}
          <button 
            onClick={() => navigate('/bookings')}
            className="bg-white border border-slate-150 rounded-2xl p-3.5 flex items-center justify-between shadow-2xs hover:border-blue-200 transition-all cursor-pointer text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center shrink-0">
                <Calendar size={20} />
              </div>
              <div>
                <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 leading-tight">My Bookings</h4>
                <p className="text-[10px] sm:text-xs text-slate-400 font-semibold mt-0.5">Upcoming &amp; Previous Tokens</p>
              </div>
            </div>
            <ChevronRight size={14} className="text-slate-400 shrink-0" />
          </button>

          {/* Card 2: Medical Records */}
          <button 
            onClick={() => setIsMedicalRecordsOpen(true)}
            className="bg-white border border-slate-150 rounded-2xl p-3.5 flex items-center justify-between shadow-2xs hover:border-blue-200 transition-all cursor-pointer text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-purple-50 text-purple-600 rounded-xl flex items-center justify-center shrink-0">
                <FileText size={20} />
              </div>
              <div>
                <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 leading-tight">Medical Records</h4>
                <p className="text-[10px] sm:text-xs text-slate-400 font-semibold mt-0.5">Lab Reports, Prescriptions &amp; Documents</p>
              </div>
            </div>
            <ChevronRight size={14} className="text-slate-400 shrink-0" />
          </button>

        </div>

        {/* SETTINGS LIST MENU CARDS */}
        <div className="bg-white border border-slate-150 rounded-3xl p-2 shadow-2xs divide-y divide-slate-100">
          
          <button 
            onClick={() => setIsFavDoctorsOpen(true)}
            className="w-full p-3 flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer text-left rounded-xl"
          >
            <div className="flex items-center gap-3">
              <User size={18} className="text-blue-600" />
              <span className="text-xs sm:text-sm font-extrabold text-slate-800">Favourite Doctors</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-400">({savedDoctorObjects.length})</span>
              <ChevronRight size={14} className="text-slate-400" />
            </div>
          </button>

          <button
            onClick={() => navigate('/terms')}
            className="w-full p-3 flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer text-left rounded-xl"
          >
            <div className="flex items-center gap-3">
              <FileText size={18} className="text-slate-500" />
              <span className="text-xs sm:text-sm font-extrabold text-slate-800">Terms &amp; Conditions</span>
            </div>
            <ChevronRight size={14} className="text-slate-400" />
          </button>

          <button 
            onClick={() => navigate('/privacy')}
            className="w-full p-3 flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer text-left rounded-xl"
          >
            <div className="flex items-center gap-3">
              <Shield size={18} className="text-emerald-600" />
              <span className="text-xs sm:text-sm font-extrabold text-slate-800">Privacy Policy</span>
            </div>
            <ChevronRight size={14} className="text-slate-400" />
          </button>

          <button 
            onClick={() => {
              setDeleteConfirmText('');
              setIsDeleteModalOpen(true);
            }}
            className="w-full p-3 flex items-center justify-between hover:bg-red-50/60 transition-colors cursor-pointer text-left rounded-xl group"
          >
            <div className="flex items-center gap-3">
              <Trash2 size={18} className="text-red-500 group-hover:scale-110 transition-transform" />
              <div>
                <span className="text-xs sm:text-sm font-extrabold text-red-600 block">Delete Account</span>
                <span className="text-[10px] text-slate-400 font-medium">Permanently purge login credentials</span>
              </div>
            </div>
            <ChevronRight size={14} className="text-slate-400" />
          </button>

          <button 
            onClick={handleLogout}
            className="w-full p-3 flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer text-left rounded-xl"
          >
            <div className="flex items-center gap-3">
              <LogOut size={18} className="text-slate-600" />
              <span className="text-xs sm:text-sm font-extrabold text-slate-800">Logout</span>
            </div>
            <ChevronRight size={14} className="text-slate-400" />
          </button>

        </div>

      </div>

      {/* Modal Add Family Member */}
      <Modal isOpen={isAddFamilyOpen} onClose={() => setIsAddFamilyOpen(false)} title="Manage Family Members">
        <div className="space-y-4">
          
          {/* List of existing family members */}
          {(user?.familyMembers || []).length > 0 && (
            <div className="space-y-2 mb-4">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Registered Family Members</p>
              {(user?.familyMembers || []).map((member) => (
                <div key={member.id} className="flex justify-between items-center p-3 bg-slate-50 rounded-2xl border border-slate-100">
                  <div>
                    <span className="text-xs font-extrabold text-slate-800 block">{member.name}</span>
                    <span className="text-[10px] text-slate-400 font-semibold">{member.relationship} • {member.gender}, {member.age} yrs</span>
                  </div>
                  <button 
                    onClick={async () => {
                      const ok = await confirm({
                        title: 'Remove Family Member?',
                        message: `Remove ${member.name} (${member.relationship}) from your saved family members?`,
                        confirmText: 'Remove',
                        cancelText: 'Cancel',
                        variant: 'danger'
                      });
                      if (ok) removeFamilyMember(member.id);
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleAddFamily} className="space-y-3.5 text-left border-t border-slate-100 pt-3">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Add New Family Member</p>
            
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-700 uppercase">Full Name</label>
              <input 
                type="text"
                value={famName}
                onChange={(e) => setFamName(e.target.value)}
                placeholder="e.g. Maya Sharma"
                className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-blue-600 focus:bg-white transition-all"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-700 uppercase">Age (Years)</label>
                <input 
                  type="number"
                  value={famAge}
                  onChange={(e) => setFamAge(e.target.value)}
                  placeholder="e.g. 14"
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-blue-600 focus:bg-white transition-all"
                />
              </div>
              
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-700 uppercase">Gender</label>
                <select 
                  value={famGender}
                  onChange={(e) => setFamGender(e.target.value)}
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-blue-600 focus:bg-white transition-all"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-700 uppercase">Relationship</label>
              <select 
                value={famRel}
                onChange={(e) => setFamRel(e.target.value)}
                className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-blue-600 focus:bg-white transition-all"
              >
                <option value="Spouse">Spouse</option>
                <option value="Child">Child</option>
                <option value="Mother">Mother</option>
                <option value="Father">Father</option>
                <option value="Sibling">Sibling</option>
              </select>
            </div>

            <Button type="submit" variant="primary" fullWidth className="py-2.5 mt-2 rounded-xl text-xs font-bold">
              Register Family Member
            </Button>
          </form>
        </div>
      </Modal>

      {/* Modal Edit Profile */}
      <Modal isOpen={isEditProfileOpen} onClose={() => setIsEditProfileOpen(false)} title="Edit Customer Account Details">
        <form 
          onSubmit={async (e) => {
            e.preventDefault();
            setProfileFormError('');
            if (!editName.trim()) {
              setProfileFormError("Please enter your full name.");
              return;
            }
            setIsSavingProfile(true);
            try {
              await updateUserProfile({
                name: editName.trim(),
                phone: editPhone.trim(),
                email: editEmail.trim(),
                location: editLocation.trim(),
                avatar: editAvatar
              });
              setIsEditProfileOpen(false);
            } catch (err: any) {
              setProfileFormError(err?.message || "Failed to save profile changes.");
            } finally {
              setIsSavingProfile(false);
            }
          }} 
          className="space-y-4 text-left"
        >
          {profileFormError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs font-semibold flex items-start gap-2">
              <AlertTriangle size={15} className="shrink-0 mt-0.5 text-red-600" />
              <span>{profileFormError}</span>
            </div>
          )}
          {/* Profile Photo Editor inside Modal */}
          <div className="flex items-center gap-3.5 p-3 rounded-2xl bg-slate-50 border border-slate-200">
            <div className="relative w-14 h-14 rounded-full border-2 border-white shadow-sm overflow-hidden bg-blue-50 shrink-0">
              <img
                src={resolveAvatarSrc(editAvatar, editName || user.name)}
                alt={editName || user.name}
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = getInitialsAvatarUrl(editName || user.name);
                }}
              />
              {uploadingAvatar && (
                <div className="absolute inset-0 bg-slate-900/50 flex items-center justify-center">
                  <Loader2 size={16} className="text-white animate-spin" />
                </div>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-extrabold text-slate-800">Profile Photo</p>
              <p className="text-[10px] text-slate-500 font-medium">Stored securely in AWS S3</p>
              <div className="flex items-center gap-2 mt-1.5">
                <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold cursor-pointer transition-colors">
                  <Camera size={11} />
                  <span>{uploadingAvatar ? 'Uploading...' : (editAvatar ? 'Change Photo' : 'Upload Photo')}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingAvatar}
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      await handleAvatarUpload(file, false);
                    }}
                  />
                </label>
                {editAvatar && !uploadingAvatar && (
                  <button
                    type="button"
                    onClick={() => setEditAvatar('')}
                    className="inline-flex items-center gap-0.5 text-[10px] font-bold text-red-600 hover:text-red-700 cursor-pointer bg-transparent border-none p-1"
                  >
                    <X size={11} /> Remove
                  </button>
                )}
              </div>
              {avatarError && (
                <p className="text-[10px] font-bold text-red-600 mt-1">{avatarError}</p>
              )}
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-700 uppercase">Full Name</label>
            <input 
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-blue-600 focus:bg-white transition-all"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-700 uppercase">Mobile Number</label>
            <input 
              type="tel"
              value={editPhone}
              onChange={(e) => setEditPhone(e.target.value)}
              className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-blue-600 focus:bg-white transition-all"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-700 uppercase">Email Address</label>
            <input 
              type="email"
              value={editEmail}
              onChange={(e) => {
                setEditEmail(e.target.value);
                if (profileFormError) setProfileFormError('');
              }}
              placeholder="name@gmail.com (also enables Google Sign-In)"
              className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-blue-600 focus:bg-white transition-all"
            />
            <p className="text-[9.5px] text-slate-400 font-medium">
              Updating your Gmail ID here automatically links it for Sign In with Google.
            </p>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-bold text-slate-700 uppercase">Customer Area / City (For Real-Time Distance)</label>
              <button
                type="button"
                onClick={() => {
                  setDetectingGps(true);
                  detectAndSetLocation();
                  setTimeout(() => {
                    setDetectingGps(false);
                    setEditLocation(localStorage.getItem('insta_location') || 'Koramangala, Bengaluru');
                  }, 2000);
                }}
                className="text-[10px] text-blue-600 font-extrabold flex items-center gap-1 hover:underline cursor-pointer"
              >
                {detectingGps ? <Loader2 size={10} className="animate-spin" /> : <Navigation size={10} />}
                <span>Auto-Detect GPS</span>
              </button>
            </div>
            <div className="relative">
              <input 
                type="text"
                value={editLocation}
                onChange={(e) => setEditLocation(e.target.value)}
                placeholder="e.g. Indiranagar, Bengaluru or Gachibowli, Hyderabad"
                className="w-full pl-8 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-blue-600 focus:bg-white transition-all"
              />
              <MapPin size={13} className="text-slate-400 absolute left-2.5 top-2.5" />
            </div>
            <p className="text-[9.5px] text-slate-400 font-medium">
              Geocodes coordinates to calculate live driving distance to nearby hospital OPDs.
            </p>
          </div>

          <Button 
            type="submit" 
            variant="primary" 
            fullWidth 
            disabled={isSavingProfile}
            className="py-2.5 mt-2 rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
          >
            {isSavingProfile ? (
              <>
                <Loader2 size={13} className="animate-spin" />
                <span>Saving to AWS Cloud...</span>
              </>
            ) : (
              <span>Save Account &amp; Update Hospital Distance</span>
            )}
          </Button>
        </form>
      </Modal>

      {/* Favourite Doctors Modal */}
      <Modal isOpen={isFavDoctorsOpen} onClose={() => setIsFavDoctorsOpen(false)} title="Favourite Doctors">
        <div className="space-y-3 py-2 text-left">
          {savedDoctorObjects.length > 0 ? (
            savedDoctorObjects.map(({ hospital, ...doc }) => (
              <div key={doc.id} className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl flex items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center gap-3 min-w-0">
                  <img 
                    src={doc.image} 
                    alt={doc.name}
                    className="w-12 h-12 rounded-full object-cover shrink-0 border border-blue-100 bg-white"
                    onError={(e) => { (e.target as HTMLImageElement).src = "https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=400&auto=format&fit=crop&q=80"; }}
                  />
                  <div className="min-w-0">
                    <h4 className="font-extrabold text-slate-900 text-xs truncate">{doc.name}</h4>
                    <p className="text-[10px] text-blue-600 font-extrabold">{doc.specialty}</p>
                    <p className="text-[9px] text-slate-500 font-medium truncate">{hospital.name}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button 
                    onClick={() => {
                      setIsFavDoctorsOpen(false);
                      navigate(`/book/${hospital.id}/${doc.id}`);
                    }}
                    className="bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-extrabold px-3 py-1.5 rounded-xl cursor-pointer shadow-xs transition-colors"
                  >
                    Book Token
                  </button>
                  <button 
                    onClick={() => toggleSaveDoctor(doc.id)}
                    className="p-1.5 text-red-500 hover:bg-red-50 rounded-xl cursor-pointer transition-colors"
                    title="Remove from favorites"
                  >
                    <Heart size={16} className="fill-red-500" />
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="text-center py-8 text-slate-400">
              <User size={32} className="mx-auto mb-2 opacity-50 text-blue-500" />
              <p className="text-xs font-bold text-slate-600">No favourite doctors added yet</p>
              <p className="text-[10px] mt-1 text-slate-400">Tap the heart icon on any doctor profile to save them here.</p>
            </div>
          )}
        </div>
      </Modal>

      {/* Medical Records Modal */}
      <Modal isOpen={isMedicalRecordsOpen} onClose={() => setIsMedicalRecordsOpen(false)} title="Health Records">
        <HealthRecordsVault isModal onClose={() => setIsMedicalRecordsOpen(false)} />
      </Modal>

      {/* Delete Account Confirmation Modal */}
      <Modal 
        isOpen={isDeleteModalOpen} 
        onClose={() => !isDeletingAccount && setIsDeleteModalOpen(false)} 
        title="Delete Account Confirmation"
      >
        <div className="py-2 text-left space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-100 text-red-600 flex items-center justify-center mx-auto shadow-inner">
            <AlertTriangle size={26} />
          </div>

          <div className="text-center space-y-1">
            <h3 className="text-base font-black text-slate-900">Are you absolutely sure?</h3>
            <p className="text-xs text-slate-500 font-medium">
              This action permanently removes your login credentials and personal profile identity from InstaToken.
            </p>
          </div>

          {/* Compliance & Audit Policy Details */}
          <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-3.5 space-y-2.5 text-xs">
            <div className="flex items-start gap-2.5">
              <div className="w-2 h-2 rounded-full bg-red-500 mt-1.5 shrink-0" />
              <p className="text-slate-700 font-medium">
                <strong className="text-slate-900 font-bold">Deleted immediately:</strong> Your phone/email login access, password, active sessions, and personal profile information.
              </p>
            </div>
            <div className="flex items-start gap-2.5">
              <div className="w-2 h-2 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
              <p className="text-slate-700 font-medium">
                <strong className="text-slate-900 font-bold">Preserved for audit:</strong> Past consultation tokens, payment transaction receipts, and hospital revenue records remain archived in hospital &amp; admin ledgers for healthcare compliance and statutory accounting.
              </p>
            </div>
          </div>

          {/* User Confirmation Input */}
          <div className="space-y-1.5 pt-1">
            <label className="block text-xs font-bold text-slate-700">
              Type <span className="font-mono text-red-600 font-black px-1.5 py-0.5 bg-red-50 rounded border border-red-200 select-all">confirm me</span> to proceed:
            </label>
            <input 
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="confirm me"
              disabled={isDeletingAccount}
              autoFocus
              className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold focus:outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 transition-all font-mono placeholder:text-slate-300"
            />
          </div>

          {/* Actions */}
          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => {
                setDeleteConfirmText('');
                setIsDeleteModalOpen(false);
              }}
              disabled={isDeletingAccount}
              className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer border-none"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDeleteAccount}
              disabled={deleteConfirmText.trim().toLowerCase() !== 'confirm me' || isDeletingAccount}
              className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-extrabold rounded-xl transition-all cursor-pointer shadow-md shadow-red-500/20 flex items-center justify-center gap-1.5 border-none"
            >
              {isDeletingAccount ? (
                <>
                  <Loader2 size={13} className="animate-spin" />
                  <span>Deleting Account...</span>
                </>
              ) : (
                <>
                  <Trash2 size={13} />
                  <span>Permanently Delete</span>
                </>
              )}
            </button>
          </div>
        </div>
      </Modal>

    </div>
  );
};
