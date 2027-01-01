import { useCallback, useEffect, useState } from 'react';
import { Plus, Edit3, X } from 'lucide-react';
import type { Plan, User } from '../../shared/types';
import { useLocale } from '../context/LocaleContext';
import { formatDzd } from '../utils/format';

export function PlansPage({ user, toast }: { user: User; toast: (t: string) => void }) {
  const { isRtl } = useLocale();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [editing, setEditing] = useState<Partial<Plan> | null>(null);

  const load = useCallback(async () => {
    setPlans(await window.api.plans.list(true));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name?.trim()) return;
    if (editing.id) {
      await window.api.plans.update({
        id: editing.id,
        name: editing.name,
        price: Number(editing.price ?? 0),
        sessions: editing.sessions ? Number(editing.sessions) : null,
        validity_days: Number(editing.validity_days ?? 30),
        max_sessions_per_day: editing.max_sessions_per_day ? Number(editing.max_sessions_per_day) : null,
        expire_unused: editing.expire_unused ?? 1,
        active: editing.active ?? 1,
      });
      toast(isRtl ? 'تم تحديث الفئة' : 'Plan updated');
    } else {
      await window.api.plans.create({
        name: editing.name,
        price: Number(editing.price ?? 1200),
        sessions: editing.sessions ? Number(editing.sessions) : null,
        validity_days: Number(editing.validity_days ?? 30),
        max_sessions_per_day: editing.max_sessions_per_day ? Number(editing.max_sessions_per_day) : null,
        expire_unused: editing.expire_unused ?? 1,
      });
      toast(isRtl ? 'تم إنشاء فئة اشتراك جديدة' : 'Plan created');
    }
    setEditing(null);
    load();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="cb-muted text-sm">
          {isRtl
            ? 'تحكم كامل في السعر (دج)، عدد الحصص، المدة، والحد اليومي لكل فئة'
            : 'Configure price (DZD), session count, validity days, and daily limit per plan'}
        </p>
        {user.role === 'admin' && (
          <button
            onClick={() =>
              setEditing({
                name: '',
                price: 1500,
                sessions: 12,
                validity_days: 30,
                max_sessions_per_day: 1,
                expire_unused: 1,
              })
            }
            className="cb-btn cb-btn-sport"
          >
            <Plus size={16} />
            {isRtl ? 'فئة جديدة' : 'New Plan'}
          </button>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {plans.map((p) => (
          <div
            key={p.id}
            className={`cb-pane flex flex-col justify-between p-5 ${!p.active ? 'opacity-60' : ''}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[var(--cb-text)]">{p.name}</h3>
                {!p.active && (
                  <span className="cb-faint text-xs font-medium">{isRtl ? 'معطّلة' : 'Inactive'}</span>
                )}
              </div>
              {user.role === 'admin' && (
                <button
                  onClick={() => setEditing(p)}
                  className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-well)] hover:text-[var(--cb-text)]"
                  aria-label="Edit plan"
                >
                  <Edit3 size={15} />
                </button>
              )}
            </div>
            <div className="mt-4 text-3xl font-bold tracking-[-0.02em] text-[var(--cb-text)] tabular-nums">
              {formatDzd(p.price)}
            </div>
            <div className="mt-4 space-y-2 border-t border-[var(--cb-line)] pt-3 text-sm tabular-nums">
              <div className="flex justify-between">
                <span className="cb-muted">{isRtl ? 'عدد الحصص' : 'Sessions'}</span>
                <strong>{p.sessions ? `${p.sessions} ${isRtl ? 'حصة' : ''}` : isRtl ? 'غير محدود' : 'Unlimited'}</strong>
              </div>
              <div className="flex justify-between">
                <span className="cb-muted">{isRtl ? 'مدة الصلاحية' : 'Validity'}</span>
                <strong>
                  {p.validity_days} {isRtl ? 'يوم' : 'days'}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="cb-muted">{isRtl ? 'الحد اليومي' : 'Daily Limit'}</span>
                <strong>
                  {p.max_sessions_per_day
                    ? isRtl
                      ? `${p.max_sessions_per_day} حصة/يوم`
                      : `${p.max_sessions_per_day}/day`
                    : isRtl
                      ? 'مفتوح'
                      : 'Unlimited'}
                </strong>
              </div>
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4">
          <form onSubmit={handleSave} className="cb-float w-full max-w-md space-y-3.5 rounded-2xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">
                {editing.id
                  ? isRtl
                    ? 'تعديل فئة الاشتراك'
                    : 'Edit Plan'
                  : isRtl
                    ? 'فئة اشتراك جديدة'
                    : 'New Plan'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-well)]"
              >
                <X size={16} />
              </button>
            </div>
            <div>
              <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'اسم الاشتراك *' : 'Plan Name *'}</label>
              <input
                type="text"
                required
                value={editing.name ?? ''}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="cb-input"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'السعر (دج)' : 'Price (DZD)'}</label>
                <input
                  type="number"
                  dir="ltr"
                  min={0}
                  required
                  value={editing.price ?? 0}
                  onChange={(e) => setEditing({ ...editing, price: Number(e.target.value) })}
                  className="cb-input"
                />
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">{isRtl ? 'المدة (أيام)' : 'Validity (days)'}</label>
                <input
                  type="number"
                  dir="ltr"
                  min={1}
                  required
                  value={editing.validity_days ?? 30}
                  onChange={(e) => setEditing({ ...editing, validity_days: Number(e.target.value) })}
                  className="cb-input"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">
                  {isRtl ? 'عدد الحصص (فارغ = مفتوح)' : 'Sessions (blank = ∞)'}
                </label>
                <input
                  type="number"
                  dir="ltr"
                  min={1}
                  value={editing.sessions ?? ''}
                  onChange={(e) => setEditing({ ...editing, sessions: e.target.value ? Number(e.target.value) : null })}
                  className="cb-input"
                />
              </div>
              <div>
                <label className="cb-muted mb-1 block text-xs font-bold">
                  {isRtl ? 'الحد اليومي (فارغ = مفتوح)' : 'Daily limit (blank = ∞)'}
                </label>
                <input
                  type="number"
                  dir="ltr"
                  min={1}
                  value={editing.max_sessions_per_day ?? ''}
                  onChange={(e) =>
                    setEditing({ ...editing, max_sessions_per_day: e.target.value ? Number(e.target.value) : null })
                  }
                  className="cb-input"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="cb-btn cb-btn-ghost cb-btn-sm">
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="submit" className="cb-btn cb-btn-sport cb-btn-sm">
                {isRtl ? 'حفظ الفئة' : 'Save Plan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
