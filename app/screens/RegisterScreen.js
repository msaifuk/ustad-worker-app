import React, { useEffect, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, Linking, StyleSheet, Alert, ActivityIndicator,
  KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import api from '../utils/api';
import { t } from '../utils/i18n';
import { useAuth } from '../context/AuthContext';
import { useCodeConfig, useCountdown, requestCode, CodeBox } from '../utils/WhatsAppCode';
import TradePicker from '../utils/TradePicker';

const SITE = 'https://ustad-backend-production-eba9.up.railway.app';
const BRAND = '#4f46e5';
const STEPS = ['Aap kya kaam karte hain?', 'Apni maloomat'];

// Worker sign-up in 2 steps: trades (big cards, up to 3) -> details.
// A worker gets every job of the trades he picks.
// After sign-up the worker is logged in and taken to upload CNIC photos.
export default function RegisterScreen({ navigation }) {
  const auth = useAuth();
  const [step, setStep] = useState(0);
  const [trades, setTrades] = useState([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [cnic, setCnic] = useState('');
  const [area, setArea] = useState('');
  const [loading, setLoading] = useState(false);
  const codeConfig = useCodeConfig();
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState('');
  const [resendIn, startCountdown] = useCountdown();

  const next = () => {
    if (!trades.length) { Alert.alert(t('Kaam chunein'), t('Kam se kam ek kaam chunein (zyada se zyada 3).')); return; }
    setStep(1);
  };
  const back = () => (step === 0 ? navigation.goBack() : setStep(step - 1));

  const sendCode = async () => {
    setLoading(true);
    const r = await requestCode('/auth/signup-code', 'worker', phone);
    setLoading(false);
    if (r.retryIn) startCountdown(r.retryIn);
    if (r.ok) { setCodeSent(true); setCode(''); } else Alert.alert(t('Error'), r.message);
  };
  const changeNumber = () => { setCodeSent(false); setCode(''); };

  const handleRegister = async () => {
    if (!name || !phone || !password || !cnic || !area) { Alert.alert(t('Error'), t('Please fill all fields')); return; }
    if (password !== confirmPassword) { Alert.alert(t('Error'), t('Passwords do not match')); return; }
    if (cnic.replace(/\D/g, '').length < 13) { Alert.alert(t('Error'), t('Please enter valid CNIC')); return; }
    if (codeConfig.whatsapp && !codeSent) { await sendCode(); return; }
    if (codeConfig.whatsapp && code.length !== 6) { Alert.alert(t('Error'), t('WhatsApp par aaya 6 numbers ka code likhein')); return; }
    setLoading(true);
    try {
      const response = await api.post('/auth/worker/register', {
        name, phone, password, cnic, area, trades,
        code: codeConfig.whatsapp ? code : undefined,
      });
      // Next screen after sign-up: upload CNIC and selfie.
      await AsyncStorage.setItem('afterSignup', 'documents');
      setLoading(false);
      await auth.signedUp(response.data.token, response.data.worker);
    } catch (error) {
      setLoading(false);
      Alert.alert(t('Error'), error.response?.data?.message || t('Registration failed'));
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={back} accessibilityLabel={t('Wapas')}>
          <Icon name="arrow-left" size={24} color="#1a1a2e" />
        </TouchableOpacity>
        <Text style={styles.stepText}>{t('Qadam {n} / 2', { n: step + 1 })}</Text>
        <View style={styles.backBtn} />
      </View>
      <View style={styles.progress}>
        {STEPS.map((s, n) => <View key={s} style={[styles.bar, n <= step && styles.barOn]} />)}
      </View>

      <ScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{t(STEPS[step])}</Text>

        {step === 0 && (
          <>
            <Text style={styles.sub}>{t('1 se 3 tak chunein. Inhi trades ki saari jobs aapko milengi.')}</Text>
            <TradePicker value={trades} onChange={setTrades} />
            <Text style={styles.counter}>{t('{n} / 3 chune', { n: trades.length })}</Text>
          </>
        )}

        {step === 1 && (
          <View style={styles.form}>
            <View style={styles.chosen}>
              {trades.map((tr) => <Text key={tr} style={styles.chip}>{t(tr)}</Text>)}
            </View>
            <Text style={styles.label}>{t('Full Name')}</Text>
            <TextInput style={styles.input} placeholder={t('Apna pura naam likhein')} value={name} onChangeText={setName} placeholderTextColor="#999" />
            <Text style={styles.label}>{t('Phone Number')}</Text>
            <TextInput style={styles.input} placeholder={t('03XXXXXXXXX')} value={phone}
              onChangeText={(v) => { setPhone(v); if (codeSent) changeNumber(); }} keyboardType="phone-pad" placeholderTextColor="#999" />
            <Text style={styles.label}>{t('CNIC Number')}</Text>
            <TextInput style={styles.input} placeholder={t('XXXXX-XXXXXXX-X')} value={cnic} onChangeText={setCnic}
              keyboardType="numeric" maxLength={15} placeholderTextColor="#999" />
            <Text style={styles.label}>{t('Area')}</Text>
            <TextInput style={styles.input} placeholder={t('Jis area mein kaam karte hain')} value={area} onChangeText={setArea} placeholderTextColor="#999" />
            <Text style={styles.label}>{t('Password')}</Text>
            <TextInput style={styles.input} placeholder={t('Password banayein')} value={password} onChangeText={setPassword} secureTextEntry placeholderTextColor="#999" />
            <TextInput style={styles.input} placeholder={t('Password dobara likhein')} value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry placeholderTextColor="#999" />
            {codeSent && (
              <CodeBox phone={phone} code={code} setCode={setCode} resendIn={resendIn}
                onResend={sendCode} onChangeNumber={changeNumber} minutes={codeConfig.code_minutes || 10} />
            )}
            <Text style={styles.legal}>
              {t('Register kar ke aap Ustad ki')}{' '}
              <Text style={styles.legalLink} onPress={() => Linking.openURL(`${SITE}/terms`)}>{t('Terms')}</Text>
              {' '}{t('aur')}{' '}
              <Text style={styles.legalLink} onPress={() => Linking.openURL(`${SITE}/privacy`)}>{t('Privacy Policy')}</Text>
              {' '}{t('se ittefaq karte hain.')}
            </Text>
          </View>
        )}
        <View style={{ height: 100 }} />
      </ScrollView>

      <View style={styles.footer}>
        {step === 0 ? (
          <TouchableOpacity style={[styles.button, step === 0 && !trades.length && styles.buttonOff]} onPress={next}>
            <Text style={styles.buttonText}>{t('Aage')}  ›</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.button} onPress={handleRegister} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : (
              <Text style={styles.buttonText}>{codeConfig.whatsapp && !codeSent ? t('WhatsApp par code bhejein') : t('Account banayein')}</Text>
            )}
          </TouchableOpacity>
        )}
        {step === 0 ? (
          <TouchableOpacity onPress={() => navigation.navigate('Login')}>
            <Text style={styles.loginLink}>{t('Pehle se account hai? Login karein')}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f6fa' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingTop: 48, paddingBottom: 8 },
  backBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 14, color: '#6b7085', fontWeight: '700' },
  progress: { flexDirection: 'row', paddingHorizontal: 16, gap: 6 },
  bar: { flex: 1, height: 5, borderRadius: 3, backgroundColor: '#dfe2ec' },
  barOn: { backgroundColor: BRAND },
  inner: { padding: 16 },
  title: { fontSize: 26, fontWeight: 'bold', color: '#1a1a2e', marginTop: 6 },
  sub: { fontSize: 14, color: '#5b6075', marginTop: 6, marginBottom: 16, lineHeight: 20 },
  counter: { textAlign: 'center', color: '#6b7085', fontWeight: '600', marginTop: 4 },
  form: { backgroundColor: '#fff', borderRadius: 18, padding: 16, marginTop: 12 },
  chosen: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 4 },
  chip: { backgroundColor: '#eceafe', color: BRAND, fontWeight: '700', fontSize: 12.5, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4, marginRight: 6, marginBottom: 6, overflow: 'hidden' },
  label: { fontSize: 13.5, fontWeight: '600', color: '#3b3f52', marginTop: 10, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: '#e0e2ea', borderRadius: 12, padding: 13, fontSize: 15, color: '#1a1a2e', marginBottom: 8, backgroundColor: '#fafbfd' },
  legal: { fontSize: 12.5, color: '#6b7085', marginTop: 10, lineHeight: 18 },
  legalLink: { color: BRAND, fontWeight: '600' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: 24, backgroundColor: '#f5f6fa' },
  button: { backgroundColor: BRAND, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  buttonOff: { opacity: 0.5 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  loginLink: { textAlign: 'center', color: BRAND, fontWeight: '600', marginTop: 12 },
});
