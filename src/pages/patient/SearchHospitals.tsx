import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { getHospitalSVGImage } from '../../utils/mockData';
import { HOSPITAL_CATEGORIES, matchesHospitalCategoryOrSpecialty } from '../../utils/hospitalCategories';
import { calculateDistanceKm } from '../../utils/googleMaps';
import { Card } from '../../components/ui/Card';
import { Search, MapPin, Star, ArrowLeft, Compass, Navigation, Bell } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';

interface SearchHospitalsProps {
  onHospitalSelect: (id: string) => void;
  defaultFilter?: string;
}

export const SearchHospitals: React.FC<SearchHospitalsProps> = ({ 
  onHospitalSelect, 
  defaultFilter = '' 
}) => {
  const { hospitals, searchRadiusKm, setSearchRadiusKm, userCoords, currentLocation, addNotification, hospitalCategories } = useApp();
  const [notified, setNotified] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Search and filter states
  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [selectedSpecialty, setSelectedSpecialty] = useState(searchParams.get('specialty') || 'All');
  const [activeFilter, setActiveFilter] = useState<string>(defaultFilter || searchParams.get('filter') || 'all');
  const [radiusFilter, setRadiusFilter] = useState<number>(searchRadiusKm || 50);
  
  useEffect(() => {
    const q = searchParams.get('q');
    const specialty = searchParams.get('specialty');
    const filter = searchParams.get('filter');
    if (q !== null) setQuery(q);
    if (specialty !== null) setSelectedSpecialty(specialty);
    if (filter !== null) setActiveFilter(filter);
  }, [searchParams]);

  // Available specialties & hospital types dynamically derived from registered hospitals + full catalog
  const specialties = React.useMemo(() => {
    const set = new Set<string>();
    hospitals.forEach(h => {
      if (h.category) set.add(h.category);
      if (Array.isArray(h.departments)) {
        h.departments.forEach(d => {
          if (d && d.name) set.add(d.name);
        });
      }
    });
    const coreSpecs = ['Multi Speciality', 'Cardiology', 'Neurology', 'Orthopedics', 'Pediatrics', 'Gynecology', 'General Medicine', 'Ophthalmology', 'Dental'];
    coreSpecs.forEach(item => set.add(item));
    (hospitalCategories && hospitalCategories.length > 0 ? hospitalCategories : HOSPITAL_CATEGORIES).forEach(opt => set.add(opt.value));
    return ['All', ...Array.from(set)];
  }, [hospitals, hospitalCategories]);

  const normalizeSearch = (str: string) => {
    return (str || '')
      .toLowerCase()
      .replace(/gandhi/g, 'gandi')
      .replace(/hospital[s]?/g, '')
      .replace(/dr\.?\s*/g, 'dr ')
      .replace(/[^a-z0-9]/g, '');
  };

  // Filter & sort logic
  const getFilteredHospitals = () => {
    const locTokens = (currentLocation || '')
      .toLowerCase()
      .replace(/karnool|kurnol/g, 'kurnool')
      .replace(/bangalore/g, 'bengaluru')
      .split(/[,\s]+/)
      .map(s => s.replace(/[^a-z0-9]/g, ''))
      .filter(s => s.length >= 3);

    let list = hospitals.map(h => {
      const hasCoords = Boolean(h.lat && h.lng && Number(h.lat) !== 0 && Number(h.lng) !== 0);
      const hCity = (h.city || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const hAddr = (h.address || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const cityMatch = locTokens.some(tok => (hCity && (hCity.includes(tok) || tok.includes(hCity))) || (hAddr && hAddr.includes(tok)));

      let dynamicDistance = h.distance;
      if (userCoords && hasCoords) {
        dynamicDistance = calculateDistanceKm(userCoords.lat, userCoords.lng, Number(h.lat), Number(h.lng));
      } else if (!hasCoords) {
        dynamicDistance = cityMatch ? 5 : 9999;
      }
      return { ...h, distance: dynamicDistance };
    });

    const hasTextQuery = !!query.trim();

    // 1. Text search (name, address, category, doctors) with phonetic/alias support (Gandhi <-> Gandi)
    if (hasTextQuery) {
      const qLower = query.toLowerCase().trim();
      const qNorm = normalizeSearch(query);
      const qWords = qLower.split(/\s+/).filter(Boolean);

      list = list.filter(h => {
        const hName = (h.name || '').toLowerCase();
        const hNorm = normalizeSearch(h.name);
        const hAddr = (h.address || '').toLowerCase();
        const hCity = (h.city || '').toLowerCase();
        const hCat = (h.category || '').toLowerCase();

        // Exact, substring or normalized match
        if (
          hName.includes(qLower) || 
          hNorm.includes(qNorm) || 
          (qNorm.length >= 3 && hNorm.includes(qNorm)) || 
          (hNorm.length >= 3 && qNorm.includes(hNorm)) ||
          hAddr.includes(qLower) || 
          hCity.includes(qLower) || 
          hCat.includes(qLower) ||
          matchesHospitalCategoryOrSpecialty(h, query, hospitalCategories)
        ) {
          return true;
        }

        // Multi-word check (e.g. "Gandhi Hospital" matches "Gandi Hospital")
        const wordMatch = qWords.every(w => {
          const wNorm = normalizeSearch(w);
          return (
            hName.includes(w) || 
            (wNorm.length >= 3 && hNorm.includes(wNorm)) || 
            hAddr.includes(w) || 
            hCat.includes(w)
          );
        });
        if (wordMatch) return true;

        // Doctor search (e.g. Dr.Mamitha or Heart Specialist)
        return (h.doctors || []).some(d => {
          const dName = (d.name || '').toLowerCase();
          const dNorm = normalizeSearch(d.name);
          const dSpec = (d.specialty || '').toLowerCase();
          return (
            dName.includes(qLower) || 
            (qNorm.length >= 3 && dNorm.includes(qNorm)) || 
            dSpec.includes(qLower)
          );
        });
      });
    }

    // 2. Specialty / Hospital Type filter (handles category + dynamic Admin aliases)
    if (selectedSpecialty !== 'All') {
      list = list.filter(h => matchesHospitalCategoryOrSpecialty(h, selectedSpecialty, hospitalCategories));
    }

    // 3. Radius filter (If user typed a search query, never hide matching hospitals outside the radius)
    if (!hasTextQuery && radiusFilter > 0) {
      list = list.filter(h => h.distance <= radiusFilter);
    } else if (hasTextQuery && radiusFilter > 0) {
      const withinRadius = list.filter(h => h.distance <= radiusFilter);
      if (withinRadius.length > 0) {
        list = withinRadius;
      }
    }

    // 4. Sorting
    if (activeFilter === 'nearby') {
      list.sort((a, b) => a.distance - b.distance);
    } else if (activeFilter === 'top-rated') {
      list.sort((a, b) => b.rating - a.rating);
    } else if (activeFilter === 'short-wait') {
      list.sort((a, b) => {
        const aWait = a.baseWaitingTime + a.doctors.reduce((acc, doc) => acc + Math.max(0, doc.nextAvailableToken - doc.currentQueue - 1) * doc.estimatedWaitPerPatient, 0) / (a.doctors.length || 1);
        const bWait = b.baseWaitingTime + b.doctors.reduce((acc, doc) => acc + Math.max(0, doc.nextAvailableToken - doc.currentQueue - 1) * doc.estimatedWaitPerPatient, 0) / (b.doctors.length || 1);
        return aWait - bWait;
      });
    } else if (activeFilter === 'lowest-fee') {
      list.sort((a, b) => {
        const aMin = Math.min(...a.doctors.map(d => d.consultationFee), 500);
        const bMin = Math.min(...b.doctors.map(d => d.consultationFee), 500);
        return aMin - bMin;
      });
    } else if (activeFilter === 'emergency') {
      list = list.filter(h => h.facilities.includes("24/7 Emergency") || h.facilities.includes("24/7 Emergency Care") || h.facilities.includes("24/7 Neonatal Emergency"));
    } else if (hasTextQuery) {
      list.sort((a, b) => a.distance - b.distance);
    }

    return list;
  };

  const filteredHospitals = getFilteredHospitals();

  return (
    <div className="pb-24 bg-slate-50 min-h-screen md:bg-transparent md:min-h-0 md:pb-6">
      
      {/* Mobile Search Header */}
      <div className="sticky top-0 bg-white/95 backdrop-blur-md px-4 pt-3.5 pb-3 border-b border-slate-100 z-30 space-y-2.5 md:hidden">
        <div className="flex items-center gap-3">
          <button 
            onClick={() => navigate(-1)}
            className="p-2 rounded-xl hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="relative flex-1">
            <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input 
              type="text"
              placeholder="Search hospital or doctor..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-100 rounded-xl text-sm focus:outline-none focus:border-blue-500 focus:bg-white transition-all"
            />
          </div>
        </div>

        {/* Mobile Sorting & Radius Pills */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wide shrink-0">Radius:</span>
            {[
              { val: 10, label: '10 km' },
              { val: 25, label: '25 km' },
              { val: 50, label: '50 km (Nearby)' },
              { val: 100, label: '100 km' },
              { val: 0, label: 'All' }
            ].map(r => (
              <button
                key={r.val}
                onClick={() => {
                  setRadiusFilter(r.val);
                  setSearchRadiusKm(r.val);
                }}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold shrink-0 cursor-pointer border ${
                  radiusFilter === r.val
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 text-slate-600 border-slate-200'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div className="flex gap-2 overflow-x-auto no-scrollbar py-1">
            {['all', 'nearby', 'top-rated', 'short-wait', 'lowest-fee'].map((f) => (
              <button
                key={f}
                onClick={() => setActiveFilter(f)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer border uppercase tracking-wider text-[9px] ${
                  activeFilter === f 
                    ? 'bg-blue-600 text-white border-blue-600' 
                    : 'bg-white text-slate-500 border-slate-100'
                }`}
              >
                {f.replace('-', ' ')}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Desktop Search & Sidebar Container */}
      <div className="flex flex-col md:flex-row gap-6 mt-4 md:mt-0">
        
        {/* Left Filter Sidebar (Desktop Only) */}
        <div className="hidden md:block w-64 shrink-0 bg-white border border-slate-100 rounded-3xl p-5 shadow-xs h-fit sticky top-20">
          {/* Radius Filter */}
          <div className="mb-6">
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide mb-2.5 flex items-center justify-between">
              <span>Location Radius</span>
              <Compass size={14} className="text-blue-600" />
            </h3>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { val: 10, label: '10 km' },
                { val: 25, label: '25 km' },
                { val: 50, label: '50 km' },
                { val: 100, label: '100 km' },
                { val: 0, label: 'All Cities' }
              ].map(r => (
                <button
                  key={r.val}
                  onClick={() => {
                    setRadiusFilter(r.val);
                    setSearchRadiusKm(r.val);
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold text-center transition-all cursor-pointer border ${
                    radiusFilter === r.val
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide mb-4">Sorting Filter</h3>
          
          <div className="space-y-2 mb-6">
            {[
              { id: 'all', label: 'Recommended' },
              { id: 'nearby', label: 'Nearest Distance' },
              { id: 'top-rated', label: 'Highest Rated' },
              { id: 'short-wait', label: 'Shortest Waiting' },
              { id: 'lowest-fee', label: 'Lowest Consulting Fee' },
              { id: 'emergency', label: 'Emergency Facilities' }
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setActiveFilter(f.id)}
                className={`w-full text-left px-3 py-2 text-xs rounded-xl font-semibold transition-colors flex items-center justify-between cursor-pointer ${
                  activeFilter === f.id ? 'bg-blue-50 text-blue-600' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {f.label}
                {activeFilter === f.id && <span className="w-1.5 h-1.5 bg-blue-600 rounded-full" />}
              </button>
            ))}
          </div>

          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide mb-4">Specialties</h3>
          <div className="space-y-1.5">
            {specialties.map((spec) => (
              <button
                key={spec}
                onClick={() => setSelectedSpecialty(spec)}
                className={`w-full text-left px-3 py-1.5 text-xs rounded-xl font-semibold transition-all cursor-pointer ${
                  selectedSpecialty === spec ? 'bg-slate-800 text-white' : 'text-slate-500 hover:bg-slate-50'
                }`}
              >
                {spec}
              </button>
            ))}
          </div>
        </div>

        {/* Right Search Result List */}
        <div className="flex-1 px-5 md:px-0">
          
          {/* Desktop Search Header */}
          <div className="hidden md:flex items-center justify-between gap-4 mb-5">
            <div className="relative max-w-md w-full">
              <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
              <input 
                type="text"
                placeholder="Search hospital or doctor..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full pl-11 pr-4 py-2.5 bg-white border border-slate-100 rounded-2xl shadow-sm text-sm focus:outline-none focus:border-blue-500 transition-all"
              />
            </div>
            <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
              {filteredHospitals.length} centers found
            </p>
          </div>

          {/* Mobile Specialties Slider */}
          <div className="mb-4 md:hidden">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2">Filter by Specialty</label>
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2">
              {specialties.map((spec) => (
                <button
                  key={spec}
                  onClick={() => setSelectedSpecialty(spec)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer transition-all ${selectedSpecialty === spec ? 'bg-slate-800 text-white' : 'bg-white border border-slate-100 text-slate-600'}`}
                >
                  {spec}
                </button>
              ))}
            </div>
          </div>

          <p className="text-xs text-slate-400 font-semibold mb-4 md:hidden">
            Showing {filteredHospitals.length} hospitals found
          </p>

          {/* Hospital Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredHospitals.length > 0 ? (
              filteredHospitals.map((hosp) => (
                <Card 
                    key={hosp.id} 
                    hoverable 
                    padding="none" 
                    onClick={() => onHospitalSelect(hosp.id)}
                    className="overflow-hidden bg-white border border-slate-150 rounded-3xl shadow-2xs cursor-pointer flex flex-col justify-between h-full"
                  >
                    {/* Image Container with Badges Overlay */}
                    <div className="h-40 sm:h-44 w-full relative bg-slate-100">
                      <img 
                        src={hosp.image} 
                        alt={hosp.name} 
                        className="w-full h-full object-cover"
                        onError={(e) => { (e.target as HTMLImageElement).src = getHospitalSVGImage(hosp.name); }}
                      />
                      {/* Gradient Overlay for text readability */}
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />
                      
                      {/* Top Row: Verified Badge (Left) & Star Rating (Right) */}
                      <div className="absolute top-3 left-3 right-3 flex justify-between items-center">
                        <span className="bg-white/95 backdrop-blur-md text-emerald-700 font-extrabold text-[9px] px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-sm border border-emerald-50">
                          <span className="w-3 h-3 bg-emerald-500 text-white rounded-full text-[7px] font-black inline-flex items-center justify-center">✓</span>
                          Verified
                        </span>
                        
                        <span className="bg-black/40 backdrop-blur-md text-white font-extrabold text-[9px] px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-sm border border-white/10">
                          <Star size={10} className="fill-amber-400 text-amber-400" />
                          <span>{hosp.rating}</span>
                        </span>
                      </div>

                      {/* Bottom Text Overlay: Hospital Name & Address */}
                      <div className="absolute bottom-3 left-3 right-3 text-white">
                        <h4 className="font-extrabold text-sm tracking-tight truncate leading-none">
                          {hosp.name}
                        </h4>
                        <p className="text-[10px] text-slate-200 font-medium truncate mt-1">
                          {hosp.address}
                        </p>
                      </div>
                    </div>

                    {/* Bottom Details area */}
                    <div className="p-3.5 flex-1 flex flex-col justify-between">
                      {/* Category & Distance row */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="bg-blue-50/90 text-blue-700 font-black text-[11.5px] sm:text-xs px-3 py-1 rounded-xl border border-blue-200/80 shadow-2xs">
                          {hosp.category}
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50/90 text-blue-700 border border-blue-200/80 text-[11px] font-extrabold shadow-2xs">
                          <MapPin size={13} className="text-blue-600 shrink-0" />
                          <span>{hosp.distance} km away</span>
                        </span>
                      </div>
                    </div>

                    {/* Doctor preview strip */}
                    <div className="bg-slate-50/80 px-3 sm:px-4 py-2.5 border-t border-slate-100 flex items-center justify-between gap-1.5 sm:gap-2">
                      <span className="text-[11px] sm:text-xs text-slate-500 font-bold tracking-tight truncate min-w-0">
                        {hosp.doctors.length} {hosp.doctors.length === 1 ? 'Doctor' : 'Doctors'} Available
                      </span>
                      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        <a 
                          href={hosp.lat && hosp.lng 
                            ? `https://www.google.com/maps/dir/?api=1&destination=${hosp.lat},${hosp.lng}`
                            : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(hosp.name + ' ' + hosp.address)}`
                          } 
                          target="_blank" 
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="text-[11px] sm:text-xs font-bold text-slate-600 hover:text-blue-600 bg-white border border-slate-200 hover:border-blue-300 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl flex items-center gap-1 transition-all cursor-pointer shrink-0"
                          title="Open in Google Maps"
                        >
                          <Navigation size={11} className="text-blue-600 fill-blue-600" />
                          <span>Map</span>
                        </a>
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            onHospitalSelect(hosp.id);
                          }}
                          className="text-[11px] sm:text-xs text-white font-extrabold bg-blue-600 hover:bg-blue-700 px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl flex items-center gap-1 cursor-pointer shadow-sm shadow-blue-500/25 hover:shadow-blue-500/40 transition-all hover:scale-105 active:scale-95 shrink-0 whitespace-nowrap"
                        >
                          Book Token Now
                        </button>
                      </div>
                    </div>
                  </Card>
              ))
            ) : (
              <div className="col-span-2 bg-white rounded-3xl border border-slate-150 p-6 sm:p-8 flex flex-col items-center text-center shadow-sm">
                <div className="w-full max-w-sm mb-4">
                  <img 
                    src="/coming-soon-hospital.png" 
                    alt="We're Coming Soon" 
                    className="w-full h-auto object-contain mx-auto"
                  />
                </div>

                <h3 className="text-2xl font-black text-slate-900 tracking-tight font-heading">
                  We're <span className="text-blue-600">Coming Soon!</span>
                </h3>

                <p className="text-slate-500 text-xs sm:text-sm leading-relaxed max-w-md mt-2 font-medium">
                  InstaToken is currently available in selected cities.<br className="hidden sm:inline" />
                  We are expanding rapidly across India.<br className="hidden sm:inline" />
                  We haven't partnered with hospitals in <strong>{currentLocation || 'this city'}</strong> yet.<br />
                  Be the first to know when we launch.
                </p>

                <div className="w-full max-w-xs space-y-2.5 mt-6">
                  <button 
                    type="button"
                    onClick={() => {
                      setNotified(true);
                      addNotification("Notification Registered!", `We will alert you as soon as InstaToken launches in ${currentLocation || 'your area'}.`, "success");
                    }}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white font-extrabold py-3 px-4 text-xs rounded-2xl flex items-center justify-center gap-2 shadow-md shadow-blue-500/20 cursor-pointer transition-all active:scale-95"
                  >
                    <Bell size={16} />
                    <span>{notified ? "You'll be notified! ✓" : "Notify Me"}</span>
                  </button>

                  <button 
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setSelectedSpecialty('All');
                      setActiveFilter('all');
                      navigate('/');
                    }}
                    className="w-full bg-white border-2 border-blue-600 text-blue-600 hover:bg-blue-50 font-extrabold py-3 px-4 text-xs rounded-2xl flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-95"
                  >
                    <MapPin size={16} />
                    <span>Change Location</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

      </div>

    </div>
  );
};
