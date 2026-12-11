import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import api from './api';
import { t } from './i18n';

const money = (v) => String(Math.round(Number(v) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const ago = (d) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000));
  return m < 1 ? t('abhi') : m < 60 ? t('{n} min pehle', { n: m }) : t('{n} ghante pehle', { n: Math.round(m / 60) });
};

// Custom jobs near the worker (customer described the job and set a budget).
// The worker can say yes to the budget or send their own price; the customer picks.
export default function OpenJobs({ active, refreshKey }) {
  const [jobs, setJobs] = useState(null);
  const [minPrice, setMinPrice] = useState(300);
  const [editing, setEditing] = useState(null); // job id whose price box is open
  const [price, setPrice] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api.get('/bookings/open-jobs');
      setJobs(r.data.jobs || []);
      if (r.data.min_price) setMinPrice(r.data.min_price);
    } catch (_) { /* keep the last list */ }
  }, []);

  useEffect(() => {
    if (!active) { setJobs(null); return undefined; }
    load();
    const id = setInterval(load, 20000);
    return () => clearInterval(id);
  }, [active, load, refreshKey]);

  const send = async (job, amount, text) => {
    setBusy(true);
    try {
      const r = await api.post(`/bookings/${job.id}/offers`, { price: amount, note: text || undefined });
      setEditing(null); setPrice(''); setNote('');
      Alert.alert(t('✅ Offer bhej di'), t('Customer ko PKR {p} ki offer chali gayi. Chunne par notification aayegi.', { p: money(r.data.price) }));
    } catch (e) {
      Alert.alert(t('Error'), e.response?.data?.message || t('Offer nahi gayi. Dobara koshish karein.'));
    } finally {
      setBusy(false);
      load();
    }
  };

  const withdraw = async (job) => {
    setBusy(true);
    try { await api.delete(`/bookings/${job.id}/offers/mine`); } catch (_) { /* ignore */ }
    setBusy(false);
    load();
  };

  if (!active || !jobs || jobs.length === 0) return null;

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>{t('🙋 Qareeb ke custom kaam ({n})', { n: jobs.length })}</Text>
      <Text style={styles.sub}>{t('Customer ne kaam aur budget bataya hai. Budget par haan karein ya apni price bhejein.')}</Text>
      {jobs.map((j) => (
        <View key={j.id} style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.budget}>{t('Budget: PKR {p}', { p: money(j.budget) })}</Text>
            <Text style={styles.meta}>📏 {j.distance_km} km · {ago(j.created_at)}</Text>
          </View>
          <Text style={styles.desc}>{j.description}</Text>
          {j.notes ? <Text style={styles.notes}>📝 {j.notes}</Text> : null}
          <Text style={styles.meta}>{j.offer_count > 0 ? t('{n} workers ne offer bheji', { n: j.offer_count }) : t('Abhi tak koi offer nahi — pehle aap bhejein')}</Text>

          {j.my_offer ? (
            <View style={styles.mine}>
              <Text style={styles.mineText}>{t('Aapki offer: PKR {p}', { p: money(j.my_offer.price) })}</Text>
              <View style={styles.row}>
                <TouchableOpacity onPress={() => { setEditing(j.id); setPrice(String(Math.round(j.my_offer.price))); setNote(j.my_offer.note || ''); }}>
                  <Text style={styles.link}>{t('Badlein')}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => withdraw(j)} disabled={busy}>
                  <Text style={[styles.link, styles.linkRed]}>{t('Wapas lein')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : editing !== j.id ? (
            <View style={styles.row}>
              <TouchableOpacity style={styles.yesBtn} onPress={() => send(j, Math.round(Number(j.budget)))} disabled={busy}>
                <Text style={styles.btnText}>{t('PKR {p} par haan', { p: money(j.budget) })}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.ownBtn} onPress={() => { setEditing(j.id); setPrice(''); setNote(''); }} disabled={busy}>
                <Text style={styles.ownText}>{t('Apni price')}</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {editing === j.id ? (
            <View style={styles.editBox}>
              <TextInput style={styles.input} keyboardType="number-pad" placeholder={t('Aapki price (PKR)')} placeholderTextColor="#999"
                value={price} onChangeText={(v) => setPrice(v.replace(/[^\d]/g, '').slice(0, 7))} />
              <TextInput style={styles.input} placeholder={t('Customer ke liye note (optional) — masalan: pipe badalna parega')} placeholderTextColor="#999"
                value={note} onChangeText={setNote} maxLength={200} />
              <Text style={styles.hint}>{t('Kam se kam PKR {p}. Parts ka kharcha alag batayein.', { p: minPrice })}</Text>
              <View style={styles.row}>
                <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditing(null)}>
                  <Text style={styles.ownText}>{t('Rehne dein')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.yesBtn} disabled={busy}
                  onPress={() => { const n = Number(price); if (!n || n < minPrice) { Alert.alert(t('Price'), t('Kam se kam PKR {p}', { p: minPrice })); return; } send(j, n, note.trim()); }}>
                  {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>{t('Offer bhejein')}</Text>}
                </TouchableOpacity>
              </View>
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginHorizontal: 16, marginBottom: 8 },
  title: { fontSize: 18, fontWeight: 'bold', color: '#1a1a2e', marginTop: 8 },
  sub: { fontSize: 13, color: '#5b6075', marginTop: 4, marginBottom: 10 },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 14, marginBottom: 10, borderLeftWidth: 4, borderLeftColor: '#e8730c' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  budget: { fontSize: 17, fontWeight: 'bold', color: '#c2410c' },
  meta: { fontSize: 12.5, color: '#6b7085' },
  desc: { fontSize: 15, color: '#1a1a2e', lineHeight: 21, marginBottom: 6 },
  notes: { fontSize: 13, color: '#3b3f52', marginBottom: 6 },
  row: { flexDirection: 'row', marginTop: 10, gap: 10 },
  yesBtn: { flex: 1, backgroundColor: '#10b981', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  ownBtn: { flex: 1, borderWidth: 1.5, borderColor: '#1a1a2e', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  cancelBtn: { flex: 1, borderWidth: 1, borderColor: '#d0d3e0', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  ownText: { color: '#1a1a2e', fontWeight: 'bold', fontSize: 14 },
  mine: { backgroundColor: '#ecfdf5', borderRadius: 10, padding: 10, marginTop: 8 },
  mineText: { color: '#047857', fontWeight: 'bold', fontSize: 15 },
  link: { color: '#1f6fd1', fontWeight: '700' },
  linkRed: { color: '#dc2626' },
  editBox: { marginTop: 10 },
  input: { borderWidth: 1, borderColor: '#d0d3e0', borderRadius: 10, paddingHorizontal: 12, height: 46, fontSize: 15, color: '#1a1a2e', marginBottom: 8 },
  hint: { fontSize: 12, color: '#6b7085' },
});
