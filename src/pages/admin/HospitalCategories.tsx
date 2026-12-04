import React, { useState, useEffect, useMemo } from 'react';
import {
  Layers, Plus, Edit2, Trash2, Search, CheckCircle2, X, Loader2, RefreshCw, AlertCircle, Building2
} from 'lucide-react';
import { HOSPITAL_CATEGORIES, type HospitalCategoryOption } from '../../utils/hospitalCategories';
import { broadcastGlobalSync } from '../../utils/syncBus';
import { useApp } from '../../context/AppContext';
import { useConfirm } from '../../components/ui/ConfirmDialog';

export const HospitalCategories: React.FC = () => {
  const { hospitals } = useApp();
  const confirm = useConfirm();
  const [categories, setCategories] = useState<HospitalCategoryOption[]>(
    HOSPITAL_CATEGORIES.map((c, idx) => ({ ...c, id: `cat-seed-${idx}`, active: true, sort_order: idx + 1 }))
  );
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<HospitalCategoryOption | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [formValue, setFormValue] = useState('');
  const [formLabel, setFormLabel] = useState('');
  const [formIcon, setFormIcon] = useState('🏥');
  const [formAliases, setFormAliases] = useState('');
  const [formActive, setFormActive] = useState(true);

  const loadCategories = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/hospital-categories?all=true');
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.categories)) {
          setCategories(data.categories);
        }
      }
    } catch (e) {
      console.warn('Failed to fetch categories:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCategories();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(c =>
      c.value.toLowerCase().includes(q) ||
      c.label.toLowerCase().includes(q) ||
      (c.aliases || []).some(a => a.toLowerCase().includes(q))
    );
  }, [categories, search]);

  const countHospitalsUsing = (val: string) =>
    hospitals.filter(h => (h.category || (h as any).type || '').toLowerCase() === val.toLowerCase()).length;

  const openAddModal = () => {
    setEditing(null);
    setFormValue('');
    setFormLabel('');
    setFormIcon('🏥');
    setFormAliases('');
    setFormActive(true);
    setErrorMsg('');
    setShowModal(true);
  };

  const openEditModal = (cat: HospitalCategoryOption) => {
    setEditing(cat);
    setFormValue(cat.value);
    setFormLabel(cat.label);
    setFormIcon(cat.icon || '🏥');
    setFormAliases((cat.aliases || []).join(', '));
    setFormActive(cat.active !== false);
    setErrorMsg('');
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanVal = formValue.trim();
    const cleanLabel = (formLabel || cleanVal).trim();
    if (!cleanVal) {
      setErrorMsg('Please enter a Hospital Category Name.');
      return;
    }

    setSaving(true);
    try {
      const url = editing?.id
        ? `/api/hospital-categories/${encodeURIComponent(editing.id)}`
        : '/api/hospital-categories';
      const method = editing?.id ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          value: cleanVal,
          label: cleanLabel,
          icon: formIcon.trim() || '🏥',
          aliases: formAliases.split(',').map(s => s.trim()).filter(Boolean),
          active: formActive
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.message || 'Failed to save category.');
        return;
      }

      setShowModal(false);
      setSuccessMsg(editing ? `Updated category "${cleanVal}".` : `Added category "${cleanVal}" to registration & search.`);
      setTimeout(() => setSuccessMsg(''), 5000);
      await loadCategories();
      broadcastGlobalSync('HOSPITAL_CATEGORIES_UPDATED', data.category);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Network error saving category.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (cat: HospitalCategoryOption) => {
    const inUse = countHospitalsUsing(cat.value);
    const confirmText = inUse > 0
      ? `"${cat.value}" is currently used by ${inUse} hospital(s). Are you sure you want to delete this category?`
      : `Delete hospital category "${cat.value}"?`;
    if (!cat.id) return;
    const ok = await confirm({
      title: 'Delete Category?',
      message: confirmText,
      confirmText: 'Delete',
      cancelText: 'Cancel',
      variant: 'danger'
    });
    if (!ok) return;

    try {
      const res = await fetch(`/api/hospital-categories/${encodeURIComponent(cat.id)}`, { method: 'DELETE' });
      if (res.ok) {
        setCategories(prev => prev.filter(c => c.id !== cat.id));
        broadcastGlobalSync('HOSPITAL_CATEGORIES_UPDATED', { id: cat.id });
        setSuccessMsg(`Deleted category "${cat.value}".`);
        setTimeout(() => setSuccessMsg(''), 4000);
      }
    } catch (e) {
      alert('Failed to delete category.');
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <Layers size={20} />
            </div>
            <h2 className="text-xl font-black text-slate-900 tracking-tight">Hospital Types & Categories</h2>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-1">
            Manage all hospital categories shown on Hospital Registration, Hospital Settings, and Patient Search filters
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadCategories}
            className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border-none"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer border-none shadow-sm shadow-blue-500/20"
          >
            <Plus size={15} /> Add New Category
          </button>
        </div>
      </div>

      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold rounded-2xl flex items-center gap-2">
          <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Search Bar */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search hospital category, label, or keywords..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-500"
          />
        </div>
        <span className="text-xs font-extrabold text-slate-500">
          Showing {filtered.length} of {categories.length} categories
        </span>
      </div>

      {/* Categories Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-400">
                <th className="py-3 px-4">Icon & Category Name</th>
                <th className="py-3 px-4">Registration Display Label</th>
                <th className="py-3 px-4">Patient Search Keywords</th>
                <th className="py-3 px-4 text-center">Hospitals</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map(cat => {
                const count = countHospitalsUsing(cat.value);
                return (
                  <tr key={cat.id || cat.value} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-black text-slate-900">
                      <span className="mr-2 text-base">{cat.icon || '🏥'}</span>
                      {cat.value}
                    </td>
                    <td className="py-3 px-4 text-slate-600 font-semibold">{cat.label}</td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1">
                        {(cat.aliases || []).slice(0, 5).map((a, idx) => (
                          <span key={idx} className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold">
                            {a}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-black">
                        <Building2 size={10} /> {count}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                        cat.active !== false ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                      }`}>
                        {cat.active !== false ? 'Active' : 'Hidden'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(cat)}
                          className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer border-none bg-transparent"
                          title="Edit Category"
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(cat)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer border-none bg-transparent"
                          title="Delete Category"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Category Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md border border-slate-200 shadow-2xl overflow-hidden">
            <div className="bg-gradient-to-r from-blue-600 to-indigo-600 p-5 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-black">{editing ? 'Edit Hospital Category' : 'Add New Hospital Category'}</h3>
                <p className="text-[11px] text-blue-100 font-medium">Updates hospital registration, settings & patient search</p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer border-none"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4">
              <div className="grid grid-cols-4 gap-3">
                <div className="col-span-1">
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">Icon</label>
                  <input
                    type="text"
                    value={formIcon}
                    onChange={e => setFormIcon(e.target.value)}
                    placeholder="🏥"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-center text-base bg-slate-50 outline-none focus:border-blue-500"
                  />
                </div>
                <div className="col-span-3">
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">Category Name *</label>
                  <input
                    type="text"
                    value={formValue}
                    onChange={e => {
                      setFormValue(e.target.value);
                      if (!editing && !formLabel) setFormLabel(e.target.value);
                    }}
                    placeholder="e.g. Urology & Nephrology"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 bg-slate-50 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1">Dropdown Display Label</label>
                <input
                  type="text"
                  value={formLabel}
                  onChange={e => setFormLabel(e.target.value)}
                  placeholder="e.g. Urology, Kidney & Dialysis Care"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-slate-50 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1">
                  Patient Search Keywords / Aliases (comma separated)
                </label>
                <input
                  type="text"
                  value={formAliases}
                  onChange={e => setFormAliases(e.target.value)}
                  placeholder="e.g. kidney, renal, dialysis, urine"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-slate-50 outline-none focus:border-blue-500"
                />
                <p className="text-[10px] text-slate-400 font-medium mt-1">
                  Patients searching any of these words will find hospitals in this category.
                </p>
              </div>

              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <span className="text-xs font-extrabold text-slate-800">Active (Show in Registration & Settings)</span>
                <input
                  type="checkbox"
                  checked={formActive}
                  onChange={e => setFormActive(e.target.checked)}
                  className="w-4 h-4 accent-blue-600"
                />
              </label>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center gap-2">
                  <AlertCircle size={15} />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 bg-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center gap-1.5 border-none cursor-pointer disabled:opacity-50"
                >
                  {saving ? <Loader2 size={14} className="animate-spin" /> : null}
                  <span>{saving ? 'Saving...' : (editing ? 'Save Changes' : 'Add Category')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
