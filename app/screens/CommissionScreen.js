import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, ActivityIndicator, RefreshControl
} from 'react-native';
import api from '../utils/api';
import { t } from '../utils/i18n';

const rs = (n) => 'Rs ' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

const formatDate = (d) => {
  if (!d) return '';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

const METHOD_LABELS = {
  cash: 'Cash',
  jazzcash: 'JazzCash',
  easypaisa: 'Easypaisa',
  bank: 'Bank',
  other: 'Other',
};

export default function CommissionScreen({ navigation }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      const res = await api.get('/commission/me');
      setData(res.data);
      setError(null);
    } catch (err) {
      setError(err.response?.data?.message || t('Could not load your commission. Pull down to try again.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const header = (
    <View style={styles.header}>
      <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
        <Text style={styles.backText}>{t('‹ Back')}</Text>
      </TouchableOpacity>
      <Text style={styles.headerTitle}>{t('Commission')}</Text>
      <View style={styles.backBtn} />
    </View>
  );

  if (loading) {
    return (
      <View style={styles.container}>
        {header}
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#4f46e5" />
        </View>
      </View>
    );
  }

  const owedRaw = data ? Number(data.owed) : 0; // below 0 = Ustad owes the worker
  const owed = Math.max(owedRaw, 0);
  const limit = data?.limit || 0;
  const hasLimit = limit > 0;
  const ratio = hasLimit ? Math.min(owed / limit, 1) : 0;
  const nearLimit = hasLimit && !data?.blocked && ratio >= 0.8;
  const barColor = data?.blocked ? '#ef4444' : nearLimit ? '#f59e0b' : '#10b981';

  return (
    <View style={styles.container}>
      {header}
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {data && (
          <>
            {data.blocked && (
              <View style={styles.blockedBox}>
                <Text style={styles.blockedTitle}>{t('⛔ Nayi jobs band hain')}</Text>
                <Text style={styles.blockedText}>
                  {t('Aap par {amount} commission baqi hai. Ustad ko payment dein taake jobs dobara milna shuru ho jayein.', { amount: rs(owed) })}
                </Text>
              </View>
            )}

            {nearLimit && (
              <View style={styles.warnBox}>
                <Text style={styles.warnText}>
                  {t('⚠️ Aap limit ke qareeb hain. Jobs band hone se pehle commission ada karein.')}
                </Text>
              </View>
            )}

            {/* Balance */}
            <View style={styles.card}>
              <Text style={styles.cardLabel}>{t('Aap par baqi (Owed)')}</Text>
              <Text style={[styles.owedAmount, { color: owed > 0 ? '#ef4444' : '#10b981' }]}>
                {rs(owed)}
              </Text>
              {owedRaw === 0 && <Text style={styles.settledText}>{t('✅ Sab hisaab saaf hai')}</Text>}
              {owedRaw < 0 && <Text style={styles.settledText}>{t('Ustad aapko {amount} dega (promo discounts)', { amount: rs(-owedRaw) })}</Text>}
              {Number(data.credits) > 0 && (
                <Text style={styles.creditText}>{t('🎁 Promo credits: {amount}', { amount: rs(data.credits) })}</Text>
              )}

              {hasLimit && (
                <View style={styles.limitWrap}>
                  <View style={styles.barTrack}>
                    <View style={[styles.barFill, { width: `${ratio * 100}%`, backgroundColor: barColor }]} />
                  </View>
                  <Text style={styles.limitText}>
                    {t('{owed} of {limit} limit', { owed: rs(owed), limit: rs(limit) })}
                  </Text>
                </View>
              )}

              <View style={styles.statsRow}>
                <View style={styles.statItem}>
                  <Text style={styles.statAmount}>{rs(data.earned)}</Text>
                  <Text style={styles.statLabel}>{t('Total commission')}</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statItem}>
                  <Text style={[styles.statAmount, { color: '#10b981' }]}>{rs(data.paid)}</Text>
                  <Text style={styles.statLabel}>{t('Ada kiya')}</Text>
                </View>
              </View>
            </View>

            {/* Recent payments */}
            <Text style={styles.sectionTitle}>{t('💸 Recent payments')}</Text>
            {data.recentPayments.length === 0 ? (
              <Text style={styles.emptyText}>{t('Abhi tak koi payment record nahi hui')}</Text>
            ) : (
              data.recentPayments.map((p) => (
                <View key={p.id} style={styles.row}>
                  <View style={styles.rowMain}>
                    <Text style={styles.rowTitle}>
                      {p.direction === 'out' ? t('Ustad ne aapko diye') : t(METHOD_LABELS[p.method] || p.method)}
                    </Text>
                    <Text style={styles.rowSub}>
                      {formatDate(p.created_at)}{p.note ? ` · ${p.note}` : ''}
                    </Text>
                  </View>
                  <Text style={[styles.rowAmount, { color: '#10b981' }]}>{rs(p.amount)}</Text>
                </View>
              ))
            )}

            {/* Recent jobs */}
            <Text style={styles.sectionTitle}>{t('🧰 Recent jobs')}</Text>
            {data.recentJobs.length === 0 ? (
              <Text style={styles.emptyText}>{t('Abhi tak koi complete job nahi hai')}</Text>
            ) : (
              data.recentJobs.map((j) => (
                <View key={j.booking_id} style={styles.row}>
                  <View style={styles.rowMain}>
                    <Text style={styles.rowTitle}>{t('Job #')}{j.booking_id}</Text>
                    <Text style={styles.rowSub}>
                      {formatDate(j.completed_at)}{j.completed_at ? ' · ' : ''}{t('Job amount')}{' '}{rs(j.amount)}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.rowAmount, { color: '#ef4444' }]}>{rs(j.commission)}</Text>
                    {Number(j.discount) > 0 ? <Text style={styles.creditSmall}>+{rs(j.discount)} {t('promo')}</Text> : null}
                  </View>
                </View>
              ))
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  creditText: { fontSize: 13, color: '#047857', marginTop: 4 },
  creditSmall: { fontSize: 11, color: '#047857' },
  container: { flex: 1, backgroundColor: '#f8f9fa' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: 50,
    backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#eceef4',
  },
  backBtn: { width: 70 },
  backText: { color: '#4f46e5', fontSize: 16 },
  headerTitle: { color: '#1a1a2e', fontSize: 18, fontWeight: 'bold' },
  content: { paddingBottom: 40 },
  errorBox: { backgroundColor: '#fee2e2', borderRadius: 12, padding: 14, margin: 16 },
  errorText: { color: '#b91c1c', fontSize: 14 },
  blockedBox: { backgroundColor: '#fee2e2', borderRadius: 12, padding: 16, marginHorizontal: 16, marginTop: 16 },
  blockedTitle: { color: '#b91c1c', fontSize: 16, fontWeight: 'bold', marginBottom: 6 },
  blockedText: { color: '#7f1d1d', fontSize: 14 },
  warnBox: { backgroundColor: '#fef3c7', borderRadius: 12, padding: 14, marginHorizontal: 16, marginTop: 16 },
  warnText: { color: '#92400e', fontSize: 14 },
  card: {
    backgroundColor: '#fff',
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 8,
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  cardLabel: { fontSize: 14, color: '#666' },
  owedAmount: { fontSize: 34, fontWeight: 'bold', marginTop: 4 },
  settledText: { color: '#10b981', fontSize: 14, marginTop: 4 },
  limitWrap: { marginTop: 14 },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: '#e5e7eb', overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
  limitText: { fontSize: 12, color: '#666', marginTop: 6 },
  statsRow: {
    flexDirection: 'row',
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  statItem: { flex: 1, alignItems: 'center' },
  statDivider: { width: 1, backgroundColor: '#f0f0f0' },
  statAmount: { fontSize: 16, fontWeight: 'bold', color: '#1a1a2e' },
  statLabel: { fontSize: 12, color: '#666', marginTop: 4 },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1a1a2e',
    paddingHorizontal: 16,
    marginTop: 16,
    marginBottom: 12,
  },
  emptyText: { color: '#999', fontSize: 14, paddingHorizontal: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 12,
    padding: 14,
    elevation: 1,
  },
  rowMain: { flex: 1, paddingRight: 8 },
  rowTitle: { fontSize: 15, fontWeight: '600', color: '#1a1a2e' },
  rowSub: { fontSize: 12, color: '#666', marginTop: 3 },
  rowAmount: { fontSize: 15, fontWeight: 'bold' },
});
