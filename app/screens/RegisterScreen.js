import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, Linking,
  StyleSheet, Alert, ActivityIndicator,
  KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import api from '../utils/api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { t } from '../utils/i18n';
import { useCodeConfig, useCountdown, requestCode, CodeBox } from '../utils/WhatsAppCode';

const TRADES = [
  'Electrician', 'Plumber', 'Painter', 'Carpenter',
  'AC Technician', 'Welder', 'Mechanic', 'General Labor'
];

const SITE = 'https://ustad-backend-production-eba9.up.railway.app';

export default function RegisterScreen({ navigation }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [cnic, setCnic] = useState('');
  const [trade, setTrade] = useState('');
  const [area, setArea] = useState('');
  const [loading, setLoading] = useState(false);
  // WhatsApp phone check (only when the server has it switched on)
  const codeConfig = useCodeConfig();
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState('');
  const [resendIn, startCountdown] = useCountdown();

  const sendCode = async () => {
    setLoading(true);
    const r = await requestCode('/auth/signup-code', 'worker', phone);
    setLoading(false);
    if (r.retryIn) startCountdown(r.retryIn);
    if (r.ok) { setCodeSent(true); setCode(''); } else Alert.alert(t('Error'), r.message);
  };
  const changeNumber = () => { setCodeSent(false); setCode(''); };

  const handleRegister = async () => {
    if (!name || !phone || !password || !cnic || !trade || !area) {
      Alert.alert(t('Error'), t('Please fill all fields'));
      return;
    }
    if (password !== confirmPassword) {
      Alert.alert(t('Error'), t('Passwords do not match'));
      return;
    }
    if (cnic.length < 13) {
      Alert.alert(t('Error'), t('Please enter valid CNIC'));
      return;
    }

    if (codeConfig.whatsapp && !codeSent) { await sendCode(); return; }
    if (codeConfig.whatsapp && code.length !== 6) {
      Alert.alert(t('Error'), t('WhatsApp par aaya 6 numbers ka code likhein'));
      return;
    }
    setLoading(true);
    try {
      const response = await api.post('/auth/worker/register', {
        name, phone, password, cnic, trade, area, code: codeConfig.whatsapp ? code : undefined,
      });

      const { token, worker } = response.data;
      await AsyncStorage.setItem('wtoken', token);
      await AsyncStorage.setItem('worker', JSON.stringify(worker));

      Alert.alert(
        t('🎉 Registration Successful!'),
        t('Aapka account ban gaya! Ab aap login kar sakte hain.'),
        [{ text: t('OK'), onPress: () => navigation.navigate('Login') }]
      );
    } catch (error) {
      Alert.alert(t('Error'), error.response?.data?.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.inner}>

        <View style={styles.header}>
          <Text style={styles.logo}>{t('اُستاد')}</Text>
          <Text style={styles.subtitle}>{t('Partner Registration')}</Text>
          <Text style={styles.tagline}>{t('Worker account banayein')}</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.title}>{t('Register as Worker')}</Text>

          <Text style={styles.label}>{t('Full Name')}</Text>
          <TextInput
            style={styles.input}
            placeholder={t('Apna pura naam likhein')}
            value={name}
            onChangeText={setName}
            placeholderTextColor="#999"
          />

          <Text style={styles.label}>{t('Phone Number')}</Text>
          <TextInput
            style={styles.input}
            placeholder={t('03XXXXXXXXX')}
            value={phone}
            onChangeText={(v) => { setPhone(v); if (codeSent) changeNumber(); }}
            keyboardType="phone-pad"
            placeholderTextColor="#999"
          />

          <Text style={styles.label}>{t('CNIC Number')}</Text>
          <TextInput
            style={styles.input}
            placeholder={t('XXXXX-XXXXXXX-X')}
            value={cnic}
            onChangeText={setCnic}
            keyboardType="numeric"
            maxLength={15}
            placeholderTextColor="#999"
          />

          <Text style={styles.label}>{t('Your Trade/Skill')}</Text>
          <View style={styles.tradesGrid}>
            {TRADES.map((tr) => (
              <TouchableOpacity
                key={tr}
                style={[
                  styles.tradeBtn,
                  trade === tr && styles.tradeBtnSelected
                ]}
                onPress={() => setTrade(tr)}
              >
                <Text style={[
                  styles.tradeBtnText,
                  trade === tr && styles.tradeBtnTextSelected
                ]}>
                  {t(tr)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>{t('Your Area/Mohalla')}</Text>
          <TextInput
            style={styles.input}
            placeholder={t('Jis area mein kaam karte hain')}
            value={area}
            onChangeText={setArea}
            placeholderTextColor="#999"
          />

          <Text style={styles.label}>{t('Password')}</Text>
          <TextInput
            style={styles.input}
            placeholder={t('Password banayein')}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholderTextColor="#999"
          />

          <Text style={styles.label}>{t('Confirm Password')}</Text>
          <TextInput
            style={styles.input}
            placeholder={t('Password dobara likhein')}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry
            placeholderTextColor="#999"
          />

          {codeSent && (
            <CodeBox phone={phone} code={code} setCode={setCode} resendIn={resendIn}
              onResend={sendCode} onChangeNumber={changeNumber} minutes={codeConfig.code_minutes || 10} />
          )}

          <TouchableOpacity
            style={styles.button}
            onPress={handleRegister}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>{codeConfig.whatsapp && !codeSent ? t('WhatsApp par code bhejein') : t('Register')}</Text>
            )}
          </TouchableOpacity>

          {/* Required for the app stores: link to the public policy pages */}
          <Text style={styles.legalText}>
            {t('Register kar ke aap Ustad ki')}{' '}
            <Text style={styles.legalLink} onPress={() => Linking.openURL(`${SITE}/terms`)}>{t('Terms')}</Text>
            {' '}{t('aur')}{' '}
            <Text style={styles.legalLink} onPress={() => Linking.openURL(`${SITE}/privacy`)}>{t('Privacy Policy')}</Text>
            {' '}{t('se ittefaq karte hain.')}
          </Text>

          <TouchableOpacity
            style={styles.linkButton}
            onPress={() => navigation.navigate('Login')}
          >
            <Text style={styles.linkText}>
              {t('Account hai?')}{' '}<Text style={styles.linkBold}>{t('Login karein')}</Text>
            </Text>
          </TouchableOpacity>

        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  legalText: {
    fontSize: 12,
    color: '#888',
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 18,
  },
  legalLink: {
    color: '#4f46e5',
    textDecorationLine: 'underline',
  },
  container: {
    flex: 1,
    backgroundColor: '#1a1a2e',
  },
  inner: {
    flexGrow: 1,
    padding: 24,
    paddingTop: 50,
  },
  header: {
    alignItems: 'center',
    marginBottom: 32,
  },
  logo: {
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 4,
    fontSize: 48,
  },
  subtitle: {
    fontSize: 16,
    color: '#9b93ff',
    fontWeight: '600',
    marginBottom: 8,
  },
  tagline: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.5)',
  },
  form: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#1a1a2e',
    marginBottom: 20,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#444',
    marginBottom: 6,
    marginTop: 4,
  },
  input: {
    backgroundColor: '#f8f9fa',
    borderRadius: 10,
    padding: 14,
    fontSize: 15,
    marginBottom: 12,
    color: '#333',
    borderWidth: 1,
    borderColor: '#eee',
  },
  tradesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  tradeBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#f0f0f0',
    borderWidth: 1,
    borderColor: '#eee',
  },
  tradeBtnSelected: {
    backgroundColor: '#4f46e5',
    borderColor: '#4f46e5',
  },
  tradeBtnText: {
    fontSize: 13,
    color: '#666',
    fontWeight: '500',
  },
  tradeBtnTextSelected: {
    color: '#fff',
  },
  button: {
    backgroundColor: '#4f46e5',
    borderRadius: 10,
    padding: 16,
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 12,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  linkButton: {
    alignItems: 'center',
  },
  linkText: {
    color: '#666',
    fontSize: 14,
  },
  linkBold: {
    color: '#4f46e5',
    fontWeight: 'bold',
  },
});