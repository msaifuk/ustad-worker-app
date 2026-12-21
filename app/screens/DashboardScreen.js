import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, Alert, ActivityIndicator, RefreshControl, Linking
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';
import { slotLabel } from '../utils/slots';
import { balanceView, paymentLine, pkr } from '../utils/balance';
import { useOpenBookingFromNotification } from '../utils/openFromNotification';
import OpenJobs from '../utils/OpenJobs';
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import { currentLocation, hasLocationPermission, useShareLocation } from '../utils/location';
import { t } from '../utils/i18n';

// What the worker is told after each step.
const STATUS_DONE = {
  accepted: 'Job qubool ho gayi. Customer ko bata diya gaya hai.',
  on_the_way: 'Customer ko bata diya gaya ke aap raste mein hain.',
  arrived: 'Customer ko bata diya gaya ke aap pohanch gaye hain.',
  in_progress: 'Kaam shuru ho gaya.',
  completed: 'Kaam mukammal! Customer se cash lein.',
};

// Short status words on job cards (translated where shown).
const STATUS_BADGE = {
  pending: 'NAYI JOB', accepted: 'ACCEPTED', on_the_way: 'RASTE MEIN', arrived: 'POHANCH GAYE',
  in_progress: 'KAAM JARI', completed: 'MUKAMMAL', cancelled: 'CANCELLED',
};

