import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  CircleAlert,
  Eye,
  EyeOff,
  KeyRound,
  Server,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { BarAssistantError } from '../api/client';
import { useBar } from '../context/BarContext';
import type { UnitSystem } from '../types/barAssistant';

interface SettingsViewProps {
  onOpenServerModal: () => void;
}

export function SettingsView({ onOpenServerModal }: SettingsViewProps) {
  const { mode, apiUrl, token, user, unit, setUnit, updateProfile, changePassword } = useBar();
  const isLiveSignedIn = mode === 'live' && Boolean(token);

  // Profile / username (email) form state
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileStatus, setProfileStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [confirmTouched, setConfirmTouched] = useState(false);
  const [passwordMismatch, setPasswordMismatch] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordStatus, setPasswordStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const currentPwRef = useRef<HTMLInputElement | null>(null);
  const newPwRef = useRef<HTMLInputElement | null>(null);
  const confirmPwRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setName(user?.name ?? '');
    setEmail(user?.email ?? '');
  }, [user?.name, user?.email]);

  const handleProfileSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setProfileStatus(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName) {
      setProfileStatus({ type: 'error', text: 'Display name is required.' });
      nameInputRef.current?.focus();
      return;
    }
    if (!trimmedEmail || !(emailInputRef.current?.checkValidity() ?? true)) {
      setProfileStatus({ type: 'error', text: 'Enter a valid login email address.' });
      emailInputRef.current?.focus();
      return;
    }

    setSavingProfile(true);
    try {
      await updateProfile({ name: trimmedName, email: trimmedEmail });
      setProfileStatus({
        type: 'success',
        text: 'Account details updated. Use your email address as your username on future logins.',
      });
    } catch (err) {
      setProfileStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update profile.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPasswordStatus(null);

    if (!currentPassword) {
      setPasswordStatus({ type: 'error', text: 'Enter your current password.' });
      currentPwRef.current?.focus();
      return;
    }
    if (newPassword.length < 5) {
      setPasswordStatus({
        type: 'error',
        text: 'New password must be at least 5 characters long.',
      });
      newPwRef.current?.focus();
      return;
    }
    if (newPassword !== confirmPassword) {
      setConfirmTouched(true);
      setPasswordMismatch(true);
      setPasswordStatus({ type: 'error', text: 'New passwords do not match.' });
      confirmPwRef.current?.focus();
      return;
    }

    setSavingPassword(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setConfirmTouched(false);
      setPasswordMismatch(false);
      setPasswordStatus({
        type: 'success',
        text: 'Password updated and your web session was refreshed. Sign back in on mobile with your new password.',
      });
    } catch (err) {
      if (err instanceof BarAssistantError && err.status === 403) {
        setPasswordStatus({ type: 'error', text: 'Current password is incorrect.' });
        currentPwRef.current?.focus();
      } else {
        setPasswordStatus({
          type: 'error',
          text: err instanceof Error ? err.message : 'Unable to update password.',
        });
      }
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-4xl font-semibold text-[#f4efe6]">Account &amp; Settings</h1>
        <p className="mt-1 text-sm text-[#b5aba0]">
          Update your display name, login email (username), password, and server preferences.
        </p>
      </div>

      {!isLiveSignedIn && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5 text-xs text-amber-100">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#e2b86b]" />
            <div>
              <div className="font-semibold text-[#f3d79e]">Speakeasy Preview Mode Active</div>
              <p className="mt-0.5 text-amber-200/85">
                Connect to your live Bar Assistant server to save account name, email, and password
                changes.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenServerModal}
            className="btn-gold shrink-0 rounded-xl px-4 py-2 text-xs"
          >
            Connect to Live API
          </button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Profile & Login Email Form */}
        <form
          onSubmit={handleProfileSubmit}
          aria-labelledby="settings-profile-heading"
          className="glass-card flex flex-col justify-between space-y-5 rounded-2xl p-6"
          noValidate
        >
          <div className="space-y-5">
            <div className="flex items-center gap-2.5 border-b border-[#e2b86b]/15 pb-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#e2b86b]/30 bg-[#1a1814] text-[#e2b86b]">
                <UserRound className="h-4 w-4" />
              </span>
              <div>
                <h2 id="settings-profile-heading" className="font-display text-2xl font-semibold text-[#f4efe6]">
                  Profile &amp; Username
                </h2>
                <p className="text-xs text-[#9b9186]">
                  Display name and login email for your Bar Assistant account.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="settings-name" className="text-xs font-medium text-[#d8d0c5]">
                  Display Name <span aria-hidden="true" className="text-[#e2b86b]">*</span>
                </label>
                <input
                  ref={nameInputRef}
                  id="settings-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  maxLength={255}
                  enterKeyHint="next"
                  required
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (profileStatus) setProfileStatus(null);
                  }}
                  className="min-h-12 w-full rounded-xl border border-[#e2b86b]/20 bg-[#141418] px-3.5 py-2.5 text-base text-[#f4efe6] placeholder:text-[#7c7369] focus:border-[#e2b86b] focus:outline-none sm:text-sm"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="settings-email" className="text-xs font-medium text-[#d8d0c5]">
                  Login Email (Username) <span aria-hidden="true" className="text-[#e2b86b]">*</span>
                </label>
                <input
                  ref={emailInputRef}
                  id="settings-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={255}
                  enterKeyHint="done"
                  required
                  aria-describedby="settings-email-help"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (profileStatus) setProfileStatus(null);
                  }}
                  className="min-h-12 w-full rounded-xl border border-[#e2b86b]/20 bg-[#141418] px-3.5 py-2.5 text-base text-[#f4efe6] placeholder:text-[#7c7369] focus:border-[#e2b86b] focus:outline-none sm:text-sm"
                />
                <p id="settings-email-help" className="text-[11px] text-[#9b9186]">
                  Bar Assistant uses your email address as your sign-in username across web and
                  mobile.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <div role="status" aria-live="polite">
              {profileStatus && (
                <div
                  className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                    profileStatus.type === 'success'
                      ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                      : 'border-rose-400/35 bg-rose-500/10 text-rose-200'
                  }`}
                >
                  {profileStatus.type === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{profileStatus.text}</span>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={!isLiveSignedIn || savingProfile}
              className="btn-gold min-h-12 w-full rounded-xl px-4 py-2.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            >
              {savingProfile ? 'Saving Account Changes…' : 'Save Account Changes'}
            </button>
          </div>
        </form>

        {/* Change Password Form */}
        <form
          onSubmit={handlePasswordSubmit}
          aria-labelledby="settings-password-heading"
          className="glass-card flex flex-col justify-between space-y-5 rounded-2xl p-6"
          noValidate
        >
          <div className="space-y-5">
            <div className="flex items-center gap-2.5 border-b border-[#e2b86b]/15 pb-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#e2b86b]/30 bg-[#1a1814] text-[#e2b86b]">
                <KeyRound className="h-4 w-4" />
              </span>
              <div>
                <h2 id="settings-password-heading" className="font-display text-2xl font-semibold text-[#f4efe6]">
                  Change Password
                </h2>
                <p className="text-xs text-[#9b9186]">
                  Set a new password for your Bar Assistant account.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="settings-current-password" className="text-xs font-medium text-[#d8d0c5]">
                  Current Password <span aria-hidden="true" className="text-[#e2b86b]">*</span>
                </label>
                <div className="relative">
                  <input
                    ref={currentPwRef}
                    id="settings-current-password"
                    name="current_password"
                    type={showCurrentPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    enterKeyHint="next"
                    required
                    value={currentPassword}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value);
                      if (passwordStatus) setPasswordStatus(null);
                    }}
                    className="min-h-12 w-full rounded-xl border border-[#e2b86b]/20 bg-[#141418] py-2.5 pr-12 pl-3.5 text-base text-[#f4efe6] placeholder:text-[#7c7369] focus:border-[#e2b86b] focus:outline-none sm:text-sm"
                  />
                  <button
                    type="button"
                    aria-pressed={showCurrentPw}
                    aria-label={showCurrentPw ? 'Hide current password' : 'Show current password'}
                    onClick={() => setShowCurrentPw((v) => !v)}
                    className="absolute inset-y-0 right-1 flex min-w-11 items-center justify-center rounded-lg text-[#9b9186] hover:text-[#f4efe6]"
                  >
                    {showCurrentPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="settings-new-password" className="text-xs font-medium text-[#d8d0c5]">
                  New Password <span aria-hidden="true" className="text-[#e2b86b]">*</span>
                </label>
                <div className="relative">
                  <input
                    ref={newPwRef}
                    id="settings-new-password"
                    name="new_password"
                    type={showNewPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={5}
                    maxLength={255}
                    enterKeyHint="next"
                    required
                    aria-describedby="settings-password-help"
                    value={newPassword}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewPassword(val);
                      if (confirmTouched && val === confirmPassword) {
                        setPasswordMismatch(false);
                      }
                      if (passwordStatus) setPasswordStatus(null);
                    }}
                    className="min-h-12 w-full rounded-xl border border-[#e2b86b]/20 bg-[#141418] py-2.5 pr-12 pl-3.5 text-base text-[#f4efe6] placeholder:text-[#7c7369] focus:border-[#e2b86b] focus:outline-none sm:text-sm"
                  />
                  <button
                    type="button"
                    aria-pressed={showNewPw}
                    aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                    onClick={() => setShowNewPw((v) => !v)}
                    className="absolute inset-y-0 right-1 flex min-w-11 items-center justify-center rounded-lg text-[#9b9186] hover:text-[#f4efe6]"
                  >
                    {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p id="settings-password-help" className="text-[11px] text-[#9b9186]">
                  Minimum 5 characters. Changing your password signs out other devices such as
                  mobile until you sign back in there.
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="settings-confirm-password" className="text-xs font-medium text-[#d8d0c5]">
                  Confirm New Password <span aria-hidden="true" className="text-[#e2b86b]">*</span>
                </label>
                <div className="relative">
                  <input
                    ref={confirmPwRef}
                    id="settings-confirm-password"
                    name="new_password_confirmation"
                    type={showConfirmPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={5}
                    maxLength={255}
                    enterKeyHint="done"
                    required
                    aria-invalid={passwordMismatch ? 'true' : undefined}
                    aria-describedby={passwordMismatch ? 'settings-confirm-error' : undefined}
                    value={confirmPassword}
                    onBlur={() => {
                      if (confirmPassword.length > 0) {
                        setConfirmTouched(true);
                        setPasswordMismatch(newPassword !== confirmPassword);
                      }
                    }}
                    onChange={(e) => {
                      const val = e.target.value;
                      setConfirmPassword(val);
                      if (passwordMismatch && val === newPassword) {
                        setPasswordMismatch(false);
                      }
                      if (passwordStatus) setPasswordStatus(null);
                    }}
                    className={`min-h-12 w-full rounded-xl border bg-[#141418] py-2.5 pr-12 pl-3.5 text-base text-[#f4efe6] placeholder:text-[#7c7369] focus:outline-none sm:text-sm ${
                      passwordMismatch
                        ? 'border-rose-400/70 focus:border-rose-400'
                        : 'border-[#e2b86b]/20 focus:border-[#e2b86b]'
                    }`}
                  />
                  <button
                    type="button"
                    aria-pressed={showConfirmPw}
                    aria-label={showConfirmPw ? 'Hide confirmation password' : 'Show confirmation password'}
                    onClick={() => setShowConfirmPw((v) => !v)}
                    className="absolute inset-y-0 right-1 flex min-w-11 items-center justify-center rounded-lg text-[#9b9186] hover:text-[#f4efe6]"
                  >
                    {showConfirmPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {passwordMismatch && (
                  <p id="settings-confirm-error" className="text-[11px] text-rose-300">
                    Passwords do not match.
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <div role="status" aria-live="polite">
              {passwordStatus && (
                <div
                  className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                    passwordStatus.type === 'success'
                      ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                      : 'border-rose-400/35 bg-rose-500/10 text-rose-200'
                  }`}
                >
                  {passwordStatus.type === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{passwordStatus.text}</span>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={!isLiveSignedIn || savingPassword}
              className="btn-gold min-h-12 w-full rounded-xl px-4 py-2.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            >
              {savingPassword ? 'Updating Password…' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>

      {/* Connection & Preferences Card */}
      <section className="glass-card rounded-2xl p-6" aria-labelledby="settings-connection-heading">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-[#e2b86b]" />
              <h2
                id="settings-connection-heading"
                className="font-display text-2xl font-semibold text-[#f4efe6]"
              >
                Connection &amp; Preferences
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#b5aba0]">
              <span>
                Mode:{' '}
                <strong className="text-[#f4efe6]">
                  {isLiveSignedIn ? 'Live API' : 'Speakeasy Preview'}
                </strong>
              </span>
              <span>
                Server: <code className="text-[#f3d79e]">{apiUrl}</code>
              </span>
              {user?.email && (
                <span>
                  Signed in as: <strong className="text-[#f4efe6]">{user.email}</strong>
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Preferred measurement units"
              className="flex items-center rounded-xl border border-[#e2b86b]/20 bg-[#141418] p-1"
            >
              {(['oz', 'ml', 'cl'] as UnitSystem[]).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setUnit(u)}
                  className={`min-h-10 rounded-lg px-3 py-1.5 text-xs font-semibold uppercase transition ${
                    unit === u
                      ? 'bg-[#e2b86b] text-[#12100c]'
                      : 'text-[#b5aba0] hover:text-[#f4efe6]'
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onOpenServerModal}
              className="min-h-12 rounded-xl border border-[#e2b86b]/30 bg-[#17171b] px-4 py-2 text-xs font-semibold text-[#f3d79e] transition hover:border-[#e2b86b]/60 hover:bg-[#1d1c22]"
            >
              Manage Server Connection
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
