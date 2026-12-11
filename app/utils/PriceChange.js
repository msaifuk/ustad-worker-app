import React, { useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import api from './api';
import { t } from './i18n';

const money = (v) => String(Math.round(Number(v) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// Custom job, at the customer's door: ask for a new price with a reason. It applies only
// after the customer agrees in their app.
export default function PriceChange({ booking, onChanged }) {
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  if (booking.proposed_price) {
    return (
      <View style={styles.waiting}>
        <Text style={styles.waitTitle}>{t('Customer ke jawab ka intezar')}</Text>
        <Text style={styles.waitText}>{t('Aapne PKR {p} maange: {note}', { p: money(booking.proposed_price), note: booking.proposed_note })}</Text>
      </View>
    );
  }
  if (!['arrived', 'in_progress'].includes(booking.status)) return null;

  const send = async () => {
    const n = Number(price);
    if (!n) { Alert.alert(t('Price'), t('Nayi price likhein')); return; }
    if (note.trim().length < 5) { Alert.alert(t('Wajah'), t('Customer ko batayein price kyun badli')); return; }
    setBusy(true);
    try {
      await api.post(`/bookings/${booking.id}/price`, { price: n, note: note.trim() });
      setOpen(false); setPrice(''); setNote('');
      Alert.alert(t('Bhej diya'), t('Customer ki manzoori ke baad nayi price lagegi.'));
    } catch (e) {
      Alert.alert(t('Error'), e.response?.data?.message || t('Dobara koshish karein'));
    } finally {
      setBusy(false);
      onChanged();
    }
  };

  if (!open) {
    return (
      <TouchableOpacity style={styles.link} onPress={() => setOpen(true)}>
        <Text style={styles.linkText}>{t('✏️ Kaam zyada nikla? Nayi price bhejein')}</Text>
      </TouchableOpacity>
    );
  }
  return (
    <View style={styles.box}>
      <Text style={styles.boxTitle}>{t('Nayi price (abhi PKR {p})', { p: money(booking.amount) })}</Text>
      <TextInput style={styles.input} keyboardType="number-pad" placeholder={t('Nayi price (PKR)')} placeholderTextColor="#999"
        value={price} onChangeText={(v) => setPrice(v.replace(/[^\d]/g, '').slice(0, 7))} />
      <TextInput style={styles.input} placeholder={t('Wajah — masalan: pipe andar se toota hua hai')} placeholderTextColor="#999"
        value={note} onChangeText={setNote} maxLength={200} />
      <View style={styles.row}>
        <TouchableOpacity style={styles.ghost} onPress={() => setOpen(false)}><Text style={styles.ghostText}>{t('Rehne dein')}</Text></TouchableOpacity>
        <TouchableOpacity style={styles.btn} onPress={send} disabled={busy}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>{t('Customer ko bhejein')}</Text>}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  link: { marginTop: 10, alignItems: 'center' },
  linkText: { color: '#1f6fd1', fontWeight: '700' },
  box: { marginTop: 10, backgroundColor: '#f8f9fc', borderRadius: 10, padding: 12 },
  boxTitle: { fontWeight: 'bold', color: '#1a1a2e', marginBottom: 8 },
  input: { borderWidth: 1, borderColor: '#d0d3e0', borderRadius: 10, paddingHorizontal: 12, height: 46, fontSize: 15, color: '#1a1a2e', marginBottom: 8, backgroundColor: '#fff' },
  row: { flexDirection: 'row', gap: 10 },
  ghost: { flex: 1, borderWidth: 1, borderColor: '#d0d3e0', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  ghostText: { fontWeight: 'bold', color: '#1a1a2e' },
  btn: { flex: 1, backgroundColor: '#1a1a2e', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: 'bold' },
  waiting: { marginTop: 10, backgroundColor: '#fffbeb', borderRadius: 10, padding: 12, borderWidth: 1, borderColor: '#fcd34d' },
  waitTitle: { fontWeight: 'bold', color: '#92400e' },
  waitText: { color: '#78350f', marginTop: 4 },
});
