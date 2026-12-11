import React, { useState, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, ScrollView, Image,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import api from '../utils/api';
import { t } from '../utils/i18n';

// Workers upload their CNIC (front and back) and a selfie so Ustad can check
// who they are before they get jobs. Photos are shrunk on the phone before upload.
const DOCS = [
  { kind: 'cnic_front', title: 'CNIC - aage ka hissa', hint: 'Card poora nazar aaye aur likhai saaf parhi jaye.' },
  { kind: 'cnic_back', title: 'CNIC - peeche ka hissa', hint: 'Card ka peechla hissa, poora aur saaf.' },
  { kind: 'selfie', title: 'Selfie', hint: 'Apna chehra saaf, achhi roshni mein. Topi ya chashma na ho.' },
];

export default function DocumentsScreen({ navigation }) {
  const [status, setStatus] = useState(null); // { uploaded: [...], complete, verified }
  const [busy, setBusy] = useState(null);     // kind being uploaded
  const [previews, setPreviews] = useState({}); // kind -> local uri (this session only)

  const load = useCallback(async () => {
    try {
      const r = await api.get('/workers/documents');
      setStatus(r.data);
    } catch (e) {
      setStatus({ uploaded: [], complete: false, verified: false, failed: true });
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const pick = async (kind, fromCamera) => {
    try {
      // The gallery uses Android's photo picker, which needs no permission
      // (Google Play rejects apps that ask for full photo access without need).
      if (fromCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(t('Ijazat chahiye'), t('Camera ki ijazat dein.'));
          return;
        }
      }
      const options = { mediaTypes: ['images'], quality: 1, allowsEditing: kind !== 'selfie' };
      if (kind === 'selfie') options.cameraType = ImagePicker.CameraType.front;
      const result = fromCamera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled || !result.assets || !result.assets[0]) return;

      setBusy(kind);
      // Shrink to about 1200px wide JPEG so it uploads fast on mobile data.
      const small = await manipulateAsync(
        result.assets[0].uri,
        [{ resize: { width: 1200 } }],
        { compress: 0.6, format: SaveFormat.JPEG, base64: true }
      );
      await api.put(`/workers/documents/${kind}`, { image: small.base64 }, { timeout: 60000 });
      setPreviews((p) => ({ ...p, [kind]: small.uri }));
      await load();
    } catch (error) {
      Alert.alert(t('Upload nahi hua'), error.response?.data?.message || 'Internet check kar ke dobara koshish karein.');
    } finally {
      setBusy(null);
    }
  };

  const uploaded = (kind) => status && status.uploaded.some((d) => d.kind === kind);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backText}>{t('‹ Back')}</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('Pehchan (ID)')}</Text>
        <View style={styles.backBtn} />
      </View>

      {!status ? (
        <View style={styles.center}><ActivityIndicator size="large" color="#4f46e5" /></View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {status.verified ? (
            <View style={[styles.banner, styles.bannerOk]}>
              <Text style={styles.bannerTitle}>{t('✅ Aap verified hain')}</Text>
              <Text style={styles.bannerText}>{t('Documents badalne hon to Ustad support se rabta karein.')}</Text>
            </View>
          ) : status.complete ? (
            <View style={[styles.banner, styles.bannerWait]}>
              <Text style={styles.bannerTitle}>{t('⏳ Documents mil gaye')}</Text>
              <Text style={styles.bannerText}>{t('Ustad team check kar rahi hai. Approve hote hi aapko notification milegi.')}</Text>
            </View>
          ) : (
            <View style={[styles.banner, styles.bannerInfo]}>
              <Text style={styles.bannerTitle}>{t('Jobs ke liye 3 photos zaroori hain')}</Text>
              <Text style={styles.bannerText}>{t('Ye sirf Ustad admin dekh sakte hain. Customers ko kabhi nahi dikhaye jate.')}</Text>
            </View>
          )}
          {status.failed && <Text style={styles.error}>{t('Status load nahi hua. Internet check karein.')}</Text>}

          {DOCS.map((d) => (
            <View key={d.kind} style={styles.card}>
              <View style={styles.cardHead}>
                <Text style={styles.cardTitle}>{t(d.title)}</Text>
                <Text style={uploaded(d.kind) ? styles.done : styles.missing}>
                  {uploaded(d.kind) ? t('✅ Upload ho gaya') : t('Baqi hai')}
                </Text>
              </View>
              <Text style={styles.hint}>{t(d.hint)}</Text>
              {previews[d.kind] ? <Image source={{ uri: previews[d.kind] }} style={styles.preview} resizeMode="cover" /> : null}
              {!status.verified && (
                busy === d.kind ? (
                  <View style={styles.uploading}>
                    <ActivityIndicator color="#4f46e5" />
                    <Text style={styles.uploadingText}>{t('Upload ho raha hai…')}</Text>
                  </View>
                ) : (
                  <View style={styles.row}>
                    <TouchableOpacity style={styles.primaryBtn} disabled={!!busy} onPress={() => pick(d.kind, true)}>
                      <Text style={styles.primaryText}>{t('📷 Photo lein')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.ghostBtn} disabled={!!busy} onPress={() => pick(d.kind, false)}>
                      <Text style={styles.ghostText}>{t('🖼️ Gallery')}</Text>
                    </TouchableOpacity>
                  </View>
                )
              )}
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f9fa' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: 20, paddingTop: 50, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#eceef4',
  },
  backBtn: { width: 70 },
  backText: { color: '#4f46e5', fontSize: 16 },
  headerTitle: { color: '#1a1a2e', fontSize: 18, fontWeight: 'bold' },
  content: { padding: 16, paddingBottom: 48 },
  banner: { borderRadius: 12, padding: 14, marginBottom: 12 },
  bannerOk: { backgroundColor: '#d1fae5' },
  bannerWait: { backgroundColor: '#fef3c7' },
  bannerInfo: { backgroundColor: '#f0eeff' },
  bannerTitle: { fontWeight: 'bold', fontSize: 15, color: '#1a1a2e', marginBottom: 4 },
  bannerText: { fontSize: 13, color: '#444', lineHeight: 18 },
  error: { color: '#b91c1c', marginBottom: 8 },
  card: {
    backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 2,
  },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 15, fontWeight: 'bold', color: '#1a1a2e', flex: 1, marginRight: 8 },
  done: { color: '#10b981', fontWeight: '600', fontSize: 13 },
  missing: { color: '#b45309', fontWeight: '600', fontSize: 13 },
  hint: { fontSize: 13, color: '#666', marginTop: 4, marginBottom: 10 },
  preview: { width: '100%', height: 160, borderRadius: 8, marginBottom: 10, backgroundColor: '#eee' },
  row: { flexDirection: 'row', gap: 8 },
  primaryBtn: { flex: 1, backgroundColor: '#4f46e5', borderRadius: 8, paddingVertical: 11, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '600' },
  ghostBtn: { flex: 1, borderWidth: 1, borderColor: '#4f46e5', borderRadius: 8, paddingVertical: 11, alignItems: 'center' },
  ghostText: { color: '#4f46e5', fontWeight: '600' },
  uploading: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  uploadingText: { color: '#555' },
});
