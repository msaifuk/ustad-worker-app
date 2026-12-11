import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, StyleSheet, ActivityIndicator,
  RefreshControl, TouchableOpacity,
} from 'react-native';
import api from '../utils/api';
import { slotLabel } from '../utils/slots';
import { t } from '../utils/i18n';

const ROWS = [
  [5, 'five_star'], [4, 'four_star'], [3, 'three_star'], [2, 'two_star'], [1, 'one_star'],
];

const Stars = ({ value, size = 16 }) => (
  <Text style={{ fontSize: size, color: '#f59e0b' }}>
    {'★'.repeat(value)}<Text style={{ color: '#ddd' }}>{'★'.repeat(5 - value)}</Text>
  </Text>
);

export default function ReviewsScreen({ navigation }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/workers/reviews');
      setData(res.data);
      setError(false);
    } catch (e) {
      setError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color="#4f46e5" /></View>;
  }

  const stats = data?.stats;
  const total = stats?.total_ratings || 0;

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backText}>{t('← Back')}</Text>
        </TouchableOpacity>
        <Text style={styles.title}>{t('Meri Reviews')}</Text>
      </View>

      {!data ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{t('Internet ka masla hai.')}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => { setLoading(true); load(); }}>
            <Text style={styles.retryText}>{t('Dobara koshish karein')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.body}>
          {error ? <Text style={styles.staleText}>{t('Internet ka masla hai. Purani list dikha rahe hain.')}</Text> : null}

          <View style={styles.card}>
            {total === 0 ? (
              <>
                <Text style={styles.bigEmpty}>⭐</Text>
                <Text style={styles.emptyTitle}>{t('Abhi koi rating nahi')}</Text>
                <Text style={styles.muted}>{t('Kaam mukammal karne ke baad customers aapko rating denge.')}</Text>
              </>
            ) : (
              <View style={styles.summary}>
                <View style={styles.avgBox}>
                  <Text style={styles.avg}>{Number(stats.average_rating).toFixed(1)}</Text>
                  <Stars value={Math.round(Number(stats.average_rating))} size={18} />
                  <Text style={styles.muted}>{t('{n} ratings', { n: total })}</Text>
                </View>
                <View style={styles.bars}>
                  {ROWS.map(([n, key]) => (
                    <View key={n} style={styles.barRow}>
                      <Text style={styles.barLabel}>{n}★</Text>
                      <View style={styles.barTrack}>
                        <View style={[styles.barFill, { width: `${total ? (stats[key] / total) * 100 : 0}%` }]} />
                      </View>
                      <Text style={styles.barCount}>{stats[key]}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}
          </View>

          {total > 0 ? (
            <Text style={styles.tip}>{t('💡 Achhi rating = zyada jobs. Waqt pe pohanchein aur kaam saaf rakhein.')}</Text>
          ) : null}

          {data.ratings.map((r) => (
            <View key={r.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <Stars value={r.rating} />
                <Text style={styles.date}>{slotLabel(r.created_at)}</Text>
              </View>
              {r.review ? (
                <Text style={styles.review}>"{r.review}"</Text>
              ) : r.hidden ? (
                <Text style={styles.hidden}>{t('Yeh review Ustad ne chhupa di hai.')}</Text>
              ) : null}
              <Text style={styles.meta}>
                {r.customer_name || t('Customer')}{r.service_name ? `  ·  ${r.service_name}` : ''}
              </Text>
            </View>
          ))}
        </View>
      )}
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f9fa' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8f9fa' },
  header: { padding: 20, paddingTop: 50, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#eceef4', flexDirection: 'row', alignItems: 'center', gap: 16 },
  backText: { color: '#4f46e5', fontSize: 16 },
  title: { fontSize: 20, fontWeight: 'bold', color: '#1a1a2e' },
  body: { padding: 16 },
  card: {
    backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 2,
  },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  avgBox: { alignItems: 'center', width: 90 },
  avg: { fontSize: 40, fontWeight: 'bold', color: '#1a1a2e' },
  bars: { flex: 1 },
  barRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 2 },
  barLabel: { width: 26, fontSize: 12, color: '#666' },
  barTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: '#f0f0f0', overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4, backgroundColor: '#f59e0b' },
  barCount: { width: 26, textAlign: 'right', fontSize: 12, color: '#666' },
  tip: { fontSize: 13, color: '#4f46e5', marginBottom: 12, textAlign: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  date: { fontSize: 12, color: '#999' },
  review: { fontSize: 15, color: '#333', marginTop: 8, lineHeight: 21 },
  hidden: { fontSize: 13, color: '#999', marginTop: 8, fontStyle: 'italic' },
  meta: { fontSize: 12, color: '#888', marginTop: 8 },
  bigEmpty: { fontSize: 40, textAlign: 'center' },
  emptyTitle: { fontSize: 16, fontWeight: 'bold', color: '#1a1a2e', textAlign: 'center', marginTop: 8 },
  muted: { fontSize: 13, color: '#888', textAlign: 'center', marginTop: 4 },
  errorBox: { alignItems: 'center', padding: 40 },
  errorText: { fontSize: 15, color: '#666', marginBottom: 16 },
  retryBtn: { backgroundColor: '#4f46e5', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 },
  retryText: { color: '#fff', fontWeight: '600' },
  staleText: { color: '#b45309', fontSize: 12, marginBottom: 8, textAlign: 'center' },
});
