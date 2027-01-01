import { useEffect, useState } from 'react';
import { Delete, Languages } from 'lucide-react';
import type { User } from '../../shared/types';
import { useLocale } from '../context/LocaleContext';
import { BrandLogo } from '../components/BrandLogo';

interface LoginPageProps {
  onLogin: (user: User) => void;
}

export function LoginPage({ onLogin }: LoginPageProps) {
  const { isRtl, toggleLocale } = useLocale();
  const [users, setUsers] = useState<User[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    window.api.auth.getUsers().then((list) => {
      const active = list.filter((u) => u.active);
      setUsers(active);
      if (active[0]) setSelectedId(active[0].id);
    });
  }, []);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!selectedId || pin.length < 4) return;
    setLoading(true);
    setError('');
    const res = await window.api.auth.login(selectedId, pin);
    setLoading(false);
    if (res.ok && res.user) {
      onLogin(res.user);
    } else {
      setError(res.error || (isRtl ? 'الرمز السري غير صحيح' : 'Invalid PIN'));
      setPin('');
    }
  };

  const appendDigit = (d: string) => {
    if (pin.length < 8) {
      setError('');
      setPin((prev) => prev + d);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center p-6">
      <button
        type="button"
        onClick={toggleLocale}
        className="cb-btn cb-btn-sm fixed end-5 top-5"
      >
        <Languages size={15} />
        {isRtl ? 'English' : 'العربية'}
      </button>

      <div className="cb-pane w-full max-w-sm p-7">
        <div className="mb-6 flex justify-center">
          <BrandLogo />
        </div>

        <div className="mb-4 grid grid-cols-2 gap-2">
          {users.map((u) => {
            const active = selectedId === u.id;
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => {
                  setSelectedId(u.id);
                  setError('');
                }}
                className={`rounded-xl border px-3 py-2.5 text-center transition ${
                  active
                    ? 'border-[var(--cb-primary)] bg-[var(--cb-primary-soft)] text-[var(--cb-text)]'
                    : 'border-[var(--cb-line)] bg-[var(--cb-surface-2)] cb-muted hover:text-[var(--cb-text)]'
                }`}
              >
                <div className="text-sm font-bold">{u.name}</div>
                <div className="cb-muted text-xs">
                  {u.role === 'admin' ? (isRtl ? 'مدير النظام' : 'Admin') : isRtl ? 'استقبال' : 'Reception'}
                </div>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <input
            type="password"
            inputMode="numeric"
            dir="ltr"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            placeholder={isRtl ? 'أدخل الرمز السري' : 'Enter PIN'}
            className="cb-input h-12 text-center text-xl font-bold tracking-[0.35em] placeholder:text-sm placeholder:font-medium placeholder:tracking-normal"
            autoFocus
          />

          {error && (
            <div className="rounded-lg border border-[var(--cb-down)]/25 bg-[var(--cb-down-soft)] px-3 py-2 text-center text-xs font-semibold text-[var(--cb-down)]">
              {error}
            </div>
          )}

          <div dir="ltr" className="grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0'].map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => (k === 'C' ? setPin('') : appendDigit(k))}
                className="rounded-xl border border-[var(--cb-line)] bg-[var(--cb-surface)] py-3 text-base font-bold text-[var(--cb-text)] transition hover:bg-[var(--cb-surface-2)]"
              >
                {k}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPin((prev) => prev.slice(0, -1))}
              className="flex items-center justify-center rounded-xl border border-[var(--cb-line)] bg-[var(--cb-surface)] py-3 cb-muted transition hover:bg-[var(--cb-surface-2)] hover:text-[var(--cb-text)]"
              aria-label="Backspace"
            >
              <Delete className="h-4 w-4" />
            </button>
          </div>

          <button
            type="submit"
            disabled={loading || pin.length < 4}
            className="cb-btn cb-btn-sport h-11 w-full text-sm font-bold"
          >
            {loading ? (isRtl ? 'جاري التحقق...' : 'Signing in...') : isRtl ? 'دخول' : 'Sign In'}
          </button>
        </form>

        <div className="cb-muted mt-4 text-center text-xs tabular-nums">
          {isRtl ? 'رموز التجربة:' : 'Demo PINs:'}{' '}
          <span className="font-mono font-semibold text-[var(--cb-text)]">1234</span> /{' '}
          <span className="font-mono font-semibold text-[var(--cb-text)]">0000</span>
        </div>
      </div>
    </div>
  );
}
