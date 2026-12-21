import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, ScrollView, StyleSheet, ActivityIndicator,
  RefreshControl, TouchableOpacity, Alert, Linking,
} from 'react-native';
import api from '../utils/api';
import { slotLabel } from '../utils/slots';
import { pkr } from '../utils/balance';
import { t } from '../utils/i18n';
import PriceChange from '../utils/PriceChange';
import JobMap from '../utils/JobMap';

const STATUS = {
  pending: ['NAYI JOB', '#f59e0b'],
  accepted: ['ACCEPTED', '#3b82f6'],
  on_the_way: ['RASTE MEIN', '#8b5cf6'],
  arrived: ['POHANCH GAYE', '#06b6d4'],
  in_progress: ['KAAM JARI', '#f97316'],
  completed: ['MUKAMMAL', '#10b981'],
  cancelled: ['CANCELLED', '#ef4444'],
};

// The one button that moves the job forward.
const NEXT = {
  pending: ['accepted', '✅ Accept'],
  accepted: ['on_the_way', '🚗 On My Way'],
  on_the_way: ['arrived', "📍 I've Arrived"],
  arrived: ['in_progress', '🔧 Start Work'],
  in_progress: ['completed', '✅ Mark Complete'],
};

const LABELS = {
  assigned: '📥 Job aapko mili',
  accepted: '✅ Aap ne accept ki',
  on_the_way: '🚗 Aap raste mein',
  arrived: '📍 Aap pohanch gaye',
  in_progress: '🔧 Kaam shuru',
  completed: '🎉 Kaam mukammal',
};
const stepLabel = (s) => t(s.type === 'cancelled'
  ? (s.by === 'customer' ? '❌ Customer ne cancel ki' : '❌ Job cancel ho gayi')
  : LABELS[s.type] || s.type);

const CONTACT = ['accepted', 'on_the_way', 'arrived', 'in_progress'];
const LIVE = ['pending', ...CONTACT];

