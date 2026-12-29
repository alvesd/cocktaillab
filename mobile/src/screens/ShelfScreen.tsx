import React, { useMemo, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Camera, CheckCircle2, Circle, Package, Search, X } from 'lucide-react-native';
import { useMobileBar } from '../context/MobileBarContext';
import { theme } from '../theme';

interface ShelfScreenProps {
  onOpenScanner: () => void;
}

export function ShelfScreen({ onOpenScanner }: ShelfScreenProps) {
  const {
    activeBar,
    ingredients,
    isLoading,
    catalogStatus,
    refresh,
    toggleIngredientInShelf,
  } = useMobileBar();
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'in_shelf' | 'all'>('in_shelf');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ingredients.filter((ing) => {
      if (tab === 'in_shelf' && !ing.in_bar_shelf) return false;
      if (!q) return true;
      return (
        ing.name.toLowerCase().includes(q) ||
        (ing.origin?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [ingredients, query, tab]);

  const stockedCount = useMemo(
    () => ingredients.filter((i) => i.in_bar_shelf).length,
    [ingredients]
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <View>
            <Text style={styles.kicker}>{activeBar.name.toUpperCase()} · INVENTORY</Text>
            <Text style={styles.title}>Bar Shelf</Text>
          </View>
          <TouchableOpacity style={styles.scanCta} onPress={onOpenScanner}>
            <Camera size={16} color={theme.bg} />
            <Text style={styles.scanCtaText}>AI Scan</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.searchRow}>
          <Search size={16} color={theme.subtle} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search spirits, liqueurs, mixers..."
            placeholderTextColor={theme.subtle}
            style={styles.searchInput}
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')}>
              <X size={16} color={theme.subtle} />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.tabRow}>
          <TouchableOpacity
            onPress={() => setTab('in_shelf')}
            style={[styles.tabBtn, tab === 'in_shelf' && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, tab === 'in_shelf' && styles.tabTextActive]}>
              In Shelf ({stockedCount})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setTab('all')}
            style={[styles.tabBtn, tab === 'all' && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, tab === 'all' && styles.tabTextActive]}>
              All Ingredients ({ingredients.length})
            </Text>
          </TouchableOpacity>
        </View>
        {catalogStatus !== 'complete' && (
          <Text style={styles.statusText} accessibilityLiveRegion="polite">
            {catalogStatus === 'loading'
              ? 'Loading the rest of your ingredients…'
              : 'Some ingredients could not be loaded. Pull to refresh.'}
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
            <Package size={32} color={theme.subtle} />
            <Text style={styles.emptyTitle}>No Bottles Here Yet</Text>
            <Text style={styles.emptySub}>
              Tap AI Scan to photograph your liquor shelf or switch to All Ingredients to stock
              bottles manually.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.row}
            activeOpacity={0.8}
            onPress={() => toggleIngredientInShelf(item.id)}
          >
            {item.in_bar_shelf ? (
              <CheckCircle2 size={20} color={theme.emerald} />
            ) : (
              <Circle size={20} color={theme.subtle} />
            )}

            <View style={styles.rowBody}>
              <Text style={styles.rowTitle}>{item.name}</Text>
              <Text style={styles.rowMeta}>
                {item.strength > 0 ? `${item.strength}% ABV` : 'Non-alcoholic'}
                {item.origin ? ` · ${item.origin}` : ''}
              </Text>
            </View>

            <View
              style={[
                styles.stockBadge,
                item.in_bar_shelf ? styles.stockBadgeOn : styles.stockBadgeOff,
              ]}
            >
              <Text
                style={[
                  styles.stockBadgeText,
                  item.in_bar_shelf ? styles.stockBadgeTextOn : styles.stockBadgeTextOff,
                ]}
              >
                {item.in_bar_shelf ? 'Stocked' : 'Add'}
              </Text>
            </View>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },
  header: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 10 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  kicker: { color: theme.gold, fontSize: 11, letterSpacing: 1.8, fontWeight: '600' },
  title: { color: theme.cream, fontSize: 28, fontWeight: '700', marginTop: 2 },
  scanCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.gold,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
  },
  scanCtaText: { color: theme.bg, fontSize: 13, fontWeight: '700' },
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
  tabRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
  },
  tabBtnActive: { backgroundColor: theme.goldDim, borderColor: theme.gold },
  tabText: { color: theme.muted, fontSize: 13, fontWeight: '600' },
  tabTextActive: { color: theme.goldLight },
  statusText: { color: theme.muted, fontSize: 12, marginTop: 8 },
  listContent: { paddingHorizontal: 18, paddingBottom: 32, gap: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 12,
    padding: 13,
    gap: 12,
  },
  rowBody: { flex: 1 },
  rowTitle: { color: theme.cream, fontSize: 15, fontWeight: '600' },
  rowMeta: { color: theme.subtle, fontSize: 12, marginTop: 2 },
  stockBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  stockBadgeOn: { backgroundColor: theme.emeraldBg },
  stockBadgeOff: { backgroundColor: theme.surfaceElevated },
  stockBadgeText: { fontSize: 12, fontWeight: '600' },
  stockBadgeTextOn: { color: theme.emerald },
  stockBadgeTextOff: { color: theme.muted },
  emptyBox: { alignItems: 'center', paddingTop: 64, gap: 8, paddingHorizontal: 24 },
  emptyTitle: { color: theme.cream, fontSize: 17, fontWeight: '600' },
  emptySub: { color: theme.muted, fontSize: 13, textAlign: 'center', lineHeight: 19 },
});
