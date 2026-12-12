import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import api from '../utils/api';
import { t } from '../utils/i18n';
import { categoryMeta } from '../utils/categories';
import TradePicker from '../utils/TradePicker';

const BRAND = '#4f46e5';

// "Mera kaam": my trades (change = request to Ustad once verified).
// A worker gets every job of his trades.
export default function MyWorkScreen({ navigation }) {
  const [work, setWork] = useState(null);
  const [editTrades, setEditTrades] = useState(null); // array while choosing new trades
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const w = await api.get('/workers/work');
      setWork(w.data);
    } catch (e) {
      Alert.alert(t('Error'), t('Maloomat load nahi ho saki. Internet check karein.'));
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const sendTrades = async () => {
    if (!editTrades.length) { Alert.alert(t('Kaam chunein'), t('Kam se kam ek kaam chunein (zyada se zyada 3).')); return; }
    setBusy(true);
    try {
      const r = await api.post('/workers/work/trades', { trades: editTrades });
      Alert.alert(work.is_verified ? t('Darkhwast bhej di') : t('✅ Save ho gaya'), r.data.message);
      setEditTrades(null);
      await load();
    } catch (e) {
      Alert.alert(t('Error'), e.response?.data?.message || t('Dobara koshish karein'));
    } finally { setBusy(false); }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backText}>{t('‹ Back')}</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('Mera kaam')}</Text>
        <View style={styles.backBtn} />
      </View>
      {!work ? <ActivityIndicator color={BRAND} style={{ marginTop: 40 }} /> : (
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.sectionTitle}>{t('Meri trades')}</Text>
          {work.request && work.request.status === 'pending' ? (
            <View style={styles.pending}>
              <Icon name="clock-outline" size={20} color="#b45309" />
              <Text style={styles.pendingText}>
                {t('Darkhwast Ustad ke paas hai: {list}', { list: work.request.trades.map((x) => t(x)).join(', ') })}
              </Text>
            </View>
          ) : null}
          {work.request && work.request.status === 'rejected' ? (
            <Text style={styles.rejected}>{t('Pichli darkhwast manzoor nahi hui.')}</Text>
          ) : null}

          {editTrades ? (
            <>
              <Text style={styles.hint}>{work.is_verified
                ? t('Nayi trades Ustad ki manzoori ke baad lagengi. Tab tak purani trades ki jobs milti rahengi.')
                : t('1 se 3 tak chunein.')}</Text>
              <TradePicker value={editTrades} onChange={setEditTrades} />
              <View style={styles.row}>
                <TouchableOpacity style={styles.ghost} onPress={() => setEditTrades(null)}><Text style={styles.ghostText}>{t('Rehne dein')}</Text></TouchableOpacity>
                <TouchableOpacity style={styles.primary} onPress={sendTrades} disabled={busy}>
                  <Text style={styles.primaryText}>{work.is_verified ? t('Darkhwast bhejein') : t('Save karein')}</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <View style={styles.card}>
              {work.trades.map((tr) => {
                const m = categoryMeta(tr);
                return (
                  <View key={tr} style={styles.tradeRow}>
                    <View style={[styles.tradeIcon, { backgroundColor: m.bg }]}><Icon name={m.icon} size={22} color={m.accent} /></View>
                    <Text style={styles.tradeName}>{t(tr)}</Text>
                  </View>
                );
              })}
              <TouchableOpacity onPress={() => setEditTrades([...work.trades])}>
                <Text style={styles.link}>{t('Trades badlein ›')}</Text>
              </TouchableOpacity>
            </View>
          )}

          {!editTrades && (
            <View style={styles.info}>
              <Icon name="briefcase-check-outline" size={20} color={BRAND} />
              <Text style={styles.infoText}>{t('In trades ki saari jobs aapko milengi.')}</Text>
            </View>
          )}
          <View style={{ height: 40 }} />
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f6fa' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, paddingTop: 50, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#eceef4' },
  backBtn: { width: 60 },
  backText: { color: BRAND, fontSize: 16 },
  headerTitle: { color: '#1a1a2e', fontSize: 18, fontWeight: 'bold' },
  content: { padding: 16 },
  sectionTitle: { fontSize: 17, fontWeight: 'bold', color: '#1a1a2e', marginTop: 8, marginBottom: 8 },
  hint: { fontSize: 13, color: '#5b6075', marginBottom: 10, lineHeight: 19 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 12, marginBottom: 12 },
  tradeRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  tradeIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  tradeName: { fontSize: 16, fontWeight: '600', color: '#1a1a2e', marginLeft: 12 },
  link: { color: BRAND, fontWeight: '700', marginTop: 8, textAlign: 'right' },
  pending: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fffbeb', borderRadius: 12, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: '#fde68a' },
  pendingText: { flex: 1, color: '#92400e', marginLeft: 8, fontSize: 13.5 },
  rejected: { color: '#b91c1c', fontSize: 13, marginBottom: 8 },
  row: { flexDirection: 'row', gap: 10, marginTop: 4 },
  ghost: { flex: 1, borderWidth: 1, borderColor: '#d0d3e0', borderRadius: 12, paddingVertical: 14, alignItems: 'center', backgroundColor: '#fff' },
  ghostText: { fontWeight: 'bold', color: '#1a1a2e' },
  primary: { flex: 1, backgroundColor: BRAND, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
  info: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#eef0ff', borderRadius: 12, padding: 12 },
  infoText: { flex: 1, marginLeft: 8, color: '#312e81', fontSize: 14 },
});
