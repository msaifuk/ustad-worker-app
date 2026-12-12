import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import { CATEGORY_ORDER, categoryMeta } from './categories';
import { t } from './i18n';

// Big cards, one per trade (like a ride app's "choose how you drive"). Up to `max` can be picked.
export default function TradePicker({ value, onChange, max = 3 }) {
  const toggle = (c) => {
    if (value.includes(c)) onChange(value.filter((x) => x !== c));
    else if (value.length < max) onChange([...value, c]);
  };
  return (
    <View style={styles.grid}>
      {CATEGORY_ORDER.map((c) => {
        const m = categoryMeta(c);
        const on = value.includes(c);
        const full = !on && value.length >= max;
        return (
          <TouchableOpacity
            key={c}
            style={[styles.card, { backgroundColor: m.bg }, on && { borderColor: m.accent }, full && styles.cardFull]}
            onPress={() => toggle(c)}
            activeOpacity={0.85}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={t(c)}
          >
            {on ? (
              <View style={[styles.check, { backgroundColor: m.accent }]}>
                <Icon name="check" size={16} color="#fff" />
              </View>
            ) : null}
            <View style={[styles.iconWrap, { backgroundColor: m.accent + '22' }]}>
              <Icon name={m.icon} size={36} color={m.accent} />
            </View>
            <Text style={styles.name}>{t(c)}</Text>
            <Text style={styles.tag} numberOfLines={2}>{t(m.tagline)}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  card: { width: '48%', borderRadius: 18, padding: 14, marginBottom: 12, borderWidth: 2.5, borderColor: 'transparent', minHeight: 150 },
  cardFull: { opacity: 0.45 },
  check: { position: 'absolute', top: 10, right: 10, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  iconWrap: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  name: { fontSize: 16, fontWeight: 'bold', color: '#1a1a2e' },
  tag: { fontSize: 12.5, color: '#4a5068', marginTop: 4, lineHeight: 17 },
});
