import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type TextInputProps,
} from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import { HttpStatusError } from '../api/client';
import { useMobileBar } from '../context/MobileBarContext';
import { theme } from '../theme';

const MIN_PASSWORD_LENGTH = 5;
const MAX_FIELD_LENGTH = 255;
// Same pattern browsers apply to <input type="email">, which the web form relies on.
const EMAIL_PATTERN =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

interface Status {
  type: 'success' | 'error';
  text: string;
}

function describeError(err: unknown, fallback: string): string {
  if (err instanceof HttpStatusError) {
    if (err.status === 401) {
      return 'Your session has expired. Sign out, then sign in again.';
    }
    return err.detail ?? err.message;
  }
  if (err instanceof TypeError || (err as Error | null)?.name === 'AbortError') {
    return 'Could not reach your Bar Assistant server. Check your connection and try again.';
  }
  return err instanceof Error && err.message ? err.message : fallback;
}

export function AccountEditor() {
  return (
    <>
      <ProfileCard />
      <PasswordCard />
    </>
  );
}

function ProfileCard() {
  const { user, updateProfile } = useMobileBar();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  const nameRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);

  const startEditing = () => {
    setName(user?.name ?? '');
    setEmail(user?.email ?? '');
    setStatus(null);
    setEditing(true);
  };

  const cancel = () => {
    setStatus(null);
    setEditing(false);
  };

  const save = async () => {
    if (saving) return;
    setStatus(null);
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName) {
      setStatus({ type: 'error', text: 'Display name is required.' });
      nameRef.current?.focus();
      return;
    }
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setStatus({ type: 'error', text: 'Enter a valid login email address.' });
      emailRef.current?.focus();
      return;
    }

    setSaving(true);
    try {
      await updateProfile({ name: trimmedName, email: trimmedEmail });
      setEditing(false);
      setStatus({
        type: 'success',
        text: 'Account details updated. Use your email address as your username on future logins.',
      });
    } catch (err) {
      setStatus({ type: 'error', text: describeError(err, 'Unable to update profile.') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.card}>
      <CardHeader
        section="PROFILE & USERNAME"
        title="Name & Login Email"
        help="Your email address is your sign-in username on web and mobile."
        action="Edit"
        actionLabel="Edit name and email"
        onAction={editing ? undefined : startEditing}
      />
      {editing ? (
        <View style={styles.editor}>
          <Text style={styles.label}>Display Name</Text>
          <TextInput
            ref={nameRef}
            accessibilityLabel="Display Name"
            value={name}
            onChangeText={(value) => {
              setName(value);
              setStatus(null);
            }}
            editable={!saving}
            maxLength={MAX_FIELD_LENGTH}
            autoComplete="name"
            textContentType="name"
            returnKeyType="next"
            onSubmitEditing={() => emailRef.current?.focus()}
            placeholderTextColor={theme.subtle}
            style={styles.input}
          />
          <Text style={styles.label}>Login Email (Username)</Text>
          <TextInput
            ref={emailRef}
            accessibilityLabel="Login Email (Username)"
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              setStatus(null);
            }}
            editable={!saving}
            maxLength={MAX_FIELD_LENGTH}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            autoComplete="email"
            textContentType="username"
            returnKeyType="done"
            onSubmitEditing={() => void save()}
            placeholderTextColor={theme.subtle}
            style={styles.input}
          />
        </View>
      ) : null}
      <StatusMessage status={status} />
      {editing ? (
        <FormActions
          saveText="Save Changes"
          saving={saving}
          onCancel={cancel}
          onSave={() => void save()}
        />
      ) : null}
    </View>
  );
}

function PasswordCard() {
  const { changePassword } = useMobileBar();
  const [editing, setEditing] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  const currentRef = useRef<TextInput>(null);
  const newRef = useRef<TextInput>(null);
  const confirmRef = useRef<TextInput>(null);

  const reset = (nextEditing: boolean) => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setMismatch(false);
    setStatus(null);
    setEditing(nextEditing);
  };

  const fail = (text: string, field?: React.RefObject<TextInput | null>) => {
    setStatus({ type: 'error', text });
    field?.current?.focus();
  };

  const save = async () => {
    if (saving) return;
    setStatus(null);
    if (!currentPassword) {
      fail('Enter your current password.', currentRef);
      return;
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      fail(`New password must be at least ${MIN_PASSWORD_LENGTH} characters long.`, newRef);
      return;
    }
    // The server trims new passwords but not sign-in passwords, so one saved with
    // outer spaces would be rejected at the next sign-in.
    if (newPassword !== newPassword.trim()) {
      fail('New password cannot start or end with a space.', newRef);
      return;
    }
    if (newPassword !== confirmPassword) {
      setMismatch(true);
      fail('New passwords do not match.', confirmRef);
      return;
    }

    setSaving(true);
    try {
      await changePassword(currentPassword, newPassword);
      reset(false);
      setStatus({
        type: 'success',
        text: 'Password updated and this device stayed signed in. Sign back in on your other devices with your new password.',
      });
    } catch (err) {
      if (err instanceof HttpStatusError && err.status === 403) {
        fail('Current password is incorrect.', currentRef);
      } else {
        fail(describeError(err, 'Unable to update password.'));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.card}>
      <CardHeader
        section="PASSWORD"
        title="Change Password"
        help="Minimum 5 characters. Changing it signs out your other devices."
        action="Change"
        actionLabel="Change password"
        onAction={editing ? undefined : () => reset(true)}
      />
      {editing ? (
        <View style={styles.editor}>
          <PasswordField
            inputRef={currentRef}
            label="Current Password"
            value={currentPassword}
            onChangeText={(value) => {
              setCurrentPassword(value);
              setStatus(null);
            }}
            editable={!saving}
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="next"
            onSubmitEditing={() => newRef.current?.focus()}
          />
          <PasswordField
            inputRef={newRef}
            label="New Password"
            value={newPassword}
            onChangeText={(value) => {
              setNewPassword(value);
              if (value === confirmPassword) setMismatch(false);
              setStatus(null);
            }}
            editable={!saving}
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="next"
            onSubmitEditing={() => confirmRef.current?.focus()}
          />
          <PasswordField
            inputRef={confirmRef}
            label="Confirm New Password"
            value={confirmPassword}
            onChangeText={(value) => {
              setConfirmPassword(value);
              if (value === newPassword) setMismatch(false);
              setStatus(null);
            }}
            onBlur={() => {
              if (confirmPassword) setMismatch(newPassword !== confirmPassword);
            }}
            invalid={mismatch}
            editable={!saving}
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="done"
            onSubmitEditing={() => void save()}
          />
          {mismatch && !status ? (
            <Text style={styles.errorText}>Passwords do not match.</Text>
          ) : null}
        </View>
      ) : null}
      <StatusMessage status={status} />
      {editing ? (
        <FormActions
          saveText="Update Password"
          saving={saving}
          onCancel={() => reset(false)}
          onSave={() => void save()}
        />
      ) : null}
    </View>
  );
}

