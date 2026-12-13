import React, { useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { theme } from '../theme';

interface CfAccessFieldsProps {
  clientId: string;
  clientSecret: string;
  onChangeClientId: (value: string) => void;
  onChangeClientSecret: (value: string) => void;
  /** Placeholder for the secret field — lets Settings show that one is already saved. */
  secretPlaceholder?: string;
}

export function CfAccessFields({
  clientId,
  clientSecret,
  onChangeClientId,
  onChangeClientSecret,
  secretPlaceholder = 'Service token client secret',
}: CfAccessFieldsProps) {
  const [focused, setFocused] = useState<'id' | 'secret' | null>(null);

  const inputStyle = (key: 'id' | 'secret') => [
    styles.input,
    styles.mono,
    {
      borderColor: focused === key ? theme.gold : theme.border,
      borderWidth: focused === key ? 1.5 : 1,
    },
  ];

  return (
    <View>
      <Text style={styles.help}>
        Only needed when the server sits behind Cloudflare Access. Create a service token in
        Cloudflare Zero Trust and allow it with a Service Auth policy on this application.
      </Text>

      <Text style={styles.label}>Client ID</Text>
      <TextInput
        testID="cf-access-client-id"
        style={inputStyle('id')}
        value={clientId}
        onChangeText={onChangeClientId}
        onFocus={() => setFocused('id')}
        onBlur={() => setFocused(null)}
        placeholder="xxxxxxxx.access"
        placeholderTextColor={theme.subtle}
        autoCapitalize="none"
        autoCorrect={false}
      />

      <Text style={[styles.label, { marginTop: 10 }]}>Client secret</Text>
      <TextInput
        testID="cf-access-client-secret"
        style={inputStyle('secret')}
        value={clientSecret}
        onChangeText={onChangeClientSecret}
        onFocus={() => setFocused('secret')}
        onBlur={() => setFocused(null)}
        placeholder={secretPlaceholder}
        placeholderTextColor={theme.subtle}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  help: {
    color: theme.muted,
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 10,
  },
  label: {
    color: theme.muted,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 5,
  },
  input: {
    backgroundColor: theme.bg,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    color: theme.cream,
  },
  mono: {
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
    fontSize: 13,
  },
});
