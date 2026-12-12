import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import { categoryMeta } from './categories';
import { t } from './i18n';

const money = (v) => String(Math.round(Number(v) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// Tick boxes: the services a worker does inside each of their trades.
// `selected` is a Set of service ids.
export default function ServicePicker({ trades, services, selected, onChange }) {
  const toggle = (id) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    onChange(next);
  };
  const setAll = (list, on) => {
    const next = new Set(selected);
    list.forEach((s) => (on ? next.add(s.id) : next.delete(s.id)));
    onChange(next);
  };
  return (
    <View>
      {trades.map((trade) => {
        const m = categoryMeta(trade);
        const list = services.filter((s) => s.category === trade);
        const count = list.filter((s) => selected.has(s.id)).length;
        const all = count === list.length;
        return (
          <View key={trade} style={styles.block}>
            <View style={styles.head}>
              <View style={[styles.headIcon, { backgroundColor: m.bg }]}><Icon name={m.icon} size={20} color={m.accent} /></View>
              <Text style={styles.headTitle}>{t(trade)}</Text>
              <Text style={styles.headCount}>{count}/{list.length}</Text>
              <TouchableOpacity onPress={() => setAll(list, !all)}>
                <Text style={[styles.all, { color: m.accent }]}>{all ? t('Sab hatayein') : t('Sab chunein')}</Text>
              </TouchableOpacity>
            </View>
            {list.map((s) => {
              const on = selected.has(s.id);
              return (
                <TouchableOpacity key={s.id} style={styles.row} onPress={() => toggle(s.id)}
                  accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={s.name}>
                  <View style={[styles.box, on && { backgroundColor: m.accent, borderColor: m.accent }]}>
                    {on ? <Icon name="check" size={15} color="#fff" /> : null}
                  </View>
                  <Text style={styles.name}>{s.name}</Text>
                  <Text style={styles.price}>{t('PKR')} {money(s.fixed_price)}</Text>
                </TouchableOpacity>
              );
            })}
            {count === 0 ? <Text style={styles.warn}>{t('Kam se kam ek kaam chunein, warna is trade ki jobs nahi milengi.')}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { backgroundColor: '#fff', borderRadius: 16, padding: 12, marginBottom: 12 },
  head: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  headIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  headTitle: { flex: 1, fontSize: 16, fontWeight: 'bold', color: '#1a1a2e', marginLeft: 10 },
  headCount: { fontSize: 12.5, color: '#6b7085', marginRight: 10 },
  all: { fontSize: 13, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#f1f2f6' },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: '#c8ccda', alignItems: 'center', justifyContent: 'center' },
  name: { flex: 1, fontSize: 14.5, color: '#1a1a2e', marginLeft: 12 },
  price: { fontSize: 12.5, color: '#6b7085' },
  warn: { fontSize: 12.5, color: '#b45309', marginTop: 6 },
});

// For saving: ids only for trades where the worker left something out
// (a fully ticked trade = "every job of this trade", including new ones added later).
export function idsToSave(trades, services, selected) {
  const out = [];
  for (const trade of trades) {
    const list = services.filter((s) => s.category === trade);
    const picked = list.filter((s) => selected.has(s.id));
    if (picked.length && picked.length < list.length) picked.forEach((s) => out.push(s.id));
  }
  return out;
}
