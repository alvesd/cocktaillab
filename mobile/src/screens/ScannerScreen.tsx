import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import {
  Camera,
  CheckCircle2,
  Circle,
  Image as ImageIcon,
  RefreshCw,
  Sparkles,
  Zap,
  ZapOff,
} from 'lucide-react-native';
import { useMobileBar } from '../context/MobileBarContext';
import type { PhotoUploadMeta } from '../api/client';
import { theme } from '../theme';
import type { ShelfPhotoResult } from '../types';

export function ScannerScreen() {
  const { activeBar, isAuthenticated, scanShelfPhoto, addScannedBottlesToShelf } = useMobileBar();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView | null>(null);

  const [flash, setFlash] = useState<'off' | 'on'>('off');
  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [lastPhotoMeta, setLastPhotoMeta] = useState<PhotoUploadMeta | undefined>(
    undefined
  );
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<ShelfPhotoResult | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [selectedUnmatched, setSelectedUnmatched] = useState<string[]>([]);

  const processPhoto = async (uri: string, meta?: PhotoUploadMeta) => {
    setCapturedUri(uri);
    setLastPhotoMeta(meta);
    setScanError(null);
    setResult(null);
    setSelectedIds([]);
    setSelectedUnmatched([]);
    setScanning(true);
    try {
      const scanRes = await scanShelfPhoto(uri, meta);
      setResult(scanRes);
      setSelectedIds(scanRes.matched.filter((m) => !m.alreadyInShelf).map((m) => m.id));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to analyze shelf photo.';
      setScanError(msg);
      Alert.alert('Shelf Scan Failed', msg);
    } finally {
      setScanning(false);
    }
  };

  const handleCapture = async () => {
    if (!cameraRef.current) return;
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.6,
        skipProcessing: false,
      });
      if (photo?.uri) {
        await processPhoto(photo.uri, { mimeType: 'image/jpeg' });
      }
    } catch (err) {
      Alert.alert('Camera Error', err instanceof Error ? err.message : 'Could not capture photo.');
    }
  };

  const handlePickFromLibrary = async () => {
    const picker = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.6,
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
    if (!picker.canceled && picker.assets[0]?.uri) {
      const asset = picker.assets[0];
      await processPhoto(asset.uri, {
        fileName: asset.fileName,
        mimeType: asset.mimeType,
      });
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectUnmatched = (label: string) => {
    setSelectedUnmatched((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    );
  };

  const handleConfirmAdd = async () => {
    const count = selectedIds.length + selectedUnmatched.length;
    if (count === 0) return;
    setSaving(true);
    try {
      await addScannedBottlesToShelf(selectedIds, selectedUnmatched);
      Alert.alert(
        'Shelf Updated',
        `Added ${count} bottle${count === 1 ? '' : 's'} to ${activeBar.name}!`
      );
      setCapturedUri(null);
      setResult(null);
      setSelectedIds([]);
      setSelectedUnmatched([]);
    } catch (err) {
      Alert.alert('Save Failed', err instanceof Error ? err.message : 'Could not update shelf.');
    } finally {
      setSaving(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <View style={styles.centered}>
        <Camera color={theme.gold} size={44} />
        <Text style={styles.title}>AI Shelf Camera</Text>
        <Text style={styles.subtitle}>
          Sign in under the Account tab to photograph your liquor shelf and detect bottles with
          Gemini Vision.
        </Text>
      </View>
    );
  }

  const newMatches = result?.matched.filter((m) => !m.alreadyInShelf) ?? [];
  const existingMatches = result?.matched.filter((m) => m.alreadyInShelf) ?? [];
  const unmatchedLabels = result?.unmatched ?? [];
  const totalSelected = selectedIds.length + selectedUnmatched.length;

  const handleCancelScan = () => {
    if (saving) return;
    setCapturedUri(null);
    setLastPhotoMeta(undefined);
    setScanError(null);
    setResult(null);
    setSelectedIds([]);
    setSelectedUnmatched([]);
  };

  if (capturedUri) {
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.kicker}>GEMINI VISION INVENTORY</Text>
            <Text style={styles.title}>Confirm Shelf Additions</Text>
          </View>
          <TouchableOpacity
            style={styles.iconPill}
            disabled={saving}
            onPress={handleCancelScan}
          >
            <RefreshCw color={theme.goldLight} size={15} />
            <Text style={styles.iconPillText}>Retake</Text>
          </TouchableOpacity>
        </View>

        <Image source={{ uri: capturedUri }} style={styles.previewImage} resizeMode="cover" />

        {scanning ? (
          <View style={styles.card}>
            <ActivityIndicator color={theme.gold} size="large" />
            <Text style={styles.scanningText}>
              Identifying bottles on your {activeBar.name} shelf…
            </Text>
          </View>
        ) : scanError ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Shelf Scan Failed</Text>
            <Text style={styles.scanErrorText}>{scanError}</Text>
            <View style={styles.confirmActionRow}>
              <TouchableOpacity
                style={[styles.secondaryButton, { justifyContent: 'center' }]}
                onPress={handleCancelScan}
              >
                <Text style={styles.secondaryButtonText}>Retake</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.goldButton, { flex: 1 }]}
                onPress={() => void processPhoto(capturedUri, lastPhotoMeta)}
              >
                <Text style={styles.goldButtonText}>Retry Scan</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : result ? (
          <View style={styles.card}>
            <View style={styles.sectionHeaderRow}>
              <View style={styles.sectionHeader}>
                <Sparkles color={theme.gold} size={16} />
                <Text style={styles.sectionTitle}>
                  New Additions ({newMatches.length})
                </Text>
              </View>
              {newMatches.length > 0 && (
                <View style={styles.bulkActionRow}>
                  <TouchableOpacity
                    disabled={saving}
                    onPress={() => setSelectedIds(newMatches.map((m) => m.id))}
                  >
                    <Text style={styles.bulkActionLink}>Select All</Text>
                  </TouchableOpacity>
                  <Text style={styles.bulkActionDot}>·</Text>
                  <TouchableOpacity disabled={saving} onPress={() => setSelectedIds([])}>
                    <Text style={styles.bulkActionMuted}>Clear</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {newMatches.length === 0 ? (
              <Text style={styles.emptyText}>
                {existingMatches.length > 0
                  ? 'Every matched bottle from this photo is already in your shelf inventory.'
                  : 'No catalog bottles matched this photo. Try a closer, well-lit shot of the labels.'}
              </Text>
            ) : (
              <>
                {newMatches.map((item) => {
                  const checked = selectedIds.includes(item.id);
                  return (
                    <TouchableOpacity
                      key={item.id}
                      disabled={saving}
                      style={styles.matchRow}
                      onPress={() => toggleSelect(item.id)}
                    >
                      {checked ? (
                        <CheckCircle2 color={theme.emerald} size={20} />
                      ) : (
                        <Circle color={theme.subtle} size={20} />
                      )}
                      <Text style={[styles.matchName, { flex: 1 }]}>{item.name}</Text>
                      <Text style={styles.willAddTag}>{checked ? 'Will Add' : 'Skip'}</Text>
                    </TouchableOpacity>
                  );
                })}
              </>
            )}

            {existingMatches.length > 0 && (
              <View style={styles.existingBox}>
                <Text style={styles.unmatchedLabel}>
                  Already on Shelf ({existingMatches.length})
                </Text>
                <View style={styles.existingWrap}>
                  {existingMatches.map((item) => (
                    <View key={item.id} style={styles.existingPill}>
                      <CheckCircle2 color={theme.emerald} size={13} />
                      <Text style={styles.existingPillText}>{item.name}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {unmatchedLabels.length > 0 && (
              <View style={styles.unmatchedBox}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.unmatchedLabel}>
                    Unmatched Labels ({unmatchedLabels.length})
                  </Text>
                  <View style={styles.bulkActionRow}>
                    <TouchableOpacity
                      disabled={saving}
                      onPress={() => setSelectedUnmatched([...unmatchedLabels])}
                    >
                      <Text style={styles.bulkActionLink}>Create All</Text>
                    </TouchableOpacity>
                    <Text style={styles.bulkActionDot}>·</Text>
                    <TouchableOpacity disabled={saving} onPress={() => setSelectedUnmatched([])}>
                      <Text style={styles.bulkActionMuted}>Skip All</Text>
                    </TouchableOpacity>
                  </View>
                </View>
                {unmatchedLabels.map((label) => {
                  const checked = selectedUnmatched.includes(label);
                  return (
                    <TouchableOpacity
                      key={label}
                      disabled={saving}
                      style={styles.matchRow}
                      onPress={() => toggleSelectUnmatched(label)}
                    >
                      {checked ? (
                        <CheckCircle2 color={theme.emerald} size={18} />
                      ) : (
                        <Circle color={theme.subtle} size={18} />
                      )}
                      <Text style={[styles.matchName, { flex: 1, fontSize: 14 }]}>{label}</Text>
                      <Text style={styles.willAddTag}>{checked ? 'Create & Add' : 'Skip'}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            <View style={styles.confirmActionRow}>
              <TouchableOpacity
                style={[styles.secondaryButton, { justifyContent: 'center' }]}
                disabled={saving}
                onPress={handleCancelScan}
              >
                <Text style={styles.secondaryButtonText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.goldButton,
                  { flex: 1, opacity: saving || totalSelected === 0 ? 0.55 : 1 },
                ]}
                disabled={saving || totalSelected === 0}
                onPress={handleConfirmAdd}
              >
                <Text style={styles.goldButtonText}>
                  {saving
                    ? 'Saving…'
                    : `Confirm & Add ${totalSelected} Bottle${totalSelected === 1 ? '' : 's'}`}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </ScrollView>
    );
  }

  if (!permission) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={theme.gold} />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.centered}>
        <Camera color={theme.gold} size={44} />
        <Text style={styles.title}>Camera Access Needed</Text>
        <Text style={styles.subtitle}>
          Allow camera access to scan bottles on your {activeBar.name} shelf automatically.
        </Text>
        <TouchableOpacity style={styles.goldButton} onPress={requestPermission}>
          <Text style={styles.goldButtonText}>Grant Camera Permission</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryButton} onPress={handlePickFromLibrary}>
          <ImageIcon color={theme.goldLight} size={16} />
          <Text style={styles.secondaryButtonText}>Pick from Photo Library</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.cameraContainer}>
      <CameraView ref={cameraRef} style={styles.camera} facing="back" flash={flash}>
        <View style={styles.cameraOverlay}>
          <View style={styles.cameraTopBar}>
            <View style={styles.barBadge}>
              <Sparkles color={theme.gold} size={14} />
              <Text style={styles.barBadgeText}>{activeBar.name} · Shelf Scanner</Text>
            </View>
            <TouchableOpacity
              style={styles.flashButton}
              onPress={() => setFlash((f) => (f === 'off' ? 'on' : 'off'))}
            >
              {flash === 'on' ? (
                <Zap color={theme.gold} size={20} />
              ) : (
                <ZapOff color={theme.cream} size={20} />
              )}
            </TouchableOpacity>
          </View>

          {/* Framing Guide */}
          <View style={styles.frameGuide}>
            <Text style={styles.frameHint}>Frame bottle labels clearly in good lighting</Text>
          </View>

          {/* Shutter Bar */}
          <View style={styles.cameraBottomBar}>
            <TouchableOpacity style={styles.galleryBtn} onPress={handlePickFromLibrary}>
              <ImageIcon color={theme.cream} size={22} />
            </TouchableOpacity>

            <TouchableOpacity style={styles.shutterOuter} onPress={handleCapture}>
              <View style={styles.shutterInner} />
            </TouchableOpacity>

            <View style={{ width: 48 }} />
          </View>
        </View>
      </CameraView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },
  scrollContent: { padding: 18, paddingBottom: 40 },
  centered: {
    flex: 1,
    backgroundColor: theme.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 12,
  },
  kicker: {
    color: theme.gold,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.8,
  },
  title: {
    color: theme.cream,
    fontSize: 26,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    color: theme.muted,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 8,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  iconPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.surface,
  },
  iconPillText: { color: theme.goldLight, fontSize: 12, fontWeight: '600' },
  previewImage: {
    width: '100%',
    height: 240,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.border,
    marginBottom: 16,
  },
  card: {
    backgroundColor: theme.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 18,
  },
  scanningText: {
    color: theme.muted,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 12,
  },
  scanErrorText: {
    color: theme.rose,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bulkActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bulkActionLink: { color: theme.gold, fontSize: 12, fontWeight: '600' },
  bulkActionDot: { color: theme.subtle, fontSize: 12 },
  bulkActionMuted: { color: theme.muted, fontSize: 12, fontWeight: '600' },
  sectionTitle: { color: theme.goldLight, fontSize: 15, fontWeight: '700' },
  emptyText: { color: theme.muted, fontSize: 13, lineHeight: 19 },
  matchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(226, 184, 107, 0.1)',
  },
  matchName: { color: theme.cream, fontSize: 15, fontWeight: '500' },
  willAddTag: {
    color: theme.goldLight,
    fontSize: 11,
    fontWeight: '600',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.goldDim,
  },
  existingBox: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  existingWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  existingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: theme.emeraldBg,
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.25)',
  },
  existingPillText: { color: theme.emerald, fontSize: 12, fontWeight: '600' },
  confirmActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
  },
  unmatchedBox: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  unmatchedLabel: { color: theme.subtle, fontSize: 11, fontWeight: '700', marginBottom: 4 },
  unmatchedList: { color: theme.muted, fontSize: 12, lineHeight: 18 },
  goldButton: {
    backgroundColor: theme.gold,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 14,
    alignItems: 'center',
  },
  goldButtonText: { color: '#12100c', fontSize: 14, fontWeight: '700' },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.surface,
  },
  secondaryButtonText: { color: theme.goldLight, fontSize: 13, fontWeight: '600' },
  cameraContainer: { flex: 1, backgroundColor: '#000' },
  camera: { flex: 1 },
  cameraOverlay: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 20,
  },
  cameraTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  barBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(14, 14, 16, 0.78)',
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  barBadgeText: { color: theme.cream, fontSize: 12, fontWeight: '600' },
  flashButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(14, 14, 16, 0.75)',
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frameGuide: {
    height: 260,
    borderRadius: 24,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(226, 184, 107, 0.65)',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 14,
  },
  frameHint: {
    color: theme.goldLight,
    fontSize: 12,
    backgroundColor: 'rgba(14, 14, 16, 0.72)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  cameraBottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
  },
  galleryBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(14, 14, 16, 0.75)',
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterOuter: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 3,
    borderColor: theme.gold,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(14, 14, 16, 0.45)',
  },
  shutterInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: theme.gold,
  },
});
