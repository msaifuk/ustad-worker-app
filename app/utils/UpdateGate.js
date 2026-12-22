// "Please update" screen. The server says which app version is the oldest still allowed
// (Railway variable WORKER_MIN_VERSION). Older installs are shown this screen instead of the app.
// If the check cannot reach the server (offline, slow, old server), the app simply carries on.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Text, TouchableOpacity, View, ActivityIndicator, StyleSheet } from 'react-native';
import * as Updates from 'expo-updates';
import Constants from 'expo-constants';
import api from './api';
import { t } from './i18n';

const APP = 'worker';
const COLOR = '#4f46e5';
const RECHECK_MS = 10 * 60 * 1000; // when the app comes back to the front, check again at most every 10 minutes

// The version of the installed app itself (fixed when it was built), not of the latest over-the-air update.
export function installedVersion() {
  return Updates.runtimeVersion || Constants.expoConfig?.version || '0';
}

// -1 if a < b, 0 if equal, 1 if a > b ("1.10.0" is newer than "1.9.2").
export function compareVersions(a, b) {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

export default function UpdateGate({ children }) {
  const [blocked, setBlocked] = useState(null); // { url, message } when this install is too old
  const [checking, setChecking] = useState(false);
  const lastCheck = useRef(0);

  const check = useCallback(async () => {
    lastCheck.current = Date.now();
    setChecking(true);
    try {
      const { data } = await api.get('/app-version', { params: { app: APP }, timeout: 8000 });
      if (data && data.min_version && compareVersions(installedVersion(), data.min_version) < 0) {
        setBlocked({ url: data.update_url, message: data.message });
      } else {
        setBlocked(null);
      }
    } catch (e) {
      // Can't tell: never lock someone out because of a bad connection.
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    check();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && Date.now() - lastCheck.current > RECHECK_MS) check();
    });
    return () => sub.remove();
  }, [check]);

  if (!blocked) return children;
  return (
    <View style={styles.wrap}>
      <Text style={styles.icon}>⬆️</Text>
      <Text style={styles.title}>{t('Naya version zaroori hai')}</Text>
      <Text style={styles.body}>{t('Yeh version ab kaam nahi karta. Jari rakhne ke liye app update karein.')}</Text>
      {blocked.message ? <Text style={styles.note}>{blocked.message}</Text> : null}
      <TouchableOpacity
        style={styles.btn}
        accessibilityRole="button"
        onPress={() => blocked.url && Linking.openURL(blocked.url).catch(() => {})}
      >
        <Text style={styles.btnText}>{t('App update karein')}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.link} onPress={check} disabled={checking} accessibilityRole="button">
        {checking ? <ActivityIndicator color={COLOR} /> : <Text style={styles.linkText}>{t('Update kar liya? Dobara check karein')}</Text>}
      </TouchableOpacity>
      <Text style={styles.ver}>{t('Aapka version: {v}', { v: installedVersion() })}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', padding: 28 },
  icon: { fontSize: 56, marginBottom: 16 },
  title: { fontSize: 22, fontWeight: '700', color: '#111827', textAlign: 'center', marginBottom: 10 },
  body: { fontSize: 15, color: '#4b5563', textAlign: 'center', lineHeight: 22, marginBottom: 8 },
  note: { fontSize: 14, color: '#92400e', backgroundColor: '#fef3c7', padding: 10, borderRadius: 10, textAlign: 'center', marginTop: 6, overflow: 'hidden' },
  btn: { backgroundColor: COLOR, borderRadius: 14, paddingVertical: 15, alignSelf: 'stretch', alignItems: 'center', marginTop: 24 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  link: { paddingVertical: 14, minHeight: 48, justifyContent: 'center' },
  linkText: { color: COLOR, fontSize: 14, fontWeight: '600' },
  ver: { position: 'absolute', bottom: 24, fontSize: 12, color: '#9ca3af' },
});