export default function BookingDetailScreen({ navigation, route }) {
  const id = route.params?.id;
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const timer = useRef(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/bookings/${id}`);
      setBooking(res.data.booking);
      setError('');
    } catch (e) {
      if (e.response?.status === 404) {
        setBooking(null);
        setError(t('Yeh job ab aapke paas nahi hai.'));
      } else {
        setError(t('Internet ka masla hai. Neeche kheench kar dobara koshish karein.'));
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  useEffect(() => {
    const onFocus = navigation.addListener('focus', load);
    const onBlur = navigation.addListener('blur', () => clearInterval(timer.current));
    return () => { onFocus(); onBlur(); clearInterval(timer.current); };
  }, [navigation, load]);

  // Notice a customer cancelling while this screen is open.
  useEffect(() => {
    clearInterval(timer.current);
    if (booking && LIVE.includes(booking.status)) timer.current = setInterval(load, 20000);
    return () => clearInterval(timer.current);
  }, [booking?.status, load]);

  const advancing = useRef(false);
  const advance = async (status) => {
    if (advancing.current) return; // a second tap while the first is still on its way
    advancing.current = true;
    setBusy(true);
    try {
      await api.put(`/bookings/${id}/status`, { status, from: booking && booking.status });
      await load();
    } catch (e) {
      if (e.response?.data?.code !== 'ALREADY_UPDATED') {
        Alert.alert(t('Error'), e.response?.data?.message || t('Job update nahi ho saki. Dobara koshish karein.'));
      }
      load();
    } finally {
      setBusy(false);
      setTimeout(() => { advancing.current = false; }, 1500); // no double tap onto the next button
    }
  };

  const decline = () => {
    Alert.alert(t('Decline this job?'), t('Yeh job kisi aur worker ko de di jayegi.'), [
      { text: t('No'), style: 'cancel' },
      {
        text: t('Yes, decline'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            const res = await api.put(`/bookings/${id}/decline`);
            Alert.alert(t('Done'), res.data.message, [{ text: t('OK'), onPress: () => navigation.goBack() }]);
          } catch (e) {
            Alert.alert(t('Error'), e.response?.data?.message || 'Could not decline the job');
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  const call = () => Linking.openURL(`tel:${booking.customer_phone}`)
    .catch(() => Alert.alert(t('Error'), t('Could not open the phone dialer')));

  const directions = () => {
    const lat = Number(booking.latitude);
    const lng = Number(booking.longitude);
    const url = booking.latitude != null && booking.longitude != null && Number.isFinite(lat) && Number.isFinite(lng)
      ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(booking.address || '')}`;
    Linking.openURL(url).catch(() => Alert.alert(t('Error'), t('Could not open maps')));
  };

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color="#4f46e5" /></View>;
  }

  const [statusText, statusColor] = STATUS[booking?.status] || [booking?.status, '#666'];
  const next = booking && NEXT[booking.status];

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backText}>{t('← Back')}</Text>
        </TouchableOpacity>
        <Text style={styles.title}>{t('Job #')}{id}</Text>
      </View>

      {!booking ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => { setLoading(true); load(); }}>
            <Text style={styles.retryText}>{t('Dobara koshish karein')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.body}>
          {error ? <Text style={styles.staleText}>{error}</Text> : null}

          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.service}>{booking.service_name}</Text>
              <View style={[styles.badge, { backgroundColor: statusColor + '25' }]}>
                <Text style={[styles.badgeText, { color: statusColor }]}>{t(statusText)}</Text>
              </View>
            </View>
            <Text style={styles.price}>{pkr(booking.payable ?? booking.amount)}</Text>
            <Text style={styles.muted}>{t('💵 Customer se cash lein')}</Text>
            {booking.discount > 0 ? (
              <Text style={styles.promoNote}>
                {t('🎁 Customer ne promo lagaya: asal qeemat {amount}. Baqi {discount} Ustad aapko dega (commission mein kat jayega).', { amount: pkr(booking.amount), discount: pkr(booking.discount) })}
              </Text>
            ) : null}
            {booking.scheduled_for ? (
              <Text style={styles.scheduled}>{t('📅 Waqt:')}{' '}{slotLabel(booking.scheduled_for)}</Text>
            ) : null}
            {booking.kind === 'custom' ? (
              <>
                <Text style={styles.customDesc}>📝 {booking.description}</Text>
                <Text style={styles.muted}>{t('Custom kaam · customer ke saath tay ki hui price · parts alag')}</Text>
                <PriceChange booking={booking} onChanged={load} />
              </>
            ) : null}
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('Customer')}</Text>
            <Text style={styles.name}>👤 {booking.customer_name}</Text>
            <Text style={styles.text}>📍 {booking.address}</Text>
            {booking.notes ? <Text style={styles.note}>📝 {booking.notes}</Text> : null}
            {CONTACT.includes(booking.status) ? <JobMap latitude={booking.latitude} longitude={booking.longitude} /> : null}
            {CONTACT.includes(booking.status) ? (
              <View style={styles.contactRow}>
                {booking.customer_phone ? (
                  <TouchableOpacity style={styles.contactBtn} onPress={call}>
                    <Text style={styles.contactText}>{t('📞 Call')}</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity style={styles.contactBtn} onPress={directions}>
                  <Text style={styles.contactText}>{t('🗺️ Directions')}</Text>
                </TouchableOpacity>
              </View>
            ) : booking.status === 'pending' ? (
              <Text style={styles.muted}>{t('Accept karne ke baad number aur directions milenge.')}</Text>
            ) : null}
            {booking.can_chat || booking.message_count > 0 ? (
              <TouchableOpacity
                style={styles.chatBtn}
                onPress={() => navigation.navigate('Chat', { id: booking.id, name: booking.customer_name })}
              >
                <Text style={styles.chatText}>
                  💬 {booking.can_chat ? t('Customer se chat karein') : t('Chat dekhein')}
                  {booking.unread_messages > 0 ? t('  ({unread_messages} naye)', { unread_messages: booking.unread_messages }) : ''}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {next ? (
            <View style={styles.actions}>
              <TouchableOpacity
                style={[styles.nextBtn, next[0] === 'completed' && { backgroundColor: '#10b981' }]}
                onPress={() => advance(next[0])}
                disabled={busy}
              >
                {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.nextText}>{t(next[1])}</Text>}
              </TouchableOpacity>
              {['pending', 'accepted'].includes(booking.status) ? (
                <TouchableOpacity style={styles.declineBtn} onPress={decline} disabled={busy}>
                  <Text style={styles.declineText}>{booking.status === 'pending' ? t('❌ Decline') : t('Can\'t make it')}</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}

          {booking.earning ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{t('Aapki kamai')}</Text>
              <View style={styles.moneyRow}><Text style={styles.text}>{t('Customer ne diye')}</Text><Text style={styles.text}>{pkr(booking.payable ?? booking.amount)}</Text></View>
              {booking.earning.discount_credit > 0 ? (
                <View style={styles.moneyRow}><Text style={styles.text}>{t('Promo (Ustad dega)')}</Text><Text style={styles.text}>+ {pkr(booking.earning.discount_credit)}</Text></View>
              ) : null}
              <View style={styles.moneyRow}><Text style={styles.text}>{t('Ustad commission')}</Text><Text style={styles.text}>− {pkr(booking.earning.commission)}</Text></View>
              <View style={[styles.moneyRow, styles.moneyTotal]}><Text style={styles.netLabel}>{t('Aapka hissa')}</Text><Text style={styles.netValue}>{pkr(booking.earning.net_amount)}</Text></View>
            </View>
          ) : null}

          {booking.rating ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{t('Customer ki rating')}</Text>
              <Text style={styles.stars}>{'★'.repeat(booking.rating.value)}<Text style={styles.starsOff}>{'★'.repeat(5 - booking.rating.value)}</Text></Text>
              {booking.rating.review ? <Text style={styles.text}>"{booking.rating.review}"</Text> : null}
            </View>
          ) : null}

          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('Kya kya hua')}</Text>
            {booking.timeline.map((s, i) => (
              <View key={i} style={styles.step}>
                <View style={styles.stepRail}>
                  <View style={[styles.dot, i === booking.timeline.length - 1 && { backgroundColor: statusColor }]} />
                  {i < booking.timeline.length - 1 ? <View style={styles.line} /> : null}
                </View>
                <View style={styles.stepBody}>
                  <Text style={styles.stepText}>{stepLabel(s)}</Text>
                  <Text style={styles.stepTime}>{slotLabel(s.at)}</Text>
                </View>
              </View>
            ))}
            {booking.status === 'cancelled' && booking.cancel_reason ? (
              <Text style={styles.cancelReason}>{t('Wajah:')}{' '}{booking.cancel_reason}</Text>
            ) : null}
          </View>
        </View>
      )}
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  customDesc: { fontSize: 15, color: '#1a1a2e', marginTop: 10, lineHeight: 21 },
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
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  service: { fontSize: 18, fontWeight: 'bold', color: '#1a1a2e', flex: 1 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  price: { fontSize: 22, fontWeight: 'bold', color: '#10b981', marginTop: 8, marginBottom: 2 },
  muted: { fontSize: 13, color: '#888', marginTop: 4 },
  scheduled: { fontSize: 14, color: '#4f46e5', fontWeight: '600', marginTop: 6 },
  cardTitle: { fontSize: 12, fontWeight: '700', color: '#888', marginBottom: 8, textTransform: 'uppercase' },
  name: { fontSize: 16, fontWeight: 'bold', color: '#1a1a2e', marginBottom: 6 },
  text: { fontSize: 14, color: '#444', marginBottom: 4, lineHeight: 20 },
  note: { fontSize: 14, color: '#b45309', marginBottom: 4, lineHeight: 20 },
  contactRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  contactBtn: { flex: 1, backgroundColor: '#4f46e5', borderRadius: 8, padding: 12, alignItems: 'center' },
  contactText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  actions: { marginBottom: 12 },
  promoNote: { fontSize: 13, color: '#047857', marginTop: 6, lineHeight: 18 },
  chatBtn: { borderWidth: 1, borderColor: '#4f46e5', borderRadius: 8, padding: 12, alignItems: 'center', marginTop: 10, backgroundColor: '#faf9ff' },
  chatText: { color: '#4f46e5', fontWeight: '600', fontSize: 15 },
  nextBtn: { backgroundColor: '#4f46e5', borderRadius: 10, padding: 16, alignItems: 'center' },
  nextText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  declineBtn: { backgroundColor: '#fff', borderRadius: 10, padding: 12, alignItems: 'center', marginTop: 8, borderWidth: 1, borderColor: '#ef4444' },
  declineText: { color: '#ef4444', fontWeight: '600', fontSize: 14 },
  moneyRow: { flexDirection: 'row', justifyContent: 'space-between' },
  moneyTotal: { borderTopWidth: 1, borderTopColor: '#eee', paddingTop: 8, marginTop: 4 },
  netLabel: { fontSize: 15, color: '#1a1a2e', fontWeight: 'bold' },
  netValue: { fontSize: 15, color: '#10b981', fontWeight: 'bold' },
  stars: { fontSize: 24, color: '#f59e0b', marginBottom: 4 },
  starsOff: { color: '#ddd' },
  step: { flexDirection: 'row', minHeight: 44 },
  stepRail: { width: 20, alignItems: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#c7c2fb', marginTop: 5 },
  line: { width: 2, flex: 1, backgroundColor: '#e5e3fd', marginTop: 2 },
  stepBody: { flex: 1, paddingLeft: 8, paddingBottom: 12 },
  stepText: { fontSize: 14, color: '#1a1a2e', fontWeight: '500' },
  stepTime: { fontSize: 12, color: '#999', marginTop: 2 },
  cancelReason: { color: '#ef4444', fontSize: 13, marginTop: 4 },
  errorBox: { alignItems: 'center', padding: 40 },
  errorText: { fontSize: 15, color: '#666', textAlign: 'center', marginBottom: 16 },
  retryBtn: { backgroundColor: '#4f46e5', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 },
  retryText: { color: '#fff', fontWeight: '600' },
  staleText: { color: '#b45309', fontSize: 12, marginBottom: 8, textAlign: 'center' },
});