interface CardHeaderProps {
  section: string;
  title: string;
  help: string;
  action: string;
  actionLabel: string;
  onAction?: () => void;
}

function CardHeader({ section, title, help, action, actionLabel, onAction }: CardHeaderProps) {
  return (
    <View style={styles.headerRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.sectionLabel}>{section}</Text>
        <Text style={styles.cardTitle}>{title}</Text>
        <Text style={styles.cardSub}>{help}</Text>
      </View>
      {onAction ? (
        <TouchableOpacity
          style={styles.editBtn}
          onPress={onAction}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
        >
          <Text style={styles.editBtnText}>{action}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

interface PasswordFieldProps extends TextInputProps {
  inputRef: React.RefObject<TextInput | null>;
  label: string;
  invalid?: boolean;
}

function PasswordField({ inputRef, label, invalid, ...inputProps }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <>
      <Text style={styles.label}>{label}</Text>
      <View>
        <TextInput
          ref={inputRef}
          accessibilityLabel={label}
          secureTextEntry={!visible}
          maxLength={MAX_FIELD_LENGTH}
          autoCapitalize="none"
          autoCorrect={false}
          placeholderTextColor={theme.subtle}
          style={[styles.input, styles.passwordInput, invalid && styles.inputInvalid]}
          {...inputProps}
        />
        <TouchableOpacity
          style={styles.eyeBtn}
          onPress={() => setVisible((v) => !v)}
          accessibilityRole="button"
          accessibilityLabel={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
        >
          <Icon size={18} color={theme.muted} />
        </TouchableOpacity>
      </View>
    </>
  );
}

function StatusMessage({ status }: { status: Status | null }) {
  if (!status) return null;
  return (
    <Text
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={status.type === 'error' ? styles.errorText : styles.successText}
    >
      {status.text}
    </Text>
  );
}

interface FormActionsProps {
  saveText: string;
  saving: boolean;
  onCancel: () => void;
  onSave: () => void;
}

function FormActions({ saveText, saving, onCancel, onSave }: FormActionsProps) {
  return (
    <View style={styles.actionRow}>
      <TouchableOpacity
        style={[styles.actionBtn, styles.cancelBtn]}
        onPress={onCancel}
        disabled={saving}
        accessibilityRole="button"
      >
        <Text style={styles.cancelText}>Cancel</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.actionBtn, styles.saveBtn]}
        onPress={onSave}
        disabled={saving}
        accessibilityRole="button"
        accessibilityLabel={saveText}
        accessibilityState={{ disabled: saving, busy: saving }}
      >
        {saving ? (
          <ActivityIndicator size="small" color={theme.bg} />
        ) : (
          <Text style={styles.saveText}>{saveText}</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 16,
    padding: 16,
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  sectionLabel: { color: theme.gold, fontSize: 11, letterSpacing: 1.6, fontWeight: '700' },
  cardTitle: { color: theme.cream, fontSize: 17, fontWeight: '700' },
  cardSub: { color: theme.muted, fontSize: 13, lineHeight: 18 },
  editBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: theme.goldDim,
    borderWidth: 1,
    borderColor: theme.borderStrong,
  },
  editBtnText: { color: theme.goldLight, fontSize: 13, fontWeight: '600' },
  editor: {
    marginTop: 4,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: theme.border,
    gap: 10,
  },
  label: { color: theme.muted, fontSize: 12, fontWeight: '600', marginTop: 4 },
  input: {
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    color: theme.cream,
    fontSize: 15,
  },
  inputInvalid: { borderColor: theme.rose },
  passwordInput: { paddingRight: 48 },
  eyeBtn: {
    position: 'absolute',
    right: 0,
    top: 0,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: { color: theme.rose, fontSize: 13 },
  successText: { color: theme.emerald, fontSize: 12, fontWeight: '600' },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  actionBtn: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  cancelBtn: { borderColor: theme.border, backgroundColor: theme.surfaceElevated },
  cancelText: { color: theme.muted, fontSize: 13, fontWeight: '600' },
  saveBtn: { borderColor: theme.gold, backgroundColor: theme.gold },
  saveText: { color: theme.bg, fontSize: 13, fontWeight: '700' },
});
