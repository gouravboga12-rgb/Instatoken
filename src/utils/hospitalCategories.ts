export interface HospitalCategoryOption {
  id?: string;
  value: string;
  label: string;
  aliases: string[];
  icon?: string;
  active?: boolean;
  sort_order?: number;
}

export const HOSPITAL_CATEGORIES: HospitalCategoryOption[] = [
  { value: 'Multi Speciality', label: 'Multi Speciality Hospital', aliases: ['multi', 'multispeciality', 'multispecialty', 'general medicine'] },
  { value: 'Super Speciality', label: 'Super Speciality Hospital', aliases: ['super', 'superspeciality', 'tertiary'] },
  { value: 'General Hospital', label: 'General Hospital', aliases: ['general', 'general medicine', 'physician'] },
  { value: 'General Clinic / Polyclinic', label: 'General Clinic / Polyclinic', aliases: ['clinic', 'polyclinic', 'general medicine', 'family medicine'] },
  { value: 'Children Hospital', label: 'Children / Pediatrics Hospital', aliases: ['children', 'pediatric', 'pediatrics', 'paediatric', 'paediatrics', 'child', 'neonatal', 'nicu'] },
  { value: 'Maternity & Gynecology', label: 'Maternity & Gynecology Hospital', aliases: ['maternity', 'gynecology', 'gynaecology', 'obstetrics', 'obgyn', 'women'] },
  { value: 'Eye Hospital', label: 'Eye Hospital (Ophthalmology)', aliases: ['eye', 'ophthalmology', 'vision', 'retina', 'cataract'] },
  { value: 'Dental Clinic', label: 'Dental Clinic / Hospital', aliases: ['dental', 'dentist', 'orthodontics', 'oral'] },
  { value: 'Cardiology', label: 'Cardiology / Heart Hospital', aliases: ['cardiology', 'heart', 'cardiac'] },
  { value: 'Orthopedic Hospital', label: 'Orthopedic & Joint Care', aliases: ['orthopedic', 'orthopedics', 'ortho', 'bone', 'joint', 'spine'] },
  { value: 'Neurology & Spine', label: 'Neurology & Neurosurgery', aliases: ['neurology', 'neuro', 'brain', 'spine', 'neurosurgery'] },
  { value: 'Dermatology & Skin Clinic', label: 'Dermatology / Skin & Hair Clinic', aliases: ['dermatology', 'skin', 'hair', 'cosmetology'] },
  { value: 'ENT Hospital', label: 'ENT (Ear, Nose & Throat)', aliases: ['ent', 'ear', 'nose', 'throat', 'otolaryngology'] },
  { value: 'Gastroenterology', label: 'Gastroenterology & Liver Care', aliases: ['gastro', 'gastroenterology', 'liver', 'digestive'] },
  { value: 'Urology & Nephrology', label: 'Urology, Kidney & Dialysis Care', aliases: ['urology', 'nephrology', 'kidney', 'dialysis', 'renal'] },
  { value: 'Oncology / Cancer Care', label: 'Oncology / Cancer Hospital', aliases: ['oncology', 'cancer', 'chemotherapy', 'radiation'] },
  { value: 'Pulmonology & Chest Care', label: 'Pulmonology & Chest Hospital', aliases: ['pulmonology', 'chest', 'respiratory', 'lungs', 'asthma'] },
  { value: 'Diabetology & Endocrinology', label: 'Diabetes & Endocrinology Clinic', aliases: ['diabetes', 'diabetology', 'endocrinology', 'thyroid'] },
  { value: 'Psychiatry & Mental Health', label: 'Psychiatry & Mental Wellness', aliases: ['psychiatry', 'mental', 'psychology', 'counseling'] },
  { value: 'IVF & Fertility Center', label: 'IVF & Fertility Center', aliases: ['ivf', 'fertility', 'reproductive'] },
  { value: 'Physiotherapy & Rehab', label: 'Physiotherapy & Rehabilitation', aliases: ['physiotherapy', 'physio', 'rehab', 'rehabilitation'] },
  { value: 'Diagnostic & Pathology', label: 'Diagnostic & Pathology Center', aliases: ['diagnostic', 'diagnostics', 'pathology', 'lab', 'scan', 'imaging'] },
  { value: 'Ayurveda / Homeopathy (AYUSH)', label: 'Ayurveda / Homeopathy / Unani', aliases: ['ayurveda', 'homeopathy', 'unani', 'siddha', 'ayush', 'naturopathy'] },
  { value: 'Emergency & Trauma Center', label: 'Emergency & Trauma Center', aliases: ['emergency', 'trauma', 'critical care', 'icu'] },
  { value: 'Surgical & Laparoscopy', label: 'Surgical & Laparoscopy Hospital', aliases: ['surgery', 'surgical', 'laparoscopy'] },
];

const norm = (str?: string) => (str || '').toLowerCase().replace(/[^a-z0-9]/g, '');

export function matchesHospitalCategoryOrSpecialty(
  hospital: any,
  selected: string,
  categoriesList?: HospitalCategoryOption[]
): boolean {
  if (!selected || selected === 'All') return true;
  const selLower = selected.toLowerCase().trim();
  const selNorm = norm(selected);
  const hCat = (hospital?.category || hospital?.type || '').toLowerCase().trim();
  const hCatNorm = norm(hCat);

  if (hCat === selLower || hCatNorm === selNorm || (selNorm.length >= 3 && (hCatNorm.includes(selNorm) || selNorm.includes(hCatNorm)))) {
    return true;
  }

  // Match across active/seeded categories + aliases
  const activeCatalog = (categoriesList && categoriesList.length > 0) ? categoriesList : HOSPITAL_CATEGORIES;
  for (const opt of activeCatalog) {
    const optNorm = norm(opt.value);
    const labelNorm = norm(opt.label);
    const groupTerms = [optNorm, labelNorm, ...(opt.aliases || []).map(norm)].filter(Boolean);
    const selInGroup = groupTerms.some(t => t === selNorm || (t.length >= 3 && selNorm.includes(t)) || (selNorm.length >= 3 && t.includes(selNorm)));
    const catInGroup = groupTerms.some(t => t === hCatNorm || (t.length >= 3 && hCatNorm.includes(t)) || (hCatNorm.length >= 3 && t.includes(hCatNorm)));
    if (selInGroup && catInGroup) {
      return true;
    }
  }

  // Check departments & doctors specialties
  if (Array.isArray(hospital?.departments)) {
    const deptMatch = hospital.departments.some((d: any) => {
      const dn = norm(d?.name);
      return dn === selNorm || (selNorm.length >= 3 && dn.includes(selNorm));
    });
    if (deptMatch) return true;
  }

  if (Array.isArray(hospital?.doctors)) {
    const docMatch = hospital.doctors.some((d: any) => {
      const sp = norm(d?.specialty);
      return sp === selNorm || (selNorm.length >= 3 && sp.includes(selNorm));
    });
    if (docMatch) return true;
  }

  return false;
}