const BRAND = '#4f46e5';
const INK = '#1a1a2e';
const initials = (name) => String(name || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || '🙂';
const ACTIVE = ['accepted', 'on_the_way', 'arrived', 'in_progress'];

const LEVEL_COLORS = {
  'Hunarmand': '#6b7280',
  'Maahir': '#10b981',
  'Ustad': '#f59e0b',
  'Grand Ustad': '#4f46e5',
  'Legend': '#ef4444',
};

export default function DashboardScreen({ navigation }) {
  const { worker, logout } = useAuth();
  const [profile, setProfile] = useState(null);
  const [earnings, setEarnings] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [isOnline, setIsOnline] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingOnline, setTogglingOnline] = useState(false);
  const [blocked, setBlocked] = useState(null); // message when the account is suspended or banned
  const [balance, setBalance] = useState(null); // commission owed to Ustad (cash jobs)
  const [showHistory, setShowHistory] = useState(false);

  // Tapping a job notification opens that job.
  useOpenBookingFromNotification(navigation, ['new_job', 'booking_cancelled', 'new_review', 'chat', 'price_answer']);

  // Share location while online, so jobs come from nearby and customers can see us coming.
  const [noLocation, setNoLocation] = useState(false);
  useShareLocation(isOnline && !blocked, bookings.some((b) => b.status === 'on_the_way'));
  // Just signed up: go straight to uploading CNIC and selfie.
  useEffect(() => {
    AsyncStorage.getItem('afterSignup').then((v) => {
      if (v === 'documents') { AsyncStorage.removeItem('afterSignup'); navigation.navigate('Documents'); }
    }).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isOnline) hasLocationPermission().then((ok) => setNoLocation(!ok));
  }, [isOnline]);

  // Keep the job list fresh while the dashboard is on screen: a new job is only held for
  // this worker for a few minutes, so it must show up without pulling down to refresh.
  // Refreshes when the screen comes into view, every 15 seconds while it stays in view,
  // and straight away when a notification arrives while the app is open.
  const fetchRef = useRef(null);
  fetchRef.current = () => fetchData();
  useFocusEffect(useCallback(() => {
    fetchRef.current();
    const timer = setInterval(() => fetchRef.current(), 15000);
    return () => clearInterval(timer);
  }, []));
  useEffect(() => {
    let sub;
    try { sub = Notifications.addNotificationReceivedListener(() => fetchRef.current()); } catch (_) { /* web / tests */ }
    return () => { try { sub && sub.remove(); } catch (_) { /* ignore */ } };
  }, []);

  // Separate from the rest so a slow or failed balance never breaks the dashboard.
  // Works even for a suspended worker, so they can still see what they owe.
  const fetchBalance = async () => {
    try {
      const res = await api.get('/commission/me');
      setBalance(res.data);
    } catch (error) {
      // Older server or no network: just leave the card out.
    }
  };

  const fetchData = async () => {
    fetchBalance();
    try {
      const [profileRes, earningsRes, bookingsRes] = await Promise.all([
        api.get('/workers/profile'),
        api.get('/workers/earnings'),
        api.get('/bookings/worker'),
      ]);
      setProfile(profileRes.data);
      setIsOnline(profileRes.data.worker.is_online);
      setEarnings(earningsRes.data.earnings);
      setBookings(bookingsRes.data.bookings);
      setBlocked(null);
    } catch (error) {
      const data = error.response?.data;
      if (error.response?.status === 403 && String(data?.code || '').startsWith('ACCOUNT_')) {
        setBlocked(data.message || t('Your account is not active. Please contact Ustad support.'));
        setIsOnline(false);
        setBookings([]);
      } else {
        console.log('Error:', error);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const toggleOnline = async () => {
    setTogglingOnline(true);
    try {
      // Going online: send where we are, so the nearest jobs come to us.
      const loc = isOnline ? null : await currentLocation(true);
      const response = await api.put('/workers/toggle-online', loc || {});
      setIsOnline(response.data.is_online);
      if (response.data.is_online && !loc) {
        setNoLocation(true);
        Alert.alert(
          t('Location band hai'),
          t('Aap online hain, lekin location ke baghair aapko koi job nahi milegi. Settings mein Ustad Partner ko Location ki ijazat dein aur GPS on karein.')
        );
      } else {
        if (loc) setNoLocation(false);
        Alert.alert(t('Status'), response.data.message);
      }
    } catch (error) {
      Alert.alert(t('Error'), error.response?.data?.message || 'Could not update status');
    } finally {
      setTogglingOnline(false);
    }
  };

  // One change per job at a time: a second tap while the first is on its way is ignored,
  // and the server is told which step the worker saw, so a late double tap cannot move the
  // job two steps (on the way -> arrived by accident).
  const updating = useRef(new Set());
  const updateBookingStatus = async (booking, status) => {
    if (updating.current.has(booking.id)) return;
    updating.current.add(booking.id);
    try {
      await api.put(`/bookings/${booking.id}/status`, { status, from: booking.status });
      const done = STATUS_DONE[status];
      if (done) Alert.alert(t('✅ Ho gaya'), t(done));
    } catch (error) {
      if (error.response?.data?.code !== 'ALREADY_UPDATED') {
        Alert.alert(t('Error'), error.response?.data?.message || t('Job update nahi ho saki. Dobara koshish karein.'));
      }
    } finally {
      fetchData(); // show the job as it really is now, also after an error
      // The next button appears where the thumb just was: ignore this job's buttons for a
      // moment so a double tap cannot press it too.
      setTimeout(() => updating.current.delete(booking.id), 1500);
    }
  };

  const declineBooking = (booking) => {
    Alert.alert(
      t('Decline this job?'),
      t('Yeh job kisi aur worker ko de di jayegi.'),
      [
        { text: t('No'), style: 'cancel' },
        {
          text: t('Yes, decline'),
          style: 'destructive',
          onPress: async () => {
            try {
              const res = await api.put(`/bookings/${booking.id}/decline`);
              Alert.alert(t('Done'), res.data.message);
              fetchData();
            } catch (error) {
              Alert.alert(t('Error'), error.response?.data?.message || 'Could not decline the job');
            }
          },
        },
      ]
    );
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={BRAND} />
        <Text style={styles.loadingText}>{t('Loading...')}</Text>
      </View>
    );
  }

  const levelProgress = profile?.levelProgress;
  const currentLevel = levelProgress?.currentLevel || worker?.level;
  const levelColor = LEVEL_COLORS[currentLevel] || BRAND;
  const newJobs = bookings.filter((b) => b.status === 'pending');
  const activeJobs = bookings.filter((b) => ACTIVE.includes(b.status));
  const history = bookings.filter((b) => ['completed', 'cancelled'].includes(b.status));
  const balView = balanceView(balance);
  const toneColor = balView ? { ok: '#059669', normal: INK, warn: '#b45309', danger: '#dc2626' }[balView.tone] : INK;

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.avatar} onPress={() => navigation.navigate('Account')} accessibilityLabel={t('Account')}>
          <Text style={styles.avatarText}>{initials(worker?.name)}</Text>
        </TouchableOpacity>
        <View style={styles.hello}>
          <Text style={styles.greeting}>{t('Assalam o Alaikum! 👋')}</Text>
          <Text style={styles.workerName} numberOfLines={1}>{worker?.name}</Text>
          <View style={styles.tagRow}>
            {(profile?.worker?.trades || (worker?.trade ? [worker.trade] : [])).map((tr) => <Text key={tr} style={styles.tag} numberOfLines={1}>{t(tr)}</Text>)}
            {currentLevel ? <Text style={[styles.tag, { color: levelColor, backgroundColor: levelColor + '18' }]}>{currentLevel}</Text> : null}
          </View>
        </View>
        <TouchableOpacity style={styles.headerBtn} onPress={() => navigation.navigate('Account')} accessibilityLabel={t('Account')}>
          <Icon name="cog-outline" size={22} color={INK} />
        </TouchableOpacity>
      </View>

      {/* Account suspended or banned */}
      {blocked && (
        <View style={[styles.notice, styles.noticeDanger]}>
          <Icon name="block-helper" size={22} color="#b91c1c" />
          <View style={styles.noticeBody}>
            <Text style={[styles.noticeTitle, { color: '#991b1b' }]}>{t('⛔ Aapka account active nahi hai')}</Text>
            <Text style={styles.noticeText}>{blocked}</Text>
            <Text style={styles.noticeText}>{t('Madad ke liye Ustad support se rabta karein.')}</Text>
          </View>
        </View>
      )}

      {/* Waiting for the admin to verify this worker */}
      {!blocked && profile?.worker?.is_verified === false && (
        <View style={[styles.notice, styles.noticeWarn]}>
          <Icon name="account-clock-outline" size={22} color="#b45309" />
          <View style={styles.noticeBody}>
            <Text style={styles.noticeText}>{t('⏳ Aapka account approval ke intezar mein hai. Verify hone ke baad hi aapko jobs milengi.')}</Text>
            <TouchableOpacity style={styles.noticeBtn} onPress={() => navigation.navigate('Documents')}>
              <Text style={styles.noticeBtnText}>{t('📷 CNIC aur selfie upload karein')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* New jobs paused because too much commission is unpaid */}
      {!blocked && balance?.blocked && (
        <TouchableOpacity style={[styles.notice, styles.noticeDanger]} onPress={() => navigation.navigate('Commission')}>
          <Icon name="alert-circle-outline" size={22} color="#b91c1c" />
          <View style={styles.noticeBody}>
            <Text style={[styles.noticeTitle, { color: '#991b1b' }]}>{t('⚠️ Nai jobs ruki hui hain')}</Text>
            <Text style={styles.noticeText}>{t('Aap par {amount} baqi hain. Ustad ko payment karein, phir jobs dobara milengi.', { amount: pkr(balance.owed) })}</Text>
          </View>
        </TouchableOpacity>
      )}

      {/* Online / offline */}
      {!blocked && (
        <View style={[styles.statusCard, isOnline ? styles.statusOn : styles.statusOff]}>
          <View style={styles.statusRow}>
            <View style={styles.statusTextBox}>
              <View style={styles.statusTitleRow}>
                <View style={[styles.pulse, { backgroundColor: isOnline ? '#34d399' : '#9ca3af' }]} />
                <Text style={styles.statusTitle}>{isOnline ? t('Aap online hain') : t('Aap offline hain')}</Text>
              </View>
              <Text style={styles.statusSub}>
                {isOnline ? t('Qareeb ke customers ki jobs aap tak aa rahi hain') : t('Online ho kar naye kaam payein')}
              </Text>
            </View>
            <TouchableOpacity
              style={[styles.switch, isOnline && styles.switchOn]}
              onPress={toggleOnline}
              disabled={togglingOnline}
              accessibilityRole="switch"
              accessibilityState={{ checked: isOnline }}
              accessibilityLabel={isOnline ? t('Aap Online Hain — Tap to go Offline') : t('Aap Offline Hain — Tap to go Online')}
            >
              {togglingOnline ? <ActivityIndicator color="#fff" size="small" /> : <View style={[styles.knob, isOnline && styles.knobOn]} />}
            </TouchableOpacity>
          </View>
          {isOnline && noLocation && (
            <TouchableOpacity style={styles.locWarn} onPress={async () => {
              const loc = await currentLocation(true);
              if (loc) { await api.put('/workers/location', loc).catch(() => {}); setNoLocation(false); }
              else Linking.openSettings().catch(() => {});
            }}>
              <Icon name="map-marker-off-outline" size={18} color="#fde68a" />
              <Text style={styles.locWarnText}>{t('📍 Location band hai — qareeb ki jobs nahi milengi. Yahan tap karke Location ki ijazat dein.')}</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Earnings */}
      {earnings && (
        <View style={styles.card}>
          <Text style={styles.cardLabel}>{t('Aaj ki kamai')}</Text>
          <Text style={styles.bigMoney}>{pkr(earnings.today)}</Text>
          <View style={styles.statRow}>
            <View style={styles.stat}>
              <Text style={styles.statValue}>{pkr(earnings.this_week)}</Text>
              <Text style={styles.statLabel}>{t('Is Hafte')}</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.stat}>
              <Text style={styles.statValue}>{pkr(earnings.this_month)}</Text>
              <Text style={styles.statLabel}>{t('Is Mahine')}</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.stat}>
              <Text style={[styles.statValue, Number(earnings.pending_payment) > 0 && { color: '#b45309' }]}>{pkr(earnings.pending_payment)}</Text>
              <Text style={styles.statLabel}>{t('Pending')}</Text>
            </View>
          </View>
        </View>
      )}

      {/* Level + commission side by side */}
      <View style={styles.twoCol}>
        {levelProgress && (
          <View style={[styles.card, styles.half]}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardLabel}>{t('Aapka Level')}</Text>
              <Icon name="medal-outline" size={18} color={levelColor} />
            </View>
            <Text style={[styles.halfValue, { color: levelColor }]}>{currentLevel}</Text>
            {levelProgress.nextLevel ? (
              <>
                <View style={styles.progressBar}>
                  <View style={[styles.progressFill, { width: `${levelProgress.percentage}%`, backgroundColor: levelColor }]} />
                </View>
                <Text style={styles.halfNote}>{levelProgress.message}</Text>
              </>
            ) : (
              <Text style={styles.halfNote}>{t('🏆 Aap Legend hain! Pakistan ke best workers mein se ek!')}</Text>
            )}
            <Text style={styles.halfMeta}>{t('{n} jobs · commission {c}%', { n: levelProgress.currentJobs, c: levelProgress.commission })}</Text>
          </View>
        )}
        {balView && (
          <TouchableOpacity style={[styles.card, styles.half]} onPress={() => navigation.navigate('Commission')}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardLabel}>{t('Ustad ka hissa')}</Text>
              <Icon name="chevron-right" size={18} color="#9aa0b4" />
            </View>
            <Text style={[styles.halfValue, { color: toneColor }]} numberOfLines={2}>{balView.headline}</Text>
            <Text style={styles.halfNote} numberOfLines={4}>{balView.note}</Text>
            {Array.isArray(balance.recentPayments) && balance.recentPayments[0] ? (
              <Text style={styles.halfMeta} numberOfLines={1}>{paymentLine(balance.recentPayments[0])}</Text>
            ) : null}
          </TouchableOpacity>
        )}
      </View>

      {/* Shortcuts */}
      <View style={styles.quickRow}>
        <TouchableOpacity style={styles.quick} onPress={() => navigation.navigate('Reviews')}>
          <View style={[styles.quickIcon, { backgroundColor: '#fff4d6' }]}><Icon name="star-outline" size={22} color="#c98a00" /></View>
          <Text style={styles.quickText}>{t('Reviews')}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quick} onPress={() => navigation.navigate('Commission')}>
          <View style={[styles.quickIcon, { backgroundColor: '#e7f7ef' }]}><Icon name="cash-multiple" size={22} color="#059669" /></View>
          <Text style={styles.quickText}>{t('Commission')}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quick} onPress={() => navigation.navigate('Documents')}>
          <View style={[styles.quickIcon, { backgroundColor: '#eceafe' }]}><Icon name="card-account-details-outline" size={22} color={BRAND} /></View>
          <Text style={styles.quickText}>{t('Documents')}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quick} onPress={() => navigation.navigate('Account')}>
          <View style={[styles.quickIcon, { backgroundColor: '#eef0f5' }]}><Icon name="account-circle-outline" size={22} color="#4a5068" /></View>
          <Text style={styles.quickText}>{t('Account')}</Text>
        </TouchableOpacity>
      </View>

      {/* New job requests */}
      {newJobs.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('🔔 Nayi job requests ({n})', { n: newJobs.length })}</Text>
          {newJobs.map((b) => renderJob(b))}
        </View>
      )}

      {/* Jobs in progress */}
      {activeJobs.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('🛠️ Abhi ka kaam')}</Text>
          {activeJobs.map((b) => renderJob(b))}
        </View>
      )}

      {/* Custom jobs near me: customers set a budget, I can say yes or send my price */}
      <OpenJobs active={isOnline && !blocked && !noLocation} refreshKey={bookings.length} />

      {newJobs.length === 0 && activeJobs.length === 0 && !blocked && (
        <View style={styles.empty}>
          <View style={styles.emptyIcon}><Icon name={isOnline ? 'radar' : 'power-sleep'} size={30} color={BRAND} /></View>
          <Text style={styles.emptyText}>{isOnline ? t('Abhi koi booking nahi hai') : t('Aap offline hain')}</Text>
          <Text style={styles.emptySubtext}>{isOnline ? t('Online rahein — bookings ayengi!') : t('Online ho kar naye kaam payein')}</Text>
        </View>
      )}

      {/* Past jobs */}
      {history.length > 0 && (
        <View style={styles.section}>
          <TouchableOpacity style={styles.rowBetween} onPress={() => setShowHistory((v) => !v)}>
            <Text style={styles.sectionTitle}>{t('Pichle kaam ({n})', { n: history.length })}</Text>
            <Icon name={showHistory ? 'chevron-up' : 'chevron-down'} size={22} color="#6b7085" />
          </TouchableOpacity>
          {(showHistory ? history : history.slice(0, 3)).map((b) => (
            <TouchableOpacity key={b.id} style={styles.histRow} onPress={() => navigation.navigate('BookingDetail', { id: b.id })}>
              <View style={[styles.histDot, { backgroundColor: getStatusColor(b.status) }]} />
              <View style={styles.histBody}>
                <Text style={styles.histTitle} numberOfLines={1}>{b.kind === 'custom' ? t('Custom job') : b.service_name}</Text>
                <Text style={styles.histMeta} numberOfLines={1}>{b.customer_name} · {new Date(b.created_at).toLocaleDateString('en-PK')}</Text>
              </View>
              <Text style={[styles.histAmount, b.status === 'cancelled' && styles.histCancelled]}>{pkr(b.payable ?? b.amount)}</Text>
            </TouchableOpacity>
          ))}
          {!showHistory && history.length > 3 ? (
            <TouchableOpacity onPress={() => setShowHistory(true)}><Text style={styles.moreLink}>{t('Sab dekhein ›')}</Text></TouchableOpacity>
          ) : null}
        </View>
      )}

      <View style={{ height: 32 }} />
    </ScrollView>
  );

  // One job card with the next action.
  function renderJob(booking) {
    const color = getStatusColor(booking.status);
    const next = NEXT_ACTION[booking.status];
    return (
      <View key={booking.id} style={[styles.job, booking.status === 'pending' && styles.jobNew]}>
        <View style={styles.rowBetween}>
          <Text style={styles.jobTitle} numberOfLines={1}>{booking.kind === 'custom' ? t('Custom job') : booking.service_name}</Text>
          <View style={[styles.chip, { backgroundColor: color + '1f' }]}>
            <Text style={[styles.chipText, { color }]}>{t(STATUS_BADGE[booking.status] || booking.status.toUpperCase())}</Text>
          </View>
        </View>
        <Text style={styles.jobMoney}>{pkr(booking.payable ?? booking.amount)}<Text style={styles.jobCash}>  · {t('cash')}</Text></Text>
        {booking.kind === 'custom' && booking.description ? (
          <Text style={styles.jobDesc} numberOfLines={3}>{booking.description}</Text>
        ) : null}
        <View style={styles.infoRow}><Icon name="account-outline" size={16} color="#6b7085" /><Text style={styles.infoText}>{booking.customer_name}</Text></View>
        <View style={styles.infoRow}><Icon name="map-marker-outline" size={16} color="#6b7085" /><Text style={styles.infoText} numberOfLines={2}>{booking.address}</Text></View>
        {booking.distance_km != null ? (
          <View style={styles.infoRow}><Icon name="map-marker-distance" size={16} color="#6b7085" /><Text style={styles.infoText}>{t('Aap se {km} km door', { km: booking.distance_km })}</Text></View>
        ) : null}
        {booking.scheduled_for ? (
          <View style={styles.infoRow}><Icon name="calendar-clock" size={16} color={BRAND} /><Text style={[styles.infoText, { color: BRAND }]}>{slotLabel(booking.scheduled_for)}</Text></View>
        ) : null}
        {Number(booking.discount) > 0 ? (
          <Text style={styles.promoNote}>{t('🎁 Promo: Rs {discount} Ustad aapko dega', { discount: Number(booking.discount) })}</Text>
        ) : null}
        {booking.unread_messages > 0 ? (
          <TouchableOpacity onPress={() => navigation.navigate('Chat', { id: booking.id, name: booking.customer_name })}>
            <Text style={styles.unread}>{t('💬 {n} naya message — parhein', { n: booking.unread_messages })}</Text>
          </TouchableOpacity>
        ) : null}

        {ACTIVE.includes(booking.status) ? (
          <View style={styles.iconRow}>
            {booking.customer_phone ? (
              <TouchableOpacity style={styles.iconBtn} onPress={() => callNumber(booking.customer_phone)}>
                <Icon name="phone-outline" size={18} color={BRAND} /><Text style={styles.iconBtnText}>{t('Call')}</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity style={styles.iconBtn} onPress={() => openDirections(booking)}>
              <Icon name="navigation-variant-outline" size={18} color={BRAND} /><Text style={styles.iconBtnText}>{t('Directions')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.navigate('Chat', { id: booking.id, name: booking.customer_name })}>
              <Icon name="message-text-outline" size={18} color={BRAND} /><Text style={styles.iconBtnText}>{t('Chat')}</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {booking.status === 'pending' ? (
          <View style={styles.actionRow}>
            <TouchableOpacity style={[styles.primary, { flex: 1.4, backgroundColor: '#10b981' }]} onPress={() => updateBookingStatus(booking, 'accepted')}>
              <Text style={styles.primaryText}>{t('✅ Accept')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.secondary} onPress={() => declineBooking(booking)}>
              <Text style={styles.secondaryText}>{t('Decline')}</Text>
            </TouchableOpacity>
          </View>
        ) : next ? (
          <TouchableOpacity style={[styles.primary, next[0] === 'completed' && { backgroundColor: '#10b981' }]} onPress={() => updateBookingStatus(booking, next[0])}>
            <Text style={styles.primaryText}>{t(next[1])}</Text>
          </TouchableOpacity>
        ) : null}
        <View style={styles.footRow}>
          {booking.status === 'accepted' ? (
            <TouchableOpacity onPress={() => declineBooking(booking)}><Text style={styles.cantMake}>{t('Can\'t make it')}</Text></TouchableOpacity>
          ) : <View />}
          <TouchableOpacity onPress={() => navigation.navigate('BookingDetail', { id: booking.id })}>
            <Text style={styles.moreLink}>{t('Tafseel dekhein ›')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }
}

const NEXT_ACTION = {
  accepted: ['on_the_way', '🚗 On My Way'],
  on_the_way: ['arrived', '📍 I\'ve Arrived'],
  arrived: ['in_progress', '🔧 Start Work'],
  in_progress: ['completed', '✅ Mark Complete'],
};

const callNumber = (phone) => {
  Linking.openURL(`tel:${phone}`).catch(() => Alert.alert(t('Error'), t('Could not open the phone dialer')));
};

// Opens Google Maps: exact pin when the customer shared their location,
// otherwise a search for the typed address.
const openDirections = (booking) => {
  const lat = Number(booking.latitude);
  const lng = Number(booking.longitude);
  const url = booking.latitude != null && booking.longitude != null && Number.isFinite(lat) && Number.isFinite(lng)
    ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(booking.address || '')}`;
  Linking.openURL(url).catch(() => Alert.alert(t('Error'), t('Could not open maps')));
};

const getStatusColor = (status) => ({
  pending: '#f59e0b', accepted: '#3b82f6', on_the_way: '#8b5cf6', arrived: '#06b6d4',
  in_progress: '#f97316', completed: '#10b981', cancelled: '#ef4444',
}[status] || '#666');

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f6fa' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f5f6fa' },
  loadingText: { marginTop: 12, color: '#666', fontSize: 15 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 52, paddingBottom: 14 },
  avatar: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#e3e1ff', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: BRAND, fontWeight: 'bold', fontSize: 17 },
  hello: { flex: 1, marginHorizontal: 12 },
  greeting: { fontSize: 13, color: '#6b7085' },
  workerName: { fontSize: 19, fontWeight: 'bold', color: INK },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 },
  tag: { fontSize: 11.5, fontWeight: '700', color: '#4a5068', backgroundColor: '#e9ebf2', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, marginRight: 6, marginTop: 3, overflow: 'hidden', flexShrink: 0 },
  headerBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  notice: { flexDirection: 'row', marginHorizontal: 16, marginBottom: 12, borderRadius: 14, padding: 14, borderWidth: 1 },
  noticeDanger: { backgroundColor: '#fef2f2', borderColor: '#fecaca' },
  noticeWarn: { backgroundColor: '#fffbeb', borderColor: '#fde68a' },
  noticeBody: { flex: 1, marginLeft: 10 },
  noticeTitle: { fontWeight: 'bold', fontSize: 15, marginBottom: 4 },
  noticeText: { fontSize: 13.5, color: '#3b3f52', lineHeight: 19 },
  noticeBtn: { alignSelf: 'flex-start', marginTop: 10, backgroundColor: '#b45309', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  noticeBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  statusCard: { marginHorizontal: 16, borderRadius: 20, padding: 18, marginBottom: 14 },
  statusOn: { backgroundColor: '#0f766e' },
  statusOff: { backgroundColor: '#1f2340' },
  statusRow: { flexDirection: 'row', alignItems: 'center' },
  statusTextBox: { flex: 1, paddingRight: 12 },
  statusTitleRow: { flexDirection: 'row', alignItems: 'center' },
  pulse: { width: 10, height: 10, borderRadius: 5, marginRight: 8 },
  statusTitle: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  statusSub: { color: '#d1d5f0', fontSize: 13.5, marginTop: 6, lineHeight: 19 },
  switch: { width: 64, height: 36, borderRadius: 18, backgroundColor: '#4b5072', padding: 4, justifyContent: 'center' },
  switchOn: { backgroundColor: '#34d399' },
  knob: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#fff' },
  knobOn: { alignSelf: 'flex-end' },
  locWarn: { flexDirection: 'row', alignItems: 'center', marginTop: 14, backgroundColor: '#00000033', borderRadius: 12, padding: 10 },
  locWarnText: { flex: 1, color: '#fde68a', fontSize: 13, marginLeft: 8, lineHeight: 18 },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 16, marginHorizontal: 16, marginBottom: 12 },
  cardLabel: { fontSize: 12.5, fontWeight: '700', color: '#6b7085', textTransform: 'uppercase', letterSpacing: 0.4 },
  bigMoney: { fontSize: 30, fontWeight: 'bold', color: INK, marginTop: 4 },
  statRow: { flexDirection: 'row', marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#f0f1f6' },
  stat: { flex: 1, alignItems: 'center' },
  statDivider: { width: 1, backgroundColor: '#f0f1f6' },
  statValue: { fontSize: 15, fontWeight: 'bold', color: INK },
  statLabel: { fontSize: 12, color: '#6b7085', marginTop: 3 },
  twoCol: { flexDirection: 'row', marginHorizontal: 10 },
  half: { flex: 1, marginHorizontal: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  halfValue: { fontSize: 18, fontWeight: 'bold', marginTop: 6 },
  halfNote: { fontSize: 12.5, color: '#5b6075', marginTop: 6, lineHeight: 17 },
  halfMeta: { fontSize: 11.5, color: '#8a8fa3', marginTop: 8 },
  progressBar: { height: 6, backgroundColor: '#eef0f5', borderRadius: 3, marginTop: 10, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 3 },
  quickRow: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: 16, marginBottom: 6 },
  quick: { width: '23.5%', backgroundColor: '#fff', borderRadius: 16, paddingVertical: 12, alignItems: 'center' },
  quickIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  quickText: { fontSize: 12, fontWeight: '600', color: INK },
  section: { marginHorizontal: 16, marginTop: 12 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', color: INK, marginBottom: 10 },
  job: { backgroundColor: '#fff', borderRadius: 18, padding: 16, marginBottom: 12 },
  jobNew: { borderWidth: 2, borderColor: '#fbbf24' },
  jobTitle: { flex: 1, fontSize: 17, fontWeight: 'bold', color: INK, marginRight: 8 },
  chip: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { fontSize: 11, fontWeight: 'bold' },
  jobMoney: { fontSize: 22, fontWeight: 'bold', color: '#059669', marginTop: 6, marginBottom: 6 },
  jobCash: { fontSize: 13, color: '#6b7085', fontWeight: '600' },
  jobDesc: { fontSize: 14, color: '#3b3f52', backgroundColor: '#f7f7fb', borderRadius: 10, padding: 10, marginBottom: 8, lineHeight: 20 },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 5 },
  infoText: { flex: 1, fontSize: 14, color: '#3b3f52', marginLeft: 8, lineHeight: 19 },
  promoNote: { fontSize: 12.5, color: '#047857', marginTop: 6 },
  unread: { fontSize: 13.5, color: BRAND, fontWeight: '700', marginTop: 8 },
  iconRow: { flexDirection: 'row', marginTop: 12, gap: 8 },
  iconBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#dcdcf5', borderRadius: 12, paddingVertical: 9 },
  iconBtnText: { color: BRAND, fontWeight: '700', marginLeft: 6, fontSize: 13 },
  actionRow: { flexDirection: 'row', marginTop: 12, gap: 10 },
  primary: { flex: 1, backgroundColor: BRAND, borderRadius: 12, paddingVertical: 13, alignItems: 'center', marginTop: 12 },
  primaryText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
  secondary: { flex: 1, borderWidth: 1.5, borderColor: '#fca5a5', borderRadius: 12, paddingVertical: 13, alignItems: 'center', marginTop: 12 },
  secondaryText: { color: '#dc2626', fontWeight: 'bold', fontSize: 15 },
  footRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
  cantMake: { color: '#dc2626', fontWeight: '600', fontSize: 13 },
  moreLink: { color: BRAND, fontWeight: '700', fontSize: 13.5, textAlign: 'right' },
  empty: { alignItems: 'center', backgroundColor: '#fff', borderRadius: 18, padding: 24, marginHorizontal: 16, marginTop: 12 },
  emptyIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#eceafe', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  emptyText: { fontSize: 16, fontWeight: 'bold', color: INK },
  emptySubtext: { fontSize: 13.5, color: '#6b7085', marginTop: 4, textAlign: 'center' },
  histRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, padding: 12, marginBottom: 8 },
  histDot: { width: 8, height: 8, borderRadius: 4 },
  histBody: { flex: 1, marginHorizontal: 10 },
  histTitle: { fontSize: 14.5, fontWeight: '600', color: INK },
  histMeta: { fontSize: 12, color: '#6b7085', marginTop: 2 },
  histAmount: { fontSize: 14, fontWeight: 'bold', color: INK },
  histCancelled: { color: '#9aa0b4', textDecorationLine: 'line-through' },
});
