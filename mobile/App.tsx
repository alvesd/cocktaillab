import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import {
  Camera,
  Martini,
  Package,
  Sparkles,
  User,
} from 'lucide-react-native';
import { MobileBarProvider } from './src/context/MobileBarContext';
import { LoungeScreen } from './src/screens/LoungeScreen';
import { ScannerScreen } from './src/screens/ScannerScreen';
import { CocktailsScreen } from './src/screens/CocktailsScreen';
import { ShelfScreen } from './src/screens/ShelfScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { theme } from './src/theme';

type TabKey = 'lounge' | 'scan' | 'cocktails' | 'shelf' | 'account';

const TABS: Array<{
  key: TabKey;
  label: string;
  Icon: typeof Sparkles;
}> = [
  { key: 'lounge', label: 'Lounge', Icon: Sparkles },
  { key: 'scan', label: 'Scan', Icon: Camera },
  { key: 'cocktails', label: 'Cocktails', Icon: Martini },
  { key: 'shelf', label: 'Shelf', Icon: Package },
  { key: 'account', label: 'Account', Icon: User },
];

function AppShell() {
  const [tab, setTab] = useState<TabKey>('lounge');

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <View style={styles.body}>
        {tab === 'lounge' && (
          <LoungeScreen
            onOpenScanner={() => setTab('scan')}
            onOpenCocktails={() => setTab('cocktails')}
            onOpenAccount={() => setTab('account')}
          />
        )}
        {tab === 'scan' && <ScannerScreen />}
        {tab === 'cocktails' && <CocktailsScreen />}
        {tab === 'shelf' && <ShelfScreen onOpenScanner={() => setTab('scan')} />}
        {tab === 'account' && <SettingsScreen />}
      </View>

      <View style={styles.tabBar}>
        {TABS.map(({ key, label, Icon }) => {
          const active = tab === key;
          const isScan = key === 'scan';
          return (
            <TouchableOpacity
              key={key}
              style={styles.tabItem}
              onPress={() => setTab(key)}
              activeOpacity={0.75}
            >
              <View
                style={[
                  styles.iconWrap,
                  isScan && styles.scanIconWrap,
                  active && (isScan ? styles.scanIconWrapActive : styles.iconWrapActive),
                ]}
              >
                <Icon
                  size={isScan ? 21 : 20}
                  color={
                    isScan && active
                      ? theme.bg
                      : active
                      ? theme.gold
                      : theme.subtle
                  }
                />
              </View>
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <MobileBarProvider>
        <AppShell />
      </MobileBarProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
  body: { flex: 1 },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: theme.surface,
    borderTopWidth: 1,
    borderTopColor: theme.border,
    paddingTop: 8,
    paddingBottom: 6,
  },
  tabItem: { flex: 1, alignItems: 'center', gap: 3 },
  iconWrap: {
    width: 36,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanIconWrap: {
    borderWidth: 1,
    borderColor: theme.borderStrong,
    backgroundColor: theme.goldDim,
  },
  scanIconWrapActive: {
    backgroundColor: theme.gold,
    borderColor: theme.gold,
  },
  iconWrapActive: {
    backgroundColor: theme.goldDim,
  },
  tabLabel: { color: theme.subtle, fontSize: 11, fontWeight: '600' },
  tabLabelActive: { color: theme.goldLight },
});
