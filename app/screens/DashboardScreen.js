import React, { useState, useEffect } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, Alert, ActivityIndicator, RefreshControl, Linking
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import { slotLabel } from '../utils/slots';
import { balanceView, paymentLine, pkr } from '../utils/balance';
import { useOpenBookingFromNotification } from '../utils/openFromNotification';
import { currentLocation, hasLocationPermission, useShareLocation } from '../utils/location';
import { t } from '../utils/i18n';

// Short status words on job cards (translated where shown).
const STATUS_BADGE = {
  pending: 'NAYI JOB', accepted: 'ACCEPTED', on_the_way: 'RASTE MEIN', arrived: 'POHANCH GAYE',
  in_progress: 'KAAM JARI', completed: 'MUKAMMAL', cancelled: 'CANCELLED',
};

const LEVEL_COLORS = {
  'Hunarmand': '#6b7280',
  'Maahir': '#10b981',
  'Ustad': '#f59e0b',
  'Grand Ustad': '#6353f7',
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

  // Tapping a job notification opens that job.
  useOpenBookingFromNotification(navigation, ['new_job', 'booking_cancelled', 'new_review', 'chat']);

  // Share location while online, so jobs come from nearby and customers can see us coming.
  const [noLocation, setNoLocation] = useState(false);
  useShareLocation(isOnline && !blocked, bookings.some((b) => b.status === 'on_the_way'));
  useEffect(() => {
    if (isOnline) hasLocationPermission().then((ok) => setNoLocation(!ok));
  }, [isOnline]);

  useEffect(() => {
    fetchData();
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
          t('Aap online hain, lekin location ke baghair aapko qareeb ki jobs kam milengi. Settings mein Ustad Partner ko Location ki ijazat dein aur GPS on karein.')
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

  const updateBookingStatus = async (bookingId, status) => {
    try {
      await api.put(`/bookings/${bookingId}/status`, { status });
      Alert.alert(t('✅ Updated!'), t('Booking {status}!', { status }));
      fetchData();
    } catch (error) {
      Alert.alert(t('Error'), error.response?.data?.message || 'Could not update booking');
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
        <ActivityIndicator size="large" color="#6353f7" />
        <Text style={styles.loadingText}>{t('Loading...')}</Text>
      </View>
    );
  }

  const levelProgress = profile?.levelProgress;
  const currentLevel = levelProgress?.currentLevel || worker?.level;
  const levelColor = LEVEL_COLORS[currentLevel] || '#6353f7';

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.workerName}>{worker?.name}</Text>
          <Text style={styles.workerTrade}>{worker?.trade}</Text>
        </View>
        <TouchableOpacity onPress={logout} style={styles.logoutBtn}>
          <Text style={styles.logoutText}>{t('Logout')}</Text>
        </TouchableOpacity>
      </View>

      {/* Account suspended or banned */}
      {blocked && (
        <View style={styles.blockedBox}>
          <Text style={styles.blockedTitle}>{t('⛔ Aapka account active nahi hai')}</Text>
          <Text style={styles.blockedText}>{blocked}</Text>
          <Text style={styles.blockedText}>{t('Madad ke liye Ustad support se rabta karein.')}</Text>
        </View>
      )}

      {/* Waiting for the admin to verify this worker */}
      {!blocked && profile?.worker?.is_verified === false && (
        <View style={styles.pendingBox}>
          <Text style={styles.pendingText}>
            {t('⏳ Aapka account approval ke intezar mein hai. Verify hone ke baad hi aapko jobs milengi.')}
          </Text>
          <TouchableOpacity style={styles.docsBtn} onPress={() => navigation.navigate('Documents')}>
            <Text style={styles.docsBtnText}>{t('📷 CNIC aur selfie upload karein')}</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* New jobs paused because too much commission is unpaid */}
      {!blocked && balance?.blocked && (
        <View style={styles.blockedBox}>
          <Text style={styles.blockedTitle}>{t('⚠️ Nai jobs ruki hui hain')}</Text>
          <Text style={styles.blockedText}>
            {t('Aap par {amount} baqi hain. Ustad ko payment karein, phir jobs dobara milengi.', { amount: pkr(balance.owed) })}
          </Text>
        </View>
      )}

      {/* Online Toggle */}
      {!blocked && (
      <TouchableOpacity
        style={[styles.onlineToggle, isOnline ? styles.onlineActive : styles.onlineInactive]}
        onPress={toggleOnline}
        disabled={togglingOnline}
      >
        {togglingOnline ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <>
            <Text style={styles.onlineIcon}>{isOnline ? '🟢' : '🔴'}</Text>
            <Text style={styles.onlineText}>
              {isOnline ? t('Aap Online Hain — Tap to go Offline') : t('Aap Offline Hain — Tap to go Online')}
            </Text>
          </>
        )}
      </TouchableOpacity>
      )}

      {!blocked && isOnline && noLocation && (
        <TouchableOpacity style={styles.locationWarn} onPress={async () => {
          const loc = await currentLocation(true);
          if (loc) { await api.put('/workers/location', loc).catch(() => {}); setNoLocation(false); }
          else Linking.openSettings().catch(() => {});
        }}>
          <Text style={styles.locationWarnText}>
            {t('📍 Location band hai — qareeb ki jobs nahi milengi. Yahan tap karke Location ki ijazat dein.')}
          </Text>
        </TouchableOpacity>
      )}

      {/* Level Card */}
      {levelProgress && (
        <View style={[styles.levelCard, { borderLeftColor: levelColor }]}>
          <View style={styles.levelHeader}>
            <View>
              <Text style={styles.levelLabel}>{t('Aapka Level')}</Text>
              <Text style={[styles.levelName, { color: levelColor }]}>
                {currentLevel}
              </Text>
            </View>
            <View style={styles.levelJobsContainer}>
              <Text style={styles.levelJobs}>{levelProgress.currentJobs}</Text>
              <Text style={styles.levelJobsLabel}>{t('Total Jobs')}</Text>
            </View>
          </View>

          {/* Progress Bar */}
          {levelProgress.nextLevel && (
            <>
              <View style={styles.progressBar}>
                <View style={[
                  styles.progressFill,
                  {
                    width: `${levelProgress.percentage}%`,
                    backgroundColor: levelColor
                  }
                ]} />
              </View>
              <Text style={styles.progressMessage}>
                {levelProgress.message}
              </Text>
              <Text style={styles.commissionText}>
                {t('💰 Aapki commission:')}{' '}{levelProgress.commission}%
              </Text>
            </>
          )}

          {!levelProgress.nextLevel && (
            <Text style={styles.legendText}>
              {t('🏆 Aap Legend hain! Pakistan ke best workers mein se ek!')}
            </Text>
          )}
        </View>
      )}

      {/* Earnings */}
      {earnings && (
        <View style={styles.earningsCard}>
          <Text style={styles.cardTitle}>{t('💰 Kamai')}</Text>
          <View style={styles.earningsGrid}>
            <View style={styles.earningItem}>
              <Text style={styles.earningAmount}>
                {t('PKR')}{' '}{Math.round(earnings.today)}
              </Text>
              <Text style={styles.earningLabel}>{t('Aaj')}</Text>
            </View>
            <View style={styles.earningItem}>
              <Text style={styles.earningAmount}>
                {t('PKR')}{' '}{Math.round(earnings.this_week)}
              </Text>
              <Text style={styles.earningLabel}>{t('Is Hafte')}</Text>
            </View>
            <View style={styles.earningItem}>
              <Text style={styles.earningAmount}>
                {t('PKR')}{' '}{Math.round(earnings.this_month)}
              </Text>
              <Text style={styles.earningLabel}>{t('Is Mahine')}</Text>
            </View>
            <View style={styles.earningItem}>
              <Text style={[styles.earningAmount, { color: '#ef4444' }]}>
                {t('PKR')}{' '}{Math.round(earnings.pending_payment)}
              </Text>
              <Text style={styles.earningLabel}>{t('Pending')}</Text>
            </View>
          </View>
        </View>
      )}

      {/* Commission owed to Ustad */}
      {(() => {
        const view = balanceView(balance);
        if (!view) return null;
        const toneColor = { ok: '#10b981', normal: '#1a1a2e', warn: '#b45309', danger: '#ef4444' }[view.tone];
        return (
          <View style={styles.balanceCard}>
            <Text style={[styles.cardTitle, { marginBottom: 4 }]}>{t('💵 Ustad ka hissa')}</Text>
            <Text style={[styles.balanceHeadline, { color: toneColor }]}>{view.headline}</Text>
            <Text style={[styles.balanceNote, view.tone === 'warn' && { color: '#b45309' },
              view.tone === 'danger' && { color: '#b91c1c' }]}>
              {view.note}
            </Text>
            <Text style={styles.balanceTotals}>
              {t('Kul commission: {earned} · Ada kiya: {paid}', { earned: pkr(balance.earned), paid: pkr(balance.paid) })}
            </Text>
            {Array.isArray(balance.recentPayments) && balance.recentPayments.length > 0 && (
              <View style={styles.balancePayments}>
                <Text style={styles.balancePaymentsTitle}>{t('Pichli payments')}</Text>
                {balance.recentPayments.slice(0, 3).map((p) => (
                  <Text key={p.id} style={styles.balancePaymentLine}>{paymentLine(p)}</Text>
                ))}
              </View>
            )}
            <TouchableOpacity style={styles.balanceDetailsBtn} onPress={() => navigation.navigate('Commission')}>
              <Text style={styles.balanceDetailsText}>{t('Poori tafseel dekhein ›')}</Text>
            </TouchableOpacity>
          </View>
        );
      })()}

      <TouchableOpacity style={styles.accountBtn} onPress={() => navigation.navigate('Reviews')}>
        <Text style={styles.accountText}>{t('⭐ Meri reviews aur rating')}</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.accountBtn} onPress={() => navigation.navigate('Account')}>
        <Text style={styles.accountText}>{t('👤 Account, password aur madad')}</Text>
      </TouchableOpacity>

      {/* Active Bookings */}
      <Text style={styles.sectionTitle}>{t('📋 Bookings')}</Text>

      {bookings.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>📭</Text>
          <Text style={styles.emptyText}>{t('Abhi koi booking nahi hai')}</Text>
          <Text style={styles.emptySubtext}>
            {t('Online rahein — bookings ayengi!')}
          </Text>
        </View>
      ) : (
        bookings.map((booking) => (
          <View key={booking.id} style={styles.bookingCard}>
            <View style={styles.bookingHeader}>
              <Text style={styles.bookingService}>
                {booking.service_name}
              </Text>
              <View style={[
                styles.statusBadge,
                { backgroundColor: getStatusColor(booking.status) + '20' }
              ]}>
                <Text style={[
                  styles.statusText,
                  { color: getStatusColor(booking.status) }
                ]}>
                  {t(STATUS_BADGE[booking.status] || booking.status.toUpperCase())}
                </Text>
              </View>
            </View>

            <Text style={styles.bookingDetail}>
              👤 {booking.customer_name}
            </Text>
            <Text style={styles.bookingDetail}>
              📍 {booking.address}
            </Text>
            {booking.unread_messages > 0 ? (
              <TouchableOpacity onPress={() => navigation.navigate('Chat', { id: booking.id, name: booking.customer_name })}>
                <Text style={styles.unreadText}>{t('💬 {n} naya message — parhein', { n: booking.unread_messages })}</Text>
              </TouchableOpacity>
            ) : null}
            {booking.distance_km != null ? (
              <Text style={styles.distanceText}>{t('📏 Aap se {km} km door', { km: booking.distance_km })}</Text>
            ) : null}
            {booking.scheduled_for ? (
              <Text style={styles.scheduledText}>{t('📅 Waqt:')}{' '}{slotLabel(booking.scheduled_for)}</Text>
            ) : null}
            {/* Phone is only sent by the server once the job is accepted */}
            {(booking.customer_phone || ['accepted', 'on_the_way', 'arrived', 'in_progress'].includes(booking.status)) && (
              <View style={styles.contactRow}>
                {booking.customer_phone ? (
                  <TouchableOpacity style={styles.contactBtn} onPress={() => callNumber(booking.customer_phone)}>
                    <Text style={styles.contactBtnText}>{t('📞 Call')}</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity style={styles.contactBtn} onPress={() => openDirections(booking)}>
                  <Text style={styles.contactBtnText}>{t('🗺️ Directions')}</Text>
                </TouchableOpacity>
              </View>
            )}
            <Text style={styles.bookingDetail}>
              {t('💰 Cash lein: PKR {amount}', { amount: booking.payable ?? booking.amount })}
            </Text>
            {Number(booking.discount) > 0 ? (
              <Text style={styles.promoNote}>{t('🎁 Promo: Rs {discount} Ustad aapko dega', { discount: Number(booking.discount) })}</Text>
            ) : null}

            {/* Action Buttons */}
            {booking.status === 'pending' && (
              <View style={styles.actionButtons}>
                <TouchableOpacity
                  style={styles.acceptBtn}
                  onPress={() => updateBookingStatus(booking.id, 'accepted')}
                >
                  <Text style={styles.acceptBtnText}>{t('✅ Accept')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.declineBtn}
                  onPress={() => declineBooking(booking)}
                >
                  <Text style={styles.declineBtnText}>{t('❌ Decline')}</Text>
                </TouchableOpacity>
              </View>
            )}

            {booking.status === 'accepted' && (
              <>
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => updateBookingStatus(booking.id, 'on_the_way')}
                >
                  <Text style={styles.actionBtnText}>{t('🚗 On My Way')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.cantMakeBtn}
                  onPress={() => declineBooking(booking)}
                >
                  <Text style={styles.cantMakeBtnText}>{t('Can\'t make it')}</Text>
                </TouchableOpacity>
              </>
            )}

            {booking.status === 'on_the_way' && (
              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() => updateBookingStatus(booking.id, 'arrived')}
              >
                <Text style={styles.actionBtnText}>{t('📍 I\'ve Arrived')}</Text>
              </TouchableOpacity>
            )}

            {booking.status === 'arrived' && (
              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() => updateBookingStatus(booking.id, 'in_progress')}
              >
                <Text style={styles.actionBtnText}>{t('🔧 Start Work')}</Text>
              </TouchableOpacity>
            )}

            {booking.status === 'in_progress' && (
              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: '#10b981' }]}
                onPress={() => updateBookingStatus(booking.id, 'completed')}
              >
                <Text style={styles.actionBtnText}>{t('✅ Mark Complete')}</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.detailsLink}
              onPress={() => navigation.navigate('BookingDetail', { id: booking.id })}
            >
              <Text style={styles.detailsLinkText}>{t('Tafseel dekhein ›')}</Text>
            </TouchableOpacity>
          </View>
        ))
      )}

      <View style={styles.bottomSpace} />
    </ScrollView>
  );
}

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

