import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Cloud,
  ExternalLink,
  LogOut,
  RefreshCw,
  Server,
  ShieldCheck,
  Wifi,
} from 'lucide-react-native';
import { AccountEditor } from '../components/AccountEditor';
import { CfAccessFields } from '../components/CfAccessFields';
import { DEFAULT_LAN_URL, useMobileBar } from '../context/MobileBarContext';
import {
  CfAccessBlockedError,
  getCfAccessCredentials,
} from '../services/cfAccess';
import { theme } from '../theme';
import type { UnitSystem } from '../types';

const DEFAULT_REMOTE_PRESET = 'https://bar.alves.us/api';
const UNITS: UnitSystem[] = ['oz', 'ml', 'cl'];

export function SettingsScreen() {
  const {
    isAuthenticated,
    apiUrl,
    lanUrl,
    remoteUrl,
    activeTransport,
    remoteSyncNotice,
    user,
    bars,
    activeBar,
    unit,
    isLoading,
    error,
    cfConfigured,
    cfClientId: storedCfClientId,
    saveCfAccessCredentials,
    clearCfAccessCredentials,
    updateConnectionUrls,
    syncRemoteConfigFromLan,
    setUnit,
    setActiveBarId,
    signIn,
    signOut,
  } = useMobileBar();

  const [lanInput, setLanInput] = useState(lanUrl || DEFAULT_LAN_URL);
  const [remoteInput, setRemoteInput] = useState(remoteUrl || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [showRemoteSection, setShowRemoteSection] = useState(
    Boolean(remoteUrl) || cfConfigured
  );
  const [editingRemote, setEditingRemote] = useState(false);
  const [cfClientId, setCfClientId] = useState('');
  const [cfClientSecret, setCfClientSecret] = useState('');
  const [syncingLan, setSyncingLan] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusIsError, setStatusIsError] = useState(false);

  useEffect(() => {
    setLanInput(lanUrl || '');
  }, [lanUrl]);

  useEffect(() => {
    setRemoteInput(remoteUrl || '');
    if (remoteUrl) setShowRemoteSection(true);
  }, [remoteUrl]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const creds = await getCfAccessCredentials();
      if (!mounted) return;
      if (creds) {
        setCfClientId(creds.clientId);
        setCfClientSecret(creds.clientSecret);
        setShowRemoteSection(true);
      } else if (storedCfClientId) {
        setCfClientId(storedCfClientId);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [storedCfClientId]);

  const saveLoginCfAccess = async (): Promise<boolean> => {
    const id = cfClientId.trim();
    const secret = cfClientSecret.trim();
    if (!id && !secret) {
      await clearCfAccessCredentials();
      return true;
    }
    if (!id || !secret) {
      setShowRemoteSection(true);
      Alert.alert(
        'Cloudflare Access',
        'Enter both the Cloudflare Access client ID and client secret, or leave both blank.'
      );
      return false;
    }
    await saveCfAccessCredentials(id, secret);
    return true;
  };

  const handleSignIn = async () => {
    if (!email.trim() || !password) {
      Alert.alert('Missing Credentials', 'Enter your Bar Assistant email and password.');
      return;
    }
    if (!lanInput.trim() && !remoteInput.trim()) {
      Alert.alert(
        'Missing Server URL',
        'Enter your Local LAN API URL (or Remote HTTPS URL under Remote access).'
      );
      return;
    }
    setSubmitting(true);
    try {
      if (!(await saveLoginCfAccess())) return;
      await signIn(lanInput, remoteInput, email.trim(), password);
      setPassword('');
    } catch (err) {
      if (err instanceof CfAccessBlockedError) {
        setShowRemoteSection(true);
      }
      Alert.alert(
        'Sign-In Failed',
        err instanceof Error
          ? err.message
          : 'Could not reach the Bar Assistant API on LAN or Remote HTTPS.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveSignedInConnection = async () => {
    const id = cfClientId.trim();
    let secret = cfClientSecret.trim();
    if (id && !secret && cfConfigured) {
      secret = (await getCfAccessCredentials())?.clientSecret ?? '';
    }
    if ((id && !secret) || (!id && secret)) {
      Alert.alert(
        'Cloudflare Access',
        'Enter both the client ID and client secret, or leave both blank.'
      );
      return;
    }

    try {
      await updateConnectionUrls(lanInput, remoteInput);
      if (id && secret) {
        await saveCfAccessCredentials(id, secret);
      }
      setCfClientSecret('');
      setEditingRemote(false);
      setStatusIsError(false);
      setStatusMsg('Connection & remote access settings saved.');
    } catch (err) {
      Alert.alert(
        'Invalid URL',
        err instanceof Error ? err.message : 'Check your LAN or Remote URL.'
      );
    }
  };

  const handleRemoveSignedInCfAccess = () => {
    Alert.alert(
      'Remove service token',
      'Stop sending the Cloudflare Access service token?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            await clearCfAccessCredentials();
            setCfClientId('');
            setCfClientSecret('');
            setEditingRemote(false);
            setStatusIsError(false);
            setStatusMsg('Cloudflare Access token removed.');
          },
        },
      ]
    );
  };

  const handleCancelSignedInEdit = async () => {
    const creds = await getCfAccessCredentials();
    setLanInput(lanUrl || '');
    setRemoteInput(remoteUrl || '');
    setCfClientId(creds?.clientId ?? '');
    setCfClientSecret('');
    setEditingRemote(false);
  };

  const handleManualSyncLan = async () => {
    setSyncingLan(true);
    setStatusIsError(false);
    setStatusMsg(null);
    try {
      const res = await syncRemoteConfigFromLan();
      setStatusIsError(!res.synced);
      setStatusMsg(res.message);
    } finally {
      setSyncingLan(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Text style={styles.kicker}>COCKTAILLAB · CONNECTION</Text>
      <Text style={styles.title}>Account & Bar</Text>

      {isAuthenticated && user ? (
        <>
          <View style={styles.card}>
            <View style={styles.statusRow}>
              <ShieldCheck size={20} color={theme.emerald} />
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>{user.name}</Text>
                <Text style={styles.cardSub}>{user.email}</Text>
              </View>
              <View
                style={[
                  styles.transportBadge,
                  activeTransport === 'lan'
                    ? styles.transportBadgeLan
                    : styles.transportBadgeRemote,
                ]}
              >
                {activeTransport === 'lan' ? (
                  <Wifi size={12} color={theme.emerald} />
                ) : (
                  <Cloud size={12} color={theme.goldLight} />
                )}
                <Text
                  style={[
                    styles.transportBadgeText,
                    activeTransport === 'lan'
                      ? styles.transportBadgeTextLan
                      : styles.transportBadgeTextRemote,
                  ]}
                >
                  {activeTransport === 'lan' ? 'Local Wi-Fi' : 'Remote HTTPS'}
                </Text>
              </View>
            </View>

            <View style={styles.urlChip}>
              <Server size={14} color={theme.gold} />
              <Text style={styles.urlChipText} numberOfLines={1}>
                {apiUrl}
              </Text>
            </View>

            {remoteSyncNotice ? (
              <Text style={styles.cfSavedMsg}>{remoteSyncNotice}</Text>
            ) : null}

            <TouchableOpacity style={styles.signOutBtn} onPress={signOut}>
              <LogOut size={16} color={theme.rose} />
              <Text style={styles.signOutText}>Sign Out</Text>
            </TouchableOpacity>
          </View>

          <AccountEditor />

          <View style={styles.card}>
            <View style={styles.cfHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sectionLabel}>LAN & REMOTE ACCESS</Text>
                <Text style={styles.cardTitle}>Failover & Cloudflare Token</Text>
                <Text style={styles.cardSub}>
                  LAN: {lanUrl || 'Not set'}
                </Text>
                <Text style={styles.cardSub}>
                  Remote:{' '}
                  {remoteUrl || 'Not configured — connect on LAN to auto-sync'}
                </Text>
                <Text style={styles.cardSub}>
                  CF Access:{' '}
                  {cfConfigured
                    ? `Configured (${storedCfClientId})`
                    : 'Not configured'}
                </Text>
              </View>
              {!editingRemote && (
                <TouchableOpacity
                  style={styles.cfEditBtn}
                  onPress={() => {
                    setStatusIsError(false);
                    setStatusMsg(null);
                    setLanInput(lanUrl || '');
                    setRemoteInput(remoteUrl || '');
                    setCfClientSecret('');
                    setEditingRemote(true);
                  }}
                >
                  <Text style={styles.cfEditBtnText}>Edit</Text>
                </TouchableOpacity>
              )}
            </View>

            {lanUrl && !editingRemote ? (
              <TouchableOpacity
                style={styles.syncLanBtn}
                onPress={() => void handleManualSyncLan()}
                disabled={syncingLan}
              >
                {syncingLan ? (
                  <ActivityIndicator size="small" color={theme.goldLight} />
                ) : (
                  <RefreshCw size={14} color={theme.goldLight} />
                )}
                <Text style={styles.syncLanBtnText}>
                  Sync Remote Config from LAN
                </Text>
              </TouchableOpacity>
            ) : null}

            {statusMsg ? (
              <Text style={statusIsError ? styles.errorText : styles.cfSavedMsg}>
                {statusMsg}
              </Text>
            ) : null}

            {editingRemote && (
              <View style={styles.cfEditor}>
                <Text style={styles.label}>Local LAN API URL</Text>
                <TextInput
                  value={lanInput}
                  onChangeText={setLanInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  placeholder={DEFAULT_LAN_URL}
                  placeholderTextColor={theme.subtle}
                  style={styles.input}
                />

                <Text style={styles.label}>Remote HTTPS URL</Text>
                <TextInput
                  value={remoteInput}
                  onChangeText={setRemoteInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  placeholder={DEFAULT_REMOTE_PRESET}
                  placeholderTextColor={theme.subtle}
                  style={styles.input}
                />

                <CfAccessFields
                  clientId={cfClientId}
                  clientSecret={cfClientSecret}
                  onChangeClientId={setCfClientId}
                  onChangeClientSecret={setCfClientSecret}
                  secretPlaceholder={
                    cfConfigured
                      ? 'Saved — leave blank to keep'
                      : 'Service token client secret'
                  }
                />
                <View style={styles.cfActionRow}>
                  {cfConfigured && (
                    <TouchableOpacity
                      style={[styles.cfActionBtn, styles.cfDangerBtn]}
                      onPress={handleRemoveSignedInCfAccess}
                    >
                      <Text style={styles.cfDangerText}>Remove CF</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={[styles.cfActionBtn, styles.cfCancelBtn]}
                    onPress={() => void handleCancelSignedInEdit()}
                  >
                    <Text style={styles.cfCancelText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.cfActionBtn, styles.cfSaveBtn]}
                    onPress={() => void handleSaveSignedInConnection()}
                  >
                    <Text style={styles.cfSaveText}>Save</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        </>
      ) : (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Connect to Bar Assistant</Text>
          <Text style={styles.cardSub}>
            Sign in on your home Wi-Fi first — CocktailLab automatically syncs your
            remote URL and Cloudflare Access token from your server.
          </Text>

          <View style={styles.presetRow}>
            <TouchableOpacity
              onPress={() => setLanInput(DEFAULT_LAN_URL)}
              style={[
                styles.presetChip,
                lanInput === DEFAULT_LAN_URL && styles.presetChipActive,
              ]}
            >
              <Text
                style={[
                  styles.presetChipText,
                  lanInput === DEFAULT_LAN_URL && styles.presetChipTextActive,
                ]}
              >
                Home LAN (192.168.5.25:3100)
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>Local LAN API URL</Text>
          <TextInput
            value={lanInput}
            onChangeText={setLanInput}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder={DEFAULT_LAN_URL}
            placeholderTextColor={theme.subtle}
            style={styles.input}
          />

          <Text style={styles.label}>Email</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            placeholder="you@example.com"
            placeholderTextColor={theme.subtle}
            style={styles.input}
          />

          <Text style={styles.label}>Password</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="Bar Assistant password"
            placeholderTextColor={theme.subtle}
            style={styles.input}
          />

          <TouchableOpacity
            style={styles.cfToggleRow}
            onPress={() => setShowRemoteSection((v) => !v)}
          >
            {showRemoteSection ? (
              <ChevronDown size={15} color={theme.gold} />
            ) : (
              <ChevronRight size={15} color={theme.muted} />
            )}
            <Text style={styles.cfToggleText}>
              Remote access (optional)
              {remoteInput.trim() || cfClientId.trim() ? ' · configured' : ''}
            </Text>
          </TouchableOpacity>

          {showRemoteSection && (
            <View style={styles.cfEditor}>
              <Text style={styles.cardSub}>
                Optional away-from-home URL. When configured, CocktailLab tries
                Local LAN first and falls back to HTTPS automatically.
              </Text>

              <View style={styles.presetRow}>
                <TouchableOpacity
                  onPress={() => setRemoteInput(DEFAULT_REMOTE_PRESET)}
                  style={[
                    styles.presetChip,
                    remoteInput === DEFAULT_REMOTE_PRESET && styles.presetChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.presetChipText,
                      remoteInput === DEFAULT_REMOTE_PRESET &&
                        styles.presetChipTextActive,
                    ]}
                  >
                    Use {DEFAULT_REMOTE_PRESET}
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.label}>Remote HTTPS URL</Text>
              <TextInput
                value={remoteInput}
                onChangeText={setRemoteInput}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                placeholder={DEFAULT_REMOTE_PRESET}
                placeholderTextColor={theme.subtle}
                style={styles.input}
              />

              <CfAccessFields
                clientId={cfClientId}
                clientSecret={cfClientSecret}
                onChangeClientId={setCfClientId}
                onChangeClientSecret={setCfClientSecret}
              />
            </View>
          )}

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={handleSignIn}
            disabled={submitting || isLoading}
          >
            {submitting ? (
              <ActivityIndicator color={theme.bg} />
            ) : (
              <Text style={styles.primaryBtnText}>Sign In & Sync Bar</Text>
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* Active Bar Selector */}
      {bars.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>ACTIVE BAR</Text>
          {bars.map((b) => {
            const active = b.id === activeBar.id;
            return (
              <TouchableOpacity
                key={b.id}
                style={[styles.barRow, active && styles.barRowActive]}
                onPress={() => setActiveBarId(b.id)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.barName}>{b.name}</Text>
                  {b.subtitle ? <Text style={styles.barSub}>{b.subtitle}</Text> : null}
                </View>
                {active && <Check size={18} color={theme.gold} />}
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {/* Units */}
      <View style={styles.card}>
        <Text style={styles.sectionLabel}>PREFERRED UNITS</Text>
        <View style={styles.unitRow}>
          {UNITS.map((u) => (
            <TouchableOpacity
              key={u}
              onPress={() => setUnit(u)}
              style={[styles.unitBtn, unit === u && styles.unitBtnActive]}
            >
              <Text style={[styles.unitText, unit === u && styles.unitTextActive]}>
                {u.toUpperCase()}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Guest Public Menu Link */}
      <TouchableOpacity
        style={styles.linkCard}
        onPress={() => Linking.openURL('https://menu.alves.us')}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>Open Public Guest Menu</Text>
          <Text style={styles.cardSub}>https://menu.alves.us (no login required)</Text>
        </View>
        <ExternalLink size={18} color={theme.gold} />
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },
  content: { padding: 18, paddingBottom: 42, gap: 16 },
  kicker: { color: theme.gold, fontSize: 11, letterSpacing: 1.8, fontWeight: '600' },
  title: { color: theme.cream, fontSize: 28, fontWeight: '700', marginTop: -10 },
  card: {
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 16,
    padding: 16,
    gap: 10,
  },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardTitle: { color: theme.cream, fontSize: 17, fontWeight: '700' },
  cardSub: { color: theme.muted, fontSize: 13, lineHeight: 18 },
  transportBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  transportBadgeLan: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  transportBadgeRemote: {
    backgroundColor: theme.goldDim,
    borderColor: theme.borderStrong,
  },
  transportBadgeText: { fontSize: 11, fontWeight: '700' },
  transportBadgeTextLan: { color: theme.emerald },
  transportBadgeTextRemote: { color: theme.goldLight },
  urlChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.surfaceElevated,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  urlChipText: { color: theme.goldLight, fontSize: 13, flex: 1 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  presetChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: theme.surfaceElevated,
    borderWidth: 1,
    borderColor: theme.border,
  },
  presetChipActive: { backgroundColor: theme.goldDim, borderColor: theme.gold },
  presetChipText: { color: theme.muted, fontSize: 12, fontWeight: '600' },
  presetChipTextActive: { color: theme.goldLight },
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
  errorText: { color: theme.rose, fontSize: 13 },
  primaryBtn: {
    backgroundColor: theme.gold,
    borderRadius: 12,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  primaryBtnText: { color: theme.bg, fontSize: 15, fontWeight: '700' },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(251, 113, 133, 0.35)',
    borderRadius: 12,
    paddingVertical: 11,
    marginTop: 4,
  },
  signOutText: { color: theme.rose, fontSize: 14, fontWeight: '600' },
  sectionLabel: { color: theme.gold, fontSize: 11, letterSpacing: 1.6, fontWeight: '700' },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    backgroundColor: theme.surfaceElevated,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  barRowActive: { borderColor: theme.gold, backgroundColor: theme.goldDim },
  barName: { color: theme.cream, fontSize: 15, fontWeight: '600' },
  barSub: { color: theme.muted, fontSize: 12, marginTop: 2 },
  unitRow: { flexDirection: 'row', gap: 8 },
  unitBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: theme.surfaceElevated,
    borderWidth: 1,
    borderColor: theme.border,
  },
  unitBtnActive: { backgroundColor: theme.goldDim, borderColor: theme.gold },
  unitText: { color: theme.muted, fontSize: 13, fontWeight: '700' },
  unitTextActive: { color: theme.goldLight },
  linkCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  cfToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 6,
    paddingBottom: 2,
  },
  cfToggleText: {
    color: theme.goldLight,
    fontSize: 13,
    fontWeight: '600',
  },
  cfHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  cfEditBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: theme.goldDim,
    borderWidth: 1,
    borderColor: theme.borderStrong,
  },
  cfEditBtnText: {
    color: theme.goldLight,
    fontSize: 13,
    fontWeight: '600',
  },
  syncLanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: theme.surfaceElevated,
    borderWidth: 1,
    borderColor: theme.borderStrong,
  },
  syncLanBtnText: {
    color: theme.goldLight,
    fontSize: 13,
    fontWeight: '600',
  },
  cfSavedMsg: {
    color: theme.emerald,
    fontSize: 12,
    fontWeight: '600',
  },
  cfEditor: {
    marginTop: 4,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: theme.border,
    gap: 10,
  },
  cfActionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  cfActionBtn: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  cfDangerBtn: {
    borderColor: 'rgba(251, 113, 133, 0.35)',
    backgroundColor: 'rgba(251, 113, 133, 0.08)',
  },
  cfDangerText: { color: theme.rose, fontSize: 13, fontWeight: '600' },
  cfCancelBtn: {
    borderColor: theme.border,
    backgroundColor: theme.surfaceElevated,
  },
  cfCancelText: { color: theme.muted, fontSize: 13, fontWeight: '600' },
  cfSaveBtn: {
    borderColor: theme.gold,
    backgroundColor: theme.gold,
  },
  cfSaveText: { color: theme.bg, fontSize: 13, fontWeight: '700' },
});
