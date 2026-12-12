import React from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Camera, Martini, Sparkles } from 'lucide-react-native';
import { useMobileBar } from '../context/MobileBarContext';
import { theme } from '../theme';

interface LoungeScreenProps {
  onOpenScanner: () => void;
  onOpenCocktails: () => void;
  onOpenAccount: () => void;
}

export function LoungeScreen({
  onOpenScanner,
  onOpenCocktails,
  onOpenAccount,
}: LoungeScreenProps) {
  const {
    isAuthenticated,
    activeBar,
    bars,
    setActiveBarId,
    stats,
    recommended,
    cocktails,
    isLoading,
    refresh,
  } = useMobileBar();

  const topRec = recommended[0];
  const makeableList = cocktails.filter((c) => c.in_bar_shelf).slice(0, 6);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={isLoading} onRefresh={refresh} tintColor={theme.gold} />
      }
    >
      <Text style={styles.kicker}>COCKTAILLAB · THE MIDNIGHT MENU</Text>
      <Text style={styles.title}>{activeBar.name}</Text>

      {/* Multi-bar pills */}
      {bars.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.barRow}>
          {bars.map((b) => {
            const active = b.id === activeBar.id;
            return (
              <TouchableOpacity
                key={b.id}
                onPress={() => setActiveBarId(b.id)}
                style={[styles.barChip, active && styles.barChipActive]}
              >
                <Text style={[styles.barChipText, active && styles.barChipTextActive]}>
                  {b.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {!isAuthenticated && (
        <TouchableOpacity style={styles.goldBanner} onPress={onOpenAccount}>
          <Text style={styles.bannerTag}>CONNECT TO BAR.ALVES.US</Text>
          <Text style={styles.bannerTitle}>Sign in to sync your live bars &amp; AI Camera</Text>
          <Text style={styles.bannerSub}>Tap here to sign in with your Bar Assistant account →</Text>
        </TouchableOpacity>
      )}

      {/* KPI Cards */}
      <View style={styles.kpiRow}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiNum}>{stats.total_cocktails}</Text>
          <Text style={styles.kpiLabel}>Recipes</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiNum}>{stats.total_bar_shelf_ingredients}</Text>
          <Text style={styles.kpiLabel}>On Shelf</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={[styles.kpiNum, { color: theme.gold }]}>
            {stats.total_bar_shelf_cocktails}
          </Text>
          <Text style={styles.kpiLabel}>Makeable</Text>
        </View>
      </View>

      {/* Camera Inventory CTA */}
      <TouchableOpacity style={styles.scanCard} onPress={onOpenScanner}>
        <View style={styles.scanIconBox}>
          <Camera color="#12100c" size={24} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.scanTitle}>Scan Liquor Shelf with Camera</Text>
          <Text style={styles.scanSub}>
            Snap a photo of your bottles — Gemini Vision adds them to {activeBar.name} automatically.
          </Text>
        </View>
      </TouchableOpacity>

      {/* Next Bottle to Buy */}
      {topRec && (
        <View style={styles.goldBanner}>
          <View style={styles.rowGap}>
            <Sparkles color={theme.gold} size={14} />
            <Text style={styles.bannerTag}>NEXT BOTTLE TO BUY</Text>
          </View>
          <Text style={styles.bannerTitle}>
            Add {topRec.name} — unlocks {topRec.potential_cocktails} new cocktails
          </Text>
        </View>
      )}

      {/* Ready to Pour Tonight */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Ready to Pour Tonight</Text>
        <TouchableOpacity onPress={onOpenCocktails}>
          <Text style={styles.linkText}>See All</Text>
        </TouchableOpacity>
      </View>

      {makeableList.length === 0 ? (
        <View style={styles.emptyCard}>
          <Martini color={theme.subtle} size={24} />
          <Text style={styles.emptyText}>
            {isAuthenticated
              ? 'Scan your shelf or mark bottles in stock to see makeable cocktails.'
              : 'Sign in under Account to load your live bar recipes.'}
          </Text>
        </View>
      ) : (
        makeableList.map((c) => (
          <TouchableOpacity key={c.id} style={styles.drinkRow} onPress={onOpenCocktails}>
            <View style={{ flex: 1 }}>
              <Text style={styles.drinkName}>{c.name}</Text>
              <Text style={styles.drinkMeta}>
                {c.glass?.name ?? 'Coupe'} · {c.abv !== null ? `${c.abv}% ABV` : 'Classic'}
              </Text>
            </View>
            <View style={styles.stockPill}>
              <Text style={styles.stockPillText}>In Stock</Text>
            </View>
          </TouchableOpacity>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },
  content: { padding: 18, paddingBottom: 40 },
  kicker: { color: theme.gold, fontSize: 11, fontWeight: '700', letterSpacing: 1.8 },
  title: { color: theme.cream, fontSize: 30, fontWeight: '700', marginTop: 4, marginBottom: 14 },
  barRow: { marginBottom: 14 },
  barChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.surface,
    marginRight: 8,
  },
  barChipActive: { backgroundColor: theme.gold, borderColor: theme.gold },
  barChipText: { color: theme.muted, fontSize: 12, fontWeight: '600' },
  barChipTextActive: { color: '#12100c' },
  kpiRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  kpiCard: {
    flex: 1,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
  },
  kpiNum: { color: theme.cream, fontSize: 26, fontWeight: '700' },
  kpiLabel: { color: theme.muted, fontSize: 11, marginTop: 4 },
  scanCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: theme.surfaceElevated,
    borderWidth: 1,
    borderColor: theme.borderStrong,
    borderRadius: 18,
    padding: 16,
    marginBottom: 16,
  },
  scanIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: theme.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanTitle: { color: theme.cream, fontSize: 16, fontWeight: '700' },
  scanSub: { color: theme.muted, fontSize: 12, marginTop: 3, lineHeight: 17 },
  goldBanner: {
    backgroundColor: theme.goldDim,
    borderWidth: 1,
    borderColor: theme.borderStrong,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bannerTag: { color: theme.goldLight, fontSize: 10, fontWeight: '700', letterSpacing: 1.4 },
  bannerTitle: { color: theme.cream, fontSize: 16, fontWeight: '700', marginTop: 4 },
  bannerSub: { color: theme.muted, fontSize: 12, marginTop: 4 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 10,
  },
  sectionTitle: { color: theme.cream, fontSize: 18, fontWeight: '700' },
  linkText: { color: theme.gold, fontSize: 13, fontWeight: '600' },
  emptyCard: {
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: { color: theme.muted, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  drinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
  },
  drinkName: { color: theme.cream, fontSize: 16, fontWeight: '600' },
  drinkMeta: { color: theme.muted, fontSize: 12, marginTop: 2 },
  stockPill: {
    backgroundColor: theme.emeraldBg,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  stockPillText: { color: theme.emerald, fontSize: 11, fontWeight: '700' },
});