const getStatusColor = (status) => {
  const colors = {
    pending: '#f59e0b',
    accepted: '#3b82f6',
    on_the_way: '#8b5cf6',
    arrived: '#06b6d4',
    in_progress: '#f97316',
    completed: '#10b981',
    cancelled: '#ef4444',
  };
  return colors[status] || '#666';
};

const styles = StyleSheet.create({
  docsBtn: {
    marginTop: 10,
    backgroundColor: '#92400e',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  docsBtnText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  scheduledText: {
    fontSize: 14,
    color: '#6353f7',
    fontWeight: '600',
    marginBottom: 4,
  },
  accountBtn: {
    marginHorizontal: 16,
    marginBottom: 16,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#fff',
    alignItems: 'center',
  },
  accountText: {
    color: '#555',
    fontSize: 14,
    fontWeight: '600',
  },
  contactRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  contactBtn: {
    flex: 1,
    backgroundColor: '#f0eeff',
    borderRadius: 8,
    paddingVertical: 9,
    alignItems: 'center',
  },
  contactBtnText: {
    color: '#6353f7',
    fontWeight: '600',
    fontSize: 14,
  },
  balanceCard: {
    backgroundColor: '#fff',
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  balanceHeadline: {
    fontSize: 22,
    fontWeight: 'bold',
    marginTop: 4,
  },
  balanceNote: {
    fontSize: 13,
    color: '#555',
    marginTop: 6,
    lineHeight: 18,
  },
  balanceTotals: {
    fontSize: 12,
    color: '#888',
    marginTop: 10,
  },
  balancePayments: {
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
    marginTop: 10,
    paddingTop: 8,
  },
  balancePaymentsTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#888',
    marginBottom: 4,
  },
  balanceDetailsBtn: {
    marginTop: 12,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#f0eeff',
    alignItems: 'center',
  },
  balanceDetailsText: {
    color: '#6353f7',
    fontSize: 14,
    fontWeight: '600',
  },
  balancePaymentLine: {
    fontSize: 13,
    color: '#444',
    marginTop: 2,
  },
  blockedBox: {
    backgroundColor: '#fee2e2',
    borderRadius: 12,
    padding: 16,
    marginHorizontal: 16,
    marginTop: 16,
  },
  blockedTitle: {
    color: '#b91c1c',
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 6,
  },
  blockedText: {
    color: '#7f1d1d',
    fontSize: 14,
    marginTop: 2,
  },
  pendingBox: {
    backgroundColor: '#fef3c7',
    borderRadius: 12,
    padding: 14,
    marginHorizontal: 16,
    marginTop: 16,
  },
  pendingText: {
    color: '#92400e',
    fontSize: 14,
  },
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
  },
  loadingText: {
    marginTop: 12,
    color: '#666',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: 50,
    backgroundColor: '#1a1a2e',
  },
  workerName: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
  },
  workerTrade: {
    fontSize: 14,
    color: '#9b93ff',
    marginTop: 2,
  },
  logoutBtn: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  logoutText: {
    color: '#fff',
    fontSize: 13,
  },
  onlineToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: 16,
    padding: 16,
    borderRadius: 12,
    gap: 12,
  },
  onlineActive: {
    backgroundColor: '#10b981',
  },
  onlineInactive: {
    backgroundColor: '#6b7280',
  },
  onlineIcon: {
    fontSize: 20,
  },
  onlineText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  levelCard: {
    backgroundColor: '#fff',
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 12,
    padding: 16,
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  levelHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  levelLabel: {
    fontSize: 12,
    color: '#888',
    marginBottom: 4,
  },
  levelName: {
    fontSize: 22,
    fontWeight: 'bold',
  },
  levelJobsContainer: {
    alignItems: 'center',
  },
  levelJobs: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#1a1a2e',
  },
  levelJobsLabel: {
    fontSize: 11,
    color: '#888',
  },
  progressBar: {
    height: 8,
    backgroundColor: '#f0f0f0',
    borderRadius: 4,
    marginBottom: 8,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  progressMessage: {
    fontSize: 13,
    color: '#666',
    marginBottom: 4,
  },
  commissionText: {
    fontSize: 13,
    color: '#6353f7',
    fontWeight: '500',
  },
  legendText: {
    fontSize: 14,
    color: '#f59e0b',
    fontWeight: '600',
  },
  earningsCard: {
    backgroundColor: '#fff',
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1a1a2e',
    marginBottom: 16,
  },
  earningsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  earningItem: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: '#f8f9fa',
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
  },
  earningAmount: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#10b981',
    marginBottom: 4,
  },
  earningLabel: {
    fontSize: 12,
    color: '#888',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1a1a2e',
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  emptyContainer: {
    alignItems: 'center',
    padding: 40,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#444',
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 13,
    color: '#888',
    textAlign: 'center',
  },
  unreadText: {
    fontSize: 13,
    color: '#ef4444',
    fontWeight: '700',
    marginBottom: 4,
  },
  promoNote: {
    fontSize: 12,
    color: '#047857',
    marginBottom: 4,
  },
  distanceText: {
    fontSize: 13,
    color: '#6353f7',
    fontWeight: '600',
    marginBottom: 4,
  },
  locationWarn: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fdba74',
  },
  locationWarnText: {
    color: '#9a3412',
    fontSize: 13,
    lineHeight: 18,
  },
  detailsLink: {
    alignSelf: 'flex-end',
    paddingTop: 10,
    paddingLeft: 16,
  },
  detailsLinkText: {
    color: '#6353f7',
    fontSize: 13,
    fontWeight: '600',
  },
  bookingCard: {
    backgroundColor: '#fff',
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  bookingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  bookingService: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1a1a2e',
    flex: 1,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 20,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  bookingDetail: {
    fontSize: 13,
    color: '#666',
    marginBottom: 6,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  acceptBtn: {
    flex: 1,
    backgroundColor: '#10b981',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
  },
  acceptBtnText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  declineBtn: {
    flex: 1,
    backgroundColor: '#ef4444',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
  },
  declineBtnText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  actionBtn: {
    backgroundColor: '#6353f7',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
    marginTop: 12,
  },
  actionBtnText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  cantMakeBtn: {
    borderRadius: 8,
    padding: 10,
    alignItems: 'center',
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#ef4444',
  },
  cantMakeBtnText: {
    color: '#ef4444',
    fontWeight: '600',
    fontSize: 13,
  },
  bottomSpace: {
    height: 40,
  },
});