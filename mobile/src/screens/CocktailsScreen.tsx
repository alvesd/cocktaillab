import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  CheckCircle2,
  Circle,
  Heart,
  Martini,
  Search,
  X,
} from 'lucide-react-native';
import { useMobileBar } from '../context/MobileBarContext';
import { theme } from '../theme';
import { formatAmount, type Cocktail, type UnitSystem } from '../types';

const SCALES = [1, 2, 4] as const;
const UNITS: UnitSystem[] = ['oz', 'ml', 'cl'];

export function CocktailsScreen() {
  const {
    activeBar,
    cocktails,
    getImageHeaders,
    unit,
    setUnit,
    isLoading,
    catalogStatus,
    refresh,
    toggleFavorite,
  } = useMobileBar();

  const [query, setQuery] = useState('');
  const [onlyMakeable, setOnlyMakeable] = useState(false);
  const [selected, setSelected] = useState<Cocktail | null>(null);
  const [scale, setScale] = useState<number>(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cocktails.filter((c) => {
      if (onlyMakeable && !c.in_bar_shelf) return false;
      if (!q) return true;
      if (c.name.toLowerCase().includes(q)) return true;
      if (c.description?.toLowerCase().includes(q)) return true;
      if (c.ingredients?.some((i) => i.ingredient.name.toLowerCase().includes(q))) return true;
      return false;
    });
  }, [cocktails, query, onlyMakeable]);

  const activeSelected = useMemo(
    () => (selected ? cocktails.find((c) => c.id === selected.id) ?? selected : null),
    [cocktails, selected]
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.kicker}>{activeBar.name.toUpperCase()} · MENU</Text>
        <Text style={styles.title}>Cocktails</Text>

        <View style={styles.searchRow}>
          <Search size={16} color={theme.subtle} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search cocktails or spirits..."
            placeholderTextColor={theme.subtle}
            style={styles.searchInput}
            returnKeyType="search"
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')}>
              <X size={16} color={theme.subtle} />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.filterRow}>
          <TouchableOpacity
            onPress={() => setOnlyMakeable((prev) => !prev)}
            style={[styles.filterPill, onlyMakeable && styles.filterPillActive]}
          >
            <Text style={[styles.filterPillText, onlyMakeable && styles.filterPillTextActive]}>
              Can Make Now
            </Text>
          </TouchableOpacity>
          <Text style={styles.countText}>{filtered.length} recipes</Text>
        </View>
        {catalogStatus !== 'complete' && (
          <Text style={styles.statusText} accessibilityLiveRegion="polite">
            {catalogStatus === 'loading'
              ? 'Loading the rest of your recipes…'
              : 'Some recipes could not be loaded. Pull to refresh.'}
          </Text>
        )}
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={isLoading} onRefresh={refresh} tintColor={theme.gold} />
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Martini size={32} color={theme.subtle} />
            <Text style={styles.emptyTitle}>No Cocktails Found</Text>
            <Text style={styles.emptySub}>
              {cocktails.length === 0
                ? 'Sign in under Account to sync your bar recipes.'
                : 'Try adjusting your search or filter.'}
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const thumb = item.images?.[0]?.url;
          return (
            <TouchableOpacity
              style={styles.card}
              activeOpacity={0.85}
              onPress={() => {
                setScale(1);
                setSelected(item);
              }}
            >
              {thumb ? (
                <Image
                  source={{ uri: thumb, headers: getImageHeaders(thumb) }}
                  style={styles.thumb}
                />
              ) : (
                <View style={styles.thumbPlaceholder}>
                  <Martini size={22} color={theme.gold} />
                </View>
              )}

              <View style={styles.cardBody}>
                <View style={styles.cardTitleRow}>
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <TouchableOpacity
                    onPress={() => toggleFavorite(item.id)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Heart
                      size={18}
                      color={item.is_favorited ? theme.rose : theme.subtle}
                      fill={item.is_favorited ? theme.rose : 'transparent'}
                    />
                  </TouchableOpacity>
                </View>

                <View style={styles.metaRow}>
                  {item.abv != null && (
                    <Text style={styles.metaText}>{Math.round(item.abv)}% ABV</Text>
                  )}
                  {item.glass?.name && (
                    <Text style={styles.metaText}>· {item.glass.name}</Text>
                  )}
                  {item.in_bar_shelf && (
                    <View style={styles.readyBadge}>
                      <Text style={styles.readyBadgeText}>Ready</Text>
                    </View>
                  )}
                </View>

                {item.ingredients && item.ingredients.length > 0 && (
                  <Text style={styles.ingredientPreview} numberOfLines={1}>
                    {item.ingredients.map((i) => i.ingredient.name).join(' · ')}
                  </Text>
                )}
              </View>
            </TouchableOpacity>
          );
        }}
      />

      {/* Full Recipe Ledger Modal */}
      <Modal
        visible={Boolean(activeSelected)}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setSelected(null)}
      >
        {activeSelected && (
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalKicker}>RECIPE LEDGER</Text>
              <TouchableOpacity onPress={() => setSelected(null)} style={styles.closeBtn}>
                <X size={20} color={theme.cream} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalContent}>
              {activeSelected.images?.[0]?.url && (
                <Image
                  source={{
                    uri: activeSelected.images[0].url,
                    headers: getImageHeaders(activeSelected.images[0].url),
                  }}
                  style={styles.heroImage}
                />
              )}

              <View style={styles.modalTitleRow}>
                <Text style={styles.modalTitle}>{activeSelected.name}</Text>
                <TouchableOpacity onPress={() => toggleFavorite(activeSelected.id)}>
                  <Heart
                    size={22}
                    color={activeSelected.is_favorited ? theme.rose : theme.subtle}
                    fill={activeSelected.is_favorited ? theme.rose : 'transparent'}
                  />
                </TouchableOpacity>
              </View>

              <View style={styles.badgeRow}>
                {activeSelected.abv != null && (
                  <View style={styles.infoPill}>
                    <Text style={styles.infoPillText}>{Math.round(activeSelected.abv)}% ABV</Text>
                  </View>
                )}
                {activeSelected.glass?.name && (
                  <View style={styles.infoPill}>
                    <Text style={styles.infoPillText}>{activeSelected.glass.name}</Text>
                  </View>
                )}
                {activeSelected.method?.name && (
                  <View style={styles.infoPill}>
                    <Text style={styles.infoPillText}>{activeSelected.method.name}</Text>
                  </View>
                )}
              </View>

              {activeSelected.description ? (
                <Text style={styles.description}>{activeSelected.description}</Text>
              ) : null}

              {/* Controls: Unit & Scale */}
              <View style={styles.controlsRow}>
                <View style={styles.segmentGroup}>
                  {UNITS.map((u) => (
                    <TouchableOpacity
                      key={u}
                      onPress={() => setUnit(u)}
                      style={[styles.segmentBtn, unit === u && styles.segmentBtnActive]}
                    >
                      <Text
                        style={[styles.segmentText, unit === u && styles.segmentTextActive]}
                      >
                        {u}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={styles.segmentGroup}>
                  {SCALES.map((s) => (
                    <TouchableOpacity
                      key={s}
                      onPress={() => setScale(s)}
                      style={[styles.segmentBtn, scale === s && styles.segmentBtnActive]}
                    >
                      <Text
                        style={[styles.segmentText, scale === s && styles.segmentTextActive]}
                      >
                        {s}x
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Ingredients */}
              <Text style={styles.sectionHeading}>INGREDIENTS</Text>
              <View style={styles.ledgerCard}>
                {(activeSelected.ingredients ?? []).map((ing, idx) => (
                  <View
                    key={`${ing.ingredient.id}-${idx}`}
                    style={[
                      styles.ingRow,
                      idx > 0 && styles.ingRowBorder,
                    ]}
                  >
                    {ing.in_bar_shelf ? (
                      <CheckCircle2 size={16} color={theme.emerald} />
                    ) : (
                      <Circle size={16} color={theme.subtle} />
                    )}
                    <View style={styles.ingNameCol}>
                      <Text style={styles.ingName}>
                        {ing.ingredient.name}
                        {ing.optional ? ' (optional)' : ''}
                      </Text>
                      {ing.note ? <Text style={styles.ingNote}>{ing.note}</Text> : null}
                    </View>
                    <Text style={styles.ingAmount}>
                      {formatAmount(ing.amount, ing.units, unit, scale)}
                    </Text>
                  </View>
                ))}
              </View>

              {/* Garnish */}
              {activeSelected.garnish ? (
                <>
                  <Text style={styles.sectionHeading}>GARNISH</Text>
                  <View style={styles.ledgerCard}>
                    <Text style={styles.bodyText}>{activeSelected.garnish}</Text>
                  </View>
                </>
              ) : null}

              {/* Preparation */}
              <Text style={styles.sectionHeading}>PREPARATION</Text>
              <View style={styles.ledgerCard}>
                <Text style={styles.bodyText}>
                  {activeSelected.instructions || 'No instructions recorded.'}
                </Text>
              </View>
            </ScrollView>
          </View>
        )}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },
  header: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 10 },
  kicker: { color: theme.gold, fontSize: 11, letterSpacing: 1.8, fontWeight: '600' },
  title: { color: theme.cream, fontSize: 28, fontWeight: '700', marginTop: 2, marginBottom: 12 },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
  },
  searchInput: { flex: 1, color: theme.cream, fontSize: 15 },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.surface,
  },
  filterPillActive: {
    backgroundColor: theme.goldDim,
    borderColor: theme.gold,
  },
  filterPillText: { color: theme.muted, fontSize: 13, fontWeight: '600' },
  filterPillTextActive: { color: theme.goldLight },
  countText: { color: theme.subtle, fontSize: 12 },
  statusText: { color: theme.muted, fontSize: 12, marginTop: 8 },
  listContent: { paddingHorizontal: 18, paddingBottom: 32, gap: 10 },
  card: {
    flexDirection: 'row',
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 14,
    padding: 12,
    gap: 12,
    alignItems: 'center',
  },
  thumb: { width: 58, height: 58, borderRadius: 10, backgroundColor: theme.surfaceElevated },
  thumbPlaceholder: {
    width: 58,
    height: 58,
    borderRadius: 10,
    backgroundColor: theme.goldDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: { flex: 1, gap: 4 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTitle: { color: theme.cream, fontSize: 16, fontWeight: '600', flex: 1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  metaText: { color: theme.muted, fontSize: 12 },
  readyBadge: {
    backgroundColor: theme.emeraldBg,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  readyBadgeText: { color: theme.emerald, fontSize: 11, fontWeight: '600' },
  ingredientPreview: { color: theme.subtle, fontSize: 12 },
  emptyBox: { alignItems: 'center', paddingTop: 64, gap: 8 },
  emptyTitle: { color: theme.cream, fontSize: 17, fontWeight: '600' },
  emptySub: { color: theme.muted, fontSize: 13, textAlign: 'center', maxWidth: 260 },
  modalContainer: { flex: 1, backgroundColor: theme.bg },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  modalKicker: { color: theme.gold, fontSize: 12, letterSpacing: 1.8, fontWeight: '700' },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: theme.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalContent: { padding: 18, paddingBottom: 48 },
  heroImage: { width: '100%', height: 220, borderRadius: 14, marginBottom: 16 },
  modalTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  modalTitle: { color: theme.cream, fontSize: 26, fontWeight: '700', flex: 1 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10, marginBottom: 14 },
  infoPill: {
    backgroundColor: theme.surfaceElevated,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  infoPillText: { color: theme.goldLight, fontSize: 12, fontWeight: '600' },
  description: { color: theme.muted, fontSize: 14, lineHeight: 20, marginBottom: 16 },
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 18,
    gap: 10,
  },
  segmentGroup: {
    flexDirection: 'row',
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 10,
    padding: 3,
  },
  segmentBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 7 },
  segmentBtnActive: { backgroundColor: theme.goldDim },
  segmentText: { color: theme.muted, fontSize: 13, fontWeight: '600' },
  segmentTextActive: { color: theme.goldLight },
  sectionHeading: {
    color: theme.gold,
    fontSize: 11,
    letterSpacing: 1.6,
    fontWeight: '700',
    marginTop: 10,
    marginBottom: 8,
  },
  ledgerCard: {
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
  },
  ingRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  ingRowBorder: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)' },
  ingNameCol: { flex: 1 },
  ingName: { color: theme.cream, fontSize: 15, fontWeight: '500' },
  ingNote: { color: theme.subtle, fontSize: 12, marginTop: 2 },
  ingAmount: { color: theme.goldLight, fontSize: 14, fontWeight: '700' },
  bodyText: { color: theme.cream, fontSize: 14, lineHeight: 22 },
});
